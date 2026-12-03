/**
 * What may cross between a plugin and the host, checked as the app checks it (ADR 0035 D3):
 * JSON and `Uint8Array` all the way down, and a rough size of a message. The checks work on
 * values of any realm, as a bundle run in a `node:vm` context makes its own objects.
 *
 * @packageDocumentation
 */

/** Whether `value` is a `Uint8Array` of any realm. */
export function isBytes(value: unknown): value is Uint8Array {
  return (
    ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === '[object Uint8Array]'
  );
}

/** Whether `value` is a plain object of any realm (its prototype is a realm's `Object.prototype` or `null`). */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || isBytes(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || Object.getPrototypeOf(proto) === null;
}

/** Whether `value` is JSON or `Uint8Array` all the way down (the app's `isCloneableResult`). */
export function isCloneable(value: unknown, depth = 0): boolean {
  if (depth > 200) return false;
  if (value === null) return true;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object': {
      if (isBytes(value)) return true;
      if (Array.isArray(value)) return value.every((item) => isCloneable(item, depth + 1));
      if (!isPlainObject(value)) return false;
      return Object.values(value).every(
        (item) => item === undefined || isCloneable(item, depth + 1),
      );
    }
    default:
      return false;
  }
}

/**
 * A rough size of a message in bytes (string characters, `Uint8Array` bytes, 8 a number),
 * stopping once past `limit` (the app's `estimateBytes`).
 */
export function estimateBytes(value: unknown, limit = Number.POSITIVE_INFINITY): number {
  let total = 0;
  const stack: unknown[] = [value];
  const seen = new Set<object>();
  while (stack.length > 0 && total <= limit) {
    const item = stack.pop();
    if (typeof item === 'string') total += item.length + 2;
    else if (typeof item === 'number' || typeof item === 'boolean') total += 8;
    else if (ArrayBuffer.isView(item)) total += item.byteLength;
    else if (item !== null && typeof item === 'object') {
      if (seen.has(item)) continue;
      seen.add(item);
      if (Array.isArray(item)) {
        total += 2;
        for (const entry of item) stack.push(entry);
      } else {
        for (const [key, entry] of Object.entries(item)) {
          total += key.length + 4;
          stack.push(entry);
        }
      }
    } else total += 4;
  }
  return total;
}

/** A deep copy without functions or `undefined` (the data fields of a contribution). */
export function dataOnly(value: unknown, depth = 0): unknown {
  if (depth > 50 || typeof value === 'function') return undefined;
  if (value === null || typeof value !== 'object') return value;
  if (isBytes(value)) return value;
  if (Array.isArray(value)) return value.map((item) => dataOnly(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item !== 'function' && item !== undefined) out[key] = dataOnly(item, depth + 1);
  }
  return out;
}

/** The message of a thrown value of any realm. */
export function messageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const name = 'name' in error ? String(error.name) : 'Error';
    return `${name}: ${String(error.message)}`;
  }
  return String(error);
}
