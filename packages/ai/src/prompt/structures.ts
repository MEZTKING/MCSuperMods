/**
 * The structures live views topic (Live views 4, B644; ADR 0122): Assemble from here, the
 * assembled jigsaw structure with Walk in it, the processor list view, and the limits 4L1 to 4L9
 * in plain words. Only labels and limits: the helper cannot see a view, so it never says what an
 * assembly came out as.
 *
 * The app's truth test (`app/test/ai-prompt-truth.structures.test.ts`) pins every quoted label
 * against the components' source and the piece limit against the view's constant.
 */

/** Every label the paragraph quotes, as the app shows it. */
export const STRUCTURES_PROMPT_LABELS = Object.freeze({
  assemble: 'Assemble from here',
  seeAssembled: 'See it assembled',
  depth: 'How deep',
  seed: 'Seed',
  newSeed: 'New seed',
  play: 'Play',
  step: 'Step',
  walkIn: 'Walk in it',
  buildings: 'One of my buildings',
  worldgen: 'My world generation',
  tryProcessors: 'Try a processor list on it',
  swipe: 'Swipe line',
  raise: 'Raise the limit',
  building: 'A building your pools can make. The one in your world will differ.',
});

/** The piece limit an assembly stops at until it is raised (`DEFAULT_PIECE_LIMIT`, 4L9). */
export const STRUCTURES_PROMPT_PIECE_LIMIT = 500;

const L = STRUCTURES_PROMPT_LABELS;

export const STRUCTURES_VIEWS = `- Live views of structures, about right: a template pool's Preview (and the Template Pool Studio's "${L.seeAssembled}") is "${L.assemble}": a start piece and what joins to it, "${L.depth}", a "${L.seed}" with "${L.newSeed}", "${L.play}", "${L.step}" (one piece more) and each piece that did not fit with why; a jigsaw structure assembles whole, and its "${L.walkIn}" opens it in Try it (also under "${L.buildings}"; "${L.worldgen}" stands buildings at the markers). A processor list's Preview, or the Structure Studio's "${L.tryProcessors}", shows a building before and after across a "${L.swipe}". Limits: "${L.building}"; only jigsaw structures assemble; Minecraft's own pieces need the Minecraft folder set up; the flat floor ignores terrain matching; pieces grow by the parent jigsaw's placement priority; it stops at ${STRUCTURES_PROMPT_PIECE_LIMIT} pieces ("${L.raise}"); some processors are only in the game; containers stay empty, mobs left out.`;
