/**
 * Locations of the vendored data for this target. Consumers read these with their own file
 * access; `@msm/core` and `@msm/schemas` never read files themselves.
 *
 * The files under `vendor/` are regenerated only by `tools/sync-mcdoc` and `tools/sync-mcmeta`,
 * and those under `vendor/changes/` only by `tools/diff-targets` (through `tools/new-target
 * --older`): this target's change set from `mc-1.21.11`, kept as vendored data and read by
 * `target.loadChanges` (ADR 0158 A6, B1381). Its additions list
 * (`vendor/changes/generated.additions.json`) has no key: nothing reads it at run time, so the
 * app's build leaves it out.
 */
export const vendored = {
  /** Spyglass symbol export of vanilla-mcdoc at `target.mcdocRef`. */
  vanillaMcdocSymbols: new URL('../vendor/vanilla-mcdoc/symbols.json', import.meta.url),
  /** misode/mcmeta `version.json` from the `<mcmetaRef>-summary` tag. */
  mcmetaVersion: new URL('../vendor/mcmeta/version.json', import.meta.url),
  /** misode/mcmeta registry contents (ids without namespace) from the summary tag. */
  mcmetaRegistries: new URL('../vendor/mcmeta/registries.json', import.meta.url),
  /** misode/mcmeta Brigadier command tree (`commands/data.min.json`) from the summary tag. */
  mcmetaCommands: new URL('../vendor/mcmeta/commands.json', import.meta.url),
  /** misode/mcmeta block states, `[properties, defaults]` per block (`blocks/data.min.json`). */
  mcmetaBlocks: new URL('../vendor/mcmeta/blocks.json', import.meta.url),
  /** The generated half of the change set from `mc-1.21.11`, as `tools/diff-targets` wrote it. */
  changesGenerated: new URL('../vendor/changes/generated.json', import.meta.url),
  /** The vanilla files that changed since `mc-1.21.11` (paths only), from the same run. */
  changesVanillaFiles: new URL('../vendor/changes/generated.vanilla-files.json', import.meta.url),
} as const;
