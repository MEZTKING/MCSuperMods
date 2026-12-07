/**
 * Keys and hashes of the live views (B580; moved out of `client.ts` by B1039): short hashes of
 * text and compact, sorted JSON. `client.ts` re-exports both; code that needs only these imports
 * them from here, so the terrain client is not part of the renderer's first paint.
 */

/** A short hash of text (cyrb53, as hex); for cache keys, not for security. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/**
 * Compact JSON with object keys sorted and `undefined` members left out, so equal values give
 * equal text (cache keys and hashes).
 */
export function stableKey(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return typeof value === 'bigint' ? `${value}n` : (JSON.stringify(value) ?? 'null');
  }
  if (Array.isArray(value)) return `[${value.map((item) => stableKey(item)).join(',')}]`;
  const record = value as Record<string, unknown>;
  const parts: string[] = [];
  for (const key of Object.keys(record).sort()) {
    if (record[key] === undefined) continue;
    parts.push(`${JSON.stringify(key)}:${stableKey(record[key])}`);
  }
  return `{${parts.join(',')}}`;
}
