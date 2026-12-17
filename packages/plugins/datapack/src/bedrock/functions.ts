/**
 * `minecraft:function` to its lines as a `function_lines` reference, and `#minecraft:tick` to
 * `tick.json` (ADR 0155 D13, A10).
 *
 * A function's file goes in the behaviour pack's functions folder at its namespace and path
 * (`functions/<ns>/<path>.mcfunction`, the names `/function <ns>/<path>` and `tick.json` use);
 * its lines go as a reference that only the assembler's command translator answers, so the
 * command table never enters this plugin. The tick tag lists the project's functions it names
 * (through the tags it holds) under `values`; Bedrock has no load list and no other function
 * tags.
 *
 * Owner: B1309.
 */
import {
  type BedrockLeftOut,
  type BedrockLowerContext,
  type BedrockLowering,
  bedrockRef,
  type Element,
  type Json,
} from '@msm/plugin-api';

const FUNCTION = 'minecraft:function';
const FUNCTION_TAG = 'minecraft:tag/function';
const TICK = 'minecraft:tick';
const LOAD = 'minecraft:load';

/** The namespace and path of an id. */
function split(id: string): [string, string] {
  const colon = id.indexOf(':');
  return colon < 0 ? ['minecraft', id] : [id.slice(0, colon), id.slice(colon + 1)];
}

/** An id with its namespace (`#` kept in front of a tag's). */
function javaId(id: string): string {
  const tag = id.startsWith('#') ? '#' : '';
  const bare = id.slice(tag.length);
  return bare.includes(':') ? id : `${tag}minecraft:${bare}`;
}

/** A function's Bedrock name: its path under the functions folder, without the ending. */
export function bedrockFunctionName(id: string): string {
  return split(id).join('/');
}

/** The function's part of the add-on, or the tick tag's. */
export function lowerFunction(element: Element, context: BedrockLowerContext): BedrockLowering {
  if (element.kind === FUNCTION_TAG) return lowerFunctionTag(element, context);
  const { paths } = context.facts;
  const raw = (element.data as { lines?: Json }).lines;
  const lines = Array.isArray(raw) ? raw.filter((line) => typeof line === 'string') : [];
  // The lines' place (ADR 0160 D6): the translator numbers lines from 1 in this list, so a line
  // is `/lines/<number - 1>` when every value is a line as written.
  const at = Array.isArray(raw) && lines.length === raw.length ? '/lines' : undefined;
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${paths.behaviour.functions}/${bedrockFunctionName(element.id)}${paths.extensions.function}`,
        contents: {
          lines: bedrockRef('function_lines', { path: element.id, lines }, undefined, at),
        },
      },
    ],
    entries: [],
    leftOut: [],
  };
}

/** The whole tag left out, with its reason. */
function tagLeftOut(element: Element, words: string): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason: 'no-twin', words }],
  };
}

/** `#minecraft:tick` to `tick.json`; the load tag and every other function tag left out. */
function lowerFunctionTag(element: Element, context: BedrockLowerContext): BedrockLowering {
  if (element.id === LOAD) {
    return tagLeftOut(element, 'Bedrock has no list of functions run when a world loads.');
  }
  if (element.id !== TICK) {
    return tagLeftOut(
      element,
      'Bedrock has no function tags: only the functions run every tick have a list.',
    );
  }
  const values: string[] = [];
  const leftOut: BedrockLeftOut[] = [];
  const seen = new Set<string>();
  // `top` is the place of the value of this tag that led here (ADR 0160 D6): a value of a nested
  // tag is marked at the tag's own value that names it.
  const add = (tag: Element, top?: string): void => {
    const listed = (tag.data as { values?: Json }).values;
    for (const [index, value] of (Array.isArray(listed) ? listed : []).entries()) {
      const at = top ?? `/values/${index}`;
      const entry = typeof value === 'string' ? { id: value, required: true } : value;
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const id = typeof entry.id === 'string' ? javaId(entry.id) : '';
      const required = entry.required !== false;
      if (id === '' || seen.has(id)) continue;
      seen.add(id);
      const inner = id.startsWith('#')
        ? context.projectElement(FUNCTION_TAG, id.slice(1))
        : context.projectElement(FUNCTION, id);
      if (inner === undefined) {
        // Java skips a value that is not required and missing; the list without it does the same.
        if (required) {
          leftOut.push({
            element: { id: element.id, kind: element.kind },
            part: id,
            reason: 'missing-name',
            words: `The project has no ${id.startsWith('#') ? 'function tag' : 'function'} ${id}.`,
            at,
          });
        }
      } else if (id.startsWith('#')) add(inner, at);
      else values.push(bedrockFunctionName(id));
    }
  };
  add(element);
  return {
    files:
      values.length === 0
        ? []
        : [
            {
              pack: 'behaviour',
              path: context.facts.paths.behaviour.tickList,
              contents: { json: { values } },
            },
          ],
    entries: [],
    leftOut,
  };
}
