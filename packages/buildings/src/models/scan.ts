/**
 * Reading text models byte by byte (ADR 0145 A7): numbers and words are taken straight from the
 * file's bytes, so a 250 MB file never becomes one string or a list of lines.
 */

const POW10 = Float64Array.from({ length: 23 }, (_, n) => 10 ** n);

/** Space, tab, carriage return, line feed, form feed, vertical tab. */
export function isSpace(byte: number): boolean {
  return byte === 32 || (byte >= 9 && byte <= 13);
}

/** The bytes from `from` to `to` as text (one byte a character; for names, use {@link utf8}). */
export function ascii(bytes: Uint8Array, from: number, to: number): string {
  let text = '';
  for (let i = from; i < to; i += 1) text += String.fromCharCode(bytes[i] as number);
  return text;
}

const DECODER = new TextDecoder('utf-8');

/** The bytes from `from` to `to` as UTF-8 text. */
export function utf8(bytes: Uint8Array, from: number, to: number): string {
  return DECODER.decode(bytes.subarray(from, to));
}

/**
 * A decimal number written in bytes `from` to `to` (no spaces): digits, a point, an exponent.
 * Anything else (`nan`, `inf`, a stray word) goes through `Number` and may be `NaN`.
 */
export function readNumber(bytes: Uint8Array, from: number, to: number): number {
  let i = from;
  let negative = false;
  let c = bytes[i] as number;
  if (c === 45) {
    negative = true;
    i += 1;
  } else if (c === 43) {
    i += 1;
  }
  let mantissa = 0;
  let digits = 0;
  let exponent = 0;
  let any = false;
  for (; i < to; i += 1) {
    c = bytes[i] as number;
    if (c < 48 || c > 57) break;
    any = true;
    if (digits < 17) {
      mantissa = mantissa * 10 + (c - 48);
      if (mantissa > 0) digits += 1;
    } else {
      exponent += 1;
    }
  }
  if (i < to && bytes[i] === 46) {
    i += 1;
    for (; i < to; i += 1) {
      c = bytes[i] as number;
      if (c < 48 || c > 57) break;
      any = true;
      if (digits < 17) {
        mantissa = mantissa * 10 + (c - 48);
        exponent -= 1;
        if (mantissa > 0) digits += 1;
      }
    }
  }
  if (any && i < to && (bytes[i] === 101 || bytes[i] === 69)) {
    let j = i + 1;
    let sign = 1;
    if (bytes[j] === 45) {
      sign = -1;
      j += 1;
    } else if (bytes[j] === 43) {
      j += 1;
    }
    let e = 0;
    let some = false;
    for (; j < to; j += 1) {
      c = bytes[j] as number;
      if (c < 48 || c > 57) break;
      some = true;
      if (e < 10000) e = e * 10 + (c - 48);
    }
    if (some) {
      exponent += sign * e;
      i = j;
    }
  }
  if (!any || i !== to) return Number(ascii(bytes, from, to));
  let value: number;
  if (exponent === 0) value = mantissa;
  else if (exponent > 0)
    value = exponent <= 22 ? mantissa * (POW10[exponent] as number) : mantissa * 10 ** exponent;
  else
    value = exponent >= -22 ? mantissa / (POW10[-exponent] as number) : mantissa * 10 ** exponent;
  return negative ? -value : value;
}

/** Where the line that starts at `from` ends: the place of its line feed, or the file's end. */
export function lineEnd(bytes: Uint8Array, from: number): number {
  const at = bytes.indexOf(10, from);
  return at < 0 ? bytes.length : at;
}

/** Whether the bytes at `at` spell `word` (plain ASCII). */
export function startsWith(bytes: Uint8Array, at: number, word: string): boolean {
  if (at + word.length > bytes.length) return false;
  for (let i = 0; i < word.length; i += 1) {
    if (bytes[at + i] !== word.charCodeAt(i)) return false;
  }
  return true;
}
