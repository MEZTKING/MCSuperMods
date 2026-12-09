/**
 * The safety net under the Rules profile (B1106b): what a rule book's Paper script reads on its
 * event objects, against `api/rules-script-profile.json`, the part of the Script API a Paper
 * server's script host has. The host checks a book when its first event comes and refuses the
 * whole book for one member it lacks, so every other rule of the book stops too; the overlay
 * runs this check at export time instead and leaves out only the rules that read such a member,
 * each with a plain reason (`paperProfileNeeds`), as every other rule left out on Paper is.
 *
 * Read are the handlers the script builder writes, `msm.events.on("<event>", (e) => {` and
 * `msm.actions.define("<handler>", (e) => {`, each closed by a line that starts with `}`: every
 * `e.<member>` read in a handler (string literals and comments taken out) is checked against the
 * handler's event type and what it extends. A line that ends in `// rule:<key>` is that rule's;
 * any other line of a handler (its head: the subject's filter, the actors) is every rule's of it.
 * A command's arguments are read behind a helper (`commandArgs(e)` reads `e.args`), which the
 * host has beside the profile (B1100's extras), so that read is not one this check sees.
 *
 * The profile test (`test/rules-profile.test.ts`) compiles every part in each shape and keeps the
 * profile equal to what the compiler writes, so with a whole profile this check finds nothing; it
 * is there for the part that test did not try.
 */
import PROFILE from '../../api/rules-script-profile.json' with { type: 'json' };

/** The profile's shape: the events, globals and members a Paper script may use. */
export interface RulesScriptProfile {
  readonly events: readonly string[];
  readonly members: Readonly<Record<string, readonly string[]>>;
}

/** The profile as committed. */
export const RULES_SCRIPT_PROFILE: RulesScriptProfile = PROFILE;

/**
 * The type of each event a Paper script may listen for, as `script-api-v1.json` names it (the
 * profile test holds the two equal). Every one extends `GameEvent`.
 */
export const PAPER_EVENT_TYPES: Readonly<Record<string, string>> = Object.freeze({
  'block.break': 'BlockBreakEvent',
  'block.interact': 'BlockInteractEvent',
  'block.place': 'BlockPlaceEvent',
  command: 'CommandEvent',
  'entity.death': 'EntityDeathEvent',
  'entity.hurt': 'EntityHurtEvent',
  'entity.interact': 'EntityInteractEvent',
  'item.crafted': 'ItemCraftedEvent',
  'item.picked_up': 'ItemPickedUpEvent',
  'item.use': 'ItemUseEvent',
  'player.advancement': 'PlayerAdvancementEvent',
  'player.ate': 'PlayerAteEvent',
  'player.changeDimension': 'PlayerChangeDimensionEvent',
  'player.chat': 'PlayerChatEvent',
  'player.join': 'PlayerJoinEvent',
  'player.leave': 'PlayerLeaveEvent',
  'player.respawn': 'PlayerRespawnEvent',
  'player.slept': 'PlayerSleptEvent',
  'player.tick': 'PlayerTickEvent',
  'player.woke': 'PlayerWokeEvent',
  'server.started': 'ServerStartedEvent',
  'server.tick': 'ServerTickEvent',
  'world.explosion': 'ExplosionEvent',
});

/** What every event type extends. */
const GAME_EVENT = 'GameEvent';
/** The type a `run_script` handler's event has. */
const ACTION_EVENT = 'ActionEvent';

const EVENT_HANDLER = /^msm\.events\.on\(("(?:[^"\\]|\\.)*"), \(e\) => \{$/;
const ACTION_HANDLER = /^msm\.actions\.define\(.*, \(e\) => \{$/;
const RULE_MARKER = / \/\/ rule:(\S+)$/;
const STRING = /"(?:[^"\\]|\\.)*"/g;
const EVENT_READ = /(?<![\w$.])e\.([A-Za-z_$][\w$]*)/g;

/** Why a rule that reads `what` is left out on a Paper server, in plain words. */
export const paperProfileNeeds = (what: string): string =>
  `This rule needs MSM's Fabric mod: it reads ${what}, which a Paper server does not have yet.`;

/**
 * The rules of one book's Paper script that read something the profile lacks, by rule key, each
 * with the first such read (`PlayerAteEvent.item`, or `the event "block.step"`). Empty when the
 * script reads only what the profile has.
 */
export function paperScriptOutsideProfile(
  lines: readonly string[],
  profile: RulesScriptProfile = RULES_SCRIPT_PROFILE,
): Map<string, string> {
  const out = new Map<string, string>();
  const has = (type: string, member: string): boolean =>
    profile.members[type]?.includes(member) === true ||
    (type !== GAME_EVENT && profile.members[GAME_EVENT]?.includes(member) === true);

  /** The handler being read: its type (undefined for an event outside the profile). */
  let handler: { type: string | undefined; event: string; head: string[]; rules: string[] } | null =
    null;
  const close = (): void => {
    if (handler === null) return;
    for (const key of handler.rules) {
      const first = handler.head[0];
      if (first !== undefined && !out.has(key)) out.set(key, first);
    }
    handler = null;
  };
  const read = (code: string): string | undefined => {
    if (handler === null) return undefined;
    if (handler.type === undefined) return `the event ${handler.event}`;
    const plain = code.replace(STRING, '""').replace(/\/\/.*$/, '');
    for (const match of plain.matchAll(EVENT_READ)) {
      const member = match[1] as string;
      if (!has(handler.type, member)) return `${handler.type}.${member}`;
    }
    return undefined;
  };

  for (const line of lines) {
    const event = EVENT_HANDLER.exec(line);
    if (event !== null) {
      close();
      const name = JSON.parse(event[1] as string) as string;
      const known = profile.events.includes(name) ? PAPER_EVENT_TYPES[name] : undefined;
      handler = { type: known, event: `"${name}"`, head: [], rules: [] };
      continue;
    }
    if (ACTION_HANDLER.test(line)) {
      close();
      handler = { type: ACTION_EVENT, event: ACTION_EVENT, head: [], rules: [] };
      continue;
    }
    if (handler === null) continue;
    if (line.startsWith('}')) {
      close();
      continue;
    }
    const marker = RULE_MARKER.exec(line);
    if (marker === null) {
      const what = read(line);
      if (what !== undefined) handler.head.push(what);
      continue;
    }
    const key = marker[1] as string;
    if (!handler.rules.includes(key)) handler.rules.push(key);
    const what = read(line.slice(0, marker.index));
    if (what !== undefined && !out.has(key)) out.set(key, what);
  }
  close();
  return out;
}
