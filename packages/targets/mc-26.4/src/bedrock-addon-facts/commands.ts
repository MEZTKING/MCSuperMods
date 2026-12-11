/**
 * The command table of the add-on facts (ADR 0155 D13 and A10), the same file in both built-in
 * targets (their command trees have the same 94 roots). The root rows are what the spike B1300
 * found from Microsoft's command reference (2026-03-10): each Java root with a Bedrock root of
 * the same name (47 with `tp`, an alias of `teleport`), each without one, and the parts of
 * `execute` and `place` Bedrock lacks. A root of the same name is necessary, not enough: the
 * form rows below (B1309) are the only lines the command translator carries, each with its
 * Bedrock form and the rewrite of each argument; a line no form row matches is not carried.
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

/**
 * The forms the translator carries (B1309, ADR 0155 D13 and A10): `[java, bedrock, rewrites]`.
 *
 * `java` is a path of the Java command tree, written as Minecraft's usage writes it and walked
 * down each target's vendored `commands.json` by `all/test/bedrock-commands.test.ts`: a literal;
 * `a|b` one of these literals; `<name>` the argument node of that name; `[<name>]` or `[a|b]`
 * the same, optional (only at the end, each after an executable node); `...` the rest of
 * `/execute` (the node redirects to `execute`). `rewrites` names the rewrite of each `<name>`, in
 * order (a choice of literals is copied as written).
 *
 * `bedrock` is the Bedrock line: a literal, or `$n` the n-th slot (arguments and choices, in
 * order) as rewritten; `$n:s` a block's states (`["key"=value]`, nothing when it has none),
 * `$n:d` an item's data value when it is not 0, `$n:c` the data value `/clear` takes (the item's
 * own when its Bedrock name has several, else -1, any); `$n|v` writes `v` when the slot is
 * absent; a slot absent without one ends the line there; a trailing `?` drops the word when
 * nothing follows it; text after the slot is written after it (`$2L`).
 *
 * Bedrock's forms are read from Microsoft's command reference (learn.microsoft.com, CC BY 4.0)
 * and the command forms of `@minecraft/bedrock-schemas` 1.26.60 (MIT), names only.
 */
const FORMS: readonly (readonly [string, string, string])[] = [
  [
    'clear [<targets>] [<item>] [<maxCount>]',
    'clear $1 $2 $2:c $3',
    'targets item_predicate count',
  ],
  [
    'clone <begin> <end> <destination> [masked|replace] [force|move|normal]',
    'clone $1 $2 $3 $4 $5',
    'pos pos pos',
  ],
  [
    'clone <begin> <end> <destination> filtered <filter> [force|move|normal]',
    'clone $1 $2 $3 filtered $5|normal $4',
    'pos pos pos block_predicate',
  ],
  ['damage <target> <amount>', 'damage $1 $2', 'targets count'],
  ['difficulty easy|hard|normal|peaceful', 'difficulty $1', ''],
  ['effect clear [<targets>] [<effect>]', 'effect $1|@s clear $2', 'targets effect'],
  [
    'effect give <targets> <effect> [<seconds>] [<amplifier>] [<hideParticles>]',
    'effect $1 $2 $3 $4 $5',
    'targets effect count count bool',
  ],
  [
    'effect give <targets> <effect> infinite [<amplifier>] [<hideParticles>]',
    'effect $1 $2 infinite $3 $4',
    'targets effect count bool',
  ],
  ['enchant <targets> <enchantment> [<level>]', 'enchant $1 $2 $3', 'targets enchantment count'],
  ['execute align <axes> ...', 'execute align $1 ...', 'swizzle'],
  ['execute anchored <anchor> ...', 'execute anchored $1 ...', 'anchor'],
  ['execute as <targets> ...', 'execute as $1 ...', 'targets'],
  ['execute at <targets> ...', 'execute at $1 ...', 'targets'],
  ['execute facing <pos> ...', 'execute facing $1 ...', 'pos'],
  [
    'execute facing entity <targets> <anchor> ...',
    'execute facing entity $1 $2 ...',
    'targets anchor',
  ],
  [
    'execute if|unless block <pos> <block> ...',
    'execute $1 block $2 $3 ...',
    'pos block_predicate',
  ],
  [
    'execute if|unless blocks <start> <end> <destination> all|masked ...',
    'execute $1 blocks $2 $3 $4 $5 ...',
    'pos pos pos',
  ],
  ['execute if|unless entity <entities> ...', 'execute $1 entity $2 ...', 'targets'],
  [
    'execute if|unless score <target> <targetObjective> <|<=|=|>|>= <source> <sourceObjective> ...',
    'execute $1 score $2 $3 $4 $5 $6 ...',
    'holder objective holder objective',
  ],
  [
    'execute if|unless score <target> <targetObjective> matches <range> ...',
    'execute $1 score $2 $3 matches $4 ...',
    'holder objective range',
  ],
  ['execute in <dimension> ...', 'execute in $1 ...', 'dimension'],
  ['execute positioned <pos> ...', 'execute positioned $1 ...', 'pos'],
  ['execute positioned as <targets> ...', 'execute positioned as $1 ...', 'targets'],
  ['execute rotated <rot> ...', 'execute rotated $1 ...', 'rotation'],
  ['execute rotated as <targets> ...', 'execute rotated as $1 ...', 'targets'],
  ['execute run <command>', 'execute run $1', 'command'],
  [
    'fill <from> <to> <block> [destroy|hollow|keep|outline|replace]',
    'fill $1 $2 $3 $3:s $4',
    'pos pos block',
  ],
  [
    'fill <from> <to> <block> replace <filter>',
    'fill $1 $2 $3 $3:s replace $4',
    'pos pos block block_predicate',
  ],
  ['function <name>', 'function $1', 'function'],
  ['gamemode <gamemode> [<target>]', 'gamemode $1 $2', 'game_mode targets'],
  ['give <targets> <item> [<count>]', 'give $1 $2 $3|1? $2:d', 'targets item count'],
  ['kill [<targets>]', 'kill $1', 'targets'],
  ['me <action>', 'me $1', 'message'],
  // Bedrock's ride modes by Microsoft's command reference (verify at implementation).
  ['ride <target> dismount', 'ride $1 stop_riding', 'targets'],
  ['ride <target> mount <vehicle>', 'ride $1 start_riding $2', 'targets targets'],
  ['say <message>', 'say $1', 'message'],
  // Bedrock's /playsound has no source (a sound's category is set where it is defined), so the
  // source is not written; with no targets Java plays to the one running it, written `@s`.
  [
    'playsound <sound> [ambient|block|hostile|master|music|neutral|player|record|ui|voice|weather] [<targets>] [<pos>] [<volume>] [<pitch>] [<minVolume>]',
    'playsound $1 $3|@s $4 $5 $6 $7',
    'sound targets pos volume float float',
  ],
  ['schedule clear <function>', 'schedule delay clear $1', 'function'],
  [
    'schedule function <function> <time> [append|replace]',
    'schedule delay add $1 $2 $3|replace',
    'function duration',
  ],
  [
    'scoreboard objectives add <objective> <criteria> [<displayName>]',
    'scoreboard objectives add $1 $2 $3',
    'objective criterion plain_text',
  ],
  ['scoreboard objectives remove <objective>', 'scoreboard objectives remove $1', 'objective'],
  [
    'scoreboard objectives setdisplay <slot> [<objective>]',
    'scoreboard objectives setdisplay $1 $2',
    'display_slot objective',
  ],
  [
    'scoreboard players add|remove|set <targets> <objective> <score>',
    'scoreboard players $1 $2 $3 $4',
    'holder objective int',
  ],
  [
    'scoreboard players operation <targets> <targetObjective> <operation> <source> <sourceObjective>',
    'scoreboard players operation $1 $2 $3 $4 $5',
    'holder objective operation holder objective',
  ],
  [
    'scoreboard players reset <targets> [<objective>]',
    'scoreboard players reset $1 $2',
    'holder objective',
  ],
  ['setblock <pos> <block> [destroy|keep|replace]', 'setblock $1 $2 $2:s $3', 'pos block'],
  ['setworldspawn [<pos>]', 'setworldspawn $1', 'pos'],
  ['spawnpoint [<targets>] [<pos>]', 'spawnpoint $1 $2', 'targets pos'],
  [
    'spreadplayers <center> <spreadDistance> <maxRange> <respectTeams> <targets>',
    'spreadplayers $1 $2 $3 $5',
    'vec2 float float no targets',
  ],
  [
    'spreadplayers <center> <spreadDistance> <maxRange> under <maxHeight> <respectTeams> <targets>',
    'spreadplayers $1 $2 $3 $6 $4',
    'vec2 float float int no targets',
  ],
  ['summon <entity> [<pos>]', 'summon $1 $2', 'entity_type pos'],
  ['tag <targets> add|remove <name>', 'tag $1 $2 $3', 'targets word'],
  ['tag <targets> list', 'tag $1 list', 'targets'],
  ['tell <targets> <message>', 'tell $1 $2', 'targets message'],
  ['tellraw <targets> <message>', 'tellraw $1 $2', 'targets text'],
  ['time add <time>', 'time add $1', 'ticks'],
  ['time query gametime', 'time query gametime', ''],
  ['time set <time>', 'time set $1', 'ticks'],
  ['time set <timemarker>', 'time set $1', 'time_marker'],
  ['title <targets> actionbar|subtitle|title <title>', 'titleraw $1 $2 $3', 'targets text'],
  ['title <targets> clear|reset', 'title $1 $2', 'targets'],
  [
    'title <targets> times <fadeIn> <stay> <fadeOut>',
    'title $1 times $2 $3 $4',
    'targets ticks ticks ticks',
  ],
  ['weather clear|rain|thunder', 'weather $1', ''],
  // `tp` is Java's alias of `teleport`; both read the same.
  ...['teleport', 'tp'].flatMap((root): [string, string, string][] => [
    [`${root} <destination>`, 'teleport $1', 'targets'],
    [`${root} <location>`, 'teleport $1', 'pos'],
    [`${root} <targets> <destination>`, 'teleport $1 $2', 'targets targets'],
    [`${root} <targets> <location>`, 'teleport $1 $2', 'targets pos'],
    [`${root} <targets> <location> <rotation>`, 'teleport $1 $2 $3', 'targets pos rotation'],
    [
      `${root} <targets> <location> facing <facingLocation>`,
      'teleport $1 $2 facing $3',
      'targets pos pos',
    ],
  ]),
  // `xp` is Java's alias of `experience`; Bedrock adds levels with an `L` after the number and
  // takes no points below 0.
  ...['experience', 'xp'].flatMap((root): [string, string, string][] => [
    [`${root} add <target> <amount> [points]`, 'xp $2 $1', 'targets count'],
    [`${root} add <target> <amount> levels`, 'xp $2L $1', 'targets int'],
  ]),
];

const ROWS: BedrockCommandRow[] = [
  ...SAME.map((root) => ({ java: root, bedrock: root === 'tp' ? 'teleport' : root, rewrites: [] })),
  ...[...NONE, ...PARTS].map(
    (java): BedrockCommandRow => ({ java, bedrock: null, rewrites: [], reason: 'no-command' }),
  ),
  ...FORMS.map(([java, bedrock, rewrites]) => ({ java, bedrock, rewrites: words(rewrites) })),
].sort((a, b) => (a.java < b.java ? -1 : a.java > b.java ? 1 : 0));

/** The command facts. */
export const COMMANDS: BedrockCommandFacts = { roots: ROOTS, rows: ROWS };
