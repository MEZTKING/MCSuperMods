/**
 * A Bedrock `.lang` file read (ADR 0151 R4): `key=words` lines, a byte order mark and Windows
 * line ends looked past, blank lines and comment lines skipped, and a comment after a tab at a
 * line's end left out of its words (the facts' `reading.langComment`, `##`). A line without `=`
 * or with an empty key is listed, not read; a key written twice keeps its first words, as the
 * add-on's writer does, and is listed. Pure.
 *
 * @packageDocumentation
 */

/** One line read. */
export interface BedrockLangLine {
  key: string;
  text: string;
  /** Its line number, from 1. */
  line: number;
}

/** A line the reader passed over, and why. */
export interface BedrockLangSkipped {
  line: number;
  reason: 'no-equals' | 'no-key' | 'repeated';
}

/** {@link readBedrockLang}'s answer. */
export interface BedrockLang {
  /** The lines read, in the file's order, one a key. */
  lines: BedrockLangLine[];
  skipped: BedrockLangSkipped[];
}

/** The most lines read from one file. */
export const BEDROCK_LANG_MAX_LINES = 200_000;

/**
 * Reads a `.lang` file's text.
 *
 * @param comment What starts a comment (the facts' `reading.langComment`).
 */
export function readBedrockLang(text: string, comment: string): BedrockLang {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const lines: BedrockLangLine[] = [];
  const skipped: BedrockLangSkipped[] = [];
  const seen = new Set<string>();
  const rows = source.split(/\r?\n|\r/);
  const total = Math.min(rows.length, BEDROCK_LANG_MAX_LINES);
  for (let index = 0; index < total; index += 1) {
    const row = rows[index] as string;
    const line = index + 1;
    if (row.trim() === '' || row.trimStart().startsWith(comment)) continue;
    const equals = row.indexOf('=');
    if (equals === -1) {
      skipped.push({ line, reason: 'no-equals' });
      continue;
    }
    const key = row.slice(0, equals).trim();
    if (key === '') {
      skipped.push({ line, reason: 'no-key' });
      continue;
    }
    let words = row.slice(equals + 1);
    const tail = words.indexOf(`\t${comment}`);
    if (tail !== -1) words = words.slice(0, tail);
    words = words.replace(/\t+$/, '');
    if (seen.has(key)) {
      skipped.push({ line, reason: 'repeated' });
      continue;
    }
    seen.add(key);
    lines.push({ key, text: words, line });
  }
  return { lines, skipped };
}

/** Reads a `.lang` file's bytes as UTF-8. */
export function readBedrockLangBytes(bytes: Uint8Array, comment: string): BedrockLang {
  return readBedrockLang(new TextDecoder('utf-8').decode(bytes), comment);
}
