import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import type { Catch, Species, Angler } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface CatchWithRefs extends Catch {
  species: Pick<Species, 'common_name' | 'rarity' | 'illustration_url'> | null;
  angler: Pick<Angler, 'name'> | null;
}

export default async function Home() {
  const { data: catches } = await supabase
    .from('catches')
    .select(
      `*,
       species:species_id ( common_name, rarity, illustration_url ),
       angler:angler_id ( name )`,
    )
    .order('caught_at', { ascending: false })
    .limit(20);

  const recent = (catches ?? []) as CatchWithRefs[];

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-32 pt-10">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold text-ink">Stringer</h1>
          <p className="text-sm text-ink/60">The family fishing Dex</p>
        </div>
        <Link
          href="/dex"
          className="rounded-full border border-ink/15 px-3 py-1 text-xs font-medium text-ink/70 hover:bg-pond/30"
        >
          Dex
        </Link>
      </header>

      {recent.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="space-y-3">
          {recent.map((c) => (
            <CatchRow key={c.id} c={c} />
          ))}
        </ul>
      )}

      <Link
        href="/catch/new"
        className="fixed inset-x-0 bottom-6 mx-auto flex w-[min(28rem,calc(100%-2.5rem))] items-center justify-center gap-2 rounded-full bg-ink py-4 text-base font-semibold text-sand shadow-lg shadow-ink/20 active:scale-[0.99]"
      >
        <span className="text-xl leading-none">+</span> Log a catch
      </Link>
    </main>
  );
}

function EmptyState() {
  return (
    <div className="rounded-3xl border border-dashed border-ink/15 bg-sand/40 p-8 text-center">
      <p className="font-display text-xl text-ink">Empty stringer.</p>
      <p className="mt-1 text-sm text-ink/60">Tap the button to log your first catch.</p>
    </div>
  );
}

function CatchRow({ c }: { c: CatchWithRefs }) {
  const date = new Date(c.caught_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return (
    <li className="overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm">
      <Link href={`/catch/${c.id}`} className="flex items-center gap-3 p-3">
        <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-pond/40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.photo_url} alt="" className="h-full w-full object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-display text-base font-semibold text-ink">
              {c.species?.common_name ?? c.species_name_snapshot ?? 'Unknown'}
            </p>
            {c.dex_unlock_for_angler && (
              <span className="rounded-full bg-sun/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">
                New!
              </span>
            )}
          </div>
          <p className="text-xs text-ink/60">
            {c.angler?.name ?? '—'} · {date}
            {c.length_inches ? ` · ${c.length_inches}"` : ''}
          </p>
        </div>
      </Link>
    </li>
  );
}
