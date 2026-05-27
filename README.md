# Stringer

A family fishing app. Catch, identify, collect, compete.

See concept doc: `Explorations/stringer.md` in the cortex vault.

## What it does

1. Snap a photo of whatever you caught (fish, turtle, frog, weird thing).
2. Claude vision identifies the species + writes educational content for the Dex card.
3. If it's a species the family has never caught, OpenAI gpt-image-1 generates an Animal Crossing-style portrait for the card.
4. Per-angler Dex unlocks, personal bests, recent catches feed.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind v4
- Supabase (Postgres + Storage)
- Anthropic SDK — species ID (`claude-sonnet-4-5` vision + tool-use)
- OpenAI SDK — illustration (`gpt-image-1`)
- Motion + Zustand (reserved for trip recap / state, not yet used)

## Setup

```bash
# 1. Install deps
npm install

# 2. Env
cp .env.local.example .env.local
# Fill in:
#   NEXT_PUBLIC_SUPABASE_URL          (Project Settings → API → URL)
#   NEXT_PUBLIC_SUPABASE_ANON_KEY     (Project Settings → API → anon public key)
#   SUPABASE_SECRET_KEY               (Project Settings → API → "secret" key,
#                                      formerly known as service_role)
#   ANTHROPIC_API_KEY                 (console.anthropic.com)
#   OPENAI_API_KEY                    (platform.openai.com)

# 3. Database
# In Supabase SQL editor: paste contents of supabase/migrations/001_init.sql and run.
# This creates tables, RLS, storage buckets, and seeds anglers "Luke" and "Jack".

# 4. Dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) on your phone (same network) for the real test.

## Project structure

```
src/
  app/
    page.tsx               — home: recent catches + "Log a catch" button
    catch/
      new/page.tsx         — capture flow (file picker → angler → submit)
      [id]/page.tsx        — catch detail + species card
    dex/page.tsx           — species grid (locked/unlocked)
    api/
      identify-catch/route.ts — the pipeline (upload → vision → upsert → image-gen → catch insert)
  lib/
    supabase.ts            — browser + admin clients
    types.ts               — TS types matching the SQL schema
    prompts.ts             — Claude vision system prompt + tool schema
supabase/
  migrations/001_init.sql  — schema, RLS, buckets, seed
```

## Pipeline (the heart)

`POST /api/identify-catch` is one route that does the whole job — modeled after Pocket Mon's `generate-monster`:

1. Upload original photo → `catch-photos` storage bucket
2. Claude vision identifies species + writes blurb / habitat / diet / fun fact + illustration prompt
3. Upsert `species` by `scientific_name` (existing rows reuse illustration → free)
4. If new species → gpt-image-1 generates portrait, uploaded to `species-cards`
5. Insert `catches` row with `dex_unlock_for_angler` flag

## Roadmap

See `Explorations/stringer.md` for v0.2 (trips object, async card generation, real auth) and v1 (family distribution: brothers + dad, push notifications, regional leaderboards).
