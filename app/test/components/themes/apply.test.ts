// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  isDarkLook,
  LOOKS_STORAGE_KEY,
  startLooks,
  subscribeLooks,
  type ThemeOption,
} from '../../../src/renderer/src/themes/apply';
import {
  chooseLook,
  looksSnapshot,
  setOfferedThemes,
} from '../../../src/renderer/src/themes/choose';
import { connectLooks, themesFrom } from '../../../src/renderer/src/themes/connect';

const LIGHT = {
  bg: '#fff4e8',
  panel: '#ffffff',
  border: '#e0c4a8',
  text: '#2a1a10',
  muted: '#6e5440',
  accent: '#b4441c',
  error: '#a01818',
  warning: '#7a5000',
};
const DARK = {
  bg: '#22140c',
  panel: '#2e1c12',
  border: '#5a3a26',
  text: '#f6e6d6',
  muted: '#c0a088',
  accent: '#ff9a5c',
  error: '#ff8a80',
  warning: '#f0c060',
};
const SUNSET: ThemeOption = {
  id: 'sample.looks.sunset',
  name: 'Sunset',
  pluginId: 'sample.looks',
  pluginName: 'Sample looks',
  light: LIGHT,
  dark: DARK,
};

const root = () => document.documentElement;
const token = (name: string) => root().style.getPropertyValue(`--color-${name}`);

/** A registry stand-in with one running plugin and its `themes` data. */
function registry(themes: Record<string, unknown>[]) {
  const listeners = new Set<() => void>();
  let running = true;
  return {
    appPoints: (_point: 'themes') =>
      running ? themes.map((data) => ({ pluginId: 'sample.looks', entry: { data } })) : [],
    states: [{ id: 'sample.looks', name: 'Sample looks' }],
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    turnOff() {
      running = false;
      for (const listener of listeners) listener();
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  root().removeAttribute('style');
  root().removeAttribute('data-scheme');
  root().removeAttribute('data-theme');
  startLooks();
});

afterEach(() => {
  localStorage.clear();
});

describe('Settings > Looks (B848)', () => {
  it('follows the computer by default, with the built-in look', () => {
    expect(looksSnapshot().choice).toBe('system');
    expect(root().getAttribute('data-scheme')).toBe('light');
    expect(token('bg')).toBe('');
  });

  it('applies Light and Dark at once and keeps them', () => {
    const seen: string[] = [];
    const stop = subscribeLooks(() => seen.push(looksSnapshot().scheme));
    chooseLook('dark');
    expect(root().getAttribute('data-scheme')).toBe('dark');
    expect(isDarkLook()).toBe(true);
    chooseLook('light');
    expect(root().getAttribute('data-scheme')).toBe('light');
    stop();
    expect(seen).toEqual(['dark', 'light']);
    expect(JSON.parse(localStorage.getItem(LOOKS_STORAGE_KEY) ?? '{}')).toEqual({
      choice: 'light',
    });
    startLooks();
    expect(looksSnapshot().choice).toBe('light');
  });

  it("sets a plugin theme's tokens for the colours in use", () => {
    setOfferedThemes([SUNSET], []);
    chooseLook('theme:sample.looks.sunset');
    expect(token('bg')).toBe(LIGHT.bg);
    expect(token('accent')).toBe(LIGHT.accent);
    expect(root().getAttribute('data-theme')).toBe('sample.looks.sunset');
    expect(looksSnapshot().shown).toBe('theme:sample.looks.sunset');
  });

  it('returns to the built-in look when the plugin is off, and keeps the choice', () => {
    const source = registry([{ ...SUNSET }]);
    connectLooks(source);
    chooseLook('theme:sample.looks.sunset');
    expect(token('panel')).toBe(LIGHT.panel);
    source.turnOff();
    expect(token('panel')).toBe('');
    expect(root().getAttribute('data-theme')).toBeNull();
    const looks = looksSnapshot();
    expect(looks.choice).toBe('theme:sample.looks.sunset');
    expect(looks.shown).toBe('system');
    expect(looks.missing).toBe('Sunset');
  });

  it('shows a remembered theme at start, until the plugins answer', () => {
    setOfferedThemes([SUNSET], []);
    chooseLook('theme:sample.looks.sunset');
    root().removeAttribute('style');
    startLooks();
    // Before the plugins have loaded: the remembered colours, no flash of the built-in look.
    expect(token('bg')).toBe(LIGHT.bg);
    // Safe mode, or the plugin gone: the built-in look.
    setOfferedThemes([], []);
    expect(token('bg')).toBe('');
    expect(looksSnapshot().missing).toBe('Sunset');
  });

  it('ignores a stored choice it cannot read', () => {
    localStorage.setItem(LOOKS_STORAGE_KEY, '{"choice":"purple"}');
    startLooks();
    expect(looksSnapshot().choice).toBe('system');
    localStorage.setItem(LOOKS_STORAGE_KEY, 'not json');
    startLooks();
    expect(looksSnapshot().choice).toBe('system');
  });
});

describe('themesFrom (B848)', () => {
  it('offers readable themes and refuses the others with their reason', () => {
    const { themes, refused } = themesFrom(
      registry([
        { ...SUNSET },
        { ...SUNSET, id: 'sample.looks.fog', name: 'Fog', light: { ...LIGHT, text: '#eeeeee' } },
        { ...SUNSET },
      ]),
    );
    expect(themes.map((theme) => theme.id)).toEqual(['sample.looks.sunset']);
    expect(refused).toHaveLength(2);
    expect(refused[0]).toMatchObject({ name: 'Fog', pluginName: 'Sample looks' });
    expect(refused[0]?.reason).toContain('text on the background is too hard to read');
    expect(refused[1]?.reason).toBe('Another theme of this plugin has the same id.');
  });

  it('refuses a plugin past eight themes', () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      ...SUNSET,
      id: `sample.looks.t${index}`,
      name: `Theme ${index}`,
    }));
    const { themes, refused } = themesFrom(registry(many));
    expect(themes).toHaveLength(8);
    expect(refused[0]?.reason).toBe('A plugin may bring at most 8 themes.');
  });
});
