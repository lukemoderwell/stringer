// Shared types for Stringer.
// Keep these aligned with supabase/migrations/001_init.sql.

export type SpeciesType =
  | 'fish'
  | 'turtle'
  | 'frog'
  | 'snake'
  | 'crustacean'
  | 'other';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export type SizeHint = 'small' | 'medium' | 'lunker';

export interface Angler {
  id: string;
  name: string;
  avatar_url: string | null;
  region: string | null;
  created_at: string;
}

export interface Species {
  id: string;
  common_name: string;
  scientific_name: string;
  type: SpeciesType;
  rarity: Rarity;
  blurb: string | null;
  habitat: string | null;
  diet: string | null;
  fun_fact: string | null;
  illustration_url: string | null;
  illustration_prompt: string | null;
  illustration_status: 'pending' | 'generating' | 'ready' | 'failed';
  created_at: string;
}

export interface Catch {
  id: string;
  trip_id: string | null;
  angler_id: string;
  species_id: string | null;
  species_name_snapshot: string | null;
  photo_url: string;
  length_inches: number | null;
  weight_oz: number | null;
  notes: string | null;
  caught_at: string;
  agent_confidence: number | null;
  agent_size_hint: SizeHint | null;
  agent_raw: unknown;
  dex_unlock_for_angler: boolean;
  created_at: string;
}

// What the vision model returns. Keep this aligned with the JSON schema in
// prompts.ts so any drift is a TypeScript error.
export interface VisionResult {
  common_name: string;
  scientific_name: string;
  type: SpeciesType;
  rarity: Rarity;
  confidence: number; // 0..1
  estimated_length_inches: number | null;
  size_hint: SizeHint;
  blurb: string;
  habitat: string;
  diet: string;
  fun_fact: string;
  illustration_prompt: string;
}
