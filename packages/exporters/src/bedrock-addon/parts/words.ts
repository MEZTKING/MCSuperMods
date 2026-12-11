/**
 * Words: the language files and `languages.json` of both packs (ADR 0155 D6, A3; B1304).
 *
 * The behaviour pack's `texts/` holds the pack's own name and description (the assembler's
 * `packLines`); the resource pack's holds those and every element's lines. One `<code>.lang` a
 * language written (`key=words`, sorted, the first line of a key wins: a language file's own
 * words come before a block's or mob's English name, kinds being in order), and
 * `texts/languages.json`, a plain array of the codes. As on Java, a language without a line
 * shows the English one: a key missing from a language's file takes its `en_US` words. A line
 * naming a block, an item, a mob or a spawn egg in the facts' key forms is written only when that
 * thing goes (a left-out thing is already named).
 *
 * Owner: B1304.
 */

import type { BedrockPack, BedrockSharedEntry } from '@msm/plugin-api';
import type {
  BedrockAddonInput,
  BedrockPartContext,
  BedrockPartFile,
  BedrockPartResult,
} from '../index';
import { jsonBytes, type LangLine, langText, languagesJson, textBytes } from '../lists';

type Line = Extract<BedrockSharedEntry, { kind: 'language' }>;

/** A key form's pattern, `<identifier>` taking any identifier. */
function formPattern(form: string): RegExp {
  const [before = '', after = ''] = form.split('<identifier>');
  const quote = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${quote(before)}(.+)${quote(after)}$`);
}

/** Words: both packs' `texts/`. */
export function buildWords(
  input: BedrockAddonInput,
  context: BedrockPartContext,
): BedrockPartResult {
  const { facts } = input;
  const paths = facts.paths;
  const keys = facts.languages.keys;
  const going = new Set(context.elements.map((item) => item.bedrockId));
  // The spawn egg first: its form is also an item key.
  const forms = [keys.spawnEgg, keys.block, keys.item, keys.entity].map(formPattern);
  const shown = (line: Line): boolean => {
    for (const form of forms) {
      const match = form.exec(line.key);
      if (match !== null) return going.has(match[1] ?? '');
    }
    return true;
  };
  const lines: Line[] = [...context.packLines];
  for (const { entry } of context.entries) {
    if (entry.kind === 'language' && shown(entry)) lines.push(entry);
  }
  const english = facts.languages.fromJava.en_us;
  const files: BedrockPartFile[] = [];
  for (const pack of ['behaviour', 'resources'] as const satisfies readonly BedrockPack[]) {
    const own = lines.filter((line) => line.pack === pack);
    const codes = [...new Set(own.map((line) => line.code))].sort();
    if (codes.length === 0) continue;
    const fallback = own.filter((line) => line.code === english);
    for (const code of codes) {
      const text: LangLine[] = own.filter((line) => line.code === code);
      if (code !== english) text.push(...fallback);
      files.push({
        pack,
        path: `${paths.texts}/${code}${paths.extensions.lang}`,
        ...(context.mode === 'build' ? { bytes: textBytes(langText(text)) } : {}),
        from: { msm: 'texts' },
      });
    }
    files.push({
      pack,
      path: paths.languagesList,
      ...(context.mode === 'build' ? { bytes: jsonBytes(languagesJson(codes)) } : {}),
      from: { msm: 'texts' },
    });
  }
  return { files, leftOut: [] };
}
