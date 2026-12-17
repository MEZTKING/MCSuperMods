// @vitest-environment happy-dom
/**
 * ADR 0143's smaller leftovers (F4, F11, F12; ADR 0163 D11, B1502): each item held by a check that
 * fails on the code before the brief. Layout itself (the Function editor's height, the help lines'
 * size on screen) is shown in `docs/reference/ui-polish/B1502/`'s pictures.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { ExampleProject, Target } from '@msm/plugin-api';
import { libraryExamples } from '@msm/plugin-library';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const cardStill = vi.fn();
const lookStill = vi.fn();
vi.mock('../../../src/renderer/src/components/home/gallery/card-picture', () => ({
  cardStill: (...args: unknown[]) => cardStill(...args),
  lookStill: (...args: unknown[]) => lookStill(...args),
}));

const { default: LookPicture } = await import(
  '../../../src/renderer/src/components/wizard/LookPicture'
);
const { FLOW_CARDS } = await import('../../../src/renderer/src/showcase/flow-clips');
const { scrollBehaviour } = await import('../../../src/renderer/src/components/ui/motion');
const { Section } = await import('../../../src/renderer/src/studios/worldgen/parts');
const { FunctionEditor } = await import('../../../src/renderer/src/studios/FunctionEditor');

const RENDERER = join(import.meta.dirname, '..', '..', '..', 'src', 'renderer', 'src');
const STYLES = readFileSync(join(RENDERER, 'styles.css'), 'utf8');

/** Every `.ts` and `.tsx` file under the renderer, with its path from there. */
function sources(dir = RENDERER): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (/\.tsx?$/.test(name)) {
      out.push({
        path: relative(RENDERER, full).split(sep).join('/'),
        text: readFileSync(full, 'utf8'),
      });
    }
  }
  return out;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  cardStill.mockReset();
  lookStill.mockReset();
});

describe('the Weapon flow (ADR 0143 F4)', () => {
  it('draws a sword', () => {
    expect(FLOW_CARDS.weapon?.picture.recipe).toBe('sword');
  });
});

describe("New project's and the Creator's example stills (ADR 0143 F11)", () => {
  /** An IntersectionObserver that sees every box at once. */
  class SeeAll {
    private readonly seen: (entries: { isIntersecting: boolean }[]) => void;
    constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
      this.seen = seen;
    }
    observe(): void {
      this.seen([{ isIntersecting: true }]);
    }
    disconnect(): void {}
  }

  it("draws the flow's example still when handed the target and the examples", async () => {
    vi.stubGlobal('IntersectionObserver', SeeAll);
    cardStill.mockResolvedValue({ url: 'data:image/png;base64,AA==', source: 'example' });
    const target = { id: 'mc-99.0' } as unknown as Target;
    const example = { id: FLOW_CARDS['custom-sword']?.exampleId } as ExampleProject;
    render(<LookPicture flowId="custom-sword" stills={{ target, examples: [example] }} />);
    await act(async () => {});
    const box = screen.getByTestId('look-picture-custom-sword');
    expect(box.getAttribute('data-picture')).toBe('example');
    expect(cardStill).toHaveBeenCalledWith(
      expect.objectContaining({ flowCard: FLOW_CARDS['custom-sword'], example, target }),
    );
    expect(lookStill).not.toHaveBeenCalled();
  });

  it('draws the look without them, and where the example cannot be drawn', async () => {
    vi.stubGlobal('IntersectionObserver', SeeAll);
    lookStill.mockResolvedValue('data:image/png;base64,AA==');
    render(<LookPicture flowId="weapon" />);
    await act(async () => {});
    expect(screen.getByTestId('look-picture-weapon').getAttribute('data-picture')).toBe('look');
    cleanup();
    cardStill.mockRejectedValue(new Error('no pictures'));
    const target = { id: 'mc-99.0' } as unknown as Target;
    render(<LookPicture flowId="weapon" stills={{ target, examples: [] }} />);
    await act(async () => {});
    expect(screen.getByTestId('look-picture-weapon').getAttribute('data-picture')).toBe('look');
  });
});

describe("F12's smaller leftovers", () => {
  it('heads a Studio section on the type scale: a title and field help (ADR 0143 D3)', () => {
    render(
      <Section title="Shape" why="How the block is built.">
        <p>Inside</p>
      </Section>,
    );
    expect(screen.getByRole('heading', { name: 'Shape' }).className).toContain('text-lg');
    expect(screen.getByText('How the block is built.').className).toContain('text-sm');
  });

  it("gives the Function editor the Studio's height by a flex chain, not the window's", () => {
    render(<FunctionEditor lines={['say hi']} onChange={() => undefined} problems={[]} />);
    const editor = screen.getByTestId('function-editor');
    expect(editor.hasAttribute('data-fills-studio')).toBe(true);
    expect(editor.className).not.toContain('100vh');
    const area = readFileSync(join(RENDERER, 'components', 'EditorArea.tsx'), 'utf8');
    expect(area).toContain('has-[[data-fills-studio]]:flex-1');
  });

  it('hovers only with colour tokens of the stylesheet', () => {
    const tokens = new Set(Array.from(STYLES.matchAll(/--color-([a-z-]+):/g), (m) => m[1]));
    const bad: string[] = [];
    for (const { path, text } of sources()) {
      for (const match of text.matchAll(/hover:bg-([a-z-]+)(?![\w[])/g)) {
        const name = match[1] ?? '';
        if (!tokens.has(name) && name !== 'transparent') bad.push(`${path}: hover:bg-${name}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('scrolls from scripts at once where the computer asks for reduced motion (ADR 0143 D12)', () => {
    const asks = (reduce: boolean) =>
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: reduce && query.includes('reduce'),
      }));
    asks(true);
    expect(scrollBehaviour()).toBe('auto');
    asks(false);
    expect(scrollBehaviour()).toBe('smooth');
    const smooth = sources()
      .filter(({ text }) => /behavior:\s*'smooth'/.test(text))
      .map(({ path }) => path);
    // Settings asks the computer itself before it scrolls (`SettingsDialog.tsx`).
    expect(smooth.filter((path) => path !== 'components/SettingsDialog.tsx')).toEqual([]);
  });

  it('puts the help lines of Play instances and My style on the scale (text-sm)', () => {
    const help = [
      ['components/instances/InstanceList.tsx', '{INSTANCE_WORDS.listIntro}'],
      ['components/instances/InstanceList.tsx', '{INSTANCE_WORDS.askHint}'],
      ['components/art/MyStyleSection.tsx', 'The pictures you like in Draw'],
      ['components/art/MyStyleSection.tsx', 'Save it as a file to keep it'],
    ] as const;
    for (const [path, words] of help) {
      const text = readFileSync(join(RENDERER, ...path.split('/')), 'utf8');
      const at = text.indexOf(words);
      expect(at, words).toBeGreaterThan(0);
      const opening = text.slice(text.lastIndexOf('<', at), at);
      expect(opening, words).toContain('text-sm');
    }
  });

  it('breaks a long template title between words in the Add dialog', () => {
    const text = readFileSync(join(RENDERER, 'components', 'NewElementDialog.tsx'), 'utf8');
    const at = text.indexOf('{templateTitle(entry)}');
    const opening = text.slice(text.lastIndexOf('<span', at), at);
    expect(opening).toContain('break-words');
    expect(opening).not.toContain('overflow-wrap:anywhere');
  });

  it("leaves no unused exports of Home's old rows", () => {
    const names = readdirSync(join(RENDERER, 'components', 'home', 'gallery'));
    expect(names).not.toContain('Rail.tsx');
    const style = readFileSync(
      join(RENDERER, 'components', 'home', 'gallery', 'card-style.ts'),
      'utf8',
    );
    expect(style).not.toContain('gridClass');
  });

  it("says the Structure example's note in words", async () => {
    const example = libraryExamples.find((one) => one.id === 'example_structure_template');
    expect(example).toBeDefined();
    const notes = JSON.stringify(await example?.build({ namespace: 'msm_examples' } as never));
    expect(notes).not.toContain('palette index');
    expect(notes).toContain('A well of cobblestone');
  });
});
