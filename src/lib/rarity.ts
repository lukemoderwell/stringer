// ============================================================
// Stringer rarity tiers — EDIT THIS FILE FREELY
// ============================================================
// This is the source of truth for how the vision model assigns rarity
// to a catch. The contents are interpolated into the Claude system prompt
// on every identify-catch call, so changes here take effect immediately
// (no redeploy, no DB migration).
//
// Tune to YOUR water. What's "rare" depends on where you fish.
//
// Two ways to express a tier:
//   - examples: specific species names (the model matches these directly)
//   - rules:    qualitative criteria the model applies when no example matches
//               (e.g. "any fish over 18 inches", "any snake")
//
// If the model doesn't see the species in any tier, it falls back to
// judging by similarity to your listed examples.
// ============================================================

import type { Rarity } from './types';

export interface RarityTier {
  examples: string[];
  rules?: string[];
}

// Tell the model where these tiers apply. Be specific — "Cincinnati-area ponds"
// produces different judgments than "Great Lakes deep water."
export const REGION_DESCRIPTION =
  'small ponds and creeks in the Cincinnati, Ohio area (Midwest USA)';

export const RARITY_TIERS: Record<Rarity, RarityTier> = {
  // ----------------------------------------------------------
  // common — "we catch these every trip"
  // ----------------------------------------------------------
  common: {
    examples: [
      'Bluegill',
      'Pumpkinseed Sunfish',
      'Green Sunfish',
      'Yellow Bullhead',
      'Redear Sunfish',
    ],
    rules: ['Any sunfish or small panfish under 6 inches'],
  },

  // ----------------------------------------------------------
  // uncommon — "good day if we get one"
  // ----------------------------------------------------------
  uncommon: {
    examples: [
      'Largemouth Bass',
      'Smallmouth Bass',
      'Channel Catfish',
      'Black Crappie',
      'White Crappie',
      'Painted Turtle',
      'Common Bullfrog',
      'Green Frog',
    ],
  },

  // ----------------------------------------------------------
  // rare — "story-worthy"
  // ----------------------------------------------------------
  rare: {
    examples: [
      'Walleye',
      'Northern Pike',
      'Snapping Turtle',
      'Red-eared Slider',
      'Longnose Gar',
      'Flathead Catfish',
      'Hybrid Striped Bass',
    ],
    rules: ['Any largemouth or smallmouth bass over 15 inches'],
  },

  // ----------------------------------------------------------
  // legendary — "frame it"
  // ----------------------------------------------------------
  legendary: {
    examples: ['Muskellunge', 'Blue Catfish', 'Bowfin', 'American Eel'],
    rules: [
      'Any albino or unusual color-morph variant',
      'Any fish over 20 inches',
      'Any snake',
    ],
  },
};

// ============================================================
// Formatter — used by prompts.ts. You shouldn't need to edit below.
// ============================================================

export function buildRarityBlock(): string {
  const lines: string[] = [
    `- rarity: Tier the catch for ${REGION_DESCRIPTION}, NOT globally. Use these tiers:`,
  ];
  for (const tier of ['common', 'uncommon', 'rare', 'legendary'] as const) {
    const t = RARITY_TIERS[tier];
    const parts: string[] = [...t.examples];
    if (t.rules) parts.push(...t.rules);
    lines.push(`  * ${tier}: ${parts.join('; ')}`);
  }
  lines.push(
    `  If the species isn't named in any tier, judge by similarity to the closest listed example. Do not inflate rarity — common things should stay common.`,
  );
  return lines.join('\n');
}
