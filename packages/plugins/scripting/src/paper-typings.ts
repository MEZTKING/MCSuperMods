/**
 * The Paper typings (ADR 0144 A8, B1109): `api/msm-runtime-paper.d.ts`, the part of the Script API
 * the Paper runtime's script host has. It is the Script API description cut down to the Rules
 * profile (`packages/plugins/rules/api/rules-script-profile.json`, what the host implements and
 * nothing more) and written by the same generator as `msm-runtime.d.ts`.
 *
 * A script of the project's own may go into a Paper plugin when it type-checks against this
 * file as it does against `msm-runtime.d.ts`: the app checks it both ways and names what only
 * the full typings have.
 *
 * This module is not part of the plugin's entry (`src/index.ts`): nothing at run time generates
 * the file. The app's TypeScript engine (main) bundles `api/msm-runtime-paper.d.ts` as text and
 * checks a script against it on request. The generator takes the profile as an argument, since
 * a plugin imports no other plugin: `test/paper-typings.test.ts` reads it by its path, pins the
 * file byte for byte and rewrites it with `UPDATE_GOLDENS=1`.
 *
 * @packageDocumentation
 */
import { generateTypings } from './api/generate';
import type {
  ScriptApi,
  ScriptApiAlias,
  ScriptApiGlobal,
  ScriptApiMember,
  ScriptApiMethod,
  ScriptApiSignature,
  ScriptApiType,
} from './api/types';

/** The Rules profile as `rules-script-profile.json` holds it (format 1). */
export interface PaperProfile {
  /** The profile's format; only 1 is read. */
  format: number;
  /** The Script API events the Paper host fires. */
  events: readonly string[];
  /** The globals and global free functions the profile's scripts name. */
  globals: readonly string[];
  /**
   * The members the host has, by the type that declares them; a global's own members are under
   * its name (`msm`), those of its namespaces dotted (`log.error`).
   */
  members: Readonly<Record<string, readonly string[]>>;
}

/**
 * The global free functions every script scope of the Paper host has, whether or not a rule
 * script calls them (`ScriptApi.FUNCTIONS` of `engine-paper`): `require`, for `msm:runtime` and
 * relative ids.
 */
export const PAPER_HOST_FUNCTIONS: readonly string[] = Object.freeze(['require']);

/** Thrown when the profile names something the Script API description does not have. */
export class PaperProfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaperProfileError';
  }
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The event name an `msm.events.on` overload is for, or `undefined`. */
function overloadEvent(signature: ScriptApiSignature): string | undefined {
  return /^"([^"]+)"$/.exec(signature.params[0]?.type ?? '')?.[1];
}

/**
 * The members of `members` the profile lists under `prefix`, namespaces cut down the same way;
 * `on` of the `events` namespace keeps only the overloads of the profile's events.
 */
function keptMembers(
  members: Record<string, ScriptApiMember>,
  listed: ReadonlySet<string>,
  prefix: string,
  owner: string,
  events: ReadonlySet<string>,
): Record<string, ScriptApiMember> {
  const out: Record<string, ScriptApiMember> = {};
  for (const [name, member] of Object.entries(members)) {
    const path = `${prefix}${name}`;
    if (!listed.has(path)) continue;
    if (member.kind === 'namespace') {
      out[name] = {
        ...member,
        members: keptMembers(member.members, listed, `${path}.`, owner, events),
      };
    } else if (member.kind === 'method' && path === 'events.on' && member.overloads !== undefined) {
      const overloads = member.overloads.filter((overload) => {
        const event = overloadEvent(overload);
        return event !== undefined && events.has(event);
      });
      out[name] = { ...member, overloads };
    } else out[name] = member;
  }
  return out;
}

/** Every dotted member path under `members`. */
function memberPaths(members: Record<string, ScriptApiMember>, prefix = ''): string[] {
  return Object.entries(members).flatMap(([name, member]) => [
    `${prefix}${name}`,
    ...(member.kind === 'namespace' ? memberPaths(member.members, `${prefix}${name}.`) : []),
  ]);
}

/** The type strings a member names: its own, its parameters', its returns, its namespaces'. */
function memberTypeStrings(member: ScriptApiMember): string[] {
  if (member.kind === 'property') return [member.type];
  if (member.kind === 'namespace') return Object.values(member.members).flatMap(memberTypeStrings);
  const method: ScriptApiMethod = member;
  const signatures: ScriptApiSignature[] = method.overloads ?? [
    {
      params: method.params ?? [],
      ...(method.returns === undefined ? {} : { returns: method.returns }),
    },
  ];
  return signatures.flatMap((signature) => [
    ...signature.params.map((param) => param.type),
    ...(signature.returns === undefined ? [] : [signature.returns]),
  ]);
}

/** The capitalised names a type string holds outside its string literals. */
function namesIn(type: string): string[] {
  return type.replace(/"[^"]*"|'[^']*'/g, '').match(/\b[A-Z][A-Za-z0-9_]*\b/g) ?? [];
}

/** Whether `type`, or a type it extends, has a `cancel()` among `types`. */
function hasCancel(types: ReadonlyMap<string, ScriptApiType>, type: string): boolean {
  const seen = new Set<string>();
  for (let name: string | undefined = type; name !== undefined && !seen.has(name); ) {
    seen.add(name);
    const current: ScriptApiType | undefined = types.get(name);
    if (current === undefined) return false;
    if (current.members.cancel?.kind === 'method') return true;
    name = current.extends;
  }
  return false;
}

/**
 * The Script API description cut down to what the Paper host has: the profile's events, its
 * globals with the members it lists, {@link PAPER_HOST_FUNCTIONS}, each type the profile names
 * with only the members it lists, and, so that every signature still resolves, each other type
 * (with no members) and alias those name. Entries keep the order of `api`, so the same inputs
 * give the same description.
 *
 * @param api - The whole Script API description (`SCRIPT_API`).
 * @param profile - The Rules profile.
 * @throws PaperProfileError If the profile has another format or names an event, global, type
 *   or member `api` does not have.
 */
export function paperScriptApi(api: ScriptApi, profile: PaperProfile): ScriptApi {
  if (profile.format !== 1) {
    throw new PaperProfileError(`The Rules profile has format ${profile.format}; only 1 is read.`);
  }
  const events = new Set(profile.events);
  for (const event of profile.events) {
    if (api.events[event] === undefined) {
      throw new PaperProfileError(`The Rules profile names the unknown event ${event}.`);
    }
  }

  const globals: Record<string, ScriptApiGlobal> = {};
  const functions: Record<string, ScriptApiMethod> = {};
  const wanted = new Set([...profile.globals, ...PAPER_HOST_FUNCTIONS]);
  for (const name of [...wanted].sort(byName)) {
    const fn = api.functions?.[name];
    if (api.globals[name] === undefined && fn === undefined) {
      throw new PaperProfileError(`The Rules profile names the unknown global ${name}.`);
    }
    if (fn !== undefined) functions[name] = fn;
  }
  for (const [name, global] of Object.entries(api.globals)) {
    if (!wanted.has(name)) continue;
    const listed = new Set(profile.members[name] ?? []);
    const known = new Set(memberPaths(global.members));
    for (const path of listed) {
      if (!known.has(path)) {
        throw new PaperProfileError(`The Rules profile names the unknown member ${name}.${path}.`);
      }
    }
    globals[name] = { ...global, members: keptMembers(global.members, listed, '', name, events) };
  }

  // The types the profile names, with the members it lists.
  const kept = new Map<string, ScriptApiType>();
  for (const [name, listed] of Object.entries(profile.members)) {
    if (api.globals[name] !== undefined) continue;
    const type = api.types[name];
    if (type === undefined) {
      throw new PaperProfileError(`The Rules profile names the unknown type ${name}.`);
    }
    for (const member of listed) {
      if (type.members[member] === undefined) {
        throw new PaperProfileError(
          `The Rules profile names the unknown member ${name}.${member}.`,
        );
      }
    }
    kept.set(name, {
      ...type,
      members: keptMembers(type.members, new Set(listed), '', name, events),
    });
  }

  // Every type and alias a kept signature names, so the description stands on its own.
  const aliases = new Map<string, ScriptApiAlias>();
  const pending: string[] = [];
  const need = (text: string): void => {
    for (const name of namesIn(text)) pending.push(name);
  };
  const scan = (type: ScriptApiType): void => {
    if (type.extends !== undefined) pending.push(type.extends);
    for (const member of Object.values(type.members)) memberTypeStrings(member).forEach(need);
  };
  for (const event of profile.events) pending.push((api.events[event] as { type: string }).type);
  for (const global of Object.values(globals)) {
    for (const member of Object.values(global.members)) memberTypeStrings(member).forEach(need);
  }
  for (const fn of Object.values(functions)) memberTypeStrings(fn).forEach(need);
  for (const type of kept.values()) scan(type);
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (kept.has(name) || aliases.has(name)) continue;
    const alias = api.aliases?.[name];
    if (alias !== undefined) {
      aliases.set(name, alias);
      need(alias.type);
      continue;
    }
    const type = api.types[name];
    if (type === undefined) continue;
    const bare: ScriptApiType = { ...type, members: {} };
    kept.set(name, bare);
    scan(bare);
  }

  const out: ScriptApi = {
    version: api.version,
    types: Object.fromEntries(
      Object.keys(api.types).flatMap((name) => {
        const type = kept.get(name);
        return type === undefined ? [] : [[name, type]];
      }),
    ),
    globals,
    // An event is cancellable here when the profile lists `cancel` on its type (or a type that
    // one extends), which may be narrower than the whole API's answer.
    events: Object.fromEntries(
      Object.entries(api.events)
        .filter(([name]) => events.has(name))
        .map(([name, event]) => [name, { ...event, cancellable: hasCancel(kept, event.type) }]),
    ),
  };
  if (Object.keys(functions).length > 0) out.functions = functions;
  if (aliases.size > 0) {
    out.aliases = Object.fromEntries(
      Object.entries(api.aliases ?? {}).filter(([name]) => aliases.has(name)),
    );
  }
  return out;
}

/**
 * The text of `msm-runtime-paper.d.ts`: {@link paperScriptApi} written by `generateTypings`,
 * so the declarations, their order, the doc comments and the `msm:runtime` module are those of
 * `msm-runtime.d.ts`, under a header of its own. Deterministic; ends with a newline.
 *
 * @param api - The whole Script API description (`SCRIPT_API`).
 * @param profile - The Rules profile.
 */
export function generatePaperTypings(api: ScriptApi, profile: PaperProfile): string {
  const [format = '', title = '', source = '', ...rest] = generateTypings(
    paperScriptApi(api, profile),
  ).split('\n');
  if (!title.startsWith('// msm-runtime.d.ts') || !source.startsWith('// Generated from ')) {
    throw new Error('generateTypings no longer writes the header the Paper typings replace.');
  }
  return [
    format,
    `// msm-runtime-paper.d.ts: the part of the MSM runtime script API, version ${api.version}, that a Paper server has.`,
    '// Generated from script-api-v1.json and the Rules profile (rules-script-profile.json) by',
    '// @msm/plugin-scripting (generatePaperTypings); do not edit.',
    ...rest,
  ].join('\n');
}
