# tools/measure-block-states

Packs what the parity GameTest `BlockStateSweepParityTest` read on each target's own game (ADR 0147 D16 as amended by A18, plugin API `PreviewFacts`) into the target's preview facts. The sweep itself runs in `engine-mod/parity`; this tool only reads its lines and needs no game, server or network.

```
node tools/measure-block-states/index.ts            # pack every target's sweep and write its facts
node tools/measure-block-states/index.ts --check    # fail when a committed facts module differs from what its sweep packs to
```

## Measuring again

The sweep lives in `packages/targets/<id>/src/preview-facts/measured.jsonl` and is written by the GameTest on that target's server (JDK 25):

```
cd engine-mod/parity
./gradlew -Pmc=26.3 blockStateSweepParity -PupdateBlockStates   # read the game and write measured.jsonl
./gradlew -Pmc=26.3 blockStateSweepParity                       # read it again and fail on any difference
```

then, from the repository root, `node tools/measure-block-states/index.ts`. Without `-PupdateBlockStates` the task compares the game with the committed lines, line by line, and names the first lines that differ.

The GameTest places every state of every block on a server with no MCSuperMods runtime and asks the game's own methods: the collision and outline shapes (and the three a scaffolding block gives standing, sneaking and below), the face occlusion shapes, the light it gives and blocks, the flags (sky light passes down, can occlude, solid render, can be replaced, replaced by a click on it, placeable beneath, sturdy on top, air), its sound type, its fluid, whether it has a block entity, its friction, speed and jump factors and its random offset. For a block with an offset each shape is read at a second place with another offset: a shape the same at both is kept as it is, one that moved with the offset is kept unmoved and named in the offset (`collision`, `outline`), anything else stops the sweep. It also reads the hand's and every item's attack damage and speed where an item differs from the hand, and every fuel's burn time and what stays in the fuel slot, from a furnace that burns it once.

## The facts files

`pack.ts` turns each block line into a row of positional members with `minecraft:` dropped, keeps every record sorted, and writes the JSON through a raw deflate at level 9 as base64; the same lines always give the same bytes. A target whose previous target has a sweep holds two modules: `base.generated.ts`, a byte-for-byte copy of the previous target's `measured.generated.ts` (one target may not import another), and `measured.generated.ts` with only the differences (new shapes, sound names renamed, changed or dropped records). A target whose blocks name sound sets (`BlockFacts.soundModel` `block_sound_set`) builds its sound types from `soundSetEvents` and packs none.

Each target's `preview-facts/index.ts` inflates the modules with `DecompressionStream` and unpacks them (`unpack.ts`, the same file in every target). `packages/targets/all/test/preview-facts.test.ts` compares every unpacked state with the sweep's lines.

## Files

- `cli.ts`, `index.ts`: the command line.
- `pack.ts`: reading the lines, packing, the differences and the generated modules.
- `measure-block-states.test.ts`: the packer's tests and the check that the committed modules are what their sweeps pack to.
