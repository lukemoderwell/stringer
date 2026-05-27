import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { supabaseAdmin } from '@/lib/supabase';
import {
  VISION_SYSTEM,
  VISION_USER_TEXT,
  VISION_TOOL_SCHEMA,
  SIMPLE_IMAGE_PROMPT,
} from '@/lib/prompts';
import type { VisionResult, Species } from '@/lib/types';

// Long-running: vision + (optional) image gen + DB inserts.
export const runtime = 'nodejs';
export const maxDuration = 60;

const anthropic = new Anthropic();
const openai = new OpenAI();

/**
 * POST /api/identify-catch
 *
 * multipart/form-data:
 *   - photo: File (image/*)
 *   - angler_id: uuid
 *   - trip_id?: uuid
 *   - notes?: string
 *   - length_inches?: number (user-entered, overrides agent estimate)
 *
 * Returns: { catch, species, dex_unlock }
 *
 * Pipeline:
 *   1. Upload original photo to catch-photos bucket
 *   2. Claude vision identifies species + writes educational content (one call)
 *   3. Upsert species (dedup by scientific_name — Pocket Mon pattern)
 *   4. If species is new, generate illustration via gpt-image-1 and attach
 *   5. Detect dex_unlock_for_angler (first time THIS angler catches THIS species)
 *   6. Insert catch row
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const photo = form.get('photo');
    const anglerId = form.get('angler_id');
    const tripId = (form.get('trip_id') as string) || null;
    const notes = (form.get('notes') as string) || null;
    const lengthOverride = form.get('length_inches');

    if (!(photo instanceof File)) {
      return NextResponse.json({ error: 'Missing photo' }, { status: 400 });
    }
    if (typeof anglerId !== 'string' || !anglerId) {
      return NextResponse.json({ error: 'Missing angler_id' }, { status: 400 });
    }
    if (photo.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Photo too large (max 10MB)' }, { status: 400 });
    }

    // ---------- 1. Upload original ----------
    const buffer = Buffer.from(await photo.arrayBuffer());
    const ext = (photo.type.split('/')[1] || 'jpg').toLowerCase();
    const photoPath = `${anglerId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error: uploadErr } = await supabaseAdmin.storage
      .from('catch-photos')
      .upload(photoPath, buffer, { contentType: photo.type, upsert: false });

    if (uploadErr) {
      console.error('photo upload failed', uploadErr);
      return NextResponse.json({ error: 'Photo upload failed' }, { status: 500 });
    }

    const {
      data: { publicUrl: photoUrl },
    } = supabaseAdmin.storage.from('catch-photos').getPublicUrl(photoPath);

    // ---------- 2. Claude vision ----------
    const base64 = buffer.toString('base64');
    const mediaType = photo.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

    const visionResp = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 1024,
      system: VISION_SYSTEM,
      tools: [
        {
          name: 'record_identification',
          description: 'Record the species identification and educational content.',
          input_schema: VISION_TOOL_SCHEMA,
        },
      ],
      tool_choice: { type: 'tool', name: 'record_identification' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
            { type: 'text', text: VISION_USER_TEXT },
          ],
        },
      ],
    });

    const toolUse = visionResp.content.find((c) => c.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      console.error('vision returned no tool_use', visionResp);
      return NextResponse.json({ error: 'Identification failed' }, { status: 502 });
    }
    const vision = toolUse.input as VisionResult;

    // ---------- 3. Upsert species by scientific_name ----------
    const { data: existing, error: lookupErr } = await supabaseAdmin
      .from('species')
      .select('*')
      .eq('scientific_name', vision.scientific_name)
      .maybeSingle();
    if (lookupErr) {
      console.error('species lookup failed', lookupErr);
    }

    let species: Species;
    let speciesIsNew = false;

    if (existing) {
      species = existing as Species;
    } else {
      speciesIsNew = true;
      const { data: inserted, error: insertSpeciesErr } = await supabaseAdmin
        .from('species')
        .insert({
          common_name: vision.common_name,
          scientific_name: vision.scientific_name,
          type: vision.type,
          rarity: vision.rarity,
          blurb: vision.blurb,
          habitat: vision.habitat,
          diet: vision.diet,
          fun_fact: vision.fun_fact,
          illustration_prompt: vision.illustration_prompt,
          illustration_status: 'generating',
        })
        .select('*')
        .single();

      if (insertSpeciesErr || !inserted) {
        // Race: another request just inserted this scientific_name. Refetch.
        const { data: raced } = await supabaseAdmin
          .from('species')
          .select('*')
          .eq('scientific_name', vision.scientific_name)
          .maybeSingle();
        if (!raced) {
          console.error('species insert failed', insertSpeciesErr);
          return NextResponse.json({ error: 'Species save failed' }, { status: 500 });
        }
        species = raced as Species;
        speciesIsNew = false;
      } else {
        species = inserted as Species;
      }
    }

    // ---------- 4. Generate illustration if new ----------
    // Synchronous for v0 (matches Pocket Mon). Adds ~10-15s to first-ever catch
    // of any species, but every subsequent catch of that species is free.
    // TODO(v0.2): split into a separate /api/generate-species-card route fired
    // by the client when illustration_status === 'generating', so the user
    // sees their catch saved immediately.
    if (speciesIsNew) {
      try {
        const illustrationUrl = await generateSpeciesCard(
          vision.common_name,
          vision.illustration_prompt,
        );
        const { data: updated } = await supabaseAdmin
          .from('species')
          .update({ illustration_url: illustrationUrl, illustration_status: 'ready' })
          .eq('id', species.id)
          .select('*')
          .single();
        if (updated) species = updated as Species;
      } catch (err) {
        console.error('illustration generation failed', err);
        await supabaseAdmin
          .from('species')
          .update({ illustration_status: 'failed' })
          .eq('id', species.id);
      }
    }

    // ---------- 5. Dex unlock check (per angler) ----------
    const { count: priorCount } = await supabaseAdmin
      .from('catches')
      .select('id', { count: 'exact', head: true })
      .eq('angler_id', anglerId)
      .eq('species_id', species.id);

    const dexUnlock = (priorCount ?? 0) === 0;

    // ---------- 6. Insert catch ----------
    const finalLength =
      typeof lengthOverride === 'string' && lengthOverride.length > 0
        ? Number(lengthOverride)
        : vision.estimated_length_inches;

    const { data: caughtRow, error: insertCatchErr } = await supabaseAdmin
      .from('catches')
      .insert({
        trip_id: tripId,
        angler_id: anglerId,
        species_id: species.id,
        species_name_snapshot: vision.common_name,
        photo_url: photoUrl,
        length_inches: Number.isFinite(finalLength) ? finalLength : null,
        notes,
        agent_confidence: vision.confidence,
        agent_size_hint: vision.size_hint,
        agent_raw: vision,
        dex_unlock_for_angler: dexUnlock,
      })
      .select('*')
      .single();

    if (insertCatchErr) {
      console.error('catch insert failed', insertCatchErr);
      return NextResponse.json({ error: 'Catch save failed' }, { status: 500 });
    }

    return NextResponse.json({
      catch: caughtRow,
      species,
      dex_unlock: dexUnlock,
      species_is_new: speciesIsNew,
    });
  } catch (err) {
    console.error('identify-catch failed', err);
    return NextResponse.json({ error: 'Identification failed' }, { status: 500 });
  }
}

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

async function generateSpeciesCard(commonName: string, prompt: string): Promise<string> {
  // Try the vivid prompt first; on moderation block, fall back to a tame one.
  // background:'transparent' lets the UI composite the fish onto any card
  // color without baked-in mismatch. Requires PNG output.
  let imageResult;
  try {
    imageResult = await openai.images.generate({
      model: 'gpt-image-1',
      prompt,
      n: 1,
      size: '1024x1024',
      quality: 'medium',
      background: 'transparent',
    });
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e.code !== 'moderation_blocked') throw err;
    imageResult = await openai.images.generate({
      model: 'gpt-image-1',
      prompt: SIMPLE_IMAGE_PROMPT(commonName),
      n: 1,
      size: '1024x1024',
      quality: 'medium',
      background: 'transparent',
    });
  }

  const b64 = imageResult.data?.[0]?.b64_json;
  if (!b64) throw new Error('No image returned');
  const imgBuffer = Buffer.from(b64, 'base64');

  const slug = commonName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const filePath = `${slug}-${Date.now()}.png`;

  const { error } = await supabaseAdmin.storage
    .from('species-cards')
    .upload(filePath, imgBuffer, { contentType: 'image/png', upsert: false });
  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabaseAdmin.storage.from('species-cards').getPublicUrl(filePath);

  return publicUrl;
}
