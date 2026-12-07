// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  SIZE_CHOICES,
  SizeOfEverything,
  type SizeSettings,
} from '../../../src/renderer/src/themes/LooksSection';
import type { AppSettingsPatch, LooksSize } from '../../../src/shared/platform';

afterEach(() => cleanup());

function fakeSettings(
  start: LooksSize,
): SizeSettings & { size: LooksSize; sent: AppSettingsPatch[] } {
  const fake = {
    size: start,
    sent: [] as AppSettingsPatch[],
    async get() {
      return { looks: { size: fake.size } };
    },
    async set(patch: AppSettingsPatch) {
      fake.sent.push(patch);
      if (patch.looks !== undefined) fake.size = patch.looks.size;
    },
  };
  return fake;
}

function checked(): string[] {
  return SIZE_CHOICES.filter(
    (choice) => (screen.getByTestId(`settings-size-${choice.size}`) as HTMLInputElement).checked,
  ).map((choice) => choice.label);
}

describe('Settings > Looks > Size of everything (ADR 0143 D11, B1051)', () => {
  it('offers Automatic and five sizes, with its sentence', () => {
    render(<SizeOfEverything settings={null} />);
    expect(
      screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent),
    ).toEqual(['Automatic', '90 %', '100 %', '110 %', '125 %', '150 %']);
    expect(screen.getByText('Size of everything')).toBeTruthy();
    expect(
      screen.getByText(
        'Makes all text and pictures bigger or smaller. Automatic makes them a little bigger on very wide windows.',
      ),
    ).toBeTruthy();
    expect(checked()).toEqual(['Automatic']);
  });

  it('shows the stored size and stores a choice as it is picked', async () => {
    const settings = fakeSettings(125);
    render(<SizeOfEverything settings={settings} />);
    await waitFor(() => expect(checked()).toEqual(['125 %']));
    await userEvent.click(screen.getByRole('radio', { name: '90 %' }));
    expect(checked()).toEqual(['90 %']);
    expect(settings.sent).toEqual([{ looks: { size: 90 } }]);
    await userEvent.click(screen.getByRole('radio', { name: 'Automatic' }));
    expect(settings.sent.at(-1)).toEqual({ looks: { size: 'auto' } });
  });

  it('reads the size again when the window changes size (View > Bigger while Settings is open)', async () => {
    const settings = fakeSettings('auto');
    render(<SizeOfEverything settings={settings} />);
    await waitFor(() => expect(checked()).toEqual(['Automatic']));
    settings.size = 110;
    act(() => {
      globalThis.dispatchEvent(new Event('resize'));
    });
    await waitFor(() => expect(checked()).toEqual(['110 %']));
  });
});
