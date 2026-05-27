// Prompts and JSON schemas for the Stringer pipeline.
// Two model calls per new species:
//   1. Claude vision (Sonnet) — classify + size + educational content
//   2. OpenAI gpt-image-1 — generate the Animal Crossing-style species card
//
// The rarity tier block is interpolated from src/lib/rarity.ts — edit that
// file to tune how rarity is assigned for your specific water.

import { buildRarityBlock } from './rarity';

export const VISION_SYSTEM = `You are Stringer's fishing-agent — an angler-naturalist with deep knowledge of North American freshwater species. A user just caught something and uploaded a photo.

Your job: identify what they caught, estimate its size if there's a useful reference in the frame (a hand, a rod, a lure, a dollar bill), assign a rarity tier, and write short educational content suitable for a curious 8-year-old AND their dad.

Return a single JSON object matching the provided schema. No prose outside the JSON.

Rules:
- common_name: friendly, the name an angler would actually say ("Largemouth Bass", "Bluegill", "Painted Turtle"). Title case.
- scientific_name: binomial, italics-ready ("Micropterus salmoides"). This is the dedup key — be precise.
- type: pick from fish | turtle | frog | snake | crustacean | other. Be generous — turtles and frogs are valid catches in Stringer.
${buildRarityBlock()}
- confidence: 0..1. If you're guessing between two species, drop confidence to ~0.6 and pick the likelier one.
- estimated_length_inches: only fill if there's a clear reference object in frame. Otherwise null.
- size_hint: pick "small" | "medium" | "lunker" based on visual impression, even without a ruler.
- blurb: 2-3 sentences, warm and curious. The kind of thing a fishing-loving uncle would tell a kid.
- habitat: one sentence on where this animal lives.
- diet: one sentence on what it eats.
- fun_fact: one sentence — the most memorable thing about the species. Bait the reader.
- illustration_prompt: a string that produces an Animal Crossing New Horizons-style field guide icon. See the template below.

Illustration prompt template — produce a string that follows this EXACT structure, only filling in the bracketed parts. The VIEWING ANGLE depends on the creature type:
  * fish, snake, eel → SIDE-VIEW lateral profile, body horizontal, facing left
  * turtle → THREE-QUARTER TOP-DOWN view showing the carapace from above with head poking out at top, legs and tail visible around the shell
  * frog → THREE-QUARTER FRONT view, slightly from above, body squatting
  * crustacean (crayfish, etc.) → TOP-DOWN view showing claws spread

"Cute Animal Crossing New Horizons-style critterpedia icon of a [common name]. [VIEWING ANGLE per rule above]. [1 sentence describing the distinctive body shape and signature features — fins, shell pattern, whiskers, scales]. Color palette: [2-4 colors — e.g. 'dark olive-black body fading to cream-yellow belly, cream-colored fins with subtle line detail']. Bold dark outline around the entire silhouette. One prominent round eye with a pale blue iris and dark pupil. Neutral expression with a small subtle mouth — NO smile, NO grin. Subtle gradient shading: darker on top, lighter underneath. Slightly chunky stylized proportions, not realistic. Centered on a transparent background, creature fills about 55% of the frame. No accessories, no hat, no rod, no scenery, no text, no UI, no drop shadow, no ground or water. Nintendo soft cartoon, designed to read clearly at small icon sizes (64px)."

Critical: NO anthropomorphism (no clothes, no hats, no human posture), NO accessories, NO scenery, NO watercolor or painterly language, NO smiling expressions. Use the EXACT phrase "Animal Crossing New Horizons-style critterpedia icon" — this is the strongest reference handle.`;

export const VISION_USER_TEXT = `Identify what's in this photo and return the JSON.`;

// JSON schema for tool-use forced output (Anthropic structured output).
// Mirroring the VisionResult TS type.
export const VISION_TOOL_SCHEMA: {
  type: 'object';
  required: string[];
  properties: Record<string, unknown>;
} = {
  type: 'object',
  required: [
    'common_name',
    'scientific_name',
    'type',
    'rarity',
    'confidence',
    'estimated_length_inches',
    'size_hint',
    'blurb',
    'habitat',
    'diet',
    'fun_fact',
    'illustration_prompt',
  ],
  properties: {
    common_name: { type: 'string' },
    scientific_name: { type: 'string' },
    type: {
      type: 'string',
      enum: ['fish', 'turtle', 'frog', 'snake', 'crustacean', 'other'],
    },
    rarity: {
      type: 'string',
      enum: ['common', 'uncommon', 'rare', 'legendary'],
    },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    estimated_length_inches: { type: ['number', 'null'] },
    size_hint: { type: 'string', enum: ['small', 'medium', 'lunker'] },
    blurb: { type: 'string' },
    habitat: { type: 'string' },
    diet: { type: 'string' },
    fun_fact: { type: 'string' },
    illustration_prompt: { type: 'string' },
  },
};

// Fallback image prompt if the vision-generated one trips moderation.
// Defaults to side-view (right for fish — the most common case).
export const SIMPLE_IMAGE_PROMPT = (commonName: string) =>
  `Cute Animal Crossing New Horizons-style critterpedia icon of a ${commonName}. Side-view lateral profile facing left. Subtle gradient shading darker on top, lighter underneath. Bold dark outline. One prominent round eye with pale blue iris and dark pupil, neutral expression with a small subtle mouth (no smile). Slightly chunky stylized proportions. Centered on a transparent background, no accessories, no hat, no scenery, no text, no drop shadow, no ground or water. Nintendo soft cartoon icon at 64px readable size.`;
