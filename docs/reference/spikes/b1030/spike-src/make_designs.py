"""B1030 spike: the throwaway Nether, End and play designs, written by hand from the data format.

Usage: python3 make_designs.py <out dir> <mc-26.3|mc-26.4> [climate tables json]

Writes `<out dir>/data/b1030/...` (a data pack of MSM's own files; vanilla content named by id only) and
`<out dir>/designs.json` (what the GameTest and the play runs read). Nothing here is shipped.

- Nether designs (`n_*`, S15 to S17, S22): each a world preset whose `minecraft:the_nether` stem is the variant (the
  overworld and the End vanilla's by id). `n_vanilla` is vanilla's Nether by id; `n_vset_*` vanilla's `nether` noise
  settings by id with a biome source of its own (S13 option 2, S16 b); `n_msm_*` the MCSuperMods Nether recipe below
  (S15, S16 a).
- End designs (`e_*`, S18 to S20): `e_vanilla` vanilla's End by id; `e_outer_mix` vanilla's `end` settings by id with a
  multi-noise source over the router's erosion (no `the_end` biome); `e_own_*` own End noise settings that name
  `minecraft:end/islands` and `minecraft:end/sloped_cheese` by id inside an own final density, with a distance mask in
  the router's `continents` so that a multi-noise source can keep `the_end` at the middle (S20), and island terms of
  their own outside the middle (S19).
- Play presets (`play_*`, S13, S14, S18, S21): whole World Types a dedicated server is created with (`level-type`).

Noise ids are named by their parameters (`b1030:shared/noise/<role>_o<octave>_<amplitudes>`), so two designs that
share a noise share its random field (B920 S1 method), and every control is compared on the same world.
"""
import json
import math
import os
import sys

NS = 'b1030'
OUT = sys.argv[1]
TARGET = sys.argv[2]
TABLES = json.load(open(sys.argv[3])) if len(sys.argv) > 3 and os.path.exists(sys.argv[3]) else None
DEFAULT_BLOCK = TARGET == 'mc-26.3'  # 26.4 has no `default_block` (B920 S10)

NETHER_BIOMES = ['minecraft:nether_wastes', 'minecraft:soul_sand_valley', 'minecraft:crimson_forest',
                 'minecraft:warped_forest', 'minecraft:basalt_deltas']

files = {}
designs = []


def put(path, data):
    files[f'data/{NS}/{path}.json'] = data


def r4(v):
    return round(v * 10000) / 10000


# --- density functions and rules (the data format) ------------------------------------------------------------

def add(a, b):
    return {'type': 'minecraft:add', 'left': a, 'right': b}


def mul(a, b):
    return {'type': 'minecraft:mul', 'left': a, 'right': b}


def dmax(a, b):
    return {'type': 'minecraft:max', 'left': a, 'right': b}


def dmin(a, b):
    return {'type': 'minecraft:min', 'left': a, 'right': b}


def clamp(i, lo, hi):
    return {'type': 'minecraft:clamp', 'input': i, 'min': lo, 'max': hi}


def noise_at(nid, xz, y):
    return {'type': 'minecraft:noise', 'noise': nid, 'xz_scale': xz, 'y_scale': y}


def grad(y0, v0, y1, v1):
    return {'type': 'minecraft:gradient', 'axis': 'y', 'from_coordinate': y0, 'from_value': r4(v0),
            'to_coordinate': y1, 'to_value': r4(v1)}


def shared_noise(role, octave, amps):
    name = f"{role}_o{octave}_{'_'.join(str(a).replace('.', 'p') for a in amps)}".replace('-', 'm')
    put(f'worldgen/noise/shared/noise/{name}', {'base_octave': octave, 'octave_count': len(amps),
                                                 'amplitude_modifiers': list(amps)})
    return f'{NS}:shared/noise/{name}'


def block(b):
    return {'type': 'minecraft:block', 'result_state': b}


def when(c, t):
    return {'type': 'minecraft:condition', 'if_true': c, 'then_run': t}


# --- MSM's climate table (the constant of packages/plugins/worldgen/src/design/biomes.ts, B920 S3) ---------------

MSM_CDF = [(-1, 0), (-0.95, 0.0001), (-0.9, 0.0001), (-0.85, 0.0003), (-0.8, 0.0007), (-0.75, 0.002),
           (-0.7, 0.0048), (-0.65, 0.0082), (-0.6, 0.0135), (-0.55, 0.0214), (-0.5, 0.0337), (-0.45, 0.0518),
           (-0.4, 0.0758), (-0.35, 0.1056), (-0.3, 0.1418), (-0.25, 0.1882), (-0.2, 0.2415), (-0.15, 0.3002),
           (-0.1, 0.363), (-0.05, 0.4293), (0, 0.4968), (0.05, 0.567), (0.1, 0.6349), (0.15, 0.7018),
           (0.2, 0.7603), (0.25, 0.8088), (0.3, 0.8563), (0.35, 0.8948), (0.4, 0.9242), (0.45, 0.9473),
           (0.5, 0.964), (0.55, 0.9778), (0.6, 0.9871), (0.65, 0.9931), (0.7, 0.9961), (0.75, 0.998),
           (0.8, 0.9989), (0.85, 0.9994), (0.9, 0.9997), (0.95, 1), (1, 1)]


def quantile(cdf, p):
    for (a, pa), (b, pb) in zip(cdf, cdf[1:]):
        if pa <= p <= pb:
            return a if pb == pa else a + (b - a) * (p - pa) / (pb - pa)
    return cdf[0][0] if p < cdf[0][1] else cdf[-1][0]


def boundary(cdf, p):
    if p <= 1e-9:
        return -2
    if p >= 1 - 1e-9:
        return 2
    return r4(quantile(cdf, p))


def entry(biome, t=(-2, 2), h=(-2, 2), c=(-2, 2), e=(-2, 2), w=(-2, 2)):
    return {'biome': biome, 'parameters': {'temperature': list(t), 'humidity': list(h), 'continentalness': list(c),
                                           'erosion': list(e), 'weirdness': list(w), 'depth': 0, 'offset': 0}}


def allocate(items, cdf_t, cdf_h):
    """B923's allocator (biomes.ts `allocate`), with a table per axis: rows by temperature, cells by humidity."""
    total = sum(s for _, s in items)
    shares = [(b, s / total) for b, s in items if s > 0]
    n = len(shares)
    rows = max(1, round(math.sqrt(n)))
    groups, cur, acc = [], [], 0.0
    for i, item in enumerate(shares):
        cur.append(item)
        acc += item[1]
        left = n - i - 1
        full = acc >= (len(groups) + 1) / rows - 1e-9
        if (full and len(groups) < rows - 1 and left > 0) or left == 0:
            groups.append(cur)
            cur = []
    out, t_low = [], 0.0
    for g in groups:
        gs = sum(s for _, s in g)
        t_high = t_low + gs
        h_low = 0.0
        for b, s in g:
            h_high = h_low + s / gs
            out.append(entry(b, t=(boundary(cdf_t, t_low), boundary(cdf_t, t_high)),
                             h=(boundary(cdf_h, h_low), boundary(cdf_h, h_high))))
            h_low = h_high
        t_low = t_high
    return out


def table(name):
    """A measured quantile table (S16) as a CDF list, or None before phase 2."""
    if TABLES is None or name not in TABLES:
        return None
    return [tuple(p) for p in TABLES[name]['cdf']]


MIXES = {
    1: [('minecraft:crimson_forest', 100)],
    3: [('minecraft:nether_wastes', 50), ('minecraft:crimson_forest', 30), ('minecraft:soul_sand_valley', 20)],
    5: [('minecraft:nether_wastes', 40), ('minecraft:crimson_forest', 25), ('minecraft:warped_forest', 15),
        ('minecraft:soul_sand_valley', 10), ('minecraft:basalt_deltas', 10)],
}


# --- stems ---------------------------------------------------------------------------------------------------------

VANILLA_OVERWORLD = {'type': 'minecraft:overworld', 'generator': {
    'type': 'minecraft:noise', 'settings': 'minecraft:overworld',
    'biome_source': {'type': 'minecraft:multi_noise', 'preset': 'minecraft:overworld'}}}
VANILLA_NETHER = {'type': 'minecraft:the_nether', 'generator': {
    'type': 'minecraft:noise', 'settings': 'minecraft:nether',
    'biome_source': {'type': 'minecraft:multi_noise', 'preset': 'minecraft:nether'}}}
VANILLA_END = {'type': 'minecraft:the_end', 'generator': {
    'type': 'minecraft:noise', 'settings': 'minecraft:end', 'biome_source': {'type': 'minecraft:the_end'}}}


def preset(pid, overworld=VANILLA_OVERWORLD, nether=VANILLA_NETHER, end=VANILLA_END):
    dims = {'minecraft:overworld': overworld}
    if nether is not None:
        dims['minecraft:the_nether'] = nether
    if end is not None:
        dims['minecraft:the_end'] = end
    put(f'worldgen/world_preset/{pid}', {'dimensions': dims})


# --- the MCSuperMods Nether (S15) ------------------------------------------------------------------------------------

NETHER_BASE = {'open': 0.0, 'lava': 32, 'roof': 128, 'rock': 'minecraft:netherrack', 'size': -9}


def msm_nether(did, **over):
    """MSM's own Nether: caverns of a 3D noise under a threshold (How open), solid near the floor and under the
    roof (The roof is the noise settings' height, so the bedrock roof rule's `below_top` follows it), the lava sea at
    the sea level with no aquifers (The lava sea), the rock as the rule's last block (The rock), and climate noises of
    MSM's shape (two octaves, 1 and 0.5) at the base octave How big are the biomes. Every Minecraft id it names is a
    block or a biome."""
    p = dict(NETHER_BASE, **over)
    roof = p['roof']
    caverns = shared_noise('nether_caverns', -6, [1, 0.5, 0.25])
    temp = shared_noise('nether_temperature', p['size'], [1, 0.5])
    hum = shared_noise('nether_humidity', p['size'], [1, 0.5])
    solid = add(r4(-p['open']), noise_at(caverns, 1, 0.5))
    floor = grad(0, 1.5, 20, -1.5)
    top = grad(roof - 24, -1.5, roof, 1.5)
    final = dmax(dmax(floor, top), solid)
    put(f'worldgen/density_function/{did}/nether/final_density', final)
    rule = {'type': 'minecraft:sequence', 'sequence': [
        when({'type': 'minecraft:vertical_gradient', 'random_name': f'{NS}:nether_floor',
              'true_at_and_below': {'above_bottom': 0}, 'false_at_and_above': {'above_bottom': 5}},
             block('minecraft:bedrock')),
        when({'type': 'minecraft:not', 'invert': {
            'type': 'minecraft:vertical_gradient', 'random_name': f'{NS}:nether_roof',
            'true_at_and_below': {'below_top': 5}, 'false_at_and_above': {'below_top': 0}}},
            block('minecraft:bedrock')),
        block(p['rock'])]}
    settings = {
        'sea_level': p['lava'], 'default_fluid': 'minecraft:lava', 'disable_mob_generation': False,
        'legacy_random_source': False, 'noise': {'min_y': 0, 'height': roof}, 'spawn_target': [],
        'material_rule': rule,
        'noise_router': {'chunk_surface_level': 0, 'continents': 0, 'depth': 0, 'erosion': 0, 'ridges': 0,
                         'final_density': f'{NS}:{did}/nether/final_density',
                         'temperature': noise_at(temp, 1, 0), 'vegetation': noise_at(hum, 1, 0)}}
    if DEFAULT_BLOCK:
        settings['default_block'] = p['rock']
    put(f'worldgen/noise_settings/{did}/nether/terrain', settings)
    mix = p.get('mix', [(b, 1) for b in NETHER_BIOMES])
    points = allocate(mix, MSM_CDF, MSM_CDF)
    return {'type': p.get('type', 'minecraft:the_nether'), 'generator': {
        'type': 'minecraft:noise', 'settings': f'{NS}:{did}/nether/terrain',
        'biome_source': {'type': 'minecraft:multi_noise', 'biomes': points}}}


def nether_design(did, stem, about, control=None, end=None, value=None):
    preset(did, nether=stem)
    designs.append({'id': f'{NS}:{did}', 'dim': 'nether', 'about': about, 'control': control, 'end': end,
                    'value': value})


nether_design('n_vanilla', VANILLA_NETHER, "Minecraft's Nether by id (reference)")
nether_design('n_msm', msm_nether('n_msm'), 'MCSuperMods Nether at its base values', 'base', None, NETHER_BASE)
for control, key, low, high in [('open', 'open', -0.25, 0.25), ('lava', 'lava', 16, 48),
                                ('roof', 'roof', 96, 192), ('size', 'size', -7, -11)]:
    for end, value in (('low', low), ('high', high)):
        did = f'n_msm_{control}_{end}'
        nether_design(did, msm_nether(did, **{key: value}), f'MCSuperMods Nether, {control} {value}', control, end,
                      value)
nether_design('n_msm_rock_high', msm_nether('n_msm_rock_high', rock='minecraft:blackstone'),
              'MCSuperMods Nether, rock blackstone', 'rock', 'high', 'minecraft:blackstone')
# S16 a: MSM's own climate, one, three and five biomes.
for k, mix in MIXES.items():
    did = f'n_msm_mix{k}'
    nether_design(did, msm_nether(did, mix=mix), f'MCSuperMods Nether, {k}-biome mix', 'mix', str(k),
                  [list(m) for m in mix])
# S16 b: vanilla's settings by id with points over vanilla's Nether climate, from the measured tables (phase 2).
t_cdf, h_cdf = table('vanilla_nether_temperature'), table('vanilla_nether_vegetation')
if t_cdf is not None and h_cdf is not None:
    for k, mix in MIXES.items():
        did = f'n_vset_mix{k}'
        stem = {'type': 'minecraft:the_nether', 'generator': {
            'type': 'minecraft:noise', 'settings': 'minecraft:nether',
            'biome_source': {'type': 'minecraft:multi_noise', 'biomes': allocate(mix, t_cdf, h_cdf)}}}
        nether_design(did, stem, f"Minecraft's Nether land, own {k}-biome mix", 'vmix', str(k),
                      [list(m) for m in mix])
    # And the same mixes over the MSM table instead (what a wrong table does), for comparison.
    did = 'n_vset_mix5_msmtable'
    stem = {'type': 'minecraft:the_nether', 'generator': {
        'type': 'minecraft:noise', 'settings': 'minecraft:nether',
        'biome_source': {'type': 'minecraft:multi_noise', 'biomes': allocate(MIXES[5], MSM_CDF, MSM_CDF)}}}
    nether_design(did, stem, "Minecraft's Nether land, 5-biome mix laid over MSM's table", 'vmix_msm', '5',
                  [list(m) for m in MIXES[5]])
# Vanilla settings, one biome everywhere (a fixed source).
nether_design('n_vset_fixed', {'type': 'minecraft:the_nether', 'generator': {
    'type': 'minecraft:noise', 'settings': 'minecraft:nether',
    'biome_source': {'type': 'minecraft:fixed', 'biome': 'minecraft:warped_forest'}}},
    "Minecraft's Nether land, warped forest everywhere", 'fixed', None, 'minecraft:warped_forest')

# S14: a Nether dimension type of the design's own: taller (logical height 192, height 320), the rules stated as
# values; and an MCSuperMods Nether whose roof uses the room.
NETHER_TYPE = {
    'ambient_light': 0.1,
    'attributes': {
        'minecraft:gameplay/bed_rule': {'can_set_spawn': 'never', 'can_sleep': 'never', 'destroy_on_use': True},
        'minecraft:gameplay/can_start_raid': False, 'minecraft:gameplay/fast_lava': True,
        'minecraft:gameplay/piglins_zombify': False, 'minecraft:gameplay/respawn_anchor_works': True,
        'minecraft:gameplay/sky_light_level': 4.0, 'minecraft:gameplay/snow_golem_melts': True,
        'minecraft:gameplay/straw_bed_rule': {'can_set_spawn': 'never', 'can_sleep': 'never',
                                              'destroy_on_use': True},
        'minecraft:gameplay/water_evaporates': True},
    'cardinal_light': 'nether', 'coordinate_scale': 8.0, 'has_ceiling': True, 'has_ender_dragon_fight': False,
    'has_fixed_time': True, 'has_skylight': False, 'height': 320, 'infiniburn': '#minecraft:infiniburn_nether',
    'logical_height': 192, 'min_y': 0, 'monster_spawn_block_light_limit': 15, 'monster_spawn_light_level': 7,
    'skybox': 'none', 'timelines': '#minecraft:in_nether'}
put('dimension_type/nether_tall', NETHER_TYPE)
TALL = msm_nether('n_msm_tall', roof=256, type=f'{NS}:nether_tall')
nether_design('n_msm_tall', TALL, 'MCSuperMods Nether, roof 256, own dimension type (height 320, logical 192)',
              'own_type', None, 256)


# --- the End (S18 to S20) ------------------------------------------------------------------------------------------

def cell_cache(inner):
    if TARGET == 'mc-26.3':
        return {'type': 'minecraft:interpolated', 'cell_size_xz': 8, 'cell_size_y': 4, 'input': inner}
    return {'type': 'minecraft:upscale', 'input': inner, 'x': {'cell_size': 8, 'mode': 'interpolate_linear'},
            'y': {'cell_size': 4, 'mode': 'interpolate_linear'}, 'z': {'cell_size': 8, 'mode': 'interpolate_linear'}}


def end_final(sloped):
    """An End final density of the design's own: the End's shape around `sloped` (vanilla's
    `minecraft:end/sloped_cheese` by id, or it plus a term). The numbers (the bottom and top fades, the 0.64, the
    target's cell cache of 8 x 4 x 8) are the End's as observed in the game's data; vanilla's own final density is
    inline in its noise settings, so no file can be named for it."""
    shaped = {'type': 'minecraft:lerp', 'alpha': grad(4, 0, 32, 1), 'first': -0.234375,
              'second': {'type': 'minecraft:lerp', 'alpha': grad(56, 1, 312, 0), 'first': -23.4375,
                         'second': sloped}}
    return add({'type': 'minecraft:squeeze', 'input': cell_cache(
        mul({'type': 'minecraft:blend_density', 'input': shaped}, 0.64))}, {'type': 'minecraft:beardifier'})


DIST = {'type': 'minecraft:slice', 'axis': 'y', 'coordinate': 0,
        'input': {'type': 'minecraft:distance_to_point', 'metric': 'euclidean', 'point': [0, 0, 0]}}
# The middle: inside 1,024 blocks, where vanilla's End biome source keeps `the_end` (64 chunks, a number of the game).
MIDDLE = clamp(mul(add(DIST, -1024), 1 / 1024), -1, 1)
# The outer islands' mask: 0 inside 1,100 blocks, 1 beyond 1,500: the middle island is never touched.
OUTER = clamp(mul(add(DIST, -1100), 1 / 400), 0, 1)
OUTER_BIOMES = [('minecraft:end_highlands', (0.25, 2)), ('minecraft:end_midlands', (-0.0625, 0.25)),
                ('minecraft:end_barrens', (-0.21875, -0.0625)), ('minecraft:small_end_islands', (-2, -0.21875))]


def end_settings(did, term=None):
    sloped = 'minecraft:end/sloped_cheese' if term is None else add('minecraft:end/sloped_cheese', term)
    s = {'sea_level': 0, 'default_fluid': 'minecraft:air', 'disable_mob_generation': True,
         'legacy_random_source': True, 'noise': {'min_y': 0, 'height': 128}, 'spawn_target': [],
         'material_rule': 'minecraft:end',
         'noise_router': {'chunk_surface_level': 0, 'continents': MIDDLE, 'depth': 0,
                          'erosion': 'minecraft:end/islands', 'ridges': 0, 'temperature': 0, 'vegetation': 0,
                          'final_density': end_final(sloped)}}
    if DEFAULT_BLOCK:
        s['default_block'] = 'minecraft:end_stone'
    put(f'worldgen/noise_settings/{did}/end/terrain', s)
    return f'{NS}:{did}/end/terrain'


def end_design(did, stem, about, control=None, value=None):
    preset(did, end=stem)
    designs.append({'id': f'{NS}:{did}', 'dim': 'end', 'about': about, 'control': control, 'value': value})


end_design('e_vanilla', VANILLA_END, "Minecraft's End by id (reference)")
OUTER_MIX = [entry(b, e=e) for b, e in OUTER_BIOMES]
end_design('e_outer_mix', {'type': 'minecraft:the_end', 'generator': {
    'type': 'minecraft:noise', 'settings': 'minecraft:end',
    'biome_source': {'type': 'minecraft:multi_noise', 'biomes': OUTER_MIX}}},
    "Minecraft's End land, the four outer biomes by the router's erosion (no the_end)", 'outer_mix')
MIDDLE_MIX = [entry('minecraft:the_end', c=(-2, 0))] + [entry(b, c=(0, 2), e=e) for b, e in OUTER_BIOMES]


def own_end(did, term=None, mix=None):
    return {'type': 'minecraft:the_end', 'generator': {
        'type': 'minecraft:noise', 'settings': end_settings(did, term),
        'biome_source': {'type': 'minecraft:multi_noise', 'biomes': mix or MIDDLE_MIX}}}


end_design('e_own', own_end('e_own'), "Own End settings over Minecraft's island density, the_end kept in the middle",
           'base')
end_design('e_own_bigger', own_end('e_own_bigger', mul(OUTER, 0.1)), 'Own End, outer islands bigger (+0.1)',
           'islands', 'bigger')
end_design('e_own_fewer', own_end('e_own_fewer', mul(OUTER, -0.1)), 'Own End, outer islands fewer (-0.1)',
           'islands', 'fewer')
ISLES = shared_noise('end_isles', -6, [1, 0.5])
end_design('e_own_more', own_end('e_own_more', mul(OUTER, mul(2, clamp(add(noise_at(ISLES, 1, 0), -0.3), 0, 1)))),
           'Own End, more outer islands (an own noise adds islands)', 'islands', 'more')
# One outer biome everywhere outside the middle: "my own outer biomes" at its simplest.
end_design('e_own_highlands', own_end('e_own_highlands', None, [entry('minecraft:the_end', c=(-2, 0)),
                                                                 entry('minecraft:end_highlands', c=(0, 2))]),
           'Own End, end_highlands everywhere outside the middle', 'outer_one', 'minecraft:end_highlands')


# --- play presets (dedicated servers) -------------------------------------------------------------------------------

PLAY = []


def play(pid, about, **stems):
    preset(pid, **stems)
    PLAY.append({'id': f'{NS}:{pid}', 'about': about})


VSET3 = {'type': 'minecraft:the_nether', 'generator': {
    'type': 'minecraft:noise', 'settings': 'minecraft:nether',
    'biome_source': {'type': 'minecraft:multi_noise', 'biomes': allocate(MIXES[3], t_cdf or MSM_CDF,
                                                                          h_cdf or MSM_CDF)}}}
play('play_a', "Nether: Minecraft's land with an own three-biome mix; End: the outer mix (no the_end)",
     nether=VSET3, end={'type': 'minecraft:the_end', 'generator': {
         'type': 'minecraft:noise', 'settings': 'minecraft:end',
         'biome_source': {'type': 'minecraft:multi_noise', 'biomes': OUTER_MIX}}})
play('play_b', 'Nether: MCSuperMods Nether (type the_nether by id); End: own settings, the_end kept in the middle',
     nether=msm_nether('play_b'), end=own_end('play_b'))
play('play_c', 'Nether: MCSuperMods Nether, roof 256, own dimension type; End: own settings, more outer islands',
     nether=msm_nether('play_c', roof=256, type=f'{NS}:nether_tall'),
     end=own_end('play_c', mul(OUTER, mul(2, clamp(add(noise_at(ISLES, 1, 0), -0.3), 0, 1)))))
play('play_d', 'No Nether and no End stem (S21)', nether=None, end=None)
play('play_e', "Nether: Minecraft's land, warped forest everywhere; End: own, end_highlands outside the middle",
     nether={'type': 'minecraft:the_nether', 'generator': {
         'type': 'minecraft:noise', 'settings': 'minecraft:nether',
         'biome_source': {'type': 'minecraft:fixed', 'biome': 'minecraft:warped_forest'}}},
     end=own_end('play_e', None, [entry('minecraft:the_end', c=(-2, 0)), entry('minecraft:end_highlands', c=(0, 2))]))


# --- write ---------------------------------------------------------------------------------------------------------

def dump(path, data):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, 'w') as f:
        json.dump(data, f, indent=2, sort_keys=True)
        f.write('\n')


for path, data in files.items():
    dump(path, data)
dump('designs.json', {'target': TARGET, 'designs': designs, 'play': PLAY,
                      'tables': sorted(TABLES.keys()) if TABLES else []})
print(f'{len(files)} files, {len(designs)} designs, {len(PLAY)} play presets in {OUT}')
