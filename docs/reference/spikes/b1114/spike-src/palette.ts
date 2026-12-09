/**
 * B1114 spike (throwaway): a small block colour table so the pictures show what the generator
 * would pick. The colours are the spike's own rough averages typed by hand, not measured from a
 * jar and not copied from any table; B1118 builds the real table from the user's textures (D5).
 */

export interface PaletteEntry {
  id: string;
  hex: string;
  /** Has stairs and slabs (roof and wall families of D6). */
  stairs: boolean;
}

export const PALETTE: readonly PaletteEntry[] = [
  { id: 'oak_planks', hex: '#a2834f', stairs: true },
  { id: 'spruce_planks', hex: '#735531', stairs: true },
  { id: 'birch_planks', hex: '#c0af79', stairs: true },
  { id: 'dark_oak_planks', hex: '#432b14', stairs: true },
  { id: 'acacia_planks', hex: '#a85a32', stairs: true },
  { id: 'mangrove_planks', hex: '#763631', stairs: true },
  { id: 'cherry_planks', hex: '#e2b2ac', stairs: true },
  { id: 'warped_planks', hex: '#2b6963', stairs: true },
  { id: 'stone', hex: '#7e7e7e', stairs: true },
  { id: 'cobblestone', hex: '#7a7a7a', stairs: true },
  { id: 'stone_bricks', hex: '#787878', stairs: true },
  { id: 'mossy_stone_bricks', hex: '#737960', stairs: true },
  { id: 'sandstone', hex: '#d8cb9b', stairs: true },
  { id: 'red_sandstone', hex: '#ba6621', stairs: true },
  { id: 'bricks', hex: '#966153', stairs: true },
  { id: 'mud_bricks', hex: '#89684f', stairs: true },
  { id: 'deepslate_bricks', hex: '#464646', stairs: true },
  { id: 'deepslate_tiles', hex: '#363637', stairs: true },
  { id: 'polished_blackstone_bricks', hex: '#302a31', stairs: true },
  { id: 'nether_bricks', hex: '#2c1519', stairs: true },
  { id: 'red_nether_bricks', hex: '#451a1e', stairs: true },
  { id: 'quartz_block', hex: '#ece6df', stairs: true },
  { id: 'purpur_block', hex: '#a97da9', stairs: true },
  { id: 'prismarine', hex: '#639c97', stairs: true },
  { id: 'dark_prismarine', hex: '#335b4c', stairs: true },
  { id: 'end_stone_bricks', hex: '#dadda0', stairs: true },
  { id: 'polished_andesite', hex: '#848685', stairs: true },
  { id: 'polished_diorite', hex: '#c0c0c1', stairs: true },
  { id: 'polished_granite', hex: '#9a6a59', stairs: true },
  { id: 'cut_copper', hex: '#bf6b51', stairs: true },
  { id: 'oxidized_cut_copper', hex: '#52a284', stairs: true },
  { id: 'white_concrete', hex: '#cfd5d6', stairs: false },
  { id: 'red_concrete', hex: '#8e2121', stairs: false },
  { id: 'light_gray_concrete', hex: '#7d7d73', stairs: false },
  { id: 'gray_concrete', hex: '#36393d', stairs: false },
  { id: 'white_terracotta', hex: '#d1b2a1', stairs: false },
  { id: 'red_terracotta', hex: '#8f3d2e', stairs: false },
  { id: 'yellow_terracotta', hex: '#ba8523', stairs: false },
  { id: 'white_wool', hex: '#e9ecec', stairs: false },
  { id: 'glass', hex: '#c8eef6', stairs: false },
  { id: 'light_blue_stained_glass', hex: '#6699d8', stairs: false },
];

const BY_ID = new Map(PALETTE.map((p) => [p.id, p]));

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toLab([r, g, b]: [number, number, number]): [number, number, number] {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

const LAB = new Map(PALETTE.map((p) => [p.id, toLab(hexToRgb(p.hex))]));

/** The nearest block by CIELAB distance; `stairsOnly` limits it to families with stairs. */
export function nearestBlock(hex: string, stairsOnly: boolean): PaletteEntry {
  const lab = toLab(hexToRgb(hex));
  let best: PaletteEntry = PALETTE[0] as PaletteEntry;
  let bestD = Number.POSITIVE_INFINITY;
  for (const p of PALETTE) {
    if (stairsOnly && !p.stairs) continue;
    if (p.id.includes('glass')) continue;
    const l = LAB.get(p.id) as [number, number, number];
    const d = (l[0] - lab[0]) ** 2 + (l[1] - lab[1]) ** 2 + (l[2] - lab[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function blockHex(id: string): string {
  const short = id.replace(/^minecraft:/, '');
  return BY_ID.get(short)?.hex ?? '#ff00ff';
}

export const WOODS = PALETTE.filter((p) => p.id.endsWith('_planks'));

export function rgb(hex: string): [number, number, number] {
  return hexToRgb(hex);
}
