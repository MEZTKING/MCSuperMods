export type Face = 'side' | 'top' | 'bottom';
export type Finish = 'rugged' | 'balanced' | 'smooth';

export interface PromptColor {
  name?: string;
  /** Hue in degrees. */
  hue: number;
  /** Saturation 0..1. Under GREY_TINT_SATURATION the colour only darkens or lightens. */
  sat: number;
  /** Lightness offset from the material's own base lightness (-1..1). */
  light?: number;
  /** The #rrggbb this colour was resolved from, when it came from `tint`. */
  tint?: string;
}

/** Two to eight #rrggbb colours, darkest first. */
export type Palette = string[];

/** The options shared by a recipe object and GenerateOptions. */
export interface LookOptions {
  /** An absolute #rrggbb colour the ramp is moved to. */
  tint?: string;
  /** A person's own ramp (U2): replaces the material's ramp. */
  palette?: Palette;
  /** Finish parts (U4), 0..3, each replacing the finish's own value. */
  depth?: number;
  dither?: number;
  clutter?: number;
  /** U21: 0..1, how far a tint moves the material's own ramp (1, the default, is all the way). */
  tintStrength?: number;
  /** U14: a shaped face drawn from the material's ramp (see FACE_VARIANTS). */
  variant?: FaceVariant;
  /** U14: a portal's animation frames, returned as a vertical strip (height = size * frames). */
  frames?: number;
}
export type FaceVariant = 'polished' | 'pillar_side' | 'pillar_top' | 'stripped_side' | 'stripped_top' | 'door_top' | 'door_bottom' | 'trapdoor' | 'block_front' | 'block_front_lit' | 'portal' | 'portal_frame'
  | 'bed_top' | 'bed_side' | 'bed_foot' | 'cake_top' | 'cake_side' | 'cake_inner' | 'cake_bottom' | 'sign_board' | 'sign_post' | 'worktable_front' | 'barrel_front';

export interface MaterialRecipe {
  id: string;
  name: string;
  group: string;
  base: string;
  type: string;
  accent?: string;
  ore?: string;
  stage?: number;
  dirt?: string;
  /** 'deepslate' for the deepslate ores. */
  host?: string;
  /** Whether the faces repeat seamlessly: 'both' axes, or 'horizontal' only (a grass side). */
  tiles: 'both' | 'horizontal' | 'none';
  keywords: string[];
}

export interface ResolvedRecipe {
  prompt: string;
  theme: string | null;
  materialId: string;
  materialName: string;
  modifiers: string[];
  accent: string | null;
  promptColor: PromptColor | null;
  seed: number;
  size: number;
  face: Face;
  finish: Finish;
  grain: number;
  contrast: number;
  hue: number;
  palette: Palette | null;
  depth: number | null;
  dither: number | null;
  clutter: number | null;
  tintStrength: number | null;
  variant: FaceVariant | null;
  frames: number;
  engineVersion: string;
}

export interface GenerateOptions extends LookOptions {
  prompt?: string;
  recipe?: MaterialRecipe | string | (LookOptions & {
    id?: string;
    materialId?: string;
    modifiers?: string[];
    accent?: string;
    promptColor?: PromptColor;
    tint?: string;
    seed?: number;
    size?: number;
    face?: Face;
    finish?: Finish;
    grain?: number;
    contrast?: number;
    hue?: number;
  });
  materialId?: string;
  material?: string;
  seed?: number;
  size?: number;
  face?: Face;
  finish?: Finish;
  grain?: number;
  contrast?: number;
  hue?: number;
  modifiers?: string[] | string;
  accent?: string;
  tint?: string;
}

export interface GeneratedTexture {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  recipe: ResolvedRecipe;
  version: string;
}

export interface ParsedPrompt {
  materialId: string | null;
  theme: string | null;
  accent: string | null;
  modifiers: string[];
  color: { name: string; hex: string; hue: number; sat: number; light: number } | null;
  colorAsAccent: boolean;
  matchedColor: string | null;
}

export interface ColorWord {
  name: string;
  hex: string;
  hue: number;
  sat: number;
  words: string[];
  light?: number;
}

export interface Modifier {
  id: string;
  label: string;
  words: string[];
}

export interface FinishInfo {
  id: Finish;
  label: string;
  note: string;
}

export const ENGINE_VERSION: string;
/** Below this promptColor saturation a tint only darkens or lightens (U5). */
export const GREY_TINT_SATURATION: number;
export const FACE_VARIANTS: FaceVariant[];
/** The promptColor generate({ tint }) resolves for a material. */
export function promptColorFromTint(hex: string, materialId: string): PromptColor | null;
export const MATERIALS: MaterialRecipe[];
export const MATERIAL_GROUPS: string[];
export const MODIFIERS: Modifier[];
export const MODIFIER_WORDS: Modifier[];
export const COLOR_WORDS: ColorWord[];
export const FINISHES: FinishInfo[];
export const FINISH_CONFIG: Record<Finish, { grain: number; depth: number; dither: number; clutter: number }>;

export function getMaterial(id: string): MaterialRecipe;
export function parsePrompt(text: string): ParsedPrompt;
export function listMaterials(): MaterialRecipe[];
export function listModifiers(): Modifier[];
export function textureTitle(materialId: string, modifiers?: string[]): string;
export function modifierLabel(id: string): string;
export interface GeneratedFace {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export interface GeneratedTextureSet {
  width: number;
  height: number;
  version: string;
  recipe: ResolvedRecipe;
  faces: { side: GeneratedFace; top: GeneratedFace; bottom: GeneratedFace };
}

export function generate(options?: GenerateOptions): GeneratedTexture;
export function generateSet(options?: GenerateOptions): GeneratedTextureSet;
export function renderTextureBuffer(params: Record<string, unknown>): {
  buffer: Uint8ClampedArray;
  size: number;
  face: Face;
  material: MaterialRecipe;
  palette: number[][];
  swatches: string[];
  accentSwatches: string[];
  overlayAccentSwatches: string[];
  modifiers: string[];
};

export type ItemTypeId = 'sword' | 'axe' | 'pickaxe' | 'shovel' | 'bow' | 'shield';

export interface ItemType {
  id: ItemTypeId;
  name: string;
  keywords: string[];
  suffix: string;
  fixedTarget: string | null;
}

export interface ItemMaterial {
  id: string;
  name: string;
  prefix: string;
  base: string;
  light: string;
  dark: string;
  handle: string;
  handleDark: string;
  outline: string;
  guard: string;
  guardLight: string;
  accent: string;
}

export interface ItemRecipe {
  type: ItemTypeId;
  typeName: string;
  material: string;
  materialName: string;
  itemId: string;
  seed: number;
  size: number;
  accent: string;
  engineVersion: string;
}

export interface GeneratedItem {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  recipe: ItemRecipe;
  version: string;
}

export function generateItem(options?: {
  type?: ItemTypeId;
  material?: string;
  seed?: number;
  size?: 16 | 32 | 64;
  accent?: string;
}): GeneratedItem;
export function itemTargetId(type: ItemTypeId, material: string): string;
export function listItemTypes(): ItemType[];
export function listItemMaterials(): ItemMaterial[];
export const ITEM_TYPES: ItemType[];
export const ITEM_MATERIALS: ItemMaterial[];
export const ITEM_ENGINE_VERSION: string;

export interface ThemeMotifDefinition { id: string; name: string; }
export interface ThemeDefinition { id: string; name: string; prompt: string; palette: Record<string,string>; motifs: ThemeMotifDefinition[]; }
export interface ThemeMotifRecipe { theme: string; themeName: string; motif: string; motifName: string; seed: number; size: number; engineVersion: string; }
export interface GeneratedThemeMotif { width: number; height: number; rgba: Uint8ClampedArray; recipe: ThemeMotifRecipe; version: string; }
export interface GeneratedThemeSheet { theme: { id: string; name: string; palette: Record<string,string> }; motifs: GeneratedThemeMotif[]; }
export function detectTheme(prompt?: string): string | null;
export function generateThemeMotif(options?: { themeId?: string; motifId?: string; seed?: number; size?: 16 | 32 | 64 }): GeneratedThemeMotif;
export function generateThemeSheet(options?: { themeId?: string; prompt?: string; seed?: number; size?: 16 | 32 | 64 }): GeneratedThemeSheet;
export function listThemes(): ThemeDefinition[];
export const THEMES: ThemeDefinition[];
export const THEME_ENGINE_VERSION: string;

export interface ItemThemeMotif { id: string; name: string; }
export interface ItemTheme { id: string; name: string; palette: Record<string, string>; motifs: ItemThemeMotif[]; }
export interface ItemThemeRecipe {
  theme: string;
  themeName: string;
  motif: string;
  motifName: string;
  size: number;
  seed: number;
  engineVersion: string;
}
export interface GeneratedItemMotif {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  recipe: ItemThemeRecipe;
  version: string;
}
export interface GeneratedItemThemeSheet {
  theme: { id: string; name: string; palette: Record<string, string> };
  motifs: GeneratedItemMotif[];
}
export function generateItemMotif(options?: { themeId?: string; motifId?: string; seed?: number; size?: 16 | 32 | 64 }): GeneratedItemMotif;
export function generateItemThemeSheet(options?: { themeId?: string; seed?: number; size?: 16 | 32 | 64 }): GeneratedItemThemeSheet;
export function listItemThemes(): ItemTheme[];
export const ITEM_THEMES: ItemTheme[];
export const ITEM_THEME_ENGINE_VERSION: string;

/** The 34 item shapes MSM names (U7), drawn by generate({ kind: 'item', shape }). */
export type ItemShapeId =
  | 'sword' | 'pickaxe' | 'axe' | 'shovel' | 'hoe' | 'spear' | 'mace' | 'knife' | 'boomerang'
  | 'gem' | 'ingot' | 'disc' | 'spawn_egg' | 'ball' | 'bottle' | 'flask' | 'totem' | 'smithing_template'
  | 'pattern_sheet' | 'pottery_sherd' | 'fruit' | 'pie' | 'seeds' | 'produce' | 'boat' | 'flag' | 'timer'
  | 'glider' | 'helmet' | 'chestplate' | 'leggings' | 'boots' | 'horse_armor' | 'wolf_armor';
/** U8: animated items and their drawn states. */
export type ItemStateShape = 'bow' | 'crossbow' | 'shield';
export type ItemState = 'standby' | 'pulling_0' | 'pulling_1' | 'pulling_2' | 'arrow' | 'firework';
/** U16: the community game pictures, drawn as items. */
export type GamePictureShape = 'heart' | 'beacon' | 'generator' | 'card';
export type ItemArtKindId = ItemShapeId | ItemStateShape | GamePictureShape | 'nugget' | 'dust' | 'shard' | 'dagger' | 'bread' | 'meat' | 'cookie' | 'potion';
export interface ItemArtKind { id: ItemArtKindId; name: string; family: 'material' | 'weapon' | 'tool' | 'food' | 'bottle' | 'armour' | 'misc' | 'game'; colour: string; second?: string; }
export interface ItemArtMaterial { id: string; name: string; colour: string; }
export interface ItemArtRecipe {
  kind: ItemArtKindId;
  family: ItemArtKind['family'];
  material: string | null;
  colour: string | null;
  secondColor: string;
  palette: Palette | null;
  seed: number;
  size: 16 | 32 | 64;
  engineVersion: string;
  /** The trained model that drew it (its fingerprint and how many pictures it learned from), else null. */
  trained: { hash: string; examples: number } | null;
  /** Set by generate({ kind: 'item' }). */
  shape?: ItemArtKindId;
  /** The drawn state of an animated item, else null. */
  state: ItemState | null;
}
export interface GeneratedItemPicture { width: number; height: number; rgba: Uint8ClampedArray; recipe: ItemArtRecipe; version: string; }
/** A deterministic 16 x 16 item picture (32 and 64 are whole-pixel scales). Colour: palette, else colour, else material, else the kind's own. */
export function generateItemPicture(options?: {
  kind?: ItemArtKindId;
  material?: string;
  colour?: string;
  color?: string;
  palette?: Palette;
  secondColor?: string;
  seed?: number;
  size?: 16 | 32 | 64;
}): GeneratedItemPicture;
export const ITEM_SHAPES: ItemShapeId[];
export const ITEM_STATES: Record<ItemStateShape, ItemState[]>;
export const GAME_PICTURE_SHAPES: GamePictureShape[];
/** The 256 pixels (1 = frame) an animated item's frame covers: identical in every state. */
export function itemFrameMask(shape: string): Uint8Array | null;
/** U7: an item picture through generate(). promptColor's light is an offset from mid lightness. */
export interface ItemGenerateOptions {
  kind: 'item';
  /** A shape, or an animated item's slot id such as 'bow_pulling_1' or 'crossbow_firework'. */
  shape: ItemArtKindId | string;
  state?: ItemState;
  tint?: string;
  colour?: string;
  promptColor?: PromptColor;
  secondColor?: string | PromptColor;
  palette?: Palette;
  material?: string;
  seed?: number;
  size?: 16 | 32 | 64;
  /** false: ignore a trained model and use the hand-written drawing. */
  trained?: boolean;
  /** Draw from this model instead of the trained one (for example one learned in an app). */
  model?: ItemModel;
}
export function generate(options: ItemGenerateOptions): GeneratedItemPicture;
/** The six-step OKLab ramp item pictures shade a colour with. */
export function itemRamp(hex: string, steps?: number): number[][];
export function listItemArtKinds(): ItemArtKind[];
export function listItemArtMaterials(): ItemArtMaterial[];
export const ITEM_ART_KINDS: ItemArtKind[];
export const ITEM_ART_MATERIALS: ItemArtMaterial[];
export const ITEM_ART_ENGINE_VERSION: string;

/** U9: a box on a box-UV sheet: faces unfold from column u, row v (w across, h down, d deep). */
export interface SkinBox { name?: string | null; u: number; v: number; w: number; h: number; d: number; }
export type SkinCoat = 'fur' | 'scales' | 'smooth' | 'stone' | 'slime' | 'metal' | 'cloth' | 'planks';
export type SkinLayoutName = 'humanoid' | 'quadruped' | 'armor_layer_1' | 'armor_layer_2' | 'horse_armor_layer' | 'wolf_armor_layer' | 'villager_robe' | 'boat_layer' | 'chest_boat_layer';
export type SkinFace = 'top' | 'bottom' | 'east' | 'front' | 'west' | 'back';
export interface SkinRecipe {
  layout: string | null;
  boxes: SkinBox[];
  coat: SkinCoat;
  colour: string;
  accent: string | null;
  face: 'mouth' | 'snout' | null;
  eyeColour: string | null;
  seed: number;
  width: number;
  height: number;
  engineVersion: string;
}
export interface GeneratedSkin { width: number; height: number; rgba: Uint8ClampedArray; recipe: SkinRecipe; version: string; }
/** Paint a coat onto box-UV faces (or, with no boxes, evenly over the whole sheet). */
export function generateSkin(options?: {
  boxes?: SkinBox[];
  layout?: SkinLayoutName;
  width?: number;
  height?: number;
  coat?: SkinCoat;
  colour?: string;
  color?: string;
  /** Belly (fur, smooth) or spots (scales, stone); defaults to a darker shade of the colour. */
  accent?: string;
  /** A face on the head box's front: true (a mouth, or a snout on animal layouts), 'mouth' or 'snout'. Off by default. */
  face?: boolean | 'mouth' | 'snout';
  eyeColour?: string;
  eyeColor?: string;
  seed?: number;
}): GeneratedSkin;
/** Where each face of a box sits on the sheet. */
export function skinFaces(box: SkinBox): { face: SkinFace; x: number; y: number; w: number; h: number }[];
/** Named layouts; `coat` is the layout's default coat. Boat sheets have no boxes: an even coat. */
export const SKIN_LAYOUTS: Record<SkinLayoutName, { width: number; height: number; coat?: SkinCoat; boxes: SkinBox[] }>;
export const SKIN_COATS: SkinCoat[];
export const SKIN_ENGINE_VERSION: string;

/** U13: cut-out plant and fixture sprites. */
export type PlantShape = 'sapling' | 'crop' | 'strand' | 'stalk' | 'lichen' | 'dripleaf' | 'pot' | 'berry_bush' | 'torch' | 'lantern' | 'chain' | 'candle';
export interface PlantKind { id: PlantShape; colour: string; second?: string; stages?: number; }
export interface PlantRecipe { kind: 'plant'; shape: PlantShape; stage: number | null; colour: string | null; secondColor: string; palette: Palette | null; seed: number; size: 16 | 32 | 64; engineVersion: string; }
export interface GeneratedPlant { width: number; height: number; rgba: Uint8ClampedArray; recipe: PlantRecipe; version: string; }
export interface PlantGenerateOptions {
  kind: 'plant';
  /** A plant, or a slot id with its stage such as 'crop_stage2' or 'berry_bush_age_3'. */
  shape: PlantShape | string;
  stage?: 0 | 1 | 2 | 3;
  tint?: string;
  colour?: string;
  promptColor?: PromptColor;
  secondColor?: string | PromptColor;
  palette?: Palette;
  seed?: number;
  size?: 16 | 32 | 64;
}
export function generate(options: PlantGenerateOptions): GeneratedPlant;
export function generatePlantSprite(options?: Omit<PlantGenerateOptions, 'kind' | 'promptColor' | 'tint'> & { kind?: string }): GeneratedPlant;
export const PLANT_KINDS: PlantKind[];

/** U11: masks in fixed greys, pot pictures and glider wings. */
export type MaskTarget = 'banner_pattern' | 'shield_pattern' | 'trim_layer_1' | 'trim_layer_2' | 'pot_pattern' | 'glider_wings';
export type BannerShape = 'diamond' | 'ring' | 'chevrons' | 'star' | 'cross' | 'saltire' | 'border' | 'stripes' | 'circle' | 'half' | 'checks' | 'wave';
export type TrimStyle = 'bands' | 'edges' | 'studs';
export type PotPicture = 'sun' | 'fish' | 'leaf';
export interface MaskRecipe { target: MaskTarget; shape: BannerShape | TrimStyle | PotPicture | null; greys: string[] | null; seed: number; engineVersion: string; }
export interface GeneratedMask { width: number; height: number; rgba: Uint8ClampedArray; recipe: MaskRecipe; version: string; }
export function generateMask(options: {
  target: MaskTarget;
  shape?: BannerShape | TrimStyle | PotPicture;
  /** banner/shield: the one grey (default PATTERN_MASK_GREY). */
  grey?: string;
  /** trims: the key's greys, dark to light, at least three (default TRIM_KEY_GREYS). */
  greys?: string[];
  /** pot: the clay colour; wings: the wing colour. */
  colour?: string;
  color?: string;
  accent?: string;
  seed?: number;
}): GeneratedMask;
export const MASK_TARGETS: Record<MaskTarget, { width: number; height: number; kind: 'pattern' | 'trim' | 'pot' | 'wings' }>;
export const BANNER_SHAPES: BannerShape[];
export const TRIM_STYLES: TrimStyle[];
export const POT_PICTURES: PotPicture[];
export const PATTERN_MASK_GREY: string;
export const TRIM_KEY_GREYS: string[];
export const MASK_ENGINE_VERSION: string;

/** U15: effect icons and particles. */
export type IconShape = 'drop' | 'heart' | 'star' | 'flame' | 'swirl';
export type ParticleShape = 'spark' | 'orb' | 'puff' | 'leaf';
export interface GeneratedIcon { width: 18; height: 18; rgba: Uint8ClampedArray; recipe: { kind: 'icon'; shape: IconShape; colour: string; engineVersion: string }; version: string; }
export interface GeneratedParticle { width: 8; height: number; frames: number; rgba: Uint8ClampedArray; recipe: { kind: 'particle'; shape: ParticleShape; colour: string; frames: number; seed: number; engineVersion: string }; version: string; }
export function generateIcon(options?: { shape?: IconShape; colour?: string; color?: string }): GeneratedIcon;
/** `frames` (default 4) frames of 8 x 8 stacked as a vertical strip. */
export function generateParticle(options?: { shape?: ParticleShape; colour?: string; color?: string; frames?: number; seed?: number }): GeneratedParticle;
export function generate(options: { kind: 'icon'; shape?: IconShape; tint?: string; colour?: string }): GeneratedIcon;
export function generate(options: { kind: 'particle'; shape?: ParticleShape; tint?: string; colour?: string; frames?: number; seed?: number }): GeneratedParticle;
export const ICON_SHAPES: IconShape[];
export const PARTICLE_SHAPES: ParticleShape[];
export const ICON_ENGINE_VERSION: string;

/** U16: framed scenes. */
export type PaintingScene = 'landscape' | 'sea' | 'night' | 'mountains' | 'meadow' | 'abstract';
export interface GeneratedPainting { width: number; height: number; rgba: Uint8ClampedArray; recipe: { kind: 'painting'; scene: PaintingScene; width: number; height: number; palette: Palette | null; seed: number; engineVersion: string }; version: string; }
/** width and height are rounded to multiples of 16, from 16 to 64. */
export function generatePainting(options?: { width?: number; height?: number; scene?: PaintingScene; palette?: Palette; seed?: number }): GeneratedPainting;
export function generate(options: { kind: 'painting'; width?: number; height?: number; scene?: PaintingScene; palette?: Palette; seed?: number }): GeneratedPainting;
export const PAINTING_SCENES: PaintingScene[];
export const PAINTING_ENGINE_VERSION: string;

/** Learning: models of a picture family from example pictures (statistics, no network). */
export interface ItemModel {
  format: number;
  family: 'item';
  shape: string;
  examples: number;
  /** Each example's centred silhouette as 16 row bitmasks. */
  exemplars: number[][];
  /** How often each of the 256 pixels is part of the item (0..1). */
  silhouette: number[];
  /** Per pixel: 0 the recoloured main part, 1 a second part with its own colours, -1 empty. */
  parts: number[];
  outline: { on: boolean; ratio: number };
  shading: { shades: number; steps: number[]; hueTurn: number; light: [number, number]; noise: number; highlight: number[] };
  colour: string;
  second: string[] | null;
}
export const LEARN_FORMAT: number;
export function learnItemModel(images: { width: number; height: number; rgba: ArrayLike<number> }[], options?: { shape?: string }): ItemModel;
export function drawFromModel(model: ItemModel, options?: { colour?: string; seed?: number }): Uint8ClampedArray;
export function modelHash(model: ItemModel): string;
export function scoreModel(model: ItemModel, images: { width: number; height: number; rgba: ArrayLike<number> }[]): { overlap: number; paletteDistance: number; border: boolean; closed: boolean | null };
/** Models written by `npm run train`; empty until pictures are added. */
export const TRAINED_ITEMS: Record<string, ItemModel>;
