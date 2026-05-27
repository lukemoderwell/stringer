import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import type { Species } from '@/lib/types';

export const dynamic = 'force-dynamic';

const RARITY_BORDER: Record<string, string> = {
  common: 'border-ink/10',
  uncommon: 'border-ripple/60',
  rare: 'border-trout/70',
  legendary: 'border-sun',
};

export default async function DexPage() {
  const { data } = await supabase
    .from('species')
    .select('*')
    .order('rarity', { ascending: true })
    .order('common_name');

  const species = (data ?? []) as Species[];

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-32 pt-6">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-sm text-ink/60 hover:underline">
          ← Back
        </Link>
        <h1 className="font-display text-lg font-semibold">The Dex</h1>
        <div className="w-10" />
      </div>

      {species.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink/15 bg-sand/40 p-8 text-center text-sm text-ink/60">
          No species unlocked yet. Log a catch to fill the first card.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {species.map((s) => (
            <li
              key={s.id}
              className={`overflow-hidden rounded-2xl border-2 bg-white shadow-sm ${RARITY_BORDER[s.rarity] ?? ''}`}
            >
              <div className="aspect-square bg-pond/30">
                {s.illustration_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={s.illustration_url}
                    alt={s.common_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-ink/30">
                    {s.illustration_status === 'generating' ? '…painting' : 'no card yet'}
                  </div>
                )}
              </div>
              <div className="p-3">
                <p className="truncate font-display text-sm font-semibold">{s.common_name}</p>
                <p className="text-[10px] uppercase tracking-wide text-ink/50">{s.rarity}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
