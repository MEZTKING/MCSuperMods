/**
 * The checks of every message received (ADR 0162 D8, D9 and D-i): hand-written, since core
 * has no schema library, each naming the field and the reason. A field a message does not name
 * is refused, as are values past `limits.ts`, keys that could reach an object's prototype and
 * paths outside the mod's own files. Both sides run them: a host is not trusted with a guest's
 * disk either. Each message's fields are a table of small checks, so the whole stays small in
 * the window.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { isProjectRelativePath } from '@msm/plugin-api';
import { assetOfPath, inPoint } from '../history/paths';
import { isResourceLocation, isValidNamespace } from '../model/resource-location';
import type { AddressedOperation } from './address';
import { TOGETHER_LIMITS as LIMITS } from './limits';
import type { RefuseReason, TogetherMessage } from './messages';

/** Thrown for a message that is not one of protocol 1, naming the field and the reason. */
export class TogetherMessageError extends Error {
  /** The field, as a path from the message (`ops[3].key.id`), or `''` for the whole message. */
  readonly field: string;
  /** Why, in words. */
  readonly reason: string;

  constructor(field: string, reason: string) {
    super(field === '' ? `The message ${reason}.` : `The message's ${field} ${reason}.`);
    this.name = 'TogetherMessageError';
    this.field = field;
    this.reason = reason;
  }
}

/** Checks one value at a place in the message, throwing {@link TogetherMessageError}. */
type Check = (value: unknown, at: string) => void;
type Fields = Record<string, unknown>;

const fail = (at: string, reason: string) => new TogetherMessageError(at, reason);
const join = (at: string, field: string) => (at === '' ? field : `${at}.${field}`);
const isPlainObject = (value: unknown): value is Fields =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const UNSAFE = /* @__PURE__ */ new Set(['__proto__', 'constructor', 'prototype']);
// biome-ignore lint/suspicious/noControlCharactersInRegex: the point is to find them.
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/;
const HEX32 = /^[0-9a-f]{64}$/;
const MAX = Number.MAX_SAFE_INTEGER;

const text =
  (max: number, pattern?: RegExp, reason = 'is not in its form'): Check =>
  (value, at) => {
    if (typeof value !== 'string') throw fail(at, 'must be text');
    if (value.length > max) throw fail(at, `must be at most ${max} characters`);
    if (CONTROL.test(value)) throw fail(at, 'must be one line without control characters');
    if (pattern !== undefined && !pattern.test(value)) throw fail(at, reason);
  };

/** A shown name or a label: one line, trimmed and not empty. */
const words =
  (max: number): Check =>
  (value, at) => {
    text(max)(value, at);
    const line = value as string;
    if (line.trim() === '') throw fail(at, 'must not be empty');
    if (line.trim() !== line) throw fail(at, 'must not start or end with spaces');
  };

const int =
  (min: number, max = MAX): Check =>
  (value, at) => {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      throw fail(at, `must be a whole number from ${min} to ${max}`);
    }
  };

const oneOf =
  (...values: string[]): Check =>
  (value, at) => {
    if (!values.includes(value as string)) throw fail(at, `must be one of ${values.join(', ')}`);
  };

const list =
  (max: number, item: Check): Check =>
  (value, at) => {
    if (!Array.isArray(value)) throw fail(at, 'must be a list');
    if (value.length > max) throw fail(at, `must hold at most ${max} items`);
    value.forEach((entry, index) => {
      item(entry, `${at}[${index}]`);
    });
  };

const flag: Check = (value, at) => {
  if (value !== true) throw fail(at, 'must be true when present');
};

const any: Check = () => {};

/**
 * An object of exactly these fields (a name ending in `?` may be left out), each checked, then
 * `more` over the whole.
 */
const shape =
  (fields: Record<string, Check>, more?: (object: Fields, at: string) => void): Check =>
  (value, at) => {
    if (!isPlainObject(value)) throw fail(at, 'must be an object');
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(fields, key) && !Object.hasOwn(fields, `${key}?`)) {
        throw fail(join(at, key), 'is not a field this message has');
      }
    }
    for (const [name, check] of Object.entries(fields)) {
      const optional = name.endsWith('?');
      const key = optional ? name.slice(0, -1) : name;
      if (value[key] !== undefined) check(value[key], join(at, key));
      else if (!optional) throw fail(join(at, key), 'must be given');
    }
    more?.(value, at);
  };

/**
 * Checks a JSON value: `null`, booleans, finite numbers, text, lists and plain objects, nested
 * at most {@link TOGETHER_LIMITS.valueDepth} deep, with no key that could reach a prototype.
 *
 * @throws {@link TogetherMessageError} Naming the place.
 */
export function checkJson(value: unknown, at: string, depth = 0): Json {
  if (depth > LIMITS.valueDepth) throw fail(at, `nests deeper than ${LIMITS.valueDepth}`);
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw fail(at, 'must be a finite number');
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      checkJson(item, `${at}[${index}]`, depth + 1);
    });
  } else if (isPlainObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (UNSAFE.has(key)) throw fail(`${at}.${key}`, 'is not allowed');
      checkJson(item, `${at}.${key}`, depth + 1);
    }
  } else if (value !== null && !['boolean', 'number', 'string'].includes(typeof value)) {
    throw fail(at, 'must be a JSON value');
  }
  return value as Json;
}

const json: Check = (value, at) => {
  checkJson(value, at);
};

/** A path inside an element or the project, starting with one of `firsts`. */
const path =
  (...firsts: string[]): Check =>
  (value, at) => {
    list(LIMITS.pathSegments, (segment, place) => {
      if (typeof segment !== 'string' || segment.length > LIMITS.textCharacters) {
        throw fail(place, `must be text of at most ${LIMITS.textCharacters} characters`);
      }
      if (UNSAFE.has(segment)) throw fail(place, 'is not allowed');
    })(value, at);
    if (!firsts.includes((value as string[])[0] as string)) {
      throw fail(at, `must start with ${firsts.join(' or ')}`);
    }
  };

/** The checks of each operation and message, made on first use so none runs when the module loads. */
let tables: { operations: Record<string, Check>; messages: Record<string, Check> } | undefined;

function checks(): { operations: Record<string, Check>; messages: Record<string, Check> } {
  if (tables !== undefined) return tables;
  const namespace: Check = (value, at) => {
    text(128)(value, at);
    if (!isValidNamespace(value as string)) throw fail(at, 'is not a namespace');
  };

  const KEY = shape(
    {
      ns: namespace,
      id: text(LIMITS.textCharacters),
      kind: text(256, /^[a-z0-9_.-]+:[a-z0-9_./-]+$/, 'must be a kind id'),
    },
    ({ ns, id }, at) => {
      if (!isResourceLocation(id as string) || !(id as string).startsWith(`${ns}:`)) {
        throw fail(join(at, 'id'), 'must be an id in the namespace');
      }
    },
  );

  const assetPath: Check = (value, at) => {
    text(LIMITS.textCharacters)(value, at);
    const file = value as string;
    if (!isProjectRelativePath(file) || file.split('/').some((part) => part.startsWith('.'))) {
      throw fail(at, 'must be a path inside the namespace');
    }
  };

  const fileOf =
    (inside: (file: string) => boolean, reason: string): Check =>
    (value, at) => {
      text(LIMITS.textCharacters)(value, at);
      if (!inside(value as string)) throw fail(at, reason);
    };

  const SHA = text(64, HEX32, 'must be a SHA-256 in lower-case hex');

  /** A value, or `remove`, never both. */
  const valueOrRemove = (object: Fields, at: string) => {
    if (object.remove === true && object.value !== undefined) {
      throw fail(join(at, 'value'), 'must not be given with remove');
    }
    if (object.remove !== true && object.value === undefined) {
      throw fail(join(at, 'value'), 'must be given unless remove is');
    }
  };

  const ELEMENT = shape({
    formatVersion: int(1, 1_000_000),
    id: any,
    kind: any,
    data: json,
    meta: shape({
      createdAt: text(64),
      'notes?': json,
      'tags?': json,
      'creator?': json,
      'plugins?': json,
    }),
  });

  const op: Check = any;

  const OPERATIONS: Record<string, Check> = {
    project: shape(
      { op, path: path('name', 'targets', 'plugins', 'settings'), 'value?': json, 'remove?': flag },
      (object, at) => {
        valueOrRemove(object, at);
        const [field, ...rest] = object.path as string[];
        if (field === 'settings' && rest.length === 0) {
          throw fail(join(at, 'path'), 'must name a setting');
        }
        if (field !== 'settings' && rest.length === 0) {
          if (object.remove) throw fail(join(at, 'remove'), 'cannot take that field away');
          if (field === 'name' ? typeof object.value !== 'string' : !Array.isArray(object.value)) {
            throw fail(join(at, 'value'), field === 'name' ? 'must be text' : 'must be a list');
          }
        }
      },
    ),
    'ns-add': shape({ op, ns: namespace }),
    'ns-remove': shape({ op, ns: namespace }),
    'el-add': shape({ op, key: KEY, value: ELEMENT }, ({ key, value }, at) => {
      for (const field of ['id', 'kind']) {
        if ((value as Fields)[field] !== (key as Fields)[field]) {
          throw fail(`${at}.value.${field}`, `must be the key's ${field}`);
        }
      }
    }),
    'el-remove': shape({ op, key: KEY }),
    'el-set': shape(
      { op, key: KEY, path: path('data', 'meta'), 'value?': json, 'remove?': flag },
      (object, at) => {
        valueOrRemove(object, at);
        const segments = object.path as string[];
        if (segments.length === 1 && segments[0] === 'meta' && !isPlainObject(object.value)) {
          throw fail(join(at, 'value'), 'must be an object');
        }
      },
    ),
    'asset-add': shape(
      {
        op,
        ns: namespace,
        path: assetPath,
        value: shape({
          path: any,
          mediaType: text(129, /^[a-z0-9!#$&^_.+-]{1,64}\/[a-z0-9!#$&^_.+-]{1,64}$/),
        }),
      },
      (object, at) => {
        if ((object.value as Fields).path !== object.path) {
          throw fail(`${at}.value.path`, "must be the operation's path");
        }
      },
    ),
    'asset-remove': shape({ op, ns: namespace, path: assetPath }),
  };

  const PERSON = text(16, /^[a-z0-9][a-z0-9-]{0,15}$/);
  const CHANGE_ID = text(64, /^[A-Za-z0-9_-]{1,64}$/);
  const ENTRY = (inside: (file: string) => boolean, reason: string) =>
    shape({ path: fileOf(inside, reason), sha256: SHA, size: int(0, LIMITS.fileBytes) });
  const CHANGE = {
    id: CHANGE_ID,
    author: PERSON,
    label: words(LIMITS.textCharacters),
    ops: list(LIMITS.changeOperations, (value, at) => {
      checkOperation(value, at);
    }),
    assets: list(
      LIMITS.changeAssets,
      ENTRY((file) => assetOfPath(file) !== undefined, 'must be a file under assets/'),
    ),
    'big?': flag,
  };
  const changeMore = ({ ops, assets }: Fields) => {
    const paths = new Set<string>();
    (assets as { path: string }[]).forEach(({ path: file }, index) => {
      if (paths.has(file)) throw fail(`assets[${index}].path`, 'is written twice');
      paths.add(file);
    });
    if ((ops as unknown[]).length === 0 && paths.size === 0) {
      throw fail('ops', 'must change something');
    }
  };
  const HOLD = { type: any, who: PERSON, element: KEY, path: path('data', 'meta') };
  const HEX = text(64, HEX32);
  const REFUSE_REASONS: RefuseReason[] = [
    'clash',
    'look-only',
    'needs-allow',
    'too-old',
    'invalid',
    'does-not-fit',
  ];

  const MESSAGES: Record<string, Check> = {
    hello: shape({
      type: any,
      protocol: int(1, 1_000_000),
      app: text(64, /^\d{1,4}\.\d{1,5}\.\d{1,6}(?:[-+][0-9A-Za-z.-]{1,40})?$/),
      name: words(LIMITS.nameCharacters),
      targets: list(64, text(64, /^[A-Za-z0-9._:-]{1,64}$/)),
      plugins: list(
        512,
        shape({
          id: text(128, /^[A-Za-z0-9._:@/-]{1,128}$/),
          version: text(64, /^[0-9A-Za-z.+-]{1,64}$/),
        }),
      ),
    }),
    files: shape(
      {
        type: any,
        version: int(0),
        you: PERSON,
        can: oneOf('change', 'look'),
        files: list(LIMITS.joinFiles, ENTRY(inPoint, "must be one of the mod's own files")),
      },
      ({ files }) => {
        let total = 0;
        (files as { path: string; size: number }[]).forEach((file, index, all) => {
          total += file.size;
          if (index > 0 && (all[index - 1] as { path: string }).path >= file.path) {
            throw fail(`files[${index}].path`, 'must follow the one before, once');
          }
        });
        if (total > LIMITS.joinBytes) {
          throw fail('files', `must hold at most ${LIMITS.joinBytes} bytes in all`);
        }
      },
    ),
    'bytes-request': shape({ type: any, sha256: list(LIMITS.requestFiles, SHA) }),
    'bytes-gone': shape({ type: any, sha256: SHA }),
    change: shape({ type: any, base: int(0), ...CHANGE }, changeMore),
    ordered: shape({ type: any, number: int(1), ...CHANGE }, changeMore),
    accept: shape({ type: any, change: CHANGE_ID, number: int(1) }),
    refuse: shape({
      type: any,
      change: CHANGE_ID,
      reason: oneOf(...REFUSE_REASONS),
      'by?': PERSON,
    }),
    presence: shape(
      {
        type: any,
        who: PERSON,
        name: words(LIMITS.nameCharacters),
        colour: text(7, /^#[0-9a-f]{6}$/),
        'element?': KEY,
        'section?': text(128),
        'field?': path('data', 'meta'),
      },
      (object) => {
        if (JSON.stringify(object).length > LIMITS.presenceBytes) {
          throw fail('', `must be at most ${LIMITS.presenceBytes} bytes`);
        }
      },
    ),
    hold: shape(HOLD),
    release: shape(HOLD),
    'big-request': shape({ type: any, change: CHANGE_ID, label: words(LIMITS.textCharacters) }),
    allow: shape({ type: any, change: CHANGE_ID }),
    'save-request': shape({ type: any }),
    saved: shape({ type: any, at: int(0) }),
    role: shape({ type: any, who: PERSON, can: oneOf('change', 'look') }),
    leave: shape({ type: any }),
    'send-out': shape({ type: any, reason: oneOf('host', 'invalid') }),
    stop: shape({ type: any }),
    commit: shape({ type: any, hash: HEX }),
    value: shape({ type: any, value: HEX }),
    reveal: shape({ type: any, value: HEX }),
  };
  tables = { operations: OPERATIONS, messages: MESSAGES };
  return tables;
}

/**
 * Checks one addressed operation: its form, and that it stays inside the mod's elements, asset
 * records and the project's own fields (never `formatVersion`, an element's id or kind).
 *
 * @throws {@link TogetherMessageError} Naming the field.
 */
export function checkOperation(value: unknown, at: string): AddressedOperation {
  if (!isPlainObject(value)) throw fail(at, 'must be an object');
  const kind = value.op as string;
  const { operations } = checks();
  if (!Object.hasOwn(operations, kind)) throw fail(join(at, 'op'), 'is not an operation');
  (operations[kind] as Check)(value, at);
  return value as AddressedOperation;
}

/**
 * Checks a received message (ADR 0162 D-i).
 *
 * @param value - The message as parsed from JSON.
 * @returns The message, typed: the same object, once every field passed.
 * @throws {@link TogetherMessageError} Naming the field and the reason.
 */
export function validateMessage(value: unknown): TogetherMessage {
  if (!isPlainObject(value)) throw fail('', 'must be an object');
  const type = value.type as string;
  const { messages } = checks();
  if (!Object.hasOwn(messages, type)) throw fail('type', 'is not a message of protocol 1');
  (messages[type] as Check)(value, '');
  return value as unknown as TogetherMessage;
}

const utf8 = /* @__PURE__ */ new TextEncoder();

/** A text's size in UTF-8 bytes. */
export function byteLength(text: string): number {
  return utf8.encode(text).length;
}

const tooBig = () => fail('', `must be at most ${LIMITS.messageBytes} bytes`);

/**
 * Parses and checks a received JSON message, refusing one larger than
 * {@link TOGETHER_LIMITS.messageBytes}.
 *
 * @throws {@link TogetherMessageError} For text that is too big, not JSON or not a message.
 */
export function parseMessage(text: string): TogetherMessage {
  if (text.length > LIMITS.messageBytes || byteLength(text) > LIMITS.messageBytes) throw tooBig();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw fail('', 'is not JSON');
  }
  return validateMessage(value);
}

/**
 * A message as text to send, refused when it is larger than one message may be.
 *
 * @throws {@link TogetherMessageError} When it is too big.
 */
export function messageText(message: TogetherMessage): string {
  const text = JSON.stringify(message);
  if (byteLength(text) > LIMITS.messageBytes) throw tooBig();
  return text;
}
