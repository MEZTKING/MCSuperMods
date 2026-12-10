// @vitest-environment happy-dom

/**
 * B1227: **Minecraft's lines** in the Language Studio. A change of Minecraft's words holds only the
 * changed lines (a line typed back to Minecraft's text, or emptied, goes); English is read from
 * the jar, the other languages from the asset store; the search finds a line by what it says and by
 * what it names; Put Minecraft's back takes one line out. MSM's own made-up lines only.
 */

import type { Element, Json, ResourceLocation } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LangStudio, langKeyWords } from '../../../../src/renderer/src/studios/LangStudio';
import {
  filterLines,
  languageLines,
  lineValue,
  minecraftLanguagePaths,
  parseLanguage,
} from '../../../../src/renderer/src/studios/lang/lines-model';
import {
  forgetMinecraftLanguages,
  loadMinecraftLanguage,
  MinecraftLanguageContext,
  type MinecraftLanguageSource,
} from '../../../../src/renderer/src/studios/lang/minecraft-language';

afterEach(() => {
  cleanup();
  forgetMinecraftLanguages();
});

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

/** MSM's own stand-in lines of a language Minecraft keeps in its asset store. */
const STORE_LINES = {
  'block.minecraft.test_stone': 'Teststein',
  'item.minecraft.test_gem': 'Testjuwel',
  'menu.test': 'Spiel testen',
};

/** A source answering the store's key for `de_de` and the jar's path for `en_us`. */
function source(): MinecraftLanguageSource & { asked: string[][] } {
  const asked: string[][] = [];
  return {
    asked,
    version: 'test',
    langFolder: 'lang',
    read: async (paths) => {
      asked.push([...paths]);
      return new Map(
        paths.map((path) => [
          path,
          path === 'minecraft/lang/de_de.json'
            ? encode(STORE_LINES)
            : path === 'assets/minecraft/lang/en_us.json'
              ? encode({ 'menu.test': 'Test the game' })
              : null,
        ]),
      );
    },
  };
}

describe('the lines model (B1227)', () => {
  it('reads English from the jar first and other languages from the store first', async () => {
    expect(minecraftLanguagePaths('en_us', 'lang')[0]).toBe('assets/minecraft/lang/en_us.json');
    expect(minecraftLanguagePaths('de_de', 'lang')[0]).toBe('minecraft/lang/de_de.json');
    const from = source();
    expect(await loadMinecraftLanguage(from, 'de_de')).toEqual(STORE_LINES);
    expect(await loadMinecraftLanguage(from, 'en_us')).toEqual({ 'menu.test': 'Test the game' });
    // Kept for the run: the second ask reads nothing.
    await loadMinecraftLanguage(from, 'de_de');
    expect(from.asked).toHaveLength(2);
  });

  it('keeps only changed lines', () => {
    expect(lineValue('Teststein', 'Teststein')).toBeUndefined();
    expect(lineValue('', 'Teststein')).toBeUndefined();
    expect(lineValue('Mein Stein', 'Teststein')).toBe('Mein Stein');
    expect(lineValue('Neu', null)).toBe('Neu');
  });

  it("lists Minecraft's lines with the user's and finds them by what they name", () => {
    const lines = languageLines(STORE_LINES, {
      'item.minecraft.test_gem': 'Mein Juwel',
      'own.x': 'X',
    });
    expect(lines.map((line) => [line.key, line.yours])).toEqual([
      ['block.minecraft.test_stone', null],
      ['item.minecraft.test_gem', 'Mein Juwel'],
      ['menu.test', null],
      ['own.x', 'X'],
    ]);
    const nameOf = (key: string) => langKeyWords(key).name;
    expect(filterLines(lines, 'test stone', nameOf).map((line) => line.key)).toEqual([
      'block.minecraft.test_stone',
    ]);
    expect(filterLines(lines, 'juwel', nameOf).map((line) => line.key)).toEqual([
      'item.minecraft.test_gem',
    ]);
    expect(filterLines(lines, '', nameOf, true).map((line) => line.key)).toEqual([
      'item.minecraft.test_gem',
      'own.x',
    ]);
    expect(parseLanguage(encode({ a: 'b', c: 3 }))).toEqual({ a: 'b' });
  });
});

function renderStudio(data: Json, onChange = vi.fn()) {
  const element = {
    id: 'minecraft:de_de' as ResourceLocation,
    kind: 'minecraft:lang',
    data,
  } as Element;
  render(
    <MinecraftLanguageContext.Provider value={source()}>
      <LangStudio
        element={element}
        node={{ kind: 'any' } as never}
        problems={[]}
        completions={{ suggest: () => [] } as never}
        onChange={onChange}
        formRef={{ current: null }}
      />
    </MinecraftLanguageContext.Provider>,
  );
  return onChange;
}

describe("Minecraft's lines in the Language Studio (B1227)", () => {
  it("shows Minecraft's lines of a store language with the user's change", async () => {
    renderStudio({ 'item.minecraft.test_gem': 'Mein Juwel' });
    await screen.findByTestId('lang-line-block.minecraft.test_stone');
    const row = screen.getByTestId('lang-line-item.minecraft.test_gem');
    expect(row.getAttribute('data-changed')).toBe('true');
    expect(row.textContent).toContain("Minecraft's: Testjuwel");
    expect(screen.getByTestId('lang-lines-count').textContent).toBe('3 lines, 1 changed.');
    expect(screen.getByText(/Minecraft's lines in/)).toBeTruthy();
  });

  it('writes a changed line, and takes a line back to Minecraft text out', async () => {
    const onChange = renderStudio({});
    const input = await screen.findByTestId('lang-line-text-block.minecraft.test_stone');
    fireEvent.change(input, { target: { value: 'Mein Stein' } });
    expect(onChange).toHaveBeenLastCalledWith('/block.minecraft.test_stone', 'Mein Stein', {
      coalesce: 'typing:/block.minecraft.test_stone',
    });
    fireEvent.change(input, { target: { value: 'Teststein' } });
    expect(onChange).toHaveBeenLastCalledWith('/block.minecraft.test_stone', undefined, {
      coalesce: 'typing:/block.minecraft.test_stone',
    });
  });

  it("puts Minecraft's line back, and finds lines by the thing they name", async () => {
    const onChange = renderStudio({ 'menu.test': 'Spielen' });
    fireEvent.click(await screen.findByTestId('lang-line-back-menu.test'));
    expect(onChange).toHaveBeenLastCalledWith('/menu.test', undefined);
    fireEvent.change(screen.getByTestId('lang-lines-search'), { target: { value: 'test gem' } });
    await waitFor(() =>
      expect(screen.queryByTestId('lang-line-block.minecraft.test_stone')).toBeNull(),
    );
    expect(screen.getByTestId('lang-line-item.minecraft.test_gem')).toBeTruthy();
  });

  it('says so when the game cannot give the lines', async () => {
    const element = {
      id: 'minecraft:xx_yy',
      kind: 'minecraft:lang',
      data: {},
    } as unknown as Element;
    render(
      <MinecraftLanguageContext.Provider value={source()}>
        <LangStudio
          element={element}
          node={{ kind: 'any' } as never}
          problems={[]}
          completions={{ suggest: () => [] } as never}
          onChange={vi.fn()}
          formRef={{ current: null }}
        />
      </MinecraftLanguageContext.Provider>,
    );
    expect(await screen.findByTestId('lang-lines-not-set-up')).toBeTruthy();
  });

  it("keeps the user's own language file on its names", async () => {
    const element = {
      id: 'demo:en_us',
      kind: 'minecraft:lang',
      data: { 'block.demo.ruby': 'Ruby' },
    } as unknown as Element;
    render(
      <LangStudio
        element={element}
        node={{ kind: 'any' } as never}
        problems={[]}
        completions={{ suggest: () => [] } as never}
        onChange={vi.fn()}
        formRef={{ current: null }}
      />,
    );
    expect(screen.getByTestId('lang-name-0')).toBeTruthy();
    expect(screen.queryByTestId('lang-lines')).toBeNull();
  });
});
