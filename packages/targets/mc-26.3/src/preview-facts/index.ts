/**
 * The facts Try it plays vanilla blocks, items and mobs by (ADR 0147 D16 as amended by A18,
 * plugin API `PreviewFacts`), loaded on first use through `Target.loadPreviewFacts` so the
 * tables stay out of every start-up bundle.
 *
 * `measured.generated.ts` holds what `BlockStateSweepParityTest` read on this target's game
 * (`measured.jsonl` beside it, checked against the game by the parity build's
 * `blockStateSweepParity`), packed and deflated by `node tools/measure-block-states/index.ts`;
 * never edit it by hand. `unpack.ts` is the same file in every built-in target.
 */
import type { PreviewFacts } from '@msm/plugin-api';
import { MEASURED } from './measured.generated';
import { inflateJson, type PackedPreviewFacts, unpackPreviewFacts } from './unpack';

let loaded: Promise<PreviewFacts> | undefined;

/** This target's preview facts; every call gives the same promise. */
export function loadPreviewFacts(): Promise<PreviewFacts> {
  loaded ??= inflateJson(MEASURED).then((packed) =>
    unpackPreviewFacts(packed as PackedPreviewFacts),
  );
  return loaded;
}
