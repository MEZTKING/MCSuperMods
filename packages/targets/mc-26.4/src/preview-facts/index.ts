/**
 * The facts Try it plays vanilla blocks, items and mobs by (ADR 0147 D16 as amended by A18,
 * plugin API `PreviewFacts`), loaded on first use through `Target.loadPreviewFacts` so the
 * tables stay out of every start-up bundle.
 *
 * This target's facts are differences from the previous target's (`measured.generated.ts`,
 * from what `BlockStateSweepParityTest` read on this target's game, `measured.jsonl` beside it,
 * checked against the game by the parity build's `blockStateSweepParity`), applied here to the
 * previous target's packed facts. A target may not import another target, so
 * `base.generated.ts` is a byte-for-byte copy of the previous target's `measured.generated.ts`;
 * both are written by `node tools/measure-block-states/index.ts` (never edit them by hand), and
 * `unpack.ts` is the same file in every built-in target. The sound types are this target's sound
 * sets (`blocks.soundSetEvents`), which the sweep's sets equal (a target test checks them); the
 * loader in `../index.ts` passes them in, so `../sound-sets` stays in the target's own chunk and
 * is not split into one of its own beside this chunk. Since plugin API 1.48.0 the facts also
 * carry `solidFlips`, item frames' flip list (`solid-flips.ts`), and `frames`, item frames by
 * hand (`frames.ts`).
 *
 * Measured again on the 26.4 release (2026-12-08, Mojang's version manifest) by plan brief B1214 on
 * 2026-12-10 (ADR 0149 D2; `docs/reference/spikes/b1214/README.md`): `blockStateSweepParity` read
 * every block state and item on the release's server (`measured.jsonl`, rewritten with
 * `-PupdateBlockStates`, then packed by the tool): against snapshot-7 one sound type was added,
 * `fire` (breaking `block.fire.extinguish`, the rest wool's), and `fire` and `soul_fire` use it in
 * place of `wool`; nothing else moved.
 */
import type { PreviewFacts, SoundSetFacts } from '@msm/plugin-api';
import { MEASURED } from './base.generated';
import { itemFrameHandFacts } from './frames';
import { DIFFERENCES } from './measured.generated';
import { expandFlips, SOLID_FLIPS } from './solid-flips';
import {
  applyDifferences,
  inflateJson,
  type PackedPreviewDifferences,
  type PackedPreviewFacts,
  unpackPreviewFacts,
} from './unpack';

let loaded: Promise<PreviewFacts> | undefined;

/**
 * The flip list of item frames' hanging rule (`solid-flips.ts`, the B1184 probe's R41; plugin API
 * 1.48.0), namespaced as the block rows are.
 */
function solidFlips(): string[] {
  return expandFlips(SOLID_FLIPS).map((id) => `minecraft:${id}`);
}

/** This target's preview facts, with `soundSets` as their sound types; every call gives the same promise. */
export function loadPreviewFacts(
  soundSets: Readonly<Record<string, SoundSetFacts>>,
): Promise<PreviewFacts> {
  loaded ??= Promise.all([inflateJson(MEASURED), inflateJson(DIFFERENCES)]).then(
    ([base, differences]) => ({
      ...unpackPreviewFacts(
        applyDifferences(base as PackedPreviewFacts, differences as PackedPreviewDifferences),
        soundSets,
      ),
      solidFlips: solidFlips(),
      frames: itemFrameHandFacts,
    }),
  );
  return loaded;
}
