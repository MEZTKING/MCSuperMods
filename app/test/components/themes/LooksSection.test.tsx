// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startLooks } from '../../../src/renderer/src/themes/apply';
import { setOfferedThemes } from '../../../src/renderer/src/themes/choose';
import LooksSection from '../../../src/renderer/src/themes/LooksSection';

const COLOURS = {
  bg: '#fff4e8',
  panel: '#ffffff',
  border: '#e0c4a8',
  text: '#2a1a10',
  muted: '#6e5440',
  accent: '#b4441c',
  error: '#a01818',
  warning: '#7a5000',
};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('style');
  startLooks();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('LooksSection (B848)', () => {
  it('offers the built-in ways and applies a choice as it is picked', async () => {
    render(<LooksSection />);
    const system = screen.getByTestId('settings-looks-system') as HTMLInputElement;
    expect(system.checked).toBe(true);
    await userEvent.click(screen.getByTestId('settings-looks-dark'));
    expect(document.documentElement.getAttribute('data-scheme')).toBe('dark');
    expect((screen.getByTestId('settings-looks-dark') as HTMLInputElement).checked).toBe(true);
  });

  it("lists a plugin's themes with their plugin, and the refused ones with the reason", async () => {
    render(<LooksSection />);
    act(() => {
      setOfferedThemes(
        [
          {
            id: 'sample.looks.sunset',
            name: 'Sunset',
            pluginId: 'sample.looks',
            pluginName: 'Sample looks',
            light: COLOURS,
            dark: COLOURS,
          },
        ],
        [
          {
            pluginId: 'sample.looks',
            pluginName: 'Sample looks',
            name: 'Fog',
            reason: 'In light colours, text on the background is too hard to read.',
          },
        ],
      );
    });
    expect(
      screen.getByText('From Sample looks. Light or dark, as your computer is set.'),
    ).toBeTruthy();
    expect(screen.getByTestId('settings-looks-refused').textContent).toBe(
      'Fog from Sample looks cannot be used. In light colours, text on the background is too hard to read.',
    );
    await userEvent.click(screen.getByTestId('settings-looks-theme-sample.looks.sunset'));
    expect(document.documentElement.style.getPropertyValue('--color-bg')).toBe('#fff4e8');
    act(() => setOfferedThemes([], []));
    expect(screen.getByTestId('settings-looks-missing').textContent).toContain(
      'Sunset is not available now',
    );
    expect((screen.getByTestId('settings-looks-system') as HTMLInputElement).checked).toBe(true);
  });
});
