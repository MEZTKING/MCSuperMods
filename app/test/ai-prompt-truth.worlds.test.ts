/**
 * The prompt's truth test for the World designer's line (B929; ADR 0125 D7, ADR 0139 D10): a
 * sibling of `ai-prompt-truth.test.ts`. The kind is one the plugin registry has; the flow is the
 * library's starter with that title, the parameters the line names and exactly the presets it
 * lists; every label the line quotes is the label the app shows (Home's tile and its choice, the
 * palette's command, the banner on an older flow's world, Hand off and the land's name), and the
 * line quotes each one. Part 2 (B1043): the map's The Nether and The End, the choices MCSuperMods
 * Nether and An End of my own, the nearest preset's banner, the Side cut's Carved caves switch (in
 * the map's limits) and the example with a Nether of its own (Crimson Isles). Each check returns what it finds false, so the mutation cases prove that
 * it bites.
 */

import { systemPrompt, WORLD_DESIGNER_PROMPT } from '@msm/ai';
import type { ProjectStarter } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { DESIGN_MY_OWN_WORLD, MAKE_TILES } from '../src/renderer/src/components/home/tiles';
import { exportedLiteral, readRepoFile, truthSources } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/**
 * The first match's group of `pattern` in a renderer file (the renderer's other modules are not
 * in this test project's type check, so their labels are read from the source).
 */
function fromSource(file: string, pattern: RegExp): string | undefined {
  return pattern.exec(readRepoFile(`${RENDERER}/${file}`))?.[1];
}

const HEAD = '- The World designer:';

/** The World designer's line of the prompt. */
function designerLine(text: string): string {
  const line = text.split('\n').find((candidate) => candidate.startsWith(HEAD));
  if (line === undefined) throw new Error(`No paragraph starts with ${JSON.stringify(HEAD)}.`);
  return line;
}

type Facts = typeof WORLD_DESIGNER_PROMPT;

/** What the code says each fact of the line is. */
interface CodeFacts {
  readonly kinds: readonly string[];
  readonly starters: readonly ProjectStarter[];
  readonly labels: Readonly<Record<string, string | undefined>>;
  /** Labels the prompt says outside the designer's line: the switch and the example's title. */
  readonly elsewhere: Readonly<Record<'carved' | 'example', string | undefined>>;
}

function codeFacts(): CodeFacts {
  const sources = truthSources();
  const madeByDesign = readRepoFile(`${RENDERER}/studios/worldgen/MadeByDesign.tsx`);
  const worldTile = MAKE_TILES.find((tile) => tile.id === 'world');
  return {
    kinds: sources.kinds,
    starters: sources.starters,
    labels: {
      tile: worldTile?.label,
      choice: DESIGN_MY_OWN_WORLD.title,
      command: fromSource(
        'commands/built-in-commands.ts',
        /openWorldDesigner: \{\s*title: '([^']+)'/,
      ),
      banner: String(exportedLiteral(madeByDesign, 'OPEN_IN_DESIGNER_LABEL')),
      handOff: fromSource(
        'studios/world-designer/words.ts',
        /make_own_files: \{\s*label: '([^']+)'/,
      ),
      minecraftLand: fromSource(
        'studios/world-designer/design-model.ts',
        /export const LAND_LABELS[^{]*\{[^}]*minecraft: "([^"]+)"/,
      ),
      nether: fromSource(
        'studios/world-designer/design-model.ts',
        /export const DIMENSION_LABELS[^{]*\{[^}]*nether: '([^']+)'/,
      ),
      end: fromSource(
        'studios/world-designer/design-model.ts',
        /export const DIMENSION_LABELS[^{]*\{[^}]*end: '([^']+)'/,
      ),
      ownNether: fromSource(
        'studios/world-designer/design-model.ts',
        /id: 'nether_kind',[\s\S]*?value: 'msm', label: '([^']+)'/,
      ),
      ownEnd: fromSource(
        'studios/world-designer/design-model.ts',
        /id: 'end_kind',[\s\S]*?value: 'own', label: '([^']+)'/,
      ),
      nearest: String(exportedLiteral(madeByDesign, 'OPEN_NEAREST_LABEL')),
    },
    elsewhere: {
      carved: fromSource('terrain/carved-note.ts', /export const CARVED_SWITCH = '([^']+)'/),
      example: /id: 'example_world_crimson_isles',\s*title: '([^']+)'/.exec(
        readRepoFile('packages/plugins/library/src/examples/worlds.ts'),
      )?.[1],
    },
  };
}

/** Every fact of the line that the code does not bear out. */
function checkDesignerLine(facts: Facts, code: CodeFacts, text: string): string[] {
  const problems: string[] = [];
  if (!code.kinds.includes(facts.kind)) problems.push(`no plugin registers ${facts.kind}`);
  const starter = code.starters.find((candidate) => candidate.id === facts.flow);
  if (starter === undefined) {
    problems.push(`the library has no flow ${facts.flow}`);
  } else {
    if (starter.title !== facts.title) {
      problems.push(`the flow ${facts.flow} is "${starter.title}", not "${facts.title}"`);
    }
    const params = new Map((starter.parameters ?? []).map((param) => [param.id, param]));
    if (!params.has('world_name')) problems.push(`the flow ${facts.flow} has no world_name`);
    const preset = params.get('preset');
    const offered =
      preset !== undefined && 'choices' in preset
        ? preset.choices.map((choice) => choice.value)
        : [];
    if (JSON.stringify(offered) !== JSON.stringify(facts.presets)) {
      problems.push(`the flow offers the presets ${offered.join(', ')}`);
    }
  }
  for (const [key, label] of Object.entries(code.labels)) {
    const said = (facts as unknown as Record<string, string>)[key];
    if (said !== label) problems.push(`the app shows "${label}" where the line says "${said}"`);
  }
  const line = designerLine(text);
  for (const word of [
    facts.kind,
    `add_starter ${facts.flow}`,
    `"${facts.title}"`,
    ...facts.presets.map((value) => `"${value}"`),
    ...Object.keys(code.labels).map(
      (key) => `"${(facts as unknown as Record<string, string>)[key]}"`,
    ),
  ]) {
    if (!line.includes(word)) problems.push(`the line does not say ${word}`);
  }
  if (facts.example !== code.elsewhere.example) {
    problems.push(`the example is "${code.elsewhere.example}", not "${facts.example}"`);
  }
  if (!line.includes(`example ${facts.example}`)) {
    problems.push(`the line does not name the example ${facts.example}`);
  }
  if (facts.carved !== code.elsewhere.carved) {
    problems.push(`the switch is "${code.elsewhere.carved}", not "${facts.carved}"`);
  }
  if (!text.includes(`"${facts.carved}" switches them off`)) {
    problems.push(`the map's limits do not name the switch "${facts.carved}"`);
  }
  return problems;
}

describe('the World designer line (B929, ADR 0139 D10)', () => {
  const code = codeFacts();

  it('names the kind, the flow with its presets and the labels as the app has them', () => {
    expect(checkDesignerLine(WORLD_DESIGNER_PROMPT, code, systemPrompt())).toEqual([]);
  });

  it('bites on a label, a preset, a flow title and a kind changed', () => {
    const text = systemPrompt();
    expect(
      checkDesignerLine(
        WORLD_DESIGNER_PROMPT,
        {
          ...code,
          labels: { ...code.labels, banner: 'Open with the World designer' },
        },
        text,
      ),
    ).not.toEqual([]);
    expect(
      checkDesignerLine(
        { ...WORLD_DESIGNER_PROMPT, presets: ['blank', 'islands'] } as unknown as Facts,
        code,
        text,
      ),
    ).not.toEqual([]);
    expect(
      checkDesignerLine(
        { ...WORLD_DESIGNER_PROMPT, title: 'World maker' } as unknown as Facts,
        code,
        text,
      ),
    ).not.toEqual([]);
    expect(
      checkDesignerLine(
        WORLD_DESIGNER_PROMPT,
        { ...code, kinds: code.kinds.filter((kind) => kind !== 'msm:world_design') },
        text,
      ),
    ).not.toEqual([]);
    expect(
      checkDesignerLine(WORLD_DESIGNER_PROMPT, code, text.replace('"Design my own world"', 'it')),
    ).not.toEqual([]);
  });

  it('bites on a part 2 label, the example or the switch changed (B1043)', () => {
    const text = systemPrompt();
    for (const key of ['nether', 'end', 'ownNether', 'ownEnd', 'nearest'] as const) {
      expect(
        checkDesignerLine(
          WORLD_DESIGNER_PROMPT,
          { ...code, labels: { ...code.labels, [key]: 'Something else' } },
          text,
        ),
        key,
      ).not.toEqual([]);
    }
    expect(
      checkDesignerLine(
        WORLD_DESIGNER_PROMPT,
        { ...code, elsewhere: { ...code.elsewhere, example: 'Coral Isles' } },
        text,
      ),
    ).not.toEqual([]);
    expect(
      checkDesignerLine(
        WORLD_DESIGNER_PROMPT,
        { ...code, elsewhere: { ...code.elsewhere, carved: 'Carved tunnels' } },
        text,
      ),
    ).not.toEqual([]);
    expect(
      checkDesignerLine(
        WORLD_DESIGNER_PROMPT,
        code,
        text.replace('"MCSuperMods Nether"', 'a Nether of its own'),
      ),
    ).not.toEqual([]);
  });
});
