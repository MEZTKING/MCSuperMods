/**
 * A strict reader of the YAML the community repository's workflows and issue form are written
 * in, for the tests only (no YAML package is a dependency of the tools): block mappings and
 * sequences, `|` and `>` block scalars with their chomping, plain, single- and double-quoted
 * scalars, flow sequences and flow mappings of scalars, and comments. Anything else (anchors,
 * tags, multi-line flow, tabs for indentation, a key twice) throws, so a workflow the reader
 * does not understand fails the test rather than passing unread.
 *
 * @packageDocumentation
 */

/** A YAML value as read. */
export type Yaml = string | number | boolean | null | Yaml[] | { [key: string]: Yaml };

interface Line {
  indent: number;
  text: string;
  number: number;
}

class YamlError extends Error {
  constructor(line: number, message: string) {
    super(`line ${line}: ${message}`);
    this.name = 'YamlError';
  }
}

/** The text before a comment (`#` after a space, outside quotes). */
function stripComment(text: string): string {
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote !== null) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '#' && (i === 0 || text[i - 1] === ' ')) return text.slice(0, i).trimEnd();
  }
  return text.trimEnd();
}

function splitFlow(inner: string, line: number): string[] {
  const parts: string[] = [];
  let quote: string | null = null;
  let current = '';
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i] as string;
    if (quote !== null) {
      current += c;
      if (c === '\\' && quote === '"') {
        current += inner[i + 1] ?? '';
        i++;
      } else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
      current += c;
    } else if (c === '[' || c === ']' || c === '{' || c === '}') {
      throw new YamlError(line, 'nested flow collections are not read');
    } else if (c === ',') {
      parts.push(current.trim());
      current = '';
    } else current += c;
  }
  if (quote !== null) throw new YamlError(line, 'an unclosed quote');
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

/** A scalar, or a one-line flow collection. */
function scalar(raw: string, line: number): Yaml {
  const text = raw.trim();
  if (text.startsWith('[')) {
    if (!text.endsWith(']')) throw new YamlError(line, 'a flow sequence must end on its line');
    return splitFlow(text.slice(1, -1), line).map((part) => scalar(part, line));
  }
  if (text.startsWith('{')) {
    if (!text.endsWith('}')) throw new YamlError(line, 'a flow mapping must end on its line');
    const out: { [key: string]: Yaml } = {};
    for (const part of splitFlow(text.slice(1, -1), line)) {
      const colon = part.indexOf(': ');
      if (colon < 0) throw new YamlError(line, `"${part}" is not key: value`);
      const key = String(scalar(part.slice(0, colon), line));
      if (Object.hasOwn(out, key)) throw new YamlError(line, `the key ${key} twice`);
      out[key] = scalar(part.slice(colon + 2), line);
    }
    return out;
  }
  if (text.startsWith('"')) {
    if (!text.endsWith('"') || text.length < 2) throw new YamlError(line, 'an unclosed quote');
    return JSON.parse(text) as string;
  }
  if (text.startsWith("'")) {
    if (!text.endsWith("'") || text.length < 2) throw new YamlError(line, 'an unclosed quote');
    return text.slice(1, -1).replaceAll("''", "'");
  }
  if (/^[&*!|>%@`]/.test(text))
    throw new YamlError(line, `"${text}" uses YAML this reader does not read`);
  if (text === '' || text === '~' || text === 'null') return null;
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (/^-?\d+$/.test(text)) return Number(text);
  return text;
}

/** Splits `key: rest`, or `null` when the line holds no key. */
function keyOf(text: string, line: number): { key: string; rest: string } | null {
  const quoted = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')\s*:(\s|$)/.exec(text);
  if (quoted !== null) {
    return {
      key: String(scalar(quoted[1] as string, line)),
      rest: text.slice(quoted[0].length).trim(),
    };
  }
  const plain = /^([^\s"'[{#&*!|>%@`-][^:#]*?|-[^\s:][^:#]*?)\s*:(\s|$)/.exec(text);
  if (plain === null) return null;
  return { key: (plain[1] as string).trim(), rest: text.slice(plain[0].length).trim() };
}

class Reader {
  private index = 0;
  private readonly raw: string[];
  private readonly lines: Line[];
  constructor(raw: string[], lines: Line[]) {
    this.raw = raw;
    this.lines = lines;
  }

  private peek(): Line | undefined {
    return this.lines[this.index];
  }

  /** A block scalar's lines after the header at `header`. */
  private block(header: Line, style: string): string {
    const fold = style.startsWith('>');
    const chomp = style.includes('-') ? 'strip' : style.includes('+') ? 'keep' : 'clip';
    const body: string[] = [];
    let row = header.number; // 0-based index of the next raw line
    let indent = -1;
    while (row < this.raw.length) {
      const text = this.raw[row] as string;
      if (text.trim() === '') {
        body.push('');
        row++;
        continue;
      }
      const own = text.length - text.trimStart().length;
      if (indent < 0) {
        if (own <= header.indent) break;
        indent = own;
      }
      if (own < indent) break;
      body.push(text.slice(indent));
      row++;
    }
    while (body.length > 0 && body.at(-1) === '') body.pop();
    while (this.peek() !== undefined && (this.peek() as Line).number <= row) this.index++;
    let value = fold
      ? body.reduce(
          (out, part, i) =>
            i === 0
              ? part
              : part === ''
                ? `${out}\n`
                : `${out}${out.endsWith('\n') ? '' : ' '}${part}`,
          '',
        )
      : body.join('\n');
    if (chomp !== 'strip') value += '\n';
    return value;
  }

  /** The value after `key:` on `line`. */
  private valueAfter(line: Line, rest: string): Yaml {
    if (/^[|>][-+]?$/.test(rest)) return this.block(line, rest);
    if (rest !== '') return scalar(rest, line.number);
    const next = this.peek();
    if (next === undefined || next.indent < line.indent) return null;
    if (next.indent === line.indent && next.text.startsWith('- '))
      return this.sequence(next.indent);
    if (next.indent <= line.indent) return null;
    return this.node(next.indent);
  }

  node(indent: number): Yaml {
    const line = this.peek();
    if (line === undefined) return null;
    if (line.indent !== indent) throw new YamlError(line.number, 'unexpected indentation');
    return line.text === '-' || line.text.startsWith('- ')
      ? this.sequence(indent)
      : this.mapping(indent);
  }

  private mapping(indent: number, first?: { key: string; rest: string; line: Line }): Yaml {
    const out: { [key: string]: Yaml } = {};
    const put = (key: string, value: Yaml, line: number): void => {
      if (Object.hasOwn(out, key)) throw new YamlError(line, `the key ${key} twice`);
      out[key] = value;
    };
    if (first !== undefined)
      put(first.key, this.valueAfter(first.line, first.rest), first.line.number);
    for (;;) {
      const line = this.peek();
      if (line === undefined || line.indent < indent) return out;
      if (line.indent > indent) throw new YamlError(line.number, 'unexpected indentation');
      if (line.text.startsWith('- ')) return out;
      const pair = keyOf(line.text, line.number);
      if (pair === null) throw new YamlError(line.number, `"${line.text}" is not key: value`);
      this.index++;
      put(pair.key, this.valueAfter(line, pair.rest), line.number);
    }
  }

  private sequence(indent: number): Yaml[] {
    const out: Yaml[] = [];
    for (;;) {
      const line = this.peek();
      if (line === undefined || line.indent !== indent) return out;
      if (line.text !== '-' && !line.text.startsWith('- ')) return out;
      this.index++;
      const rest = line.text === '-' ? '' : line.text.slice(2).trim();
      const inner = indent + (line.text.length - line.text.slice(1).trimStart().length);
      if (rest === '') {
        const next = this.peek();
        out.push(next !== undefined && next.indent > indent ? this.node(next.indent) : null);
        continue;
      }
      const pair = rest.startsWith('[') || rest.startsWith('{') ? null : keyOf(rest, line.number);
      if (pair === null) {
        out.push(scalar(rest, line.number));
        continue;
      }
      const virtual: Line = { indent: inner, text: rest, number: line.number };
      out.push(this.mapping(inner, { ...pair, line: virtual }));
    }
  }
}

/**
 * Reads a YAML document of the subset described above.
 *
 * @throws Error naming the line for anything outside it.
 */
export function readYaml(text: string): Yaml {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const lines: Line[] = [];
  raw.forEach((value, i) => {
    if (/^\t/.test(value)) throw new YamlError(i + 1, 'tabs are not indentation');
    const stripped = stripComment(value);
    if (stripped.trim() === '') return;
    lines.push({
      indent: stripped.length - stripped.trimStart().length,
      text: stripped.trim(),
      number: i + 1,
    });
  });
  const reader = new Reader(raw, lines);
  const first = lines[0];
  if (first === undefined) return null;
  const value = reader.node(first.indent);
  return value;
}
