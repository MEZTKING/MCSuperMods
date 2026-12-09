/**
 * The facts Try it plays vanilla blocks, items and mobs by (ADR 0147 D16 as amended by A18,
 * plugin API `PreviewFacts`), loaded on first use through `Target.loadPreviewFacts` so the
 * tables stay out of every start-up bundle.
 *
 * `measured.generated.ts` holds what `BlockStateSweepParityTest` read on this target's game
 * (`measured.jsonl` beside it, checked against the game by the parity build's
 * `blockStateSweepParity`), packed and deflated by `node tools/measure-block-states/index.ts`;
 * never edit it by hand. `unpack.ts` is the same file in every built-in target. Since plugin API
 * 1.48.0 the facts also carry `solidFlips`, item frames' flip list (`solid-flips.ts`), and
 * `frames`, item frames by hand (`frames.ts`).
 */
import type { PreviewFacts } from '@msm/plugin-api';
import { itemFrameHandFacts } from './frames';
import { MEASURED } from './measured.generated';
import { expandFlips, SOLID_FLIPS } from './solid-flips';
import { inflateJson, type PackedPreviewFacts, unpackPreviewFacts } from './unpack';

let loaded: Promise<PreviewFacts> | undefined;

/**
 * The flip list of item frames' hanging rule (`solid-flips.ts`, the B1184 probe's R41; plugin API
 * 1.48.0), namespaced as the block rows are.
 */
function solidFlips(): string[] {
  return expandFlips(SOLID_FLIPS).map((id) => `minecraft:${id}`);
}

/** This target's preview facts; every call gives the same promise. */
export function loadPreviewFacts(): Promise<PreviewFacts> {
  loaded ??= inflateJson(MEASURED).then((packed) => ({
    ...unpackPreviewFacts(packed as PackedPreviewFacts),
    solidFlips: solidFlips(),
    frames: itemFrameHandFacts,
  }));
  return loaded;
}
