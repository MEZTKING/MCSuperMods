/**
 * The work of `msm.bedrock.own` (see `validators.ts`), loaded on first use. Pure: it reads the
 * project's elements only.
 */
import type { Element, Json, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';

/** The kind ids, written out rather than imported, so this lazy chunk shares no chunk with the
 * plugin's first-paint index. */
const BEDROCK_EXTRAS_KIND = 'msm:bedrock_extras';
const BEDROCK_FILE_KIND = 'msm:bedrock_file';

/** Every code the validators report. */
export const BEDROCK_PROBLEM_CODES = [
  'bedrock.extras-for',
  'bedrock.extras-file',
  'bedrock.extras-lines',
  'bedrock.file-path',
  'bedrock.file-json',
] as const;

const record = (value: Json | undefined): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};

const text = (value: Json | undefined): string => (typeof value === 'string' ? value : '');

const emptyObject = (value: Json): boolean =>
  value !== null && typeof value === 'object' && Object.keys(value).length === 0;

/** The kind of element whose Bedrock file each `file` of an extras element is. */
const KIND_OF_FILE: Readonly<Record<string, string>> = {
  block: 'msm:block',
  item: 'msm:item',
  entity: 'msm:entity',
  spawn_rules: 'msm:entity',
  client_entity: 'msm:entity',
  recipe: 'minecraft:recipe',
  loot_table: 'minecraft:loot_table',
  function: 'minecraft:function',
};

/** `file` in words, for a sentence. */
const FILE_WORDS: Readonly<Record<string, string>> = {
  block: 'block file',
  item: 'item file',
  entity: 'mob file',
  spawn_rules: 'spawn rules',
  client_entity: 'look on Bedrock',
  recipe: 'recipe',
  loot_table: 'loot table',
  function: 'function',
};

/** A kind in words. */
const KIND_WORDS: Readonly<Record<string, string>> = {
  'msm:block': 'a block',
  'msm:item': 'an item',
  'msm:entity': 'a mob',
  'minecraft:recipe': 'a recipe',
  'minecraft:loot_table': 'a loot table',
  'minecraft:function': 'a function',
};

/** What extras may add to, in words. */
const THINGS = 'block, item, mob, recipe, loot table or function';

/**
 * JSON as Bedrock reads it: `//` and `/* *\/` comments outside strings are allowed. `undefined`
 * when the text is not JSON.
 */
export function parseBedrockJson(source: string): Json | undefined {
  let out = '';
  let inString = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i] as string;
    if (inString) {
      out += char;
      if (char === '\\') {
        out += source[i + 1] ?? '';
        i++;
      } else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      out += '\n';
      continue;
    } else if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) return undefined;
      i = end + 1;
      out += ' ';
      continue;
    }
    out += char;
  }
  try {
    return JSON.parse(out) as Json;
  } catch {
    return undefined;
  }
}

/** A place in a pack: plain relative parts of letters, digits, `_`, `-` and `.`. */
export function plainPackPath(path: string): boolean {
  return (
    path !== '' &&
    path.split('/').every((part) => /^[A-Za-z0-9_.-]+$/.test(part) && part !== '.' && part !== '..')
  );
}

function problem(element: Element, code: string, message: string, path: string): Problem {
  return {
    severity: 'warning',
    code,
    message,
    elementId: element.id,
    elementKind: element.kind,
    path,
  };
}

/** Every problem of the project's Bedrock extras and Bedrock files of your own. */
export function validate(input: ValidationInput): Problem[] {
  const problems: Problem[] = [];
  for (const element of input.elements) {
    const data = record(element.data);
    if (element.kind === BEDROCK_EXTRAS_KIND) {
      const id = text(data.for);
      const file = text(data.file);
      if (id === '') {
        problems.push(problem(element, 'bedrock.extras-for', `It names no ${THINGS}.`, '/for'));
        continue;
      }
      const found = input.elements.filter(
        (other) => other.id === id && KIND_WORDS[other.kind] !== undefined,
      );
      if (found.length === 0) {
        problems.push(
          problem(element, 'bedrock.extras-for', `This mod has no ${THINGS} called ${id}.`, '/for'),
        );
        continue;
      }
      const wanted = KIND_OF_FILE[file];
      if (wanted !== undefined && !found.some((other) => other.kind === wanted)) {
        const kind = (found[0] as Element).kind;
        problems.push(
          problem(
            element,
            'bedrock.extras-file',
            `${id} is ${KIND_WORDS[kind]}, which has no Bedrock ${FILE_WORDS[file]}.`,
            '/file',
          ),
        );
      } else if (file === 'function' && data.merge !== undefined && !emptyObject(data.merge)) {
        problems.push(
          problem(
            element,
            'bedrock.extras-lines',
            'A function is lines, not fields: what it changes as fields is not used. Give the lines to add at its end instead.',
            '/merge',
          ),
        );
      } else if (file !== 'function' && Array.isArray(data.append) && data.append.length > 0) {
        problems.push(
          problem(
            element,
            'bedrock.extras-lines',
            'Only a function takes lines added at its end, so these lines are not used.',
            '/append',
          ),
        );
      }
    } else if (element.kind === BEDROCK_FILE_KIND) {
      const path = text(data.path);
      if (!plainPackPath(path)) {
        problems.push(
          problem(
            element,
            'bedrock.file-path',
            'Its place in the pack may hold only letters, digits, _, - and ., in parts separated by /.',
            '/path',
          ),
        );
      } else if (path.endsWith('.json') && parseBedrockJson(text(data.text)) === undefined) {
        problems.push(
          problem(element, 'bedrock.file-json', 'Its text is not JSON Bedrock can read.', '/text'),
        );
      }
    }
  }
  return problems;
}
