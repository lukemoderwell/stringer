'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import type { Angler } from '@/lib/types';

type Stage = 'idle' | 'uploading' | 'identifying' | 'generating-card' | 'done' | 'error';

interface IdentifyResponse {
  catch: { id: string; length_inches: number | null };
  species: {
    common_name: string;
    rarity: string;
    illustration_url: string | null;
  };
  dex_unlock: boolean;
  species_is_new: boolean;
}

export default function CapturePage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [anglers, setAnglers] = useState<Angler[]>([]);
  const [anglerId, setAnglerId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [stage, setStage] = useState<Stage>('idle');
  const [result, setResult] = useState<IdentifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load anglers (and remember last-used)
  useEffect(() => {
    supabase
      .from('anglers')
      .select('*')
      .order('created_at')
      .then(({ data }) => {
        const list = (data ?? []) as Angler[];
        setAnglers(list);
        const last = typeof window !== 'undefined' ? localStorage.getItem('stringer:last-angler') : null;
        const pick = list.find((a) => a.id === last) ?? list[0];
        if (pick) setAnglerId(pick.id);
      });
  }, []);

  function onFilePick(f: File | null) {
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  }

  async function onSubmit() {
    if (!file || !anglerId) return;
    setError(null);
    setStage('uploading');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      fd.append('angler_id', anglerId);
      if (notes.trim()) fd.append('notes', notes.trim());

      // We can't know in advance whether the species is new, so we just show
      // a sequenced progress UI while the single backend call runs.
      // The "generating-card" stage is the slow one (~10-15s on new species).
      setStage('identifying');
      const advanceTimer = setTimeout(() => setStage('generating-card'), 4500);

      const res = await fetch('/api/identify-catch', { method: 'POST', body: fd });
      clearTimeout(advanceTimer);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Identification failed');
      }
      const data = (await res.json()) as IdentifyResponse;
      localStorage.setItem('stringer:last-angler', anglerId);
      setResult(data);
      setStage('done');
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setStage('error');
    }
  }

  if (stage === 'done' && result) {
    return <ResultView result={result} onDone={() => router.push('/')} />;
  }

  const submitting = stage !== 'idle' && stage !== 'error';

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-32 pt-6">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-sm text-ink/60 hover:underline">
          ← Back
        </Link>
        <h1 className="font-display text-lg font-semibold">New catch</h1>
        <div className="w-10" />
      </div>

      {/* Photo picker */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl border border-dashed border-ink/20 bg-pond/30 text-ink/60 hover:bg-pond/40"
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" />
        ) : (
          <div className="text-center">
            <div className="text-5xl">📷</div>
            <div className="mt-2 text-sm">Tap to take or pick a photo</div>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onFilePick(e.target.files?.[0] ?? null)}
        />
      </button>

      {/* Angler picker */}
      <div className="mt-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/50">
          Who caught it?
        </p>
        <div className="flex flex-wrap gap-2">
          {anglers.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAnglerId(a.id)}
              className={
                'rounded-full border px-4 py-2 text-sm font-medium transition ' +
                (anglerId === a.id
                  ? 'border-ink bg-ink text-sand'
                  : 'border-ink/15 bg-white text-ink hover:bg-pond/30')
              }
            >
              {a.name}
            </button>
          ))}
          {anglers.length === 0 && (
            <p className="text-sm text-ink/50">
              No anglers yet — run the migration to seed Luke + Jack.
            </p>
          )}
        </div>
      </div>

      {/* Notes (optional) */}
      <div className="mt-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/50">
          Notes <span className="font-normal normal-case text-ink/40">(optional)</span>
        </p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Pond, bait, anything memorable"
          className="w-full resize-none rounded-2xl border border-ink/15 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ripple/40"
        />
      </div>

      {error && (
        <p className="mt-4 rounded-xl bg-red-100 px-4 py-3 text-sm text-red-800">{error}</p>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={onSubmit}
        disabled={!file || !anglerId || submitting}
        className="fixed inset-x-0 bottom-6 mx-auto flex w-[min(28rem,calc(100%-2.5rem))] items-center justify-center gap-2 rounded-full bg-ink py-4 text-base font-semibold text-sand shadow-lg shadow-ink/20 transition disabled:opacity-40"
      >
        {submitting ? <StageLabel stage={stage} /> : 'Identify & save'}
      </button>
    </main>
  );
}

function StageLabel({ stage }: { stage: Stage }) {
  const map: Record<Stage, string> = {
    idle: '',
    uploading: 'Uploading photo…',
    identifying: 'Identifying species…',
    'generating-card': 'Painting the Dex card…',
    done: 'Done!',
    error: 'Error',
  };
  return (
    <span className="flex items-center gap-2">
      <span className="inline-block size-2 animate-pulse rounded-full bg-sun" />
      {map[stage]}
    </span>
  );
}

function ResultView({
  result,
  onDone,
}: {
  result: IdentifyResponse;
  onDone: () => void;
}) {
  const { species, dex_unlock, species_is_new } = result;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-5 py-10 text-center">
      {(dex_unlock || species_is_new) && (
        <div className="mb-3 rounded-full bg-sun px-4 py-1 text-xs font-bold uppercase tracking-wider text-ink">
          {species_is_new ? '🎉 New species unlocked!' : '✨ First time you caught one!'}
        </div>
      )}
      <h1 className="font-display text-3xl font-bold">{species.common_name}</h1>
      <p className="mt-1 text-sm capitalize text-ink/60">{species.rarity}</p>
      {species.illustration_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={species.illustration_url}
          alt={species.common_name}
          className="mt-6 aspect-square w-full rounded-3xl object-cover shadow-md"
        />
      ) : (
        <div className="mt-6 flex aspect-square w-full items-center justify-center rounded-3xl bg-pond/40 text-ink/40">
          Card pending…
        </div>
      )}
      <button
        type="button"
        onClick={onDone}
        className="mt-8 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-sand"
      >
        Add to the stringer
      </button>
    </main>
  );
}
