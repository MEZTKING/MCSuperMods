// @vitest-environment happy-dom
/**
 * Settings > **Working together** (ADR 0162 D2, E10; B1478): the page over a fake of main's
 * settings channels (nothing contacted), its words, the password never shown back and a relay
 * without a user name or password refused in words.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOGETHER_STUN_DEFAULT } from '../../src/main/platform/together-facts';
import WorkingTogetherPage, {
  type WorkingTogetherSettingsPlatform,
} from '../../src/renderer/src/components/settings/WorkingTogetherPage';
import {
  checkRelay,
  cleanRelayAddress,
  isRelayAddress,
  stunHost,
  stunSentence,
  TOGETHER_SETTINGS_LIMITS,
  TOGETHER_SETTINGS_WORDS as W,
} from '../../src/renderer/src/components/settings/working-together';
import {
  TOGETHER_NAME_MAX,
  TOGETHER_RELAY_ADDRESS_MAX,
  TOGETHER_RELAY_PASSWORD_MAX,
  TOGETHER_RELAY_USERNAME_MAX,
  TOGETHER_SENTENCES,
  type TogetherSettingsPatch,
  type TogetherSettingsView,
} from '../../src/shared/together';

/** The default as main gives it (`together-facts.ts`), never contacted here. */
// The default is read from main's facts, so no test file holds the address (ADR 0162 E11).
const STUN = TOGETHER_STUN_DEFAULT;
const STUN_HOST = STUN.split(':')[1] as string;

/** A secret the fake keeps, never handed back to the page. */
const SECRET = 'correct horse battery staple';

/** A fake of main's four settings channels, keeping what main would keep. */
function fakeMain(start: Partial<TogetherSettingsView> = {}) {
  let view: TogetherSettingsView = {
    name: '',
    stun: 'default',
    stunDefault: STUN,
    relay: null,
    relayPassword: { set: false, encryptionAvailable: true },
    ...start,
  };
  const kept: { password: string | null } = { password: null };
  const copy = (): TogetherSettingsView => structuredClone(view);
  const platform = {
    settings: vi.fn(async () => copy()),
    setSettings: vi.fn(async (patch: TogetherSettingsPatch) => {
      if (patch.relay != null && patch.relay.username.trim() === '') {
        return { ok: false as const, code: 'relay' as const, message: TOGETHER_SENTENCES.relay };
      }
      view = {
        ...view,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.stun !== undefined ? { stun: patch.stun } : {}),
        ...(patch.relay !== undefined ? { relay: patch.relay } : {}),
      };
      return { ok: true as const, settings: copy() };
    }),
    setRelayPassword: vi.fn(async (request: { password: string }) => {
      kept.password = request.password;
      view = { ...view, relayPassword: { ...view.relayPassword, set: true } };
      return { ok: true as const, settings: copy() };
    }),
    clearRelayPassword: vi.fn(async () => {
      kept.password = null;
      view = { ...view, relayPassword: { ...view.relayPassword, set: false } };
      return copy();
    }),
  } satisfies WorkingTogetherSettingsPlatform;
  return { platform, kept, current: () => view };
}

async function renderPage(main = fakeMain()) {
  render(<WorkingTogetherPage platform={main.platform} />);
  await waitFor(() =>
    expect((screen.getByTestId('settings-together-name') as HTMLInputElement).disabled).toBe(false),
  );
  return main;
}

const input = (id: string) => screen.getByTestId(id) as HTMLInputElement;

afterEach(() => {
  cleanup();
});

describe('the model', () => {
  it("keeps main's limits", () => {
    expect(TOGETHER_SETTINGS_LIMITS).toEqual({
      name: TOGETHER_NAME_MAX,
      address: TOGETHER_RELAY_ADDRESS_MAX,
      username: TOGETHER_RELAY_USERNAME_MAX,
      password: TOGETHER_RELAY_PASSWORD_MAX,
    });
    expect(W.needsLogin).toBe(TOGETHER_SENTENCES.relay);
  });

  it('names Cloudflare and what it learns from the default address', () => {
    expect(stunHost(STUN)).toBe(STUN_HOST);
    expect(stunSentence(STUN)).toBe(
      'A free address check run by Cloudflare tells each computer its public address and port; it sees nothing of your mod.',
    );
  });

  it('names the host for a provider it does not know, so a changed default needs one place', () => {
    expect(stunSentence('stun:stun.example.invalid:3478')).toBe(
      'A free address check at stun.example.invalid tells each computer its public address and port; it sees nothing of your mod.',
    );
    expect(stunSentence('stun:notcloudflare.invalid:3478')).toContain('at notcloudflare.invalid');
  });

  it('cleans and checks relay addresses as main keeps them', () => {
    expect(cleanRelayAddress('  turn:relay.example.invalid:3478?transport=udp ')).toBe(
      'relay.example.invalid:3478',
    );
    expect(isRelayAddress('relay.example.invalid')).toBe(true);
    expect(isRelayAddress('192.0.2.4:5349')).toBe(true);
    expect(isRelayAddress('[2001:db8::1]:3478')).toBe(true);
    expect(isRelayAddress('relay.example.invalid:70000')).toBe(false);
    expect(isRelayAddress('relay example')).toBe(false);
    expect(isRelayAddress('')).toBe(false);
  });

  it('refuses a relay without an address, a user name or a password, in words', () => {
    const fields = {
      address: 'relay.example.invalid',
      username: 'ann',
      password: 'pw',
      only: false,
    };
    expect(checkRelay({ ...fields, address: ' ' }, false)).toEqual({
      ok: false,
      message: 'A relay needs an address.',
    });
    expect(checkRelay({ ...fields, address: 'not a host' }, false)).toEqual({
      ok: false,
      message: W.badAddress,
    });
    const needs = { ok: false, message: 'A relay needs a user name and a password.' };
    expect(checkRelay({ ...fields, username: '  ' }, true)).toEqual(needs);
    expect(checkRelay({ ...fields, password: '' }, false)).toEqual(needs);
    expect(checkRelay({ ...fields, password: '   ' }, false)).toEqual(needs);
    // A saved password stands when none is typed.
    expect(checkRelay({ ...fields, password: '' }, true)).toEqual({
      ok: true,
      relay: { address: 'relay.example.invalid', username: 'ann', only: false },
      password: null,
    });
  });
});

describe('Settings > Working together', () => {
  it('shows the default address check with what it learns, and None with its sentence', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Working together' })).toBeTruthy();
    expect(input('settings-together-stun-default').checked).toBe(true);
    expect(screen.getByTestId('settings-together-stun-sentence').textContent).toBe(
      stunSentence(STUN),
    );
    expect(screen.getByText(`(${STUN_HOST})`, { exact: false })).toBeTruthy();
    expect(screen.getByText(W.noneSentence)).toBeTruthy();
    expect(screen.getByTestId('settings-together-relay-status').textContent).toBe(
      'No relay · No password saved',
    );
  });

  it('chooses None and back, through main', async () => {
    const main = await renderPage();
    const user = userEvent.setup();
    await user.click(input('settings-together-stun-none'));
    await waitFor(() => expect(main.current().stun).toBe('none'));
    expect(input('settings-together-stun-none').checked).toBe(true);
    await user.click(input('settings-together-stun-default'));
    await waitFor(() => expect(main.current().stun).toBe('default'));
  });

  it('saves the name for others on Enter and says so', async () => {
    const main = await renderPage();
    const user = userEvent.setup();
    await user.type(input('settings-together-name'), '  Ann {Enter}');
    await waitFor(() => expect(main.current().name).toBe('Ann'));
    expect(screen.getByTestId('settings-together-name-said').textContent).toBe(W.nameSaved);
    expect(input('settings-together-name').value).toBe('Ann');
  });

  it('saves a relay with its password, and never shows the password back', async () => {
    const main = await renderPage();
    const user = userEvent.setup();
    await user.type(input('settings-together-relay-address'), 'relay.example.invalid:3478');
    await user.type(input('settings-together-relay-username'), 'ann');
    await user.type(input('settings-together-relay-password'), SECRET);
    await user.click(screen.getByTestId('settings-together-relay-save'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-together-relay-said').textContent).toBe(W.savedNotice),
    );
    expect(main.kept.password).toBe(SECRET);
    expect(main.current().relay).toEqual({
      address: 'relay.example.invalid:3478',
      username: 'ann',
      only: false,
    });
    const field = input('settings-together-relay-password');
    expect(field.value).toBe('');
    expect(field.type).toBe('password');
    expect(field.placeholder).toBe(W.passwordReplace);
    expect(document.body.innerHTML).not.toContain(SECRET);
    expect(screen.getByTestId('settings-together-relay-status').textContent).toBe(
      'Relay saved: relay.example.invalid:3478 · Password saved',
    );
    // Shown again later, the page still never holds it.
    cleanup();
    await renderPage(main);
    expect(input('settings-together-relay-password').value).toBe('');
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it('refuses a relay without a user name or a password in words and sends nothing', async () => {
    const main = await renderPage();
    const user = userEvent.setup();
    await user.type(input('settings-together-relay-address'), 'relay.example.invalid');
    await user.type(input('settings-together-relay-password'), SECRET);
    await user.click(screen.getByTestId('settings-together-relay-save'));
    expect(screen.getByTestId('settings-together-relay-said').textContent).toBe(
      'A relay needs a user name and a password.',
    );
    await user.clear(input('settings-together-relay-password'));
    await user.type(input('settings-together-relay-username'), 'ann');
    await user.click(screen.getByTestId('settings-together-relay-save'));
    expect(screen.getByTestId('settings-together-relay-said').textContent).toBe(
      'A relay needs a user name and a password.',
    );
    expect(main.platform.setSettings).not.toHaveBeenCalled();
    expect(main.platform.setRelayPassword).not.toHaveBeenCalled();
  });

  it('turns Only through my relay on for a saved relay, and removes the relay with its password', async () => {
    const main = await renderPage(
      fakeMain({
        relay: { address: 'relay.example.invalid', username: 'ann', only: false },
        relayPassword: { set: true, encryptionAvailable: true },
      }),
    );
    const user = userEvent.setup();
    expect(input('settings-together-relay-address').value).toBe('relay.example.invalid');
    await user.click(input('settings-together-relay-only'));
    await waitFor(() => expect(main.current().relay?.only).toBe(true));
    await user.click(screen.getByTestId('settings-together-relay-remove'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-together-relay-said').textContent).toBe(W.removedNotice),
    );
    expect(main.current().relay).toBeNull();
    expect(main.platform.clearRelayPassword).toHaveBeenCalledTimes(1);
    expect(input('settings-together-relay-only').disabled).toBe(true);
    expect(input('settings-together-relay-address').value).toBe('');
  });

  it('says why when this computer cannot keep the password', async () => {
    await renderPage(fakeMain({ relayPassword: { set: false, encryptionAvailable: false } }));
    expect(screen.getByTestId('settings-together-relay-encryption').textContent).toBe(
      W.noEncryption,
    );
    expect(input('settings-together-relay-password').disabled).toBe(true);
    expect((screen.getByTestId('settings-together-relay-save') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('shows the refusal main gives in its own words', async () => {
    const main = fakeMain();
    main.platform.setSettings.mockResolvedValueOnce({
      ok: false,
      code: 'relay',
      message: TOGETHER_SENTENCES.relay,
    } as never);
    await renderPage(main);
    const user = userEvent.setup();
    await user.type(input('settings-together-relay-address'), 'relay.example.invalid');
    await user.type(input('settings-together-relay-username'), 'ann');
    await user.type(input('settings-together-relay-password'), SECRET);
    await user.click(screen.getByTestId('settings-together-relay-save'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-together-relay-said').textContent).toBe(
        TOGETHER_SENTENCES.relay,
      ),
    );
    expect(input('settings-together-relay-password').value).toBe('');
  });
});
