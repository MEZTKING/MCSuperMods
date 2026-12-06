"""B920: the control table of the README from results/controls.json (both targets) and the fixed columns below.

    python3 table.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
RESULTS = os.path.join(HERE, '..', 'results')

# control: (D4 name, land kind, file and field, range measured, decision)
ROWS = {
    'land': ('How much land', 'MCSuperMods', '`density_function/<id>/land` (the slope sits at `sea - rise * shore`), the sea biomes\' continentalness ranges and `spawn_target`', '`shore` 0.35 to -0.35', 'Kept'),
    'continents': ('How big are the continents', 'MCSuperMods', '`noise/<land noise>` `base_octave`', '-7 to -11', 'Kept'),
    'coast': ('Coastline', 'MCSuperMods', '`density_function/<id>/continents`: weight of a coast noise (octave -6) added to the land noise', '0 to 0.4', 'Kept'),
    'sea': ('Sea level', 'MCSuperMods', '`noise_settings` `sea_level`, and the slope follows it', '40 to 90', 'Kept (the land moves with the sea; "How much land" stays the same)'),
    'mountains': ('How tall are the mountains', 'MCSuperMods', '`density_function/<id>/land`: the peaks term\'s weight from the asked top', 'top 110 to 290', 'Kept'),
    'jagged': ('How jagged', 'MCSuperMods', '`density_function/<id>/land`: weight of `abs(ridges)` on the peaks', '0 to 1.2', 'Kept, weak: re-specify as a wider range (see S1)'),
    'lowland': ('How flat are the lowlands', 'MCSuperMods', '`density_function/<id>/land`: weight of a 2D hills noise', '0 to 0.8', 'Re-specify: no measurable change at this range (see S1)'),
    'rivers': ('Rivers', 'MCSuperMods', '`density_function/<id>/land` channel cut over a river noise; router `ridges`; the river biome on a weirdness band', 'width 0 to 0.09', 'Kept'),
    'biome_size': ('How big are the biomes', 'MCSuperMods', '`noise/<temperature>`, `noise/<humidity>` `base_octave`', '-7 to -11', 'Kept'),
    'warmer': ('Warmer or colder', 'MCSuperMods', '`density_function/<id>/temperature`: an `add` on the climate noise', '-0.4 to 0.4', 'Kept'),
    'wetter': ('Wetter or drier', 'MCSuperMods', '`density_function/<id>/vegetation`: an `add`', '-0.4 to 0.4', 'Kept'),
    'caves': ('How many caves', 'MCSuperMods', '`density_function/<id>/final_density`: cave terms (caverns and tunnels) and their threshold', '0 to 1', 'Kept'),
    'cave_size': ('How big are the caves', 'MCSuperMods', '`noise/<caverns>`, `noise/<tunnels>` `base_octave`', '-5 to -7', 'More options only: cave volume does not follow it (see S1)'),
    'deepslate': ('How deep the deepslate starts', 'MCSuperMods', 'surface rule: a `vertical_gradient` at the design\'s y', 'y -40 to 40', 'Kept'),
    'aquifers': ('Underground water and lava', 'MCSuperMods', '`noise_settings` `aquifers` (absent, or an object naming the vanilla aquifer noises with an offset on floodedness or lava)', 'none, normal, wet, lava', 'Kept as none, normal, wet; "more lava" dropped (no effect)'),
    'ore_veins': ('Big ore veins', 'MCSuperMods', 'surface rule: the two named vein rules by id, or not', 'on, off', 'Kept'),
    'height': ('World height', 'MCSuperMods', '`dimension_type/<id>_type` `min_y`, `height` (own type)', '0 to 256, -128 to 512', 'Kept (format and generation; the land is the same)'),
    'carvers': ('Carvers (in How many caves)', 'Land kind of my own', '`worldgen/biome/<id>/<land>` `carvers`', 'none, the three overworld carvers', 'Kept as a per land kind switch'),
    'mc_continents': ('How big are the continents', 'Minecraft\'s', 'the router\'s inputs from the `overworld_large_biomes` family', 'normal, large', 'Kept as two steps'),
    'mc_mountains': ('How tall are the mountains', 'Minecraft\'s', 'the `overworld_amplified` family', 'normal, amplified', 'Kept as two steps'),
    'mc_shift': ('How much land', 'Minecraft\'s', '`final_density`: `add` of a constant', '-0.1 to 0.1', 'Dropped: +0.1 fills the world to the build limit, -0.1 opens the ground'),
    'mc_shift_small': ('How much land', 'Minecraft\'s', '`final_density`: `add` of a constant', '-0.02 to 0.02', 'Dropped: it moves caves (cave air 14 % to 2 %) more than land'),
    'mc_router_continents': ('How much land', 'Minecraft\'s', 'router `continents`: `add` 0.3', '0, 0.3', 'Dropped: biomes move, land does not (ocean biomes on land)'),
    'mc_sea': ('Sea level (and How much land)', 'Minecraft\'s', '`noise_settings` `sea_level`', '40 to 90', 'Kept: the only sound land and sea control here'),
    'mc_caves': ('How many caves (fewer)', 'Minecraft\'s', '`final_density`: `max(final, fill * (preliminary_surface_level - 8 - y))`', '0, 0.05', 'Kept as "fewer caves" only'),
    'mc_biome_size': ('How big are the biomes', 'Minecraft\'s', 'router `temperature`, `vegetation`: own `noise` over the vanilla climate noise ids with `xz_scale` and the shift functions', '0.5 to 0.125', 'Kept'),
    'mc_warmer': ('Warmer or colder', 'Minecraft\'s', 'router `temperature`: `add`', '-0.3 to 0.3', 'Kept'),
    'preset_warmer': ('Warmer or colder', 'Like Minecraft', 'router `temperature`: `add`, biomes by the vanilla preset', '-0.3 to 0.3', 'Kept'),
    'preset_wetter': ('Wetter or drier', 'Like Minecraft', 'router `vegetation`: `add`', '-0.3 to 0.3', 'Kept'),
}
ENDS = ('lo', 'base', 'hi', 'none', 'wet', 'lava', 'off', 'on')
# controls whose measure is not a low-to-high direction
DIRECTION = {
    'aquifers': 'none: water up, air down; wet: water up; lava: no change',
    'height': 'the same land (as expected)',
}


BASE_LABEL = {'ore_veins': 'on', 'carvers': 'off'}


def fmt(vals, base_label='normal'):
    labelled = not set(k for k, v in vals.items() if v is not None) <= {'lo', 'base', 'hi'}
    out = []
    for e in ENDS:
        if e in vals and vals[e] is not None:
            v = vals[e]
            text = f'{v:.3g}' if isinstance(v, float) else str(v)
            out.append(f'{base_label if e == "base" else e} {text}' if labelled else text)
    return ' / '.join(out)


def main():
    rows = json.load(open(os.path.join(RESULTS, 'controls.json')))
    print('| Control | Land | File and field | Range | Measure | 26.3 | 26.4 | Direction 26.3 / 26.4 | Kept or dropped |')
    print('|---|---|---|---|---|---|---|---|---|')
    for row in rows:
        name, land, where, rng, decision = ROWS[row['control']]
        d = DIRECTION.get(row['control']) or ' / '.join(str(row.get(f'direction{v}', '-')) + ('' if row.get(f'asExpected{v}') in (True, None) else ' (not as asked)')
                       for v in ('26.3', '26.4'))
        if row['control'] in DIRECTION:
            d += ', both targets'
        print(f"| {name} | {land} | {where} | {rng} | `{row['metric']}` | {fmt(row.get('26.3', {}), BASE_LABEL.get(row['control'], 'normal'))} | "
              f"{fmt(row.get('26.4', {}), BASE_LABEL.get(row['control'], 'normal'))} | {d} | {decision} |")


if __name__ == '__main__':
    main()
