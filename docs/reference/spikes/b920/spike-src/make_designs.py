"""B920 spike: writes World designer test designs as plain worldgen files (a data pack as mod data).

Every file is MSM's own, written from the data format; vanilla ids are named by reference only (noise ids
read by the aquifer and surface code, the overworld's named density functions and material rules for
"Minecraft's land, reshaped", vanilla structure tags). No vanilla file is copied.

    python3 make_designs.py <out dir> <mc-26.3|mc-26.4>

writes <out>/data/b920/... and <out>/designs.json (the table of designs and the control each one moves).

Namespace `b920`: one folder `b920:<design>/` per design (noises, functions, noise settings), one dimension
`b920:<design>` per design (the GameTest builds a level of each per seed), own featureless biomes `b920:*`
(no carvers, no features, so no structure set applies and generation stays cheap).
"""

import json
import os
import sys

NS = 'b920'
SEA = 63


def rl(path):
    return f'{NS}:{path}'


# --- density function helpers (the data format of both targets; no interpolated, no upscale) ---------------------

def noise(nid, xz=1.0, y=0.0):
    return {'type': 'minecraft:noise', 'noise': nid, 'xz_scale': xz, 'y_scale': y}


def add(a, b):
    return {'type': 'minecraft:add', 'left': a, 'right': b}


def mul(a, b):
    return {'type': 'minecraft:mul', 'left': a, 'right': b}


def mn(a, b):
    return {'type': 'minecraft:min', 'left': a, 'right': b}


def mx(a, b):
    return {'type': 'minecraft:max', 'left': a, 'right': b}


def ab(a):
    return {'type': 'minecraft:abs', 'input': a}


def clamp(a, lo, hi):
    return {'type': 'minecraft:clamp', 'input': a, 'min': lo, 'max': hi}


def r4(v):
    return round(v * 10000) / 10000


def ygrad(y0, v0, y1, v1):
    return {'type': 'minecraft:gradient', 'axis': 'y', 'from_coordinate': y0, 'from_value': r4(v0),
            'to_coordinate': y1, 'to_value': r4(v1)}


def total(*terms):
    out = terms[0]
    for t in terms[1:]:
        out = add(out, t)
    return out


# --- surface rules ------------------------------------------------------------------------------------------------

def block(b):
    return {'type': 'minecraft:block', 'result_state': b}


def when(c, then):
    return {'type': 'minecraft:condition', 'if_true': c, 'then_run': then}


def seq(*rules):
    return {'type': 'minecraft:sequence', 'sequence': list(rules)}


def stone_depth(add_surface, secondary=0, kind='floor'):
    return {'type': 'minecraft:stone_depth', 'offset': 0, 'surface_type': kind, 'add_surface_depth': add_surface,
            'secondary_depth_range': secondary}


ABOVE_WATER = {'type': 'minecraft:water', 'offset': -1, 'surface_depth_multiplier': 0, 'add_stone_depth': False}
BEDROCK = when({'type': 'minecraft:vertical_gradient', 'random_name': rl('bedrock'),
                'true_at_and_below': {'above_bottom': 0}, 'false_at_and_above': {'above_bottom': 5}},
               block('minecraft:bedrock'))


def surface_rule(sandy, deepslate_y, ore_veins, rock='minecraft:stone'):
    parts = [BEDROCK]
    if ore_veins:
        # Vanilla's named ore vein rules, by id (ADR 0139 D6: ore veins per world type).
        parts += ['minecraft:overworld/copper_ore_vein', 'minecraft:overworld/iron_ore_vein']
    if sandy:
        parts.append(when({'type': 'minecraft:biome', 'biome_is': sandy},
                          seq(when(stone_depth(True), block('minecraft:sand')),
                              when(stone_depth(True, 6), block('minecraft:sandstone')))))
    parts.append(when(stone_depth(False), seq(when(ABOVE_WATER, block('minecraft:grass_block')),
                                              block('minecraft:sand'))))
    parts.append(when(stone_depth(True), seq(when(ABOVE_WATER, block('minecraft:dirt')), block('minecraft:sand'))))
    if deepslate_y is not None:
        parts.append(when({'type': 'minecraft:vertical_gradient', 'random_name': rl('deepslate'),
                           'true_at_and_below': {'absolute': deepslate_y},
                           'false_at_and_above': {'absolute': deepslate_y + 8}},
                          block('minecraft:deepslate')))
    parts.append(block(rock))
    return seq(*parts)


# --- biomes -------------------------------------------------------------------------------------------------------

def own_biome(temperature=0.5, downfall=0.5, carvers=None, features=None):
    return {'carvers': carvers or [], 'downfall': downfall, 'effects': {'water_color': 4159204},
            'features': features or [], 'has_precipitation': True, 'temperature': temperature}


# Stand-ins for a biome mix: four land classes (cold dry, cold wet, warm dry, warm wet) and the sea biomes.
LAND = ['land_cold_dry', 'land_cold_wet', 'land_warm_dry', 'land_warm_wet']
SEA_BIOMES = ['deep_ocean', 'ocean', 'beach', 'river']
# Twenty stand-ins for the allocator (S3) and 40 temperature probes (the climate value histogram).
MIX = [f'mix_{i:02d}' for i in range(20)]
PROBES = [f'probe_{i:02d}' for i in range(40)]

# The allocator's table: P(noise <= v) for the climate noises (amplitudes [1, 0.5]), measured by the probe
# dimension (S3) and pasted back here; until then a normal guess with sigma 0.3. Keys: v from -1.0 to 1.0.
CDF_TABLE = None
if os.environ.get('B920_CDF'):
    with open(os.environ['B920_CDF']) as _fh:
        CDF_TABLE = {float(k): v for k, v in json.load(_fh)['cdf'].items()}
        CDF_TABLE[-1.0] = 0.0


def cdf_inverse(p):
    """The climate value below which a share p of the world lies."""
    import math
    if CDF_TABLE:
        xs = sorted(CDF_TABLE)
        for a, b in zip(xs, xs[1:]):
            pa, pb = CDF_TABLE[a], CDF_TABLE[b]
            if pa <= p <= pb:
                return a if pb == pa else a + (b - a) * (p - pa) / (pb - pa)
        return xs[0] if p < CDF_TABLE[xs[0]] else xs[-1]
    # inverse normal by bisection
    lo, hi = -3.0, 3.0
    sigma = 0.3
    for _ in range(60):
        mid = (lo + hi) / 2
        if 0.5 * (1 + math.erf(mid / sigma / math.sqrt(2))) < p:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def allocate(shares, continentalness=(-2, 2), weirdness=(-2, 2)):
    """MSM's allocator (the B923 candidate): slice-and-dice over temperature (rows) then humidity (cells within
    a row), each boundary a quantile of the climate value, so a biome's area share equals its asked share when
    temperature and humidity are independent. `shares` is [(biome, share)] in climate order (coldest first, and
    within a temperature class driest first). Outer edges are -2 and 2."""
    import math
    total_share = sum(s for _, s in shares)
    items = [(b, s / total_share) for b, s in shares]
    n = len(items)
    rows = max(1, round(math.sqrt(n)))
    # Split the list into `rows` consecutive groups of about equal total share.
    groups, acc, target, cur = [], 0.0, 1.0 / rows, []
    for i, (b, s) in enumerate(items):
        cur.append((b, s))
        acc += s
        left = n - i - 1
        if (acc >= target * (len(groups) + 1) - 1e-9 and len(groups) < rows - 1 and left > 0) or left == 0:
            groups.append(cur)
            cur = []
    entries = []
    t_lo = 0.0
    for g in groups:
        gs = sum(s for _, s in g)
        t_hi = t_lo + gs
        tr = [-2 if t_lo <= 1e-9 else r4(cdf_inverse(t_lo)), 2 if t_hi >= 1 - 1e-9 else r4(cdf_inverse(t_hi))]
        h_lo = 0.0
        for b, s in g:
            h_hi = h_lo + s / gs
            hr = [-2 if h_lo <= 1e-9 else r4(cdf_inverse(h_lo)), 2 if h_hi >= 1 - 1e-9 else r4(cdf_inverse(h_hi))]
            entries.append(point(b, temperature=tr, humidity=hr, continentalness=continentalness,
                                 weirdness=weirdness))
            h_lo = h_hi
        t_lo = t_hi
    return entries


def point(biome, temperature=(-2, 2), humidity=(-2, 2), continentalness=(-2, 2), erosion=(-2, 2),
          weirdness=(-2, 2), depth=0, offset=0):
    return {'biome': biome if ':' in biome else rl(biome),
            'parameters': {'temperature': [r4(v) for v in temperature], 'humidity': [r4(v) for v in humidity],
                           'continentalness': [r4(v) for v in continentalness],
                           'erosion': [r4(v) for v in erosion], 'weirdness': [r4(v) for v in weirdness],
                           'depth': depth, 'offset': offset}}


# --- MCSuperMods land: one parameterised recipe ---------------------------------------------------------------------

MSM_DEFAULTS = {
    'shore': 0.0,          # How much land: the land noise value at the shore (-0.4 mostly land .. 0.4 mostly sea)
    'continent_octave': -9,  # How big are the continents: the land noise's lowest octave (-7 small .. -11 huge)
    'coast': 0.15,         # Coastline: weight of a 2D shore noise (0 smooth .. 0.4 ragged)
    'sea': SEA,            # Sea level
    'mountain_top': 200,   # How tall are the mountains: about the highest peak
    'jagged': 0.6,         # How jagged: ridge weight on the peaks (0 .. 1.2)
    'lowland': 0.4,        # How flat are the lowlands: hill weight off the mountains (0 flat .. 0.8 bumpy)
    'rivers': 0.04,        # Rivers: channel half-width in river noise units (0 none, 0.04 few, 0.09 many)
    'biome_octave': -9,    # How big are the biomes: the climate noises' lowest octave
    'warmer': 0.0,         # Warmer or colder: added to the temperature function
    'wetter': 0.0,         # Wetter or drier: added to the vegetation function
    'caves': 0.5,          # How many caves: 0 none .. 1 many
    'cave_octave': -6,     # How big are the caves: the cavern noise's lowest octave (-5 small .. -7 big)
    'aquifers': 'normal',  # Underground water and lava: none | normal | wet | lava
    'ore_veins': True,     # Big ore veins
    'deepslate': 0,        # How deep the deepslate starts (the gradient's top - 8)
    'min_y': -64,
    'height': 384,
    'mix': None,           # biome mix [(biome, share)] in climate order; None: the four land classes equally
    'carvers': None,       # carvers listed by the land biomes (S5): None or a list of vanilla carver ids
}


def msm_land(d, p, target):
    """Files of one MSM land design `d` with parameters p: noises, functions, noise settings, biome source."""
    files = {}
    f = lambda path: rl(f'{d}/{path}')  # noqa: E731
    # Noise ids by content, shared by every design with the same parameters: a noise's random field comes from its
    # id, so a design whose noise has its own id would be a different random world at the same seed and the
    # controls could not be compared (found in the first run; B923: keep a design's noise ids fixed while its
    # controls move, so dragging reshapes the same world).
    noise_ids = {}
    n = lambda name: noise_ids[name]  # noqa: E731

    def put_noise(name, octave, amplitudes):
        key = f"{name}_o{-octave}_" + '_'.join(str(a).replace('.', 'p') for a in amplitudes)
        noise_ids[name] = rl(f'shared/noise/{key}')
        files[f'worldgen/noise/shared/noise/{key}.json'] = {'base_octave': octave, 'octave_count': len(amplitudes),
                                                           'amplitude_modifiers': amplitudes}

    def put_fn(name, data):
        files[f'worldgen/density_function/{d}/{name}.json'] = data

    min_y, height, sea = p['min_y'], p['height'], p['sea']
    max_y = min_y + height
    scale, rise = 24.0, 48.0
    surface = sea - rise * p['shore']

    put_noise('land', p['continent_octave'], [1, 0.6, 0.3, 0.15])
    put_noise('coast', -6, [1, 0.5])
    put_noise('temperature', p['biome_octave'], [1, 0.5])
    put_noise('humidity', p['biome_octave'], [1, 0.5])
    put_noise('mountains', -8, [1, 0.5, 0.25])
    put_noise('ridges', -6, [1, 0.5])
    put_noise('hills', -7, [1, 0.5])
    put_noise('detail', -5, [1, 0.5])
    continents = noise(n('land'))
    if p['coast'] > 0:
        continents = add(continents, mul(p['coast'], noise(n('coast'))))
    put_fn('continents', continents)
    t = noise(n('temperature'))
    put_fn('temperature', add(p['warmer'], t) if p['warmer'] else t)
    h = noise(n('humidity'))
    put_fn('vegetation', add(p['wetter'], h) if p['wetter'] else h)

    c = f('continents')
    # Mountains only inland: a mask from 0 at the shore to 1 a little inland.
    inland = clamp(mul(4, add(c, -(p['shore'] + 0.05))), 0, 1)
    peaks = mx(add(noise(n('mountains')), -0.1), 0)
    k_mountain = max(0.0, (p['mountain_top'] - sea - 10) / (0.5 * scale))
    land = total(ygrad(min_y, (surface - min_y) / scale, max_y, (surface - max_y) / scale),
                 mul(r4(rise / scale), c),
                 mul(r4(k_mountain), mul(peaks, inland)))
    if p['jagged'] > 0:
        land = add(land, mul(r4(p['jagged'] * k_mountain * 0.5), mul(ab(noise(n('ridges'))), mul(peaks, inland))))
    if p['lowland'] > 0:
        land = add(land, mul(r4(p['lowland'] * 0.5), noise(n('hills'))))
    land = add(land, mul(0.1, noise(n('detail'), 1, 1)))
    river_fn = None
    if p['rivers'] > 0:
        put_noise('river', -8, [1, 0.5])
        put_fn('river', noise(n('river')))
        river_fn = f('river')
        w = p['rivers']
        channel = mul(r4(1 / w), mx(add(w, mul(-1, ab(river_fn))), 0))
        land = add(land, mul(-1.4, mul(channel, inland)))
    put_fn('land', land)
    final = f('land')
    if p['caves'] > 0:
        put_noise('caverns', p['cave_octave'], [1, 0.5])
        put_noise('tunnels_a', p['cave_octave'] + 1, [1])
        put_noise('tunnels_b', p['cave_octave'] + 1, [1])
        threshold = 0.75 - 0.55 * p['caves']
        caverns = add(threshold, mul(-1, noise(n('caverns'), 1, 1.6)))
        tunnels = add(mul(5, mx(ab(noise(n('tunnels_a'), 1, 1)), ab(noise(n('tunnels_b'), 1, 1)))),
                      -0.12 - 0.3 * p['caves'])
        open_ = mn(caverns, tunnels)
        # Caves only where the land is at least ~6 blocks deep (0.25 / (1/24)).
        final = mn(f('land'), mx(open_, add(0.25, mul(-1, f('land')))))
    final = mx(ygrad(min_y, 2, min_y + 6, -2), final)
    put_fn('final_density', final)

    router = {'temperature': f('temperature'), 'vegetation': f('vegetation'), 'continents': c, 'erosion': 0,
              'depth': 0, 'ridges': river_fn or 0, 'chunk_surface_level': 0, 'final_density': f('final_density')}
    settings = {'sea_level': sea, 'disable_mob_generation': False, 'legacy_random_source': False,
                'default_fluid': 'minecraft:water', 'noise': {'min_y': min_y, 'height': height},
                'noise_router': router, 'spawn_target': [{c: [r4(p['shore'] + 0.1), 2]}],
                'material_rule': surface_rule([rl('beach')], p['deepslate'], p['ore_veins'])}
    aq = p['aquifers']
    if aq != 'none':
        flood = noise('minecraft:aquifer_fluid_level_floodedness', 1, 0.67)
        if aq == 'wet':
            flood = add(0.5, flood)
        lava = noise('minecraft:aquifer_lava', 1, 1)
        if aq == 'lava':
            lava = add(0.6, lava)
        settings['aquifers'] = {
            'barrier': noise('minecraft:aquifer_barrier', 1, 0.5),
            'fluid_level_floodedness': flood,
            'fluid_level_spread': noise('minecraft:aquifer_fluid_level_spread', 1, 0.7),
            'lava': lava,
            'exclusion': -0.2,
            'surface_level': {'type': 'minecraft:find_top_surface', 'density': f('land'),
                              'upper_bound': max_y - 8, 'lower_bound': min_y, 'cell_height': 8},
        }
    if target == 'mc-26.3':
        settings['default_block'] = 'minecraft:stone'
    files[f'worldgen/noise_settings/{d}/terrain.json'] = settings

    shore = p['shore']
    land_c = (shore + 0.04, 2)
    mix = p['mix'] or [(b, 1) for b in LAND]
    weird_land = (-2, 2)
    entries = [point('deep_ocean', continentalness=(-2, shore - 0.35)),
               point('ocean', continentalness=(shore - 0.35, shore - 0.01)),
               point('beach', continentalness=(shore - 0.01, shore + 0.04))]
    if river_fn:
        w = p['rivers']
        # The river biome over the channel; the land biomes either side of it.
        entries.append(point('river', continentalness=land_c, weirdness=(-w, w)))
        for lo, hi in ((-2, -w), (w, 2)):
            entries += allocate(mix, continentalness=land_c, weirdness=(lo, hi))
    else:
        entries += allocate(mix, continentalness=land_c, weirdness=weird_land)
    source = {'type': 'minecraft:multi_noise', 'biomes': entries}
    return files, source, rl(f'{d}/terrain')


# --- Minecraft's land, reshaped: the overworld's named functions by id --------------------------------------------

def mc_land(d, p, target):
    """p: family ('overworld' | 'overworld_large_biomes' | 'overworld_amplified'), shift (added to final
    density), fill (weight of 'no caves below the surface'), sea, warmer, wetter, biome_scale (own temperature
    and vegetation over vanilla noises by id, or None), source ('own' four classes or 'preset')."""
    files = {}
    fam = p.get('family', 'overworld')
    # large biomes has no ridges of its own; amplified has no climate of its own (verified in both jars).
    climate_fam = 'overworld_large_biomes' if fam == 'overworld_large_biomes' else 'overworld'
    v = lambda name: f'minecraft:{fam}/{name}'  # noqa: E731
    cv = lambda name: f'minecraft:{climate_fam}/{name}'  # noqa: E731
    final = v('final_density')
    if p.get('shift'):
        final = add(final, p['shift'])
    if p.get('fill'):
        # Solid from ~8 blocks under the overworld's preliminary surface down: fewer caves.
        depth_below = add(v('preliminary_surface_level'), add(-8, mul(-1, 'minecraft:y')))
        final = mx(final, mul(p['fill'], depth_below))
    files[f'worldgen/density_function/{d}/final_density.json'] = final if isinstance(final, dict) else \
        add(final, 0)
    temperature, vegetation = cv('temperature'), cv('vegetation')
    if p.get('biome_scale'):
        s = p['biome_scale']
        shifted = lambda nid: {'type': 'minecraft:noise', 'noise': nid, 'xz_scale': s, 'y_scale': 0,  # noqa: E731
                               'shift_x': 'minecraft:shift_x', 'shift_z': 'minecraft:shift_z'}
        files[f'worldgen/density_function/{d}/temperature.json'] = shifted('minecraft:temperature')
        files[f'worldgen/density_function/{d}/vegetation.json'] = shifted('minecraft:vegetation')
        temperature, vegetation = rl(f'{d}/temperature'), rl(f'{d}/vegetation')
    if p.get('warmer'):
        files[f'worldgen/density_function/{d}/warmer.json'] = add(p['warmer'], temperature)
        temperature = rl(f'{d}/warmer')
    if p.get('wetter'):
        files[f'worldgen/density_function/{d}/wetter.json'] = add(p['wetter'], vegetation)
        vegetation = rl(f'{d}/wetter')
    continents = cv('continents')
    if p.get('router_continents'):
        # S2: the router's continents field feeds the biome source only; the land reads vanilla's ids inside.
        files[f'worldgen/density_function/{d}/continents.json'] = add(p['router_continents'], continents)
        continents = rl(f'{d}/continents')
    router = {'temperature': temperature, 'vegetation': vegetation, 'continents': continents,
              'erosion': cv('erosion'), 'depth': v('depth'), 'ridges': 'minecraft:overworld/ridges',
              'chunk_surface_level': v('chunk_surface_level'), 'final_density': rl(f'{d}/final_density')}
    settings = {'sea_level': p.get('sea', SEA), 'disable_mob_generation': False, 'legacy_random_source': False,
                'default_fluid': 'minecraft:water', 'noise': {'min_y': -64, 'height': 384},
                'noise_router': router, 'spawn_target': [],
                'material_rule': 'minecraft:overworld',
                'aquifers': {
                    'barrier': noise('minecraft:aquifer_barrier', 1, 0.5),
                    'fluid_level_floodedness': noise('minecraft:aquifer_fluid_level_floodedness', 1, 0.67),
                    'fluid_level_spread': noise('minecraft:aquifer_fluid_level_spread', 1, 0.7),
                    'lava': noise('minecraft:aquifer_lava', 1, 1),
                    'exclusion': -0.2,
                    'surface_level': v('preliminary_surface_level')}}
    if target == 'mc-26.3':
        settings['default_block'] = 'minecraft:stone'
    files[f'worldgen/noise_settings/{d}/terrain.json'] = settings
    if p.get('source') == 'preset':
        source = {'type': 'minecraft:multi_noise', 'preset': 'minecraft:overworld'}
    else:
        # Own stand-ins over the overworld's climate: sea by continentalness, four land classes.
        land_c = (-0.11, 2)
        entries = [point('deep_ocean', continentalness=(-2, -0.455)),
                   point('ocean', continentalness=(-0.455, -0.19)),
                   point('beach', continentalness=(-0.19, -0.11))]
        entries += allocate([(b, 1) for b in LAND], continentalness=land_c)
        source = {'type': 'minecraft:multi_noise', 'biomes': entries}
    return files, source, rl(f'{d}/terrain')


# --- the designs --------------------------------------------------------------------------------------------------

def msm(**changes):
    p = dict(MSM_DEFAULTS)
    p.update(changes)
    return p


def designs():
    """(id, land, params, control, end) for each design."""
    out = [('msm_base', 'msm', msm(), 'base', 'mid')]
    ends = {
        'land': ('shore', 0.35, -0.35),        # mostly sea .. mostly land
        'continents': ('continent_octave', -7, -11),
        'coast': ('coast', 0.0, 0.4),
        'sea': ('sea', 40, 90),
        'mountains': ('mountain_top', 110, 290),
        'jagged': ('jagged', 0.0, 1.2),
        'lowland': ('lowland', 0.0, 0.8),
        'rivers': ('rivers', 0.0, 0.09),
        'biome_size': ('biome_octave', -7, -11),
        'warmer': ('warmer', -0.4, 0.4),
        'wetter': ('wetter', -0.4, 0.4),
        'caves': ('caves', 0.0, 1.0),
        'cave_size': ('cave_octave', -5, -7),
        'deepslate': ('deepslate', -40, 40),
    }
    for control, (key, lo, hi) in ends.items():
        out.append((f'msm_{control}_lo', 'msm', msm(**{key: lo}), control, 'lo'))
        out.append((f'msm_{control}_hi', 'msm', msm(**{key: hi}), control, 'hi'))
    out.append(('msm_aquifers_none', 'msm', msm(aquifers='none'), 'aquifers', 'none'))
    out.append(('msm_aquifers_wet', 'msm', msm(aquifers='wet'), 'aquifers', 'wet'))
    out.append(('msm_aquifers_lava', 'msm', msm(aquifers='lava'), 'aquifers', 'lava'))
    out.append(('msm_veins_off', 'msm', msm(ore_veins=False), 'ore_veins', 'off'))
    out.append(('msm_height_low', 'msm', msm(min_y=0, height=256, deepslate=16), 'height', 'lo'))
    out.append(('msm_height_tall', 'msm', msm(min_y=-128, height=512), 'height', 'hi'))
    out.append(('msm_carvers', 'msm', msm(carvers=['minecraft:cave', 'minecraft:cave_extra_underground',
                                                   'minecraft:canyon'], caves=0.0), 'carvers', 'on'))
    # S3: the allocator.
    out.append(('mix_one', 'msm', msm(mix=[('mix_00', 1)], rivers=0.0, shore=-1.5), 'mix', 'one'))
    out.append(('mix_five', 'msm', msm(mix=[('mix_00', 40), ('mix_01', 25), ('mix_02', 15), ('mix_03', 10),
                                            ('mix_04', 10)], rivers=0.0, shore=-1.5), 'mix', 'five'))
    out.append(('mix_twenty', 'msm', msm(mix=[(b, 1) for b in MIX], rivers=0.0, shore=-1.5), 'mix', 'twenty'))
    out.append(('mix_twenty_mixed', 'msm', msm(mix=[(b, 30 if i == 0 else (10 if i < 3 else 2.5))
                                                    for i, b in enumerate(MIX)], rivers=0.0, shore=-1.5),
                'mix', 'twenty_mixed'))
    out.append(('mix_five_big', 'msm', msm(mix=[('mix_00', 40), ('mix_01', 25), ('mix_02', 15), ('mix_03', 10),
                                                ('mix_04', 10)], rivers=0.0, shore=-1.5, biome_octave=-11),
                'mix', 'five_big'))
    # Minecraft's land, reshaped.
    out.append(('mc_base', 'mc', {}, 'mc_base', 'mid'))
    out.append(('mc_large', 'mc', {'family': 'overworld_large_biomes'}, 'mc_continents', 'hi'))
    out.append(('mc_amplified', 'mc', {'family': 'overworld_amplified'}, 'mc_mountains', 'hi'))
    out.append(('mc_shift_lo', 'mc', {'shift': -0.1}, 'mc_shift', 'lo'))
    out.append(('mc_shift_hi', 'mc', {'shift': 0.1}, 'mc_shift', 'hi'))
    out.append(('mc_shift_small_lo', 'mc', {'shift': -0.02}, 'mc_shift_small', 'lo'))
    out.append(('mc_shift_small_hi', 'mc', {'shift': 0.02}, 'mc_shift_small', 'hi'))
    out.append(('mc_router_continents', 'mc', {'router_continents': 0.3}, 'mc_router_continents', 'hi'))
    out.append(('mc_sea_lo', 'mc', {'sea': 40}, 'mc_sea', 'lo'))
    out.append(('mc_sea_hi', 'mc', {'sea': 90}, 'mc_sea', 'hi'))
    out.append(('mc_fill', 'mc', {'fill': 0.05}, 'mc_caves', 'lo'))
    out.append(('mc_biomes_small', 'mc', {'biome_scale': 0.5}, 'mc_biome_size', 'lo'))
    out.append(('mc_biomes_big', 'mc', {'biome_scale': 0.125}, 'mc_biome_size', 'hi'))
    out.append(('mc_warm', 'mc', {'warmer': 0.3}, 'mc_warmer', 'hi'))
    out.append(('mc_cold', 'mc', {'warmer': -0.3}, 'mc_warmer', 'lo'))
    # Like Minecraft: the vanilla preset with the router's climate shifted (biomes only, measured by biome step).
    out.append(('preset_base', 'mc', {'source': 'preset'}, 'preset', 'mid'))
    out.append(('preset_warm', 'mc', {'source': 'preset', 'warmer': 0.3}, 'preset_warmer', 'hi'))
    out.append(('preset_cold', 'mc', {'source': 'preset', 'warmer': -0.3}, 'preset_warmer', 'lo'))
    out.append(('preset_wet', 'mc', {'source': 'preset', 'wetter': 0.3}, 'preset_wetter', 'hi'))
    out.append(('preset_dry', 'mc', {'source': 'preset', 'wetter': -0.3}, 'preset_wetter', 'lo'))
    return out


def probe_dimension(target):
    """40 biomes, each over a temperature band of width 0.05 from -1 to 1 (the ends open): the measured shares
    are the histogram of the climate noise (amplitudes [1, 0.5])."""
    files = {}
    files['worldgen/noise/probe/noise/climate.json'] = {'base_octave': -9, 'octave_count': 2,
                                                       'amplitude_modifiers': [1, 0.5]}
    files['worldgen/density_function/probe/climate.json'] = noise(rl('probe/noise/climate'))
    router = {'temperature': rl('probe/climate'), 'vegetation': 0, 'continents': 0, 'erosion': 0, 'depth': 0,
              'ridges': 0, 'chunk_surface_level': 0, 'final_density': -1}
    settings = {'sea_level': -64, 'disable_mob_generation': False, 'legacy_random_source': False,
                'default_fluid': 'minecraft:air', 'noise': {'min_y': -64, 'height': 384}, 'noise_router': router,
                'spawn_target': [], 'material_rule': block('minecraft:stone')}
    if target == 'mc-26.3':
        settings['default_block'] = 'minecraft:stone'
    files['worldgen/noise_settings/probe/terrain.json'] = settings
    entries = []
    for i, b in enumerate(PROBES):
        lo = -2 if i == 0 else -1 + 0.05 * i
        hi = 2 if i == len(PROBES) - 1 else -1 + 0.05 * (i + 1)
        entries.append(point(b, temperature=(lo, hi)))
    files['dimension/probe.json'] = {'type': 'minecraft:overworld', 'generator': {
        'type': 'minecraft:noise', 'settings': rl('probe/terrain'),
        'biome_source': {'type': 'minecraft:multi_noise', 'biomes': entries}}}
    return files


HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..'))


def s4_files(target):
    """S4: land kinds of my own. Own biomes listing vanilla placed features by id in the target's vendored
    feature order (packages/targets/<t>/vendor/worldgen/feature-order.json, ids only), an own placed feature over
    a vanilla configured feature for "more", a has_structure tag entry, and a deliberate cycle."""
    with open(os.path.join(REPO, 'packages', 'targets', target, 'vendor', 'worldgen', 'feature-order.json')) as fh:
        order = json.load(fh)['steps']
    ores_step = 6
    wanted = ['minecraft:ore_coal_upper', 'minecraft:ore_coal_lower', 'minecraft:ore_iron_upper',
              'minecraft:ore_iron_middle', 'minecraft:ore_iron_small', 'minecraft:ore_diamond',
              'minecraft:ore_diamond_medium', 'minecraft:ore_diamond_large', 'minecraft:ore_diamond_buried']
    normal = [f for f in order[ores_step] if f in wanted]  # the vendored order, not ours

    def steps(ores):
        out = [[] for _ in range(11)]
        out[ores_step] = ores
        return out

    files = {
        'worldgen/biome/own_plains_none.json': own_biome(0.8, features=steps([])),
        'worldgen/biome/own_plains.json': own_biome(0.8, features=steps(normal)),
        'worldgen/biome/own_plains_more.json': own_biome(0.8, features=steps(normal + [rl('more/ore_diamond')])),
        'worldgen/biome/own_cycle.json': own_biome(0.8, features=steps(['minecraft:ore_diamond',
                                                                        'minecraft:ore_coal_upper'])),
        'worldgen/placed_feature/more/ore_diamond.json': {
            'feature': 'minecraft:ore_diamond_small',
            'placement': [{'type': 'minecraft:count', 'count': 28}, {'type': 'minecraft:in_square'},
                          {'type': 'minecraft:height_range', 'height': {
                              'type': 'minecraft:trapezoid', 'min_inclusive': {'above_bottom': -80},
                              'max_inclusive': {'above_bottom': 80}}},
                          {'type': 'minecraft:biome'}]},
    }
    tag = {'replace': False, 'values': [rl('own_plains')]}

    def dim(source, settings='msm_land_hi'):
        return {'type': 'minecraft:overworld', 'generator': {'type': 'minecraft:noise',
                                                             'settings': rl(f'{settings}/terrain'),
                                                             'biome_source': source}}
    fixed = lambda b: {'type': 'minecraft:fixed', 'biome': b if ':' in b else rl(b)}  # noqa: E731
    two = lambda a, b: {'type': 'minecraft:multi_noise', 'biomes': [  # noqa: E731
        point(a, temperature=(-2, 0)), point(b, temperature=(0, 2))]}
    files['dimension/s4_ores_none.json'] = dim(fixed('own_plains_none'))
    files['dimension/s4_ores_normal.json'] = dim(fixed('own_plains'))
    files['dimension/s4_ores_more.json'] = dim(fixed('own_plains_more'))
    files['dimension/s4_order_ok.json'] = dim(two('own_plains', 'minecraft:plains'))
    files['dimension/s4_cycle.json'] = dim(two('own_cycle', 'minecraft:plains'))
    files['dimension/s4_village.json'] = dim(fixed('own_plains'))
    return files, tag


def write(out, target):
    data = os.path.join(out, 'data')
    files = {}
    s4, village_tag = s4_files(target)
    files.update(s4)
    tag_path = os.path.join(data, 'minecraft', 'tags', 'worldgen', 'biome', 'has_structure', 'village_plains.json')
    os.makedirs(os.path.dirname(tag_path), exist_ok=True)
    with open(tag_path, 'w') as fh:
        json.dump(village_tag, fh, indent=2, sort_keys=True)
    table = []
    for b in LAND + SEA_BIOMES + MIX + PROBES:
        files[f'worldgen/biome/{b}.json'] = own_biome(0.8 if 'warm' in b else 0.2)
    files['worldgen/biome/land_carved.json'] = own_biome(0.5, carvers=['minecraft:cave',
                                                                       'minecraft:cave_extra_underground',
                                                                       'minecraft:canyon'])
    for d, land, p, control, end in designs():
        if land == 'msm':
            if p.get('carvers'):
                p = dict(p)
                p['mix'] = [('land_carved', 1)]
            f, source, settings_id = msm_land(d, p, target)
        else:
            f, source, settings_id = mc_land(d, p, target)
        files.update(f)
        dim_type = 'minecraft:overworld'
        if land == 'msm' and (p['min_y'] != -64 or p['height'] != 384):
            dim_type = rl(f'{d}_type')
            files[f'dimension_type/{d}_type.json'] = own_dimension_type(p['min_y'], p['height'], target)
        files[f'dimension/{d}.json'] = {'type': dim_type, 'generator': {
            'type': 'minecraft:noise', 'settings': settings_id, 'biome_source': source}}
        table.append({'id': d, 'land': land, 'control': control, 'end': end,
                      'params': {k: v for k, v in p.items() if k not in ('mix',)},
                      **({'mix': [list(m) for m in p['mix']], 'cdf': 'measured' if CDF_TABLE else 'normal guess'}
                         if p.get('mix') else {})})
    files.update(probe_dimension(target))
    for path, data_ in files.items():
        full = os.path.join(data, NS, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, 'w') as fh:
            json.dump(data_, fh, indent=2, sort_keys=True)
            fh.write('\n')
    with open(os.path.join(out, 'designs.json'), 'w') as fh:
        json.dump(table, fh, indent=2, sort_keys=True)
    return len(files)


def own_dimension_type(min_y, height, target):
    """An own dimension type with the overworld's rules by reference where the format allows (the clock and
    timelines by id) and MSM's own values elsewhere (S6)."""
    out = {'ambient_light': 0.0, 'coordinate_scale': 1.0, 'has_ceiling': False, 'has_ender_dragon_fight': False,
           'has_skylight': True, 'height': height, 'infiniburn': '#minecraft:infiniburn_overworld',
           'logical_height': height, 'min_y': min_y, 'monster_spawn_block_light_limit': 0,
           'monster_spawn_light_level': {'type': 'minecraft:uniform', 'min_inclusive': 0, 'max_inclusive': 7}}
    out['default_clock'] = 'minecraft:overworld'
    out['timelines'] = '#minecraft:in_overworld'
    out['attributes'] = {
        'minecraft:gameplay/bed_rule': {'can_set_spawn': 'always', 'can_sleep': 'when_dark',
                                        'error_message': {'translate': 'block.minecraft.bed.no_sleep'}},
        'minecraft:visual/sky_color': '#78a8ff',
        'minecraft:visual/fog_color': '#c0d8ff',
        'minecraft:visual/cloud_height': float(min(192.33, min_y + height - 8)),
    }
    return out


if __name__ == '__main__':
    n = write(sys.argv[1], sys.argv[2])
    print(f'wrote {n} files to {sys.argv[1]}')
