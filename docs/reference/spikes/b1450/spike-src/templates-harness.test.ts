/**
 * B1450 spike harness (KQ5, KQ6, KQ10): copied into `app/test/_b1450-spike.test.ts` for one
 * run and deleted. Builds every library example and template the default target offers in two
 * namespaces, writes the namespace (and base name) as placeholders by several rules, replaces
 * them with the other names and compares with the bundle built directly; measures what the
 * reference index sees of each own-namespace string; sizes each example as a template package;
 * times lowering on each target and the Bedrock plan. Writes JSON to the scratchpad.
 */

import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  createEmptyProject,
  type Element,
  type Json,
  lowerProjectAsync,
  type Project,
  stableStringify,
} from '@msm/core';
import { createZipBytes } from '@msm/exporters';
import { plan as planAddon } from '@msm/exporters/bedrock-addon';
import type { ContentBundle, ElementTemplate, ExampleProject, Target } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, loadTarget, targetById } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { gather, targetAddon } from '../../tools/check-bedrock-addon/gather.ts';
import { mainThing } from '../src/renderer/src/changeset/make-flow';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { buildSessionReferenceIndex } from '../src/renderer/src/session/references';
import { loadSchemaContext } from '../src/renderer/src/session/schema-context';
import { templateContext } from '../src/renderer/src/studios/templates';
import { builtInKindRegistry } from './helpers/shared-ids-fixture';

const elementDocument = (e: Element) => ({ data: e.data, formatVersion: e.formatVersion, id: e.id, kind: e.kind, meta: e.meta });
const OUT = '/tmp/claude-0/s/250447040010/scratchpad/b1450/';
const SRC = 'spikesrc';
const DEST = 'newmod';
const WORD = 'ruby';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The namespace placeholder rules compared. */
const RULES: Record<string, (ns: string) => RegExp> = {
  /** Only `ns:` (an id's namespace), not after an id character. */
  idOnly: (ns) => new RegExp(`(?<![a-z0-9_.\\-/])${esc(ns)}(?=:)`, 'g'),
  /** `ns:` and `.ns.` (ids and translation keys). */
  idAndKey: (ns) => new RegExp(`(?<![a-z0-9_\\-/])${esc(ns)}(?=[:.])`, 'g'),
  /** `ns:`, `ns.` and `ns/` after anything but a letter, digit, `_` or `-` (the rule proposed). */
  idKeyPath: (ns) => new RegExp(`(?<![a-z0-9_\\-])${esc(ns)}(?=[:./])`, 'g'),
  /** The namespace as a word between characters that are not letters or digits. */
  word: (ns) => new RegExp(`(?<![a-z0-9])${esc(ns)}(?![a-z0-9])`, 'g'),
  /** Every occurrence. */
  any: (ns) => new RegExp(esc(ns), 'g'),
};

function bundleText(bundle: ContentBundle): string {
  return stableStringify({
    elements: bundle.elements.map((e) => ({ ...e })),
    assets: bundle.assets.map((a) => ({
      namespace: a.namespace,
      path: a.path,
      bytes: Buffer.from(a.bytes).toString('base64'),
    })),
  } as unknown as Json);
}

const asElement = (item: ContentBundle['elements'][number]): Element =>
  ({
    formatVersion: 1,
    id: item.id,
    kind: item.kind,
    data: item.data,
    meta: {
      createdAt: '2026-12-17T00:00:00.000Z',
      ...(item.notes === undefined ? {} : { notes: item.notes }),
      ...(item.tags === undefined ? {} : { tags: item.tags }),
    },
  }) as Element;

function projectOf(bundle: ContentBundle, ns: string, target: string): Project {
  const project = createEmptyProject('Spike', { targets: [target] });
  const names = new Map<string, Project['namespaces'][number]>();
  const space = (name: string) => {
    let found = names.get(name);
    if (found === undefined) {
      found = { name, elements: [], assets: [] };
      names.set(name, found);
      project.namespaces.push(found);
    }
    return found;
  };
  space(ns);
  for (const e of bundle.elements) space(e.id.split(':')[0] as string).elements.push(asElement(e));
  for (const a of bundle.assets) {
    space(a.namespace).assets.push({
      path: a.path,
      mediaType: a.path.endsWith('.png') ? 'image/png' : 'application/octet-stream',
    });
  }
  return project;
}

/** Every string (values and keys) of a JSON value with its RFC 6901 pointer. */
function strings(value: unknown, path = ''): { path: string; text: string; key?: true }[] {
  const out: { path: string; text: string; key?: true }[] = [];
  const ptr = (k: string) => `${path}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`;
  if (typeof value === 'string') out.push({ path, text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => out.push(...strings(v, ptr(String(i)))));
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.push({ path: ptr(k), text: k, key: true });
      out.push(...strings(v, ptr(k)));
    }
  }
  return out;
}

function formOf(text: string, ns: string): string {
  if (new RegExp(`^#?${esc(ns)}:[a-z0-9_.\\-/]+$`).test(text)) return 'whole id';
  if (new RegExp(`(^|[^a-z0-9_.\\-/])${esc(ns)}:`).test(text)) {
    return text.includes('\n') || text.length > 120 ? 'id in long text' : 'id in short text';
  }
  if (new RegExp(`(^|[^a-z0-9_\\-/])${esc(ns)}\\.`).test(text)) return 'translation key';
  if (new RegExp(`(^|[^a-z0-9])${esc(ns)}([^a-z0-9]|$)`).test(text)) return 'word in a name';
  return 'inside a longer word';
}

describe('B1450 spike', () => {
  it('measures templates as data', async () => {
    const bundle = targetById(defaultTargetId);
    if (bundle === undefined) throw new Error('no default target');
    const facts = bundle.target;
    const examples: ExampleProject[] = builtInPlugins
      .flatMap((p) => p.contributes.examples ?? [])
      .filter((e) => e.supports === undefined || e.supports(facts));
    const templates: ElementTemplate[] = builtInPlugins.flatMap((p) => p.contributes.elementTemplates ?? []);
    const registry = builtInKindRegistry();
    const context = await loadSchemaContext(
      {
        targets: {
          readVendored: async (targetId: string, key: string) => {
            const b = targetById(targetId);
            const url = (b?.vendored as Record<string, URL | undefined> | undefined)?.[key];
            if (url === undefined) throw new Error(`No vendored ${key}`);
            const buf = await readFile(fileURLToPath(url));
            return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
          },
        },
      } as never,
      facts as Target,
    );

    // --- KQ6a: namespace placeholders, examples --------------------------------------------
    const ruleResults: Record<string, { equal: number; differ: string[] }> = {};
    const wordResults: Record<string, { equal: number; differ: string[] }> = {};
    for (const name of Object.keys(RULES)) {
      ruleResults[name] = { equal: 0, differ: [] };
      wordResults[name] = { equal: 0, differ: [] };
    }
    const built = new Map<string, ContentBundle>();
    const wordDiff: string[] = [];
    const extraForms: string[] = [];
    let extraCount = 0;
    let pngWithNamespace = 0;
    const diag: { id: string; elementsOk: boolean; assetsOk: boolean; assetPathsOk: boolean; at: string }[] = [];
    for (const example of examples) {
      const ctx = { projectName: 'Spike', target: facts, values: {} };
      const a = await example.build({ ...ctx, namespace: SRC });
      const b = await example.build({ ...ctx, namespace: DEST });
      const w = await example.build({ ...ctx, namespace: WORD });
      built.set(example.id, a);
      for (const x of a.assets) if (Buffer.from(x.bytes).includes(SRC)) { pngWithNamespace += 1; wordDiff.push(`asset ${example.id} ${x.path}`); }
      const META = ['msm:mod', 'minecraft:pack_mcmeta'];
      const only = (x: ContentBundle) => bundleText({ elements: x.elements.filter((e) => !META.includes(e.kind)), assets: [] });
      const want = only(b);
      {
        const rule = RULES.any as (ns: string) => RegExp;
        const el = (x: ContentBundle) => bundleText({ elements: x.elements, assets: [] });
        const as = (x: ContentBundle) => bundleText({ elements: [], assets: x.assets });
        const elOk = el(a).replace(rule(SRC), DEST) === el(b);
        const asOk = as(a).replace(rule(SRC), DEST) === as(b);
        const asPathsOk = stableStringify(a.assets.map((x) => x.path) as unknown as Json).replace(rule(SRC), DEST) === stableStringify(b.assets.map((x) => x.path) as unknown as Json);
        if (!elOk || !asOk) {
          const ea = el(a).replace(rule(SRC), DEST);
          const eb = el(b);
          let i = 0;
          while (i < ea.length && ea[i] === eb[i]) i++;
          diag.push({ id: example.id, elementsOk: elOk, assetsOk: asOk, assetPathsOk: asPathsOk, at: elOk ? '' : `${ea.slice(Math.max(0, i - 60), i + 40)} || ${eb.slice(Math.max(0, i - 60), i + 40)}`.replaceAll(DEST, '<ns>') });
        }
      }
      {
        const t = bundleText(a);
        const k = t.replace((RULES.idAndKey as (n: string) => RegExp)(SRC), '{{namespace}}');
        for (const m of k.matchAll(new RegExp(`.{0,40}(?<![a-z0-9])${SRC}(?![a-z0-9]).{0,25}`, 'g'))) {
          if (!m[0].includes(`"namespace": "${SRC}"`) && extraForms.length < 400) extraForms.push(`${example.id}: ${m[0]}`.replaceAll(SRC, '<ns>'));
          if (!m[0].includes(`"namespace": "${SRC}"`)) extraCount += 1;
        }
      }
      for (const [name, rule] of Object.entries(RULES)) {
        const viaSrc = only(a).replace(rule(SRC), '{{namespace}}').replaceAll('{{namespace}}', DEST);
        const r = ruleResults[name] as { equal: number; differ: string[] };
        if (viaSrc === want) r.equal += 1;
        else r.differ.push(example.id);
        const viaWord = only(w).replace(rule(WORD), '{{namespace}}').replaceAll('{{namespace}}', DEST);
        const s = wordResults[name] as { equal: number; differ: string[] };
        if (viaWord === want) s.equal += 1;
        else {
          s.differ.push(example.id);
          if (name === 'word' && !(ruleResults.word as { differ: string[] }).differ.includes(example.id)) {
            let i = 0;
            while (i < viaWord.length && viaWord[i] === want[i]) i++;
            wordDiff.push(`${example.id}: ${viaWord.slice(Math.max(0, i - 60), i + 30)} || ${want.slice(Math.max(0, i - 60), i + 30)}`);
          }
        }
      }
    }

    // --- KQ6b: what the reference index sees of each own-namespace string ------------------
    const forms: Record<string, { strings: number; typed: number; text: number; none: number }> = {};
    const byKind: Record<string, Record<string, number>> = {};
    const samples: Record<string, string[]> = {};
    const ownRefs = { toElement: 0, toAsset: 0, toNeither: 0 } as Record<string, number>;
    const ownRefRegistries: Record<string, Record<string, number>> = {};
    let idTokens = 0;
    for (const example of examples) {
      const a = built.get(example.id) as ContentBundle;
      const project = projectOf(a, SRC, facts.id);
      const index = buildSessionReferenceIndex(project, registry, context);
      const all = index.all();
      const ids = new Set(a.elements.map((e) => e.id));
      const assetIds = new Set(
        a.assets.map((x) => `${x.namespace}:${x.path.replace(/^[^/]+\//, '').replace(/\.[a-z0-9]+$/, '')}`),
      );
      const assetFull = new Set(a.assets.map((x) => `${x.namespace}:${x.path}`));
      for (const ref of all) {
        if (!ref.to.startsWith(`${SRC}:`)) continue;
        const reg = (ownRefRegistries[ref.registry || '(text)'] ??= { toElement: 0, toAsset: 0, toNeither: 0 });
        const where = ids.has(ref.to as never)
          ? 'toElement'
          : assetIds.has(ref.to) || [...assetFull].some((p) => p.includes(ref.to.split(':')[1] as string))
            ? 'toAsset'
            : 'toNeither';
        ownRefs[where] = (ownRefs[where] ?? 0) + 1;
        reg[where] = (reg[where] ?? 0) + 1;
      }
      for (const element of a.elements) {
        const refs = all.filter((r) => r.from === element.id && r.fromKind === element.kind);
        for (const s of strings(element.data)) {
          if (!RULES.word?.(SRC).test(s.text)) continue;
          idTokens += 1;
          const form = formOf(s.text, SRC);
          const entry = (forms[form] ??= { strings: 0, typed: 0, text: 0, none: 0 });
          entry.strings += 1;
          const typed = refs.some((r) => r.path === s.path && (s.key === true) === (r.key === true) && r.registry !== '');
          const text = refs.some((r) => r.path === s.path && r.registry === '');
          const seen = typed ? 'typed' : text ? 'text' : 'none';
          entry[seen] += 1;
          if (seen === 'none') {
            const k = (byKind[element.kind] ??= {});
            k[form] = (k[form] ?? 0) + 1;
            const list = (samples[`${element.kind} ${form}`] ??= []);
            if (list.length < 2) list.push(`${s.path}: ${s.text.slice(0, 90).replaceAll(SRC, '<ns>')}`);
          }
        }
      }
    }

    // --- KQ6c: base name inside own ids ----------------------------------------------------
    const base = { examples: 0, roundTripOk: 0, unresolved: [] as string[], baseInVanilla: 0, baseInText: 0, prefixOfLonger: 0 };
    for (const example of examples) {
      const a = built.get(example.id) as ContentBundle;
      const main = mainThing(a);
      if (main === undefined || !main.id.startsWith(`${SRC}:`)) continue;
      const name = (main.id.split(':')[1] as string).split('/').pop() as string;
      if (name.length < 3) continue;
      base.examples += 1;
      const text = bundleText(a);
      const own = new RegExp(`${esc(SRC)}:[a-z0-9_.\\-/]+|${esc(SRC)}\\.[a-z0-9_.\\-/]+`, 'g');
      const vanilla = new RegExp(`minecraft:[a-z0-9_.\\-/]*${esc(name)}`, 'g');
      base.baseInVanilla += (text.match(vanilla) ?? []).length;
      for (const token of text.match(own) ?? []) {
        if (new RegExp(`${esc(name)}[a-z0-9]`).test(token)) base.prefixOfLonger += 1;
      }
      base.baseInText += (text.replace(own, '').match(new RegExp(esc(name), 'gi')) ?? []).length;
      // Placeholders: the namespace by `word`, the base name only inside own ids and keys,
      // as a whole `_`, `/` or `.` delimited part sequence.
      const nameRule = new RegExp(`(?<![a-z0-9])${esc(name)}(?![a-z0-9])`, 'g');
      const assetPath = /"path": ?"([^"]+)"/g;
      const placed = text
        .replace(own, (token) => token.replace(nameRule, '{{name}}'))
        .replace(assetPath, (_m, p: string) => `"path": "${p.replace(nameRule, '{{name}}')}"`);
      const fresh = placed.replace(RULES.word?.(SRC) as RegExp, DEST).replaceAll('{{name}}', 'zzzthing');
      const back = JSON.parse(fresh) as { elements: ContentBundle['elements']; assets: { namespace: string; path: string }[] };
      const project = projectOf({ elements: back.elements, assets: back.assets.map((x) => ({ ...x, bytes: new Uint8Array() })) }, DEST, facts.id);
      const index = buildSessionReferenceIndex(project, registry, context);
      const ids = new Set(back.elements.map((e) => e.id));
      const assetsText = back.assets.map((x) => `${x.namespace}:${x.path}`).join('\n');
      const resolves = (to: string, idSet: Set<string>, assetText: string) =>
        idSet.has(to) || assetText.includes(`${to.split(':')[0]}:textures/${to.split(':')[1]}.png`) || assetText.includes(to.split(':')[1] as string);
      const before = buildSessionReferenceIndex(projectOf(a, SRC, facts.id), registry, context)
        .all()
        .filter((r) => r.to.startsWith(`${SRC}:`))
        .filter((r) => resolves(r.to, new Set(a.elements.map((e) => e.id as string)), a.assets.map((x) => `${x.namespace}:${x.path}`).join('\n'))).length;
      const after = index
        .all()
        .filter((r) => r.to.startsWith(`${DEST}:`))
        .filter((r) => resolves(r.to, ids as Set<string>, assetsText)).length;
      const unresolved = after === before ? [] : index.all().filter((r) => r.to.startsWith(`${DEST}:`) && !resolves(r.to, ids as Set<string>, assetsText));
      if (unresolved.length === 0) base.roundTripOk += 1;
      else base.unresolved.push(`${example.id}: ${unresolved.length} (${unresolved[0]?.to.replace(DEST, '<ns>')})`);
    }

    // --- KQ6d: templates (ElementTemplate) round trip --------------------------------------
    const tplDiff: string[] = [];
    const tpl = { total: 0, equal: 0, differ: [] as string[], threw: 0 };
    for (const template of templates) {
      const kind = registry.get(template.kind);
      if (kind === undefined) continue;
      if (template.supports !== undefined && !template.supports(facts)) continue;
      tpl.total += 1;
      try {
        const prefix = template.prefix ?? '';
        const mk = async (ns: string, nm: string) =>
          JSON.stringify(
            await template.data(templateContext(`${ns}:${prefix}${nm}`, [ns], kind.defaultData as Json | undefined, facts)),
          );
        const a = await mk(SRC, 'ruby_thing');
        const b = await mk(DEST, 'opal_piece');
        const nameRule = /(?<![a-z0-9])ruby_thing(?![a-z0-9])/g;
        const via = a.replaceAll('Ruby Thing', '{{Name}}').replace(nameRule, '{{name}}').replace(RULES.word?.(SRC) as RegExp, '{{namespace}}').replaceAll('{{namespace}}', DEST).replaceAll('{{name}}', 'opal_piece').replaceAll('{{Name}}', 'Opal Piece');
        if (via === b) tpl.equal += 1;
        else {
          tpl.differ.push(template.id);
          let i = 0;
          while (i < via.length && via[i] === b[i]) i++;
          if (tplDiff.length < 40) tplDiff.push(`${template.id}: ${via.slice(Math.max(0, i - 50), i + 30)} || ${b.slice(Math.max(0, i - 50), i + 30)}`);
        }
      } catch {
        tpl.threw += 1;
      }
    }

    // --- KQ5: sizes of each example as a template package ----------------------------------
    const sizes: { id: string; elements: number; assets: number; raw: number; zipped: number; assetBytes: number; largestAsset: number; picture: number }[] = [];
    for (const example of examples) {
      const a = built.get(example.id) as ContentBundle;
      const files: { path: string; data: Uint8Array }[] = [];
      const enc = new TextEncoder();
      for (const e of a.elements) {
        const text = stableStringify(elementDocument(asElement(e)) as unknown as Json).replace(RULES.word?.(SRC) as RegExp, '{{namespace}}');
        files.push({ path: `elements/${e.kind.replace(':', '/')}/${e.id.split(':')[1]}.json`, data: enc.encode(text) });
      }
      let assetBytes = 0;
      let largestAsset = 0;
      for (const x of a.assets) {
        files.push({ path: `assets/{{namespace}}/${x.path}`, data: x.bytes });
        assetBytes += x.bytes.byteLength;
        largestAsset = Math.max(largestAsset, x.bytes.byteLength);
      }
      const firstPng = a.assets.find((x) => x.path.endsWith('.png'));
      const picture = firstPng?.bytes.byteLength ?? 0;
      if (firstPng !== undefined) files.push({ path: 'picture.png', data: firstPng.bytes });
      files.push({
        path: 'template.json',
        data: enc.encode(
          stableStringify({
            author: 'someone', category: example.category, description: example.description, editions: ['java'],
            elements: {}, formatVersion: 1, hasScripts: false, id: `someone.${example.id}`, licence: 'CC-BY-4.0',
            madeWith: '9.9.0', plugins: {}, targets: [facts.id], title: example.title, version: '1.0.0',
          } as unknown as Json),
        ),
      });
      const raw = files.reduce((s, f) => s + f.data.byteLength, 0);
      const zipped = createZipBytes(files).byteLength;
      sizes.push({ id: example.id, elements: a.elements.length, assets: a.assets.length, raw, zipped, assetBytes, largestAsset, picture });
    }
    const kindCount: Record<string, number> = {};
    for (const a of built.values()) for (const e of a.elements) kindCount[e.kind] = (kindCount[e.kind] ?? 0) + 1;
    const topKinds = Object.entries(kindCount).sort((x, y) => y[1] - x[1]).slice(0, 20).map(([k]) => k);
    const templateSizes: { id: string; kind: string; raw: number; zipped: number }[] = [];
    for (const kindId of topKinds) {
      const template = templates.find((t) => t.kind === kindId && (t.supports === undefined || t.supports(facts)));
      const kind = registry.get(kindId);
      if (template === undefined || kind === undefined) continue;
      const data = await template.data(templateContext(`${SRC}:${template.prefix ?? ''}ruby`, [SRC], kind.defaultData as Json | undefined, facts));
      const text = stableStringify(elementDocument(asElement({ id: `${SRC}:${template.prefix ?? ''}ruby` as never, kind: kindId, data })) as unknown as Json);
      const files = [{ path: 'elements/x.json', data: new TextEncoder().encode(text) }];
      templateSizes.push({ id: template.id, kind: kindId, raw: files[0]?.data.byteLength ?? 0, zipped: createZipBytes(files).byteLength });
    }

    // --- KQ10: lowering on each target and the Bedrock plan, per example --------------------
    const loweringMs: Record<string, number[]> = {};
    const refusals: Record<string, number> = {};
    for (const t of builtInTargets) {
      const target = (await loadTarget(t.target.id))?.target ?? t.target;
      const times: number[] = [];
      let refused = 0;
      for (const example of examples) {
        if (example.supports !== undefined && !example.supports(target)) { refused += 1; continue; }
        const a = built.get(example.id) as ContentBundle;
        const project = projectOf(a, SRC, target.id);
        const start = performance.now();
        const result = await lowerProjectAsync(project, registry, target as never, { plugins: builtInPlugins });
        times.push(performance.now() - start);
        if (result.problems.some((p) => p.severity === 'error')) refused += 1;
      }
      loweringMs[target.id] = times;
      refusals[target.id] = refused;
    }
    const bedrock: { id: string; ms: number; fit: string; editions: string }[] = [];
    const addon = await targetAddon(facts.id);
    for (const example of examples) {
      const a = built.get(example.id) as ContentBundle;
      const start = performance.now();
      try {
        const gathered = await gather(
          {
            name: example.title,
            description: example.description,
            elements: a.elements.map(asElement),
            assets: a.assets.map((x) => ({ path: `assets/${x.namespace}/${x.path}`, bytes: x.bytes })),
          },
          addon,
        );
        const planned = planAddon(gathered.input);
        const ms = performance.now() - start;
        const left = planned.elements.filter((e) => e.status === 'left-out').length;
        bedrock.push({ id: example.id, ms, fit: left === 0 ? 'nothing left out' : `${left} left out`, editions: left === 0 ? 'java,bedrock' : 'java' });
      } catch (error) {
        bedrock.push({ id: example.id, ms: performance.now() - start, fit: `threw: ${(error as Error).message.slice(0, 80)}`, editions: 'java' });
      }
    }

    const stats = (xs: number[]) => {
      const s = [...xs].sort((p, q) => p - q);
      const at = (f: number) => s[Math.min(s.length - 1, Math.floor(f * s.length))] ?? 0;
      return { n: s.length, median: at(0.5), p95: at(0.95), max: s[s.length - 1] ?? 0, total: s.reduce((p, q) => p + q, 0) };
    };
    writeFileSync(
      `${OUT}harness.json`,
      `${JSON.stringify(
        {
          target: facts.id,
          examples: examples.length,
          kq6: { diag, namespaceRules: ruleResults, namespaceRulesWithWordNamespace: wordResults, forms, unseenByKind: byKind, unseenSamples: samples, ownReferences: ownRefs, ownReferenceRegistries: ownRefRegistries, ownStrings: idTokens, baseName: base, elementTemplates: tpl, tplDiff, wordDiff, extraForms, extraCount, pngWithNamespace },
          kq5: {
            examples: { raw: stats(sizes.map((s) => s.raw)), zipped: stats(sizes.map((s) => s.zipped)), assetBytes: stats(sizes.map((s) => s.assetBytes)), largestAsset: stats(sizes.map((s) => s.largestAsset)), picture: stats(sizes.map((s) => s.picture)), elements: stats(sizes.map((s) => s.elements)) },
            largest: [...sizes].sort((p, q) => q.zipped - p.zipped).slice(0, 8),
            topKinds,
            templates: templateSizes,
          },
          kq10: {
            lowering: Object.fromEntries(Object.entries(loweringMs).map(([k, v]) => [k, stats(v)])),
            refusedOrErrors: refusals,
            bedrockPlan: { ms: stats(bedrock.map((x) => x.ms)), nothingLeftOut: bedrock.filter((x) => x.fit === 'nothing left out').length, threw: bedrock.filter((x) => x.fit.startsWith('threw')).length },
          },
          perExample: sizes.map((s) => ({ ...s, bedrock: bedrock.find((x) => x.id === s.id)?.fit })),
        },
        null,
        1,
      )}\n`,
    );
    expect(examples.length).toBeGreaterThan(0);
  }, 900_000);
});
