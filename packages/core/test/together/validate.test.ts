import { describe, expect, it } from 'vitest';
import {
  checkOperation,
  messageText,
  parseMessage,
  TOGETHER_LIMITS,
  type TogetherMessage,
  TogetherMessageError,
  validateMessage,
} from '../../src/together/index';

const SHA = 'ab'.repeat(32);
const KEY = { ns: 'ruby', id: 'ruby:block/ruby', kind: 'msm:block' };
const ELEMENT = {
  formatVersion: 1,
  id: 'ruby:block/ruby',
  kind: 'msm:block',
  data: { hardness: 3, drops: ['ruby:ruby'] },
  meta: { createdAt: '2026-12-17T12:00:00.000Z' },
};
const CHANGE = {
  id: 'g1-4',
  author: 'g1',
  label: 'Ruby block changed',
  ops: [
    { op: 'el-set', key: KEY, path: ['data', 'hardness'], value: 4 },
    { op: 'el-add', key: KEY, value: ELEMENT },
    { op: 'project', path: ['settings', 'colour'], remove: true },
    {
      op: 'asset-add',
      ns: 'ruby',
      path: 'textures/block/ruby.png',
      value: { path: 'textures/block/ruby.png', mediaType: 'image/png' },
    },
  ],
  assets: [{ path: 'assets/ruby/textures/block/ruby.png', sha256: SHA, size: 120 }],
};

/** One valid message of every type. */
const VALID: TogetherMessage[] = [
  {
    type: 'hello',
    protocol: 1,
    app: '9.9.0',
    name: 'Ann',
    targets: ['mc-99.0'],
    plugins: [{ id: 'msm.blocks-items', version: '1.56.0' }],
  },
  {
    type: 'files',
    version: 12,
    you: 'g1',
    can: 'change',
    files: [
      { path: 'assets/ruby/textures/block/ruby.png', sha256: SHA, size: 120 },
      { path: 'content/ruby/block/ruby.json', sha256: SHA, size: 80 },
      { path: 'msm.project.json', sha256: SHA, size: 300 },
    ],
  },
  { type: 'bytes-request', sha256: [SHA] },
  { type: 'bytes-gone', sha256: SHA },
  { type: 'change', base: 12, ...CHANGE } as TogetherMessage,
  { type: 'accept', change: 'g1-4', number: 13 },
  { type: 'refuse', change: 'g1-4', reason: 'clash', by: 'host' },
  { type: 'ordered', number: 13, ...CHANGE } as TogetherMessage,
  {
    type: 'presence',
    who: 'g1',
    name: 'Ben',
    colour: '#c0392b',
    element: KEY,
    section: 'looks',
    field: ['data', 'hardness'],
  },
  { type: 'hold', who: 'g1', element: KEY, path: ['data', 'lines'] },
  { type: 'release', who: 'g1', element: KEY, path: ['data', 'lines'] },
  { type: 'big-request', change: 'g1-5', label: 'Rename with references' },
  { type: 'allow', change: 'g1-5' },
  { type: 'save-request' },
  { type: 'saved', at: 1_797_000_000_000 },
  { type: 'role', who: 'g1', can: 'look' },
  { type: 'leave' },
  { type: 'send-out', reason: 'invalid' },
  { type: 'stop' },
  { type: 'commit', hash: SHA },
  { type: 'value', value: SHA },
  { type: 'reveal', value: SHA },
];

const OPTIONAL = new Set(['by', 'element', 'section', 'field', 'big']);

/** The error a message gives, or undefined when it passes. */
function errorOf(value: unknown): TogetherMessageError | undefined {
  try {
    validateMessage(value);
    return undefined;
  } catch (error) {
    if (error instanceof TogetherMessageError) return error;
    throw error;
  }
}

describe('the messages of protocol 1 (ADR 0162 D4, D-i)', () => {
  it.each(VALID.map((message) => [message.type, message] as const))(
    'passes a valid %s',
    (_, message) => {
      expect(validateMessage(structuredClone(message))).toEqual(message);
      expect(parseMessage(messageText(message))).toEqual(message);
    },
  );

  it.each(VALID.map((message) => [message.type, message] as const))(
    'refuses %s with a field it does not have, a field missing or of the wrong kind',
    (_, message) => {
      expect(errorOf({ ...message, extra: 1 })).toMatchObject({
        field: 'extra',
        reason: 'is not a field this message has',
      });
      for (const field of Object.keys(message)) {
        if (field === 'type') continue;
        const missing: Record<string, unknown> = { ...message };
        delete missing[field];
        if (!OPTIONAL.has(field)) {
          expect(errorOf(missing)?.field, `${field} missing`).toMatch(new RegExp(`^${field}`));
        }
        const wrong = { ...message, [field]: true };
        expect(errorOf(wrong)?.field, `${field} of the wrong kind`).toMatch(
          new RegExp(`^${field}`),
        );
      }
    },
  );

  it('names the field and the reason in words', () => {
    const error = errorOf({ type: 'accept', change: 'g1-4', number: 0 });
    expect(error?.message).toBe(
      "The message's number must be a whole number from 1 to 9007199254740991.",
    );
    expect(errorOf({ type: 'nope' })).toMatchObject({
      field: 'type',
      reason: 'is not a message of protocol 1',
    });
    expect(errorOf([1])).toMatchObject({ field: '', reason: 'must be an object' });
  });

  it('refuses values that are too long', () => {
    const hello = VALID[0] as TogetherMessage & { name: string };
    expect(errorOf({ ...hello, name: 'A'.repeat(41) })).toMatchObject({
      field: 'name',
      reason: 'must be at most 40 characters',
    });
    expect(errorOf({ ...hello, name: 'Ann\nBen' })?.reason).toBe(
      'must be one line without control characters',
    );
    expect(errorOf({ ...hello, name: ' Ann' })?.reason).toBe('must not start or end with spaces');
    const label = 'L'.repeat(TOGETHER_LIMITS.textCharacters + 1);
    expect(errorOf({ type: 'change', base: 1, ...CHANGE, label })?.field).toBe('label');
    const presence = {
      ...(VALID[8] as object),
      section: 'x'.repeat(120),
      field: ['data', 'y'.repeat(500), 'z'.repeat(500)],
    };
    expect(errorOf(presence)?.reason).toBe('must be at most 1024 bytes');
    expect(() => parseMessage(' '.repeat(TOGETHER_LIMITS.messageBytes + 1))).toThrow(
      'must be at most 2097152 bytes',
    );
    expect(() => parseMessage('{')).toThrow('The message is not JSON.');
  });

  it('refuses a file list with a file outside the mod, out of order, or too big', () => {
    const files = VALID[1] as TogetherMessage & { files: { path: string }[] };
    for (const path of [
      '.msm/history/index.json',
      'original/mod.jar',
      'kept/data/x.json',
      'notes.txt',
    ]) {
      const list = { ...files, files: [{ path, sha256: SHA, size: 1 }] };
      expect(errorOf(list), path).toMatchObject({
        field: 'files[0].path',
        reason: "must be one of the mod's own files",
      });
    }
    const swapped = { ...files, files: [...files.files].reverse() };
    expect(errorOf(swapped)?.reason).toBe('must follow the one before, once');
    const big = Array.from({ length: 17 }, (_, index) => ({
      path: `assets/ruby/${String(index).padStart(2, '0')}.png`,
      sha256: SHA,
      size: TOGETHER_LIMITS.fileBytes,
    }));
    expect(errorOf({ ...files, files: big })?.reason).toBe(
      'must hold at most 268435456 bytes in all',
    );
    expect(
      errorOf({
        ...files,
        files: [{ path: 'msm.project.json', sha256: SHA, size: TOGETHER_LIMITS.fileBytes + 1 }],
      })?.field,
    ).toBe('files[0].size');
  });

  it("refuses a change outside the mod's elements, assets and fields", () => {
    const op = (value: unknown) => {
      try {
        checkOperation(value, 'ops[0]');
        return 'passed';
      } catch (error) {
        return (error as TogetherMessageError).message;
      }
    };
    expect(op({ op: 'project', path: ['formatVersion'], value: 2 })).toBe(
      "The message's ops[0].path must start with name or targets or plugins or settings.",
    );
    expect(op({ op: 'project', path: ['settings'], value: {} })).toMatch(/must name a setting/);
    expect(op({ op: 'project', path: ['name'], remove: true })).toMatch(
      /cannot take that field away/,
    );
    expect(op({ op: 'el-set', key: KEY, path: ['id'], value: 'ruby:other' })).toMatch(
      /must start with data or meta/,
    );
    expect(op({ op: 'el-set', key: KEY, path: ['data', '__proto__', 'x'], value: 1 })).toMatch(
      /is not allowed/,
    );
    expect(
      op({
        op: 'el-set',
        key: KEY,
        path: ['data', 'x'],
        value: JSON.parse('{"__proto__":{"y":1}}'),
      }),
    ).toMatch(/value\.__proto__ is not allowed/);
    expect(op({ op: 'el-set', key: KEY, path: ['data', 'x'] })).toMatch(
      /must be given unless remove is/,
    );
    expect(op({ op: 'el-set', key: KEY, path: ['data', 'x'], value: 1, remove: true })).toMatch(
      /must not be given/,
    );
    expect(
      op({ op: 'el-set', key: { ...KEY, id: 'other:block/ruby' }, path: ['data'], value: {} }),
    ).toMatch(/key\.id must be an id in the namespace/);
    expect(op({ op: 'el-add', key: KEY, value: { ...ELEMENT, id: 'ruby:block/other' } })).toMatch(
      /must be the key's id/,
    );
    expect(op({ op: 'el-add', key: KEY, value: { ...ELEMENT, meta: {} } })).toMatch(
      /createdAt must be given/,
    );
    expect(
      op({
        op: 'asset-add',
        ns: 'ruby',
        path: '../escape.png',
        value: { path: '../escape.png', mediaType: 'image/png' },
      }),
    ).toMatch(/must be a path inside the namespace/);
    expect(op({ op: 'asset-remove', ns: 'ruby', path: '.msm/x.png' })).toMatch(
      /must be a path inside the namespace/,
    );
    expect(op({ op: 'el-set', key: KEY, path: ['data', 'x'], value: Number.NaN })).toMatch(
      /must be a finite number/,
    );
    let deep: unknown = 1;
    for (let depth = 0; depth < 70; depth++) deep = [deep];
    expect(op({ op: 'el-set', key: KEY, path: ['data', 'x'], value: deep })).toMatch(
      /nests deeper than 64/,
    );
    expect(op({ op: 'el-set', key: KEY, path: ['data', 'x'], value: 1 })).toBe('passed');
  });

  it('refuses asset writes outside assets/, twice, or without a change', () => {
    const change = { type: 'change', base: 1, ...CHANGE };
    const write = (path: string) => ({ ...change, assets: [{ path, sha256: SHA, size: 1 }] });
    expect(errorOf(write('content/ruby/block/ruby.json'))?.field).toBe('assets[0].path');
    expect(errorOf(write('assets/ruby/.hidden.png'))?.field).toBe('assets[0].path');
    expect(errorOf(write('assets/ruby/../../x.png'))?.field).toBe('assets[0].path');
    const twice = { ...change, assets: [CHANGE.assets[0], CHANGE.assets[0]] };
    expect(errorOf(twice)).toMatchObject({ field: 'assets[1].path', reason: 'is written twice' });
    expect(errorOf({ ...change, ops: [], assets: [] })?.reason).toBe('must change something');
    // A byte write with no command is a change with no operations (D-n).
    expect(errorOf({ ...change, ops: [] })).toBeUndefined();
  });

  it('carries nothing about a computer: every field of every message is listed here', () => {
    const fields = new Set(VALID.flatMap((message) => Object.keys(message)));
    expect([...fields].sort()).toEqual([
      'app',
      'assets',
      'at',
      'author',
      'base',
      'by',
      'can',
      'change',
      'colour',
      'element',
      'field',
      'files',
      'hash',
      'id',
      'label',
      'name',
      'number',
      'ops',
      'path',
      'plugins',
      'protocol',
      'reason',
      'section',
      'sha256',
      'targets',
      'type',
      'value',
      'version',
      'who',
      'you',
    ]);
  });
});
