/**
 * A key as one token of a JSON pointer (RFC 6901: `~` and `/` escaped), for the places of the
 * parts left out in an element's data (ADR 0160 D6).
 */
export function token(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}
