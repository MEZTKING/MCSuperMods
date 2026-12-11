/**
 * The command table of the add-on facts (ADR 0155 D13 and A10), the same file in both built-in
 * targets (their command trees have the same 94 roots). The rows here are what the spike B1300
 * found from Microsoft's command reference (2026-03-10): each Java root with a Bedrock root of
 * the same name (47 with `tp`, an alias of `teleport`), each without one, and the parts of
 * `execute` and `place` Bedrock lacks. A root of the same name is necessary, not enough: the
 * command translator's rows with their argument rewrites complete the table (B1309), and until
 * then a row with no rewrites names a root only.
 */
import type { BedrockCommandFacts, BedrockCommandRow } from '@msm/plugin-api';

/** Space-separated words, as a list. */
function words(text: string): string[] {
  return text.split(' ').filter((word) => word !== '');
}

/** Bedrock's documented command roots. */
const ROOTS = words(
  'aimassist allowlist camera camerashake changesetting clear clearspawnpoint clone ' +
    'controlscheme damage daylock deop dialogue difficulty effect enchant event execute fill fog ' +
    'function gamemode gamerule gametest give help hud inputpermission kick kill list locate loot ' +
    'me mobevent music op packstack particle permission place playanimation playsound project ' +
    'recipe reload reloadconfig reloadpacketlimitconfig replaceitem ride save say schedule ' +
    'scoreboard script scriptevent sendshowstoreoffer setblock setmaxplayers setworldspawn ' +
    'spawnpoint spreadplayers stop stopsound structure summon tag teleport tell tellraw testfor ' +
    'testforblock testforblocks tickingarea time title titleraw toggledownfall transfer weather ' +
    'wsserver xp',
);

/** Java roots with a Bedrock root of the same name (`tp` is Bedrock's alias of `teleport`). */
const SAME = words(
  'clear clone damage deop difficulty effect enchant execute fill function gamemode gamerule ' +
    'give help kick kill list locate loot me op particle place playsound recipe reload ride say ' +
    'schedule scoreboard setblock setworldspawn spawnpoint spreadplayers stop stopsound summon ' +
    'tag teleport tell tellraw time title tp transfer weather xp',
);

/** Java roots without one. */
const NONE = words(
  'advancement attribute ban ban-ip banlist bossbar compute data datapack debug defaultgamemode ' +
    'dialog experience fetchprofile fillbiome forceload item jfr msg pardon pardon-ip perf ' +
    'posteffect publish random return rotate save-all save-off save-on seed setidletimeout ' +
    'spectate stopwatch swing team teammsg test tick tm trigger unpublish version w waypoint ' +
    'whitelist worldborder',
);

/**
 * Parts of a root of the same name that Bedrock lacks: `execute` has no `on`, `store`, `summon`,
 * `if data` or `if predicate`; `place` places features and jigsaws, not templates.
 */
const PARTS = words(
  'execute.if.data execute.if.predicate execute.on execute.store execute.summon ' +
    'execute.unless.data execute.unless.predicate place.template',
).map((path) => path.split('.').join(' '));

const ROWS: BedrockCommandRow[] = [
  ...SAME.map((root) => ({ java: root, bedrock: root === 'tp' ? 'teleport' : root, rewrites: [] })),
  ...[...NONE, ...PARTS].map(
    (java): BedrockCommandRow => ({ java, bedrock: null, rewrites: [], reason: 'no-command' }),
  ),
].sort((a, b) => (a.java < b.java ? -1 : a.java > b.java ? 1 : 0));

/** The command facts. */
export const COMMANDS: BedrockCommandFacts = { roots: ROOTS, rows: ROWS };
