/**
 * The runtime's loader seam calls (ADR 0159 D2, B1404) put back as the Fabric API calls they make,
 * for the tests that compare the eject's own classes with the runtime's line by line: the eject is
 * a Fabric project and still calls Fabric API in place (ADR 0157), so each seam call here has the
 * Fabric text it stood for before the seam move. Imports and comments are not compared, so only
 * the calls are rewritten. It lives with the Java project's fixtures so that `tools/new-target
 * --older` removes it with them.
 */

const CALLS: readonly (readonly [RegExp, string])[] = [
  // Attachments: the type, its registration (with copyOnDeath when the last argument is true) and its use.
  [/\bAttachments\.Type</g, 'AttachmentType<'],
  [
    /\bAttachments\.persistent\((\w+),(\s+)([\s\S]*?), true\);/g,
    'AttachmentRegistry.create($1,$2builder -> builder.persistent($3).copyOnDeath());',
  ],
  [
    /\bAttachments\.persistent\((\w+),(\s+)([\s\S]*?), false\);/g,
    'AttachmentRegistry.create($1,$2builder -> builder.persistent($3));',
  ],
  [/\bAttachments\.getOrElse\((\w+), /g, '$1.getAttachedOrElse('],
  [/\bAttachments\.set\((\w+), /g, '$1.setAttached('],
  [/\bAttachments\.remove\((\w+), /g, '$1.removeAttached('],
  // Interaction, EntityEvents and Lifecycle: Fabric's events.
  [/\bInteraction\.useBlock\(/g, 'UseBlockCallback.EVENT.register('],
  [/\bInteraction\.useItem\(/g, 'UseItemCallback.EVENT.register('],
  [/\bEntityEvents\.loaded\(/g, 'ServerEntityEvents.ENTITY_LOAD.register('],
  [/\bLifecycle\.serverStarting\(/g, 'ServerLifecycleEvents.SERVER_STARTING.register('],
  // ModFiles: Fabric Loader's mod containers.
  [/\bOptional<ModFiles\.Mod>/g, 'Optional<ModContainer>'],
  [/\bModFiles\.get\(/g, 'FabricLoader.getInstance().getModContainer('],
  [/\.get\(\)\.find\(/g, '.get().findPath('],
];

/** `source` with the runtime's loader seam calls rewritten to the Fabric calls they make. */
export function asFabricCalls(source: string): string {
  let text = source;
  for (const [from, to] of CALLS) text = text.replace(from, to);
  return text;
}
