/**
 * Commands (ADR 0096 D1, D6): `ModCommands.java`, one Brigadier tree per command literal (the
 * name and each alias) registered through Fabric's `CommandRegistrationCallback` (which runs again
 * on every `/reload`; the command trees are then sent to every player, B440 S8). Each argument's
 * Brigadier type follows the target's `TargetFacts.commands.argumentTypes` (its seam
 * `JavaSeams.commands.argumentTypes`, checked against the facts by the target's test); optional
 * arguments end the command, so every node from the last required one on runs it. The permission
 * level is written by the seam `JavaSeams.commands.permission`.
 *
 * Running a command: the arguments are written to command storage `<mod id>:args` as macro values
 * (`integer` an int, `number` a double, `word` and `text` the text, `boolean` a byte, `player` the
 * player's name (vanilla `give` refuses a UUID for a player, B464a), `entity` the entity's UUID,
 * `players` the names separated by spaces, `position` "x y z",
 * `block_position` "x y z", `item` and `block` the id; the 32 kinds of ADR 0111 D2 as the runtime's
 * `CommandArguments` hands them on: ids for the registry kinds, `#tag` for the tag kinds, ticks for
 * `time`, "yaw pitch" for `rotation`, the name for teams, objectives, score holders and game modes,
 * `#RRGGBB`, SNBT for `nbt`, the resolved text for `message`, and what was typed for the
 * predicates, `slot`, `text_component`, `int_range` and a dialog or loot table written in place),
 * then `function <id> with storage <mod id>:args`
 * runs as and at the source with permission level 2 (`LevelBasedPermissionSet.GAMEMASTER`); the
 * `event` fires with the source entity as self and other (the player when it is one); `feedback`
 * is sent to the source on success. Macro text is raw, as in vanilla (B440 S8). Every command, an
 * event or script one too, reads its given arguments first, as the runtime's `MsmCommands.run`
 * does, so a value checked only at run time (an unknown dimension) refuses the command.
 *
 * Mojang names.
 *
 * @packageDocumentation
 */

import type { DefinitionInput } from '@msm/plugin-api';
import { eventMethod, eventMethods, fireCall, noteActions, readEvents } from './actions';
import { classPath, type GenerationContext } from './context';
import { identifierExpression, indent, JavaFile, javaString } from './java';
import { checkFormat, type Reader, readDefinition } from './read';
import { scriptingPackage } from './scripts';

/** One argument kind: its Brigadier parser as the facts write it, its Java class, type and value. */
export interface ArgumentKind {
  readonly parser: string;
  readonly properties?: Readonly<Record<string, string>>;
  /** The fully qualified class of the argument type. */
  readonly java: string;
  /** The Brigadier type expression, given the class's simple name and the file (for imports). */
  readonly type: (cls: string, file: JavaFile) => string;
  /**
   * The type expression of a kind that takes `min` and `max` (`integer`, `number`), given the
   * class's simple name and the bounds as written, in place of {@link type} ({@link boundedType}).
   */
  readonly bounded?: (
    cls: string,
    min: number | undefined,
    max: number | undefined,
    file: JavaFile,
  ) => string;
  /**
   * The statements putting the macro value into `args`, given the class's simple name, the
   * argument's name as a Java string literal and the file (for imports).
   */
  readonly put: (cls: string, name: string, file: JavaFile) => string[];
  /**
   * The score holders of a `score_holders` argument for its script value, given the class's simple
   * name and the argument's name as a Java string literal; `<cls>.getNames(context, <name>)` when
   * absent.
   */
  readonly holders?: (cls: string, name: string) => string;
}

/** The statement putting a text macro value `value` into `args` under the Java string literal `name`. */
export const putText = (name: string, value: string): string[] => [
  `args.putString(${name}, ${value});`,
];
/** The simple name of `Registries`, imported into `file`. */
export const registries = (file: JavaFile): string =>
  file.use('net.minecraft.core.registries.Registries');
/** An argument whose macro value is what was typed, after the getter has checked it. */
export const typedAfter =
  (getter: string): ArgumentKind['put'] =>
  (cls, name) => [
    `${cls}.${getter}(context, ${name});`,
    `args.putString(${name}, typed(context, ${name}));`,
  ];

/** A target's argument kinds by MSM's argument type name (`JavaSeams.commands.argumentTypes`). */
export type ArgumentTypes = Readonly<Record<string, ArgumentKind>>;

/** The kinds that take the rest of the line, so they come last (`commands.text-not-last`). */
const REST_OF_LINE = new Set(['text', 'message']);
/** The helper each kind's value needs in `ModCommands`. */
const HELPERS: Readonly<Record<string, 'vec' | 'blockPos' | 'rotation' | 'typed' | 'noStructure'>> =
  {
    position: 'vec',
    block_position: 'blockPos',
    rotation: 'rotation',
    item_predicate: 'typed',
    block_predicate: 'typed',
    text_component: 'typed',
    int_range: 'typed',
    slot: 'typed',
    dialog: 'typed',
    loot_table: 'typed',
    structure_or_tag: 'noStructure',
  };

const LITERAL = /^[a-z0-9_]+$/;

interface ArgumentSpec {
  readonly name: string;
  readonly type: string;
  readonly min: number | undefined;
  readonly max: number | undefined;
  readonly optional: boolean;
}

interface CommandSpec {
  readonly input: DefinitionInput;
  readonly reader: Reader;
  readonly literals: readonly string[];
  readonly permission: number;
  readonly arguments: readonly ArgumentSpec[];
  readonly func: string | undefined;
  /** The event's method. */
  readonly event: string | undefined;
  readonly feedback: string | undefined;
}

function readCommand(input: DefinitionInput, types: ArgumentTypes) {
  const reader = readDefinition(input);
  reader.onlyKeys(
    [
      'format',
      'name',
      'aliases',
      'permission',
      'arguments',
      'function',
      'event',
      'feedback',
      'events',
    ],
    'top-level key',
  );
  checkFormat(reader);
  const events = readEvents(reader, 'step_block', true);
  const literals = [reader.requiredString('name'), ...reader.strings('aliases', [])];
  for (const literal of literals) {
    if (!LITERAL.test(literal))
      reader.fail(`command name '${literal}' is not lower case [a-z0-9_]`);
  }
  const permission = reader.integer('permission', 0);
  if (permission < 0 || permission > 4) reader.fail('permission must be 0 to 4');
  const args = reader.objects('arguments').map((arg): ArgumentSpec => {
    arg.onlyKeys(['name', 'type', 'min', 'max', 'optional'], 'argument field');
    const name = arg.requiredString('name');
    if (!LITERAL.test(name)) arg.fail(`argument name '${name}' is not lower case [a-z0-9_]`);
    const type = arg.requiredString('type');
    if (!Object.hasOwn(types, type)) arg.fail(`argument type '${type}' cannot be ejected`);
    return {
      name,
      type,
      min: arg.optionalNumber('min'),
      max: arg.optionalNumber('max'),
      optional: arg.boolean('optional', false),
    };
  });
  const firstOptional = args.findIndex((arg) => arg.optional);
  if (firstOptional >= 0 && args.slice(firstOptional).some((arg) => !arg.optional)) {
    reader.fail('optional arguments come only at the end (commands.optional-not-last)');
  }
  const textAt = args.findIndex((arg) => REST_OF_LINE.has(arg.type));
  if (textAt >= 0 && textAt !== args.length - 1) {
    reader.fail(
      `a ${args[textAt]?.type} argument takes the rest of the line, so it comes last (commands.text-not-last)`,
    );
  }
  const func = reader.optionalString('function');
  const eventId = reader.optionalString('event');
  if (func !== undefined && eventId !== undefined) {
    reader.fail(
      'function and event on one command cannot be ejected (commands.function-and-event)',
    );
  }
  const spec: CommandSpec = {
    input,
    reader,
    literals,
    permission,
    arguments: args,
    func,
    event: eventId === undefined ? undefined : eventMethod(reader, events, eventId),
    feedback: reader.optionalString('feedback'),
  };
  return { spec, events };
}

/** The Brigadier argument type expression of one argument. */
function argumentType(file: JavaFile, arg: ArgumentSpec, types: ArgumentTypes): string {
  const info = types[arg.type] as ArgumentKind;
  const cls = file.use(info.java);
  return info.bounded === undefined
    ? info.type(cls, file)
    : info.bounded(cls, arg.min, arg.max, file);
}

/**
 * A bounded argument type (`integer`, `number`): `<cls>.<method>()` without `min` and `max`, else
 * `<cls>.<method>(<min or lowest>, <max or highest>)`, each bound written by `literal`.
 */
export function boundedType(
  method: string,
  lowest: string,
  highest: string,
  literal: (n: number) => string,
): NonNullable<ArgumentKind['bounded']> {
  return (cls, min, max) =>
    min === undefined && max === undefined
      ? `${cls}.${method}()`
      : `${cls}.${method}(${min === undefined ? lowest : literal(min)}, ${max === undefined ? highest : literal(max)})`;
}

/** The statements putting one argument's macro value into `args`. */
/**
 * The statements putting an argument's script value into `json` (Script API 1.6 `CommandEvent.args`,
 * ADR 0111 D2), as the runtime's `CommandArguments.put` writes it: the macro value where they are
 * the same (read back from `args`), else from the command context again.
 */
function jsonArgument(file: JavaFile, arg: ArgumentSpec, types: ArgumentTypes): string[] {
  const name = javaString(arg.name);
  const info = types[arg.type] as ArgumentKind;
  const cls = (): string => file.use(info.java);
  const jsonArray = (): string => file.use('com.google.gson.JsonArray');
  const array = (values: string[]): string[] => [
    '{',
    `    ${jsonArray()} values = new ${jsonArray()}();`,
    ...values.map((value) => `    ${value}`),
    `    json.add(${name}, values);`,
    '}',
  ];
  switch (arg.type) {
    case 'integer':
    case 'time':
      return [`json.addProperty(${name}, args.getIntOr(${name}, 0));`];
    case 'number':
      return [`json.addProperty(${name}, args.getDoubleOr(${name}, 0.0));`];
    case 'boolean':
      return [`json.addProperty(${name}, args.getBooleanOr(${name}, false));`];
    case 'angle':
      return [`json.addProperty(${name}, args.getFloatOr(${name}, 0.0f));`];
    case 'player':
      // The macro has the name; the script event keeps the UUID (Script API 1.6).
      return [`json.addProperty(${name}, ${cls()}.getPlayer(context, ${name}).getStringUUID());`];
    case 'players':
      return array([
        `${cls()}.getPlayers(context, ${name}).forEach(p -> values.add(p.getName().getString()));`,
      ]);
    case 'score_holders':
      return array([
        `${info.holders?.(cls(), name) ?? `${cls()}.getNames(context, ${name})`}.forEach(h -> values.add(h.getScoreboardName()));`,
      ]);
    case 'position':
      return array([
        `${file.use('net.minecraft.world.phys.Vec3')} pos = ${cls()}.getVec3(context, ${name});`,
        'values.add(pos.x);',
        'values.add(pos.y);',
        'values.add(pos.z);',
      ]);
    case 'block_position':
      return array([
        `${file.use('net.minecraft.core.BlockPos')} pos = ${cls()}.getBlockPos(context, ${name});`,
        'values.add(pos.getX());',
        'values.add(pos.getY());',
        'values.add(pos.getZ());',
      ]);
    case 'rotation':
      // Typed as yaw then pitch; the parsed Vec2 holds the pitch in x and the yaw in y (B525).
      return array([
        `${file.use('net.minecraft.world.phys.Vec2')} rotation = ${cls()}.getRotation(context, ${name}).getRotation(context.getSource());`,
        'values.add(rotation.y);',
        'values.add(rotation.x);',
      ]);
    case 'text_component':
      return [
        `json.addProperty(${name}, ${cls()}.getResolvedComponent(context, ${name}).getString());`,
      ];
    case 'int_range': {
      const object = file.use('com.google.gson.JsonObject');
      return [
        '{',
        `    ${object} range = new ${object}();`,
        `    var bounds = ${cls()}.Ints.getRange(context, ${name}).bounds();`,
        '    bounds.min().ifPresent(min -> range.addProperty("min", min));',
        '    bounds.max().ifPresent(max -> range.addProperty("max", max));',
        `    json.add(${name}, range);`,
        '}',
      ];
    }
    default:
      return [`json.addProperty(${name}, args.getStringOr(${name}, ""));`];
  }
}

function putArgument(file: JavaFile, arg: ArgumentSpec, types: ArgumentTypes): string[] {
  const info = types[arg.type] as ArgumentKind;
  return info.put(file.use(info.java), javaString(arg.name), file);
}
/**
 * Generates `ModCommands.java`; returns its simple name, or `undefined` without commands.
 */
export function generateCommands(context: GenerationContext): string | undefined {
  const commands = context.input.commands ?? [];
  if (commands.length === 0) return undefined;
  const types = context.seams.commands.argumentTypes;
  const parsed = commands.map((command) => readCommand(command, types));
  const file = new JavaFile(
    context.input.javaPackage,
    'the msm/<namespace>/command/*.json definitions',
  );
  const callback = file.use('net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback');
  const lifecycle = file.use('net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents');
  const dispatcherType = file.use('com.mojang.brigadier.CommandDispatcher');
  const contextType = file.use('com.mojang.brigadier.context.CommandContext');
  const source = file.use('net.minecraft.commands.CommandSourceStack');
  const buildContextType = file.use('net.minecraft.commands.CommandBuildContext');
  const commandsType = file.use('net.minecraft.commands.Commands');
  const literalBuilder = file.use('com.mojang.brigadier.builder.LiteralArgumentBuilder');
  const compound = file.use('net.minecraft.nbt.CompoundTag');
  const permissionSet = file.use('net.minecraft.server.permissions.LevelBasedPermissionSet');
  const component = file.use('net.minecraft.network.chat.Component');
  const serverPlayer = file.use('net.minecraft.server.level.ServerPlayer');
  const entityType = file.use('net.minecraft.world.entity.Entity');
  const playerType = file.use('net.minecraft.world.entity.player.Player');
  const blockPosType = file.use('net.minecraft.core.BlockPos');
  const vec3 = file.use('net.minecraft.world.phys.Vec3');
  const syntax = file.use('com.mojang.brigadier.exceptions.CommandSyntaxException');
  const storage = identifierExpression(file, `${context.input.modId}:args`);

  const registrations: string[] = [];
  const builders: string[] = [];
  const runs: string[] = [];
  const allEvents: string[] = [];
  const helpersUsed = new Set<string>();
  parsed.forEach(({ spec, events }, index) => {
    const n = index + 1;
    for (const literal of spec.literals) {
      registrations.push(
        `dispatcher.register(command${n}(${javaString(literal)}, buildContext)); // ${spec.input.id}`,
      );
    }
    const args = spec.arguments;
    // Every node from the last required argument on runs the command.
    const lastRequired = args.reduce((last, arg, i) => (arg.optional ? last : i), -1);
    const runsAt = (count: number) => count - 1 >= lastRequired;
    let chain = '';
    for (let i = args.length - 1; i >= 0; i--) {
      const arg = args[i] as ArgumentSpec;
      const node = `${commandsType}.argument(${javaString(arg.name)}, ${argumentType(file, arg, types)})`;
      const executes = runsAt(i + 1) ? `.executes(context -> run${n}(context, ${i + 1}))` : '';
      chain = `${node}${chain === '' ? '' : `.then(${chain})`}${executes}`;
    }
    const permission =
      spec.permission === 0
        ? ''
        : context.seams.commands.permission(file, commandsType, spec.permission);
    builders.push(
      '',
      `/** {@code /${spec.literals[0]}} (${spec.input.path}), under the literal {@code name}. */`,
      `private static ${literalBuilder}<${source}> command${n}(String name, ${buildContextType} buildContext) {`,
      `    return ${commandsType}.literal(name)${permission}${chain === '' ? '' : `.then(${chain})`}${runsAt(0) ? `.executes(context -> run${n}(context, 0))` : ''};`,
      '}',
    );
    const body: string[] = [`${source} source = context.getSource();`];
    // With scripts (B1013), the arguments also go to the script event `command` and to the
    // command's own event as ActionEvent.args, as the runtime's CommandArguments writes them.
    const scripted = context.scripts.length > 0;
    const jsonObject = scripted ? file.use('com.google.gson.JsonObject') : '';
    if (scripted) body.push(`${jsonObject} json = new ${jsonObject}();`);
    // Every given argument is read first, whatever the command runs, as the runtime's
    // `MsmCommands.run` does: a getter that checks at run time (an unknown dimension, as vanilla's
    // `execute in`; an unknown structure) refuses the command before anything happens (B541 fix).
    if (args.length > 0) {
      body.push(`${compound} args = new ${compound}();`);
      args.forEach((arg, i) => {
        const put = [
          ...putArgument(file, arg, types),
          ...(scripted ? jsonArgument(file, arg, types) : []),
        ];
        // NO_STRUCTURE only where the target's getter takes it (a merged resource_or_tag does not).
        const helper = HELPERS[arg.type];
        if (
          helper !== undefined &&
          (helper !== 'noStructure' || put.some((line) => line.includes('NO_STRUCTURE')))
        ) {
          helpersUsed.add(helper);
        }
        if (arg.optional) body.push(`if (present > ${i}) {`, ...indent(put), '}');
        else body.push(...put);
      });
    }
    if (spec.func !== undefined) {
      if (args.length === 0) body.push(`${compound} args = new ${compound}();`);
      body.push(
        `source.getServer().getCommandStorage().set(${storage}, args);`,
        `source.getServer().getCommands().performPrefixedCommand(source.withPermission(${permissionSet}.GAMEMASTER),`,
        `        "function " + ${javaString(spec.func.includes(':') ? spec.func : `minecraft:${spec.func}`)} + " with storage " + ${javaString(`${context.input.modId}:args`)});`,
      );
    } else if (spec.event !== undefined) {
      const call = `INSTANCE.${fireCall(spec.event, `source.getLevel(), ${blockPosType}.containing(source.getPosition()), source.getPosition(), player, player == null ? entity : null`)}`;
      body.push(
        `${entityType} entity = source.getEntity();`,
        `${playerType} player = entity instanceof ${playerType} p ? p : null;`,
        ...(scripted
          ? [
              `${file.use(`${scriptingPackage(context.input.javaPackage)}.CommandEvents`)}.withArgs(json, () -> ${call.slice(0, -1)});`,
            ]
          : [call]),
      );
    } else if (!scripted) {
      body.push(
        '// Neither function nor event: a script listens to this command, and scripts are not ejected.',
      );
    }
    if (scripted) {
      body.push(
        `${file.use(`${scriptingPackage(context.input.javaPackage)}.CommandEvents`)}.fire(${identifierExpression(file, spec.input.id)}, ${javaString(spec.literals[0] as string)}, source, json);`,
      );
    }
    if (spec.feedback !== undefined) {
      body.push(
        `source.sendSuccess(() -> ${component}.translatable(${javaString(spec.feedback)}), false);`,
      );
    }
    body.push('return 1;');
    runs.push(
      '',
      `/** Runs {@code /${spec.literals[0]}} with the first {@code present} arguments given. */`,
      `private static int run${n}(${contextType}<${source}> context, int present) throws ${syntax} {`,
      ...indent(body.filter((line) => line !== '')),
      '}',
    );
    if (events.byId.size > 0) {
      const actions = noteActions(context, file, events);
      allEvents.push(...eventMethods(file, events, 'step_block', actions));
    }
  });
  if (parsed.filter(({ events }) => events.byId.size > 0).length > 1) {
    // Event method names are unique per definition only.
    const names = parsed.flatMap(({ events }) => [...events.methods.values()]);
    if (new Set(names).size !== names.length) {
      parsed[0]?.spec.reader.fail(
        'two commands declare events with the same name, which one ModCommands cannot hold (rename one)',
      );
    }
  }
  const owner = parsed.some(({ events }) => events.byId.size > 0);
  const helpers: string[] = [];
  if (helpersUsed.has('noStructure')) {
    const exceptionType = file.use('com.mojang.brigadier.exceptions.DynamicCommandExceptionType');
    helpers.push(
      '',
      "/** Refused {@code structure_or_tag} ids, as vanilla's {@code /locate} words it. */",
      `private static final ${exceptionType} NO_STRUCTURE = new ${exceptionType}(`,
      `        id -> ${component}.literal("There is no structure or structure tag \\"" + id + "\\""));`,
    );
  }
  if (helpersUsed.has('vec')) {
    helpers.push(
      '',
      `private static String vec(${vec3} pos) {`,
      '    return pos.x + " " + pos.y + " " + pos.z;',
      '}',
    );
  }
  if (helpersUsed.has('blockPos')) {
    helpers.push(
      '',
      `private static String blockPos(${blockPosType} pos) {`,
      '    return pos.getX() + " " + pos.getY() + " " + pos.getZ();',
      '}',
    );
  }
  if (helpersUsed.has('rotation')) {
    const vec2 = file.use('net.minecraft.world.phys.Vec2');
    helpers.push(
      '',
      '/** "yaw pitch": the parsed rotation holds the pitch in x and the yaw in y (B525). */',
      `private static String rotation(${vec2} rotation) {`,
      '    return rotation.y + " " + rotation.x;',
      '}',
    );
  }
  if (helpersUsed.has('typed')) {
    const parsedNode = file.use('com.mojang.brigadier.context.ParsedCommandNode');
    const argumentNode = file.use('com.mojang.brigadier.tree.ArgumentCommandNode');
    helpers.push(
      '',
      "/** What was typed for argument {@code name}, exactly (Brigadier's parsed node range over the input). */",
      `private static String typed(${contextType}<${source}> context, String name) {`,
      `    for (${contextType}<${source}> c = context; c != null; c = c.getChild()) {`,
      `        for (${parsedNode}<${source}> node : c.getNodes()) {`,
      `            if (node.getNode() instanceof ${argumentNode}<?, ?> arg && arg.getName().equals(name)) {`,
      '                return node.getRange().get(c.getInput());',
      '            }',
      '        }',
      '    }',
      '    return "";',
      '}',
    );
  }
  const lines = [
    '/** The commands: registered at start and again on every /reload. */',
    'public final class ModCommands {',
    ...(owner
      ? [
          `    private static final String OWNER = ${javaString(context.input.modId)};`,
          '    private static final ModCommands INSTANCE = new ModCommands();',
          '',
        ]
      : []),
    '    private ModCommands() {}',
    '',
    '    /** Registers the commands, and sends the command trees to every player after a reload. */',
    '    public static void register() {',
    `        ${callback}.EVENT.register((dispatcher, buildContext, selection) -> registerAll(dispatcher, buildContext));`,
    `        ${lifecycle}.END_DATA_PACK_RELOAD.register((server, resources, success) -> {`,
    `            for (${serverPlayer} player : server.getPlayerList().getPlayers()) {`,
    '                server.getCommands().sendCommands(player);',
    '            }',
    '        });',
    '    }',
    '',
    `    private static void registerAll(${dispatcherType}<${source}> dispatcher, ${buildContextType} buildContext) {`,
    ...indent(registrations, 2),
    '    }',
    ...indent(builders),
    ...indent(runs),
    ...indent(helpers),
    ...indent(allEvents),
    '}',
  ];
  context.files.push({ path: classPath(context, '', 'ModCommands'), contents: file.render(lines) });
  return 'ModCommands';
}
