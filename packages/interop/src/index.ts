/**
 * `@msm/interop`: Blockbench, NBT and Minecraft installation access.
 *
 * Phase 1 provides `minecraft-install/` (locate the game directory, list installed versions,
 * extract preview assets into the cache, ADR 0011), `launchers/` (game locations across the
 * official launcher, Prism/MultiMC and CurseForge instances, ADR 0019), a PNG header reader and
 * (Phase 3) `nbt/` (`readLevelName` for `level.dat`) and (Phase 4) `fabric/` (Test in Minecraft:
 * mods-folder installs, the managed Prism instance, Fabric API download cache, launch
 * arguments; ADR 0026 D5) and (Phase 5) `blockbench/` (`.bbmodel` to GeckoLib geometry and
 * animations, the `blockbench` importer; ADR 0029 D3) and `world/` (a read-only area of a save's
 * Overworld for Try it; ADR 0087) and `instances/` (run recipes and the managed instances of
 * every purpose; ADR 0133) and `server/` (the local server; ADR 0133 D7) and `bedrock/` (reading
 * Bedrock worlds and `.mcworld`; ADR 0146 D5; Bedrock packs in `bedrock/packs/`, ADR 0151 R4,
 * exported from here so `bedrock/index.ts` keeps its own closure) and `git/` (a project's git
 * history, read only; ADR 0153 D8). This entry point stays free of Node built-ins; the
 * Node adapter lives under `@msm/interop/node`.
 */

export * from './bedrock/index';
export * from './bedrock/packs/index';
export * from './blockbench/index';
export * from './convert/index';
export * from './fabric/index';
export * from './git/index';
export * from './instances/index';
export * from './launchers/index';
export * from './minecraft-install/index';
export * from './modrinth/index';
export * from './nbt/index';
export * from './packs/index';
export { PngFormatError, type PngHeader, readPngHeader } from './png';
export * from './server/index';
export * from './world/index';
