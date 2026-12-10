/**
 * Names from a class file, never its code (ADR 0151 D2 and D10): the class's own name from the
 * constant pool, and the classes a `@Mixin` annotation names, from the class's
 * `RuntimeInvisibleAnnotations` and `RuntimeVisibleAnnotations`. Fields' and methods'
 * attributes (where code lives) are stepped over by their lengths without being read; nothing
 * is loaded, run or decompiled. A file that does not hold together answers `null`.
 *
 * @packageDocumentation
 */

/** What a class file names. */
export interface ClassNames {
  /** The class's own name, dotted (`com.example.mixin.ZombieMixin`). */
  name: string;
  /** The classes its `@Mixin` annotation names (`value` and `targets`), dotted, in order. */
  mixinTargets: string[];
}

const MAGIC = 0xcafebabe;
const MIXIN_DESCRIPTOR = 'Lorg/spongepowered/asm/mixin/Mixin;';
/** More constant pool slots than this is not a class file MSM reads. */
const MAX_POOL = 0xffff;
/** Annotations and lists nested deeper than this are not a class file MSM reads. */
const MAX_DEPTH = 32;

class Overrun extends Error {}

class Cursor {
  at = 0;
  readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }
  need(length: number): void {
    if (this.at + length > this.bytes.byteLength) throw new Overrun();
  }
  u1(): number {
    this.need(1);
    return this.bytes[this.at++] as number;
  }
  u2(): number {
    this.need(2);
    const value = ((this.bytes[this.at] as number) << 8) | (this.bytes[this.at + 1] as number);
    this.at += 2;
    return value;
  }
  u4(): number {
    this.need(4);
    const value = ((this.u2() << 16) | this.u2()) >>> 0;
    return value;
  }
  skip(length: number): void {
    this.need(length);
    this.at += length;
  }
}

/** A binary name or descriptor as a dotted class name. */
function dotted(name: string): string {
  const bare = name.startsWith('L') && name.endsWith(';') ? name.slice(1, -1) : name;
  return bare.replace(/\//g, '.');
}

/**
 * Reads a class file's own name and its `@Mixin` targets; `null` when the bytes are not a
 * class file that holds together.
 */
export function readClassNames(bytes: Uint8Array): ClassNames | null {
  try {
    return read(new Cursor(bytes));
  } catch (error) {
    if (error instanceof Overrun) return null;
    throw error;
  }
}

function read(cursor: Cursor): ClassNames | null {
  if (cursor.u4() !== MAGIC) return null;
  cursor.skip(4); // Minor and major version.
  const poolCount = cursor.u2();
  if (poolCount === 0 || poolCount > MAX_POOL) return null;
  const utf8: (string | undefined)[] = new Array(poolCount);
  const classNameIndex: (number | undefined)[] = new Array(poolCount);
  const decoder = new TextDecoder('utf-8');
  for (let slot = 1; slot < poolCount; slot += 1) {
    const tag = cursor.u1();
    switch (tag) {
      case 1: {
        const length = cursor.u2();
        cursor.need(length);
        utf8[slot] = decoder.decode(cursor.bytes.subarray(cursor.at, cursor.at + length));
        cursor.at += length;
        break;
      }
      case 7:
        classNameIndex[slot] = cursor.u2();
        break;
      case 8:
      case 16:
      case 19:
      case 20:
        cursor.skip(2);
        break;
      case 15:
        cursor.skip(3);
        break;
      case 3:
      case 4:
      case 9:
      case 10:
      case 11:
      case 12:
      case 17:
      case 18:
        cursor.skip(4);
        break;
      case 5:
      case 6:
        cursor.skip(8);
        slot += 1; // A long or double takes two slots.
        break;
      default:
        return null;
    }
  }
  const utf8At = (index: number): string | null => utf8[index] ?? null;
  cursor.skip(2); // Access flags.
  const thisClass = classNameIndex[cursor.u2()];
  const name = thisClass === undefined ? null : utf8At(thisClass);
  if (name === null) return null;
  cursor.skip(2); // Super class.
  cursor.skip(cursor.u2() * 2); // Interfaces.
  for (let group = 0; group < 2; group += 1) {
    // Fields, then methods: each member's attributes stepped over by length, never read.
    const members = cursor.u2();
    for (let m = 0; m < members; m += 1) {
      cursor.skip(6);
      skipAttributes(cursor);
    }
  }
  const mixinTargets: string[] = [];
  const attributes = cursor.u2();
  for (let a = 0; a < attributes; a += 1) {
    const attributeName = utf8At(cursor.u2());
    const length = cursor.u4();
    cursor.need(length);
    const end = cursor.at + length;
    if (
      attributeName === 'RuntimeInvisibleAnnotations' ||
      attributeName === 'RuntimeVisibleAnnotations'
    ) {
      const body = new Cursor(cursor.bytes.subarray(cursor.at, end));
      const count = body.u2();
      for (let n = 0; n < count; n += 1) readAnnotation(body, utf8At, mixinTargets, 0);
    }
    cursor.at = end;
  }
  return { name: dotted(name), mixinTargets };
}

function skipAttributes(cursor: Cursor): void {
  const count = cursor.u2();
  for (let a = 0; a < count; a += 1) {
    cursor.skip(2);
    cursor.skip(cursor.u4());
  }
}

/** Reads one annotation, collecting a top-level `@Mixin`'s `value` and `targets`. */
function readAnnotation(
  cursor: Cursor,
  utf8At: (index: number) => string | null,
  targets: string[],
  depth: number,
): void {
  if (depth > MAX_DEPTH) throw new Overrun();
  const isMixin = utf8At(cursor.u2()) === MIXIN_DESCRIPTOR && depth === 0;
  const pairs = cursor.u2();
  for (let p = 0; p < pairs; p += 1) {
    const key = utf8At(cursor.u2());
    const collect = isMixin && (key === 'value' || key === 'targets');
    readElementValue(cursor, utf8At, collect ? targets : null, depth + 1);
  }
}

function readElementValue(
  cursor: Cursor,
  utf8At: (index: number) => string | null,
  targets: string[] | null,
  depth: number,
): void {
  if (depth > MAX_DEPTH) throw new Overrun();
  const tag = String.fromCharCode(cursor.u1());
  switch (tag) {
    case 'c': {
      const descriptor = utf8At(cursor.u2());
      if (targets !== null && descriptor !== null) targets.push(dotted(descriptor));
      return;
    }
    case 's': {
      const value = utf8At(cursor.u2());
      if (targets !== null && value !== null) targets.push(dotted(value));
      return;
    }
    case 'B':
    case 'C':
    case 'D':
    case 'F':
    case 'I':
    case 'J':
    case 'S':
    case 'Z':
      cursor.skip(2);
      return;
    case 'e':
      cursor.skip(4);
      return;
    case '@':
      readAnnotation(cursor, utf8At, [], depth + 1);
      return;
    case '[': {
      const count = cursor.u2();
      for (let n = 0; n < count; n += 1) readElementValue(cursor, utf8At, targets, depth + 1);
      return;
    }
    default:
      throw new Overrun();
  }
}
