/**
 * Every left-out part has its place (ADR 0160 D3 and D6, B1431): over every library entry and the
 * Bedrock sample on every target that exports for Bedrock, each line the real exporter's plan
 * names is
 *
 * - a whole element (no `part`), said at the Studio's head;
 * - a part with `at`, a JSON pointer that resolves in the element's data;
 * - a part with `section: 'name'`, the element's name, shown at the Name field; or
 * - on the named list below, whose length a target is pinned: only the parts inside a structure
 *   template's file and the block model's notes, which have no field of their own (BPQ1).
 *
 * And every built-in kind declares `bedrockSupport`, so the Add dialog and the Creator never read
 * the default.
 *
 * It lives with the tool for the floor's reason (`floor.test.ts`): it needs the exporter and every
 * plugin's kinds.
 */
import { plan } from '@msm/exporters/bedrock-addon';
import type { BedrockLeftOut, Element, Json } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import { builtInPlugins } from '../../app/src/renderer/src/plugins/built-in.ts';
import { ALL_TARGETS } from './cli.ts';
import { gather, type ProjectContent, targetAddon } from './gather.ts';
import { libraryEntries } from './library.ts';
import { readProject, SAMPLE_FOLDER } from './sample.ts';

vi.setConfig({ testTimeout: 300_000 });

/** The parts with no field of their own, folded (ids and numbers out), with their counts. */
const NO_FIELD: Readonly<Record<string, number>> = {
  'minecraft:structure_template|what its blocks hold': 25,
  'minecraft:structure_template|its blocks of <id>': 4,
  'minecraft:structure_template|its entities': 1,
};

/** Resolves an RFC 6901 pointer in a JSON value; `undefined` when a step is missing. */
export function resolvePointer(data: unknown, pointer: string): unknown {
  if (pointer === '') return data;
  if (!pointer.startsWith('/')) return undefined;
  let node: unknown = data;
  for (const raw of pointer.slice(1).split('/')) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(node)) {
      if (!/^(0|[1-9][0-9]*)$/.test(token)) return undefined;
      node = node[Number(token)];
    } else if (node !== null && typeof node === 'object') {
      if (!Object.hasOwn(node, token)) return undefined;
      node = (node as Record<string, Json>)[token];
    } else return undefined;
    if (node === undefined) return undefined;
  }
  return node;
}

/** A part with ids, quoted names and numbers folded, so the list counts kinds of part. */
function fold(line: BedrockLeftOut): string {
  const part = (line.part ?? '')
    .replace(/"[^"]*"/g, '"…"')
    .replace(/[a-z0-9_.-]+:[a-z0-9_./-]+/g, '<id>')
    .replace(/\b[0-9]+\b/g, 'N');
  return `${line.element.kind}|${part}`;
}

/** What one target's library and sample give. */
interface Places {
  lines: number;
  /** Whole elements, said at the Studio's head. */
  whole: number;
  /** Parts with `at`. */
  at: number;
  /** Whole elements with `at`: a reference with no answer that left the element out. */
  wholeAt: number;
  name: number;
  section: number;
  /** Lines whose `at` does not resolve, in words. */
  broken: string[];
  /** Parts with no place, folded, with their counts. */
  noField: Record<string, number>;
}

async function places(targetId: string): Promise<Places> {
  const addon = await targetAddon(targetId);
  const projects: ProjectContent[] = (await libraryEntries(addon)).map((entry) => entry.project);
  projects.push(await readProject(SAMPLE_FOLDER));
  const out: Places = {
    lines: 0,
    whole: 0,
    at: 0,
    wholeAt: 0,
    name: 0,
    section: 0,
    broken: [],
    noField: {},
  };
  for (const project of projects) {
    const byKey = new Map<string, Element>(
      project.elements.map((element) => [`${element.kind}|${element.id}`, element]),
    );
    const planned = plan((await gather(project, addon)).input);
    for (const line of planned.leftOut) {
      out.lines++;
      const element = byKey.get(`${line.element.kind}|${line.element.id}`);
      if (line.at !== undefined) {
        if (line.part === undefined) out.wholeAt++;
        else out.at++;
        if (element === undefined || resolvePointer(element.data, line.at) === undefined) {
          out.broken.push(
            `${project.name}: ${line.element.kind} ${line.element.id} "${line.part ?? ''}" at ${line.at}`,
          );
        }
        continue;
      }
      if (line.section === 'name') {
        out.name++;
        continue;
      }
      if (line.section !== undefined) {
        out.section++;
        continue;
      }
      if (line.part === undefined) {
        out.whole++;
        continue;
      }
      const key = fold(line);
      out.noField[key] = (out.noField[key] ?? 0) + 1;
    }
  }
  return out;
}

describe('every built-in kind', () => {
  it('declares bedrockSupport, none for a kind without a Bedrock lowering', () => {
    const missing: string[] = [];
    const wrong: string[] = [];
    for (const plugin of builtInPlugins) {
      for (const kind of plugin.contributes.elementKinds ?? []) {
        if (kind.bedrockSupport === undefined) missing.push(kind.id);
        else if (kind.lowerBedrock === undefined && kind.bedrockSupport !== 'none') {
          wrong.push(kind.id);
        } else if (kind.lowerBedrock !== undefined && kind.bedrockSupport === 'none') {
          wrong.push(kind.id);
        }
      }
    }
    expect(missing).toEqual([]);
    expect(wrong).toEqual([]);
  });
});

describe.each(ALL_TARGETS)('the library and the sample on %s', (id) => {
  it('give every part a place that resolves, or name it on the pinned list', async () => {
    const found = await places(id);
    console.info(
      `${id}: ${found.lines} lines: ${found.whole} whole, ${found.wholeAt} whole with at, ${found.at} parts with at, ${found.name} the name, ${found.section} a section, ${Object.values(found.noField).reduce((sum, n) => sum + n, 0)} with no field`,
    );
    expect(found.broken).toEqual([]);
    expect(found.noField).toEqual(NO_FIELD);
  });
});
