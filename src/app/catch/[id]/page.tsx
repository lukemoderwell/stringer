import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import type { Catch, Species, Angler } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface CatchDetail extends Catch {
  species: Species | null;
  angler: Pick<Angler, 'name' | 'region'> | null;
}

export default async function CatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { data } = await supabase
    .from('catches')
    .select(
      `*,
       species:species_id ( * ),
       angler:angler_id ( name, region )`,
    )
    .eq('id', id)
    .maybeSingle();

  if (!data) notFound();
  const c = data as CatchDetail;
  const s = c.species;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-16 pt-6">
      <Link href="/" className="text-sm text-ink/60 hover:underline">
        ← Back
      </Link>

      <h1 className="mt-4 font-display text-3xl font-bold">
        {s?.common_name ?? c.species_name_snapshot ?? 'Unknown'}
      </h1>
      {s?.scientific_name && (
        <p className="italic text-ink/50">{s.scientific_name}</p>
      )}

      <div className="mt-4 overflow-hidden rounded-3xl bg-white shadow-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.photo_url} alt="" className="aspect-square w-full object-cover" />
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
        <Stat label="Caught by" value={c.angler?.name ?? '—'} />
        <Stat
          label="When"
          value={new Date(c.caught_at).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })}
        />
        <Stat
          label="Length"
          value={c.length_inches ? `${c.length_inches}"` : '—'}
        />
        <Stat label="Size" value={c.agent_size_hint ?? '—'} />
      </dl>

      {s && (
        <section className="mt-8 rounded-3xl border border-ink/10 bg-white p-5">
          <div className="flex items-center gap-3">
            {s.illustration_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={s.illustration_url}
                alt={s.common_name}
                className="size-16 rounded-xl object-cover"
              />
            ) : (
              <div className="size-16 rounded-xl bg-pond/40" />
            )}
            <div>
              <p className="font-display text-lg font-semibold">{s.common_name}</p>
              <p className="text-xs uppercase tracking-wide text-ink/50">{s.rarity}</p>
            </div>
          </div>
          {s.blurb && <p className="mt-4 text-sm text-ink/80">{s.blurb}</p>}
          {s.fun_fact && (
            <p className="mt-3 rounded-xl bg-sand/60 px-3 py-2 text-sm">
              <span className="font-semibold">Fun fact: </span>
              {s.fun_fact}
            </p>
          )}
          <dl className="mt-3 space-y-1 text-xs text-ink/70">
            {s.habitat && (
              <div>
                <span className="font-semibold">Habitat: </span>
                {s.habitat}
              </div>
            )}
            {s.diet && (
              <div>
                <span className="font-semibold">Diet: </span>
                {s.diet}
              </div>
            )}
          </dl>
        </section>
      )}

      {c.notes && (
        <section className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
            Notes
          </p>
          <p className="mt-1 text-sm text-ink/80">{c.notes}</p>
        </section>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-3">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink/50">
        {label}
      </dt>
      <dd className="mt-0.5 text-base font-medium">{value}</dd>
    </div>
  );
}
