/**
 * Settings > **Working together** (ADR 0162 D2, E10; B1478), a lazy chunk of the Settings dialog:
 * **Your name for others**, **Finding each other** (the free address check named with what it
 * learns, or **None**) and **A relay of your own** (address, user name, password, **Only through
 * my relay**, **Remove**). The password goes from its field to main's `safeStorage` and is never
 * read back: the page only learns whether one is saved. Nothing here contacts a relay or a STUN
 * server (D-h).
 *
 * Lines (`settings-catalogue.ts`): `together-name`, `together-finding`, `together-relay`. Test
 * ids: `settings-together`, and `settings-together-` with `name`, `name-said`, `stun-default`,
 * `stun-none`, `stun-sentence`, `relay-address`, `relay-username`, `relay-password`,
 * `relay-encryption`, `relay-only`, `relay-save`, `relay-remove`, `relay-status`, `relay-said`.
 *
 * @packageDocumentation
 */

import { type ReactNode, useEffect, useRef, useState } from 'react';
import type {
  TogetherPlatform,
  TogetherSettingsPatch,
  TogetherSettingsView,
} from '../../../../shared/together';
import { Button, primaryButtonClass } from '../ui/Button';
import {
  checkRelay,
  stunHost,
  stunSentence,
  TOGETHER_SETTINGS_LIMITS,
  TOGETHER_SETTINGS_WORDS as W,
} from './working-together';

/** Main's settings channels the page uses. */
export type WorkingTogetherSettingsPlatform = Pick<
  TogetherPlatform,
  'settings' | 'setSettings' | 'setRelayPassword' | 'clearRelayPassword'
>;

type Said = readonly [ok: boolean, text: string] | null;

/** A test id of the page. */
const id = (name: string): string => `settings-together-${name}`;

const field = 'rounded border border-border bg-bg px-2 py-1';

/** A refusal in words from a call that threw. */
const failed = (problem: unknown) => ({
  ok: false as const,
  message: problem instanceof Error ? problem.message : String(problem),
});

/** A line said under a control. */
function Line(props: { said: Said; name: string }) {
  if (props.said === null) return null;
  const [ok, text] = props.said;
  return (
    <p
      className={`m-0 text-sm ${ok ? '' : 'text-error'}`}
      role={ok ? 'status' : 'alert'}
      data-testid={id(props.name)}
    >
      {text}
    </p>
  );
}

/** A radio or a checkbox inside its label, with the sentence under the label. */
function Choice(props: { input: ReactNode; label: ReactNode; sentence: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is `props.input`, inside the label.
    <label className="flex items-start gap-2 text-sm">
      {props.input}
      <span className="flex flex-col">
        <span>{props.label}</span>
        <span className="text-muted">{props.sentence}</span>
      </span>
    </label>
  );
}

/** The page. */
export default function WorkingTogetherPage(props: { platform: WorkingTogetherSettingsPlatform }) {
  const { platform } = props;
  const [view, setView] = useState<TogetherSettingsView | null>(null);
  const [name, setName] = useState('');
  const [relayFields, setRelayFields] = useState({ address: '', username: '', password: '' });
  const [nameSaid, setNameSaid] = useState<Said>(null);
  const [said, setSaid] = useState<Said>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);

  /** Shows main's settings, filling the fields from them (never a password). */
  const show = (next: TogetherSettingsView): void => {
    setView(next);
    setName(next.name);
    setRelayFields({
      address: next.relay?.address ?? '',
      username: next.relay?.username ?? '',
      password: '',
    });
  };

  useEffect(() => {
    live.current = true;
    platform.settings().then(
      (next) => live.current && show(next),
      (problem: unknown) => live.current && setSaid([false, failed(problem).message]),
    );
    return () => {
      live.current = false;
    };
  }, [platform]);

  /** Sends one change; the settings after it, or `null` after saying why not with `say`. */
  const change = async (
    patch: TogetherSettingsPatch,
    say: (said: Said) => void,
  ): Promise<TogetherSettingsView | null> => {
    const answer = await platform.setSettings(patch).catch(failed);
    if (!live.current) return null;
    if (!answer.ok) {
      say([false, answer.message]);
      return null;
    }
    setView(answer.settings);
    return answer.settings;
  };

  /** Runs one change of the relay at a time, saying `done` after it. */
  const relayStep = async (step: () => Promise<boolean>, done: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    try {
      if ((await step()) && live.current) setSaid([true, done]);
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const saveName = async (): Promise<void> => {
    const trimmed = name.trim();
    if (view === null || trimmed === view.name) return;
    setNameSaid(null);
    const next = await change({ name: trimmed }, () => setNameSaid([false, W.nameRefused]));
    if (next === null) return;
    setName(next.name);
    setNameSaid([true, W.nameSaved]);
  };

  const saveRelay = () =>
    relayStep(async () => {
      if (view === null) return false;
      const checked = checkRelay(
        { ...relayFields, only: view.relay?.only === true },
        view.relayPassword.set,
      );
      if (!checked.ok) {
        setSaid([false, checked.message]);
        return false;
      }
      if (checked.password !== null) {
        const kept = await platform.setRelayPassword({ password: checked.password }).catch(failed);
        // The field never keeps the password once it is in main, kept or not.
        setRelayFields((fields) => ({ ...fields, password: '' }));
        if (!kept.ok) {
          setSaid([false, kept.message]);
          return false;
        }
      }
      const next = await change({ relay: checked.relay }, setSaid);
      if (next !== null) show(next);
      return next !== null;
    }, W.savedNotice);

  const removeRelay = () =>
    relayStep(async () => {
      const next = await change({ relay: null }, setSaid);
      if (next === null) return false;
      show(await platform.clearRelayPassword().catch(() => next));
      return true;
    }, W.removedNotice);

  const relay = view?.relay ?? null;
  const passwordSet = view?.relayPassword.set === true;
  const encryption = view?.relayPassword.encryptionAvailable !== false;
  const stunDefault = view?.stunDefault ?? null;
  const off = view === null;

  /** One of the relay's three fields. */
  const relayInput = (key: keyof typeof relayFields, label: string) => (
    <label className="flex flex-col gap-1">
      <span className="font-medium">{label}</span>
      <input
        type={key === 'password' ? key : 'text'}
        autoComplete="off"
        spellCheck={false}
        className={field}
        data-testid={id(`relay-${key}`)}
        value={relayFields[key]}
        disabled={off || (key === 'password' && !encryption)}
        placeholder={
          key === 'address'
            ? 'relay.example.org:3478'
            : key === 'password' && passwordSet
              ? W.passwordReplace
              : ''
        }
        onChange={(event) => setRelayFields({ ...relayFields, [key]: event.target.value })}
      />
    </label>
  );

  return (
    <section className="flex flex-col gap-2" data-testid="settings-together" aria-label={W.heading}>
      <h3>{W.heading}</h3>

      <label className="flex flex-col gap-1 text-sm" data-setting="together-name">
        <span className="font-semibold" data-setting-label>
          {W.nameLabel}
        </span>
        <span className="text-muted">{W.nameHint}</span>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={TOGETHER_SETTINGS_LIMITS.name}
          className={`${field} max-w-xs`}
          data-testid={id('name')}
          value={name}
          disabled={off}
          onChange={(event) => {
            setName(event.target.value);
            setNameSaid(null);
          }}
          onBlur={() => void saveName()}
          onKeyDown={(event) => {
            // Settings is a form: Enter here saves the name, nothing else.
            if (event.key === 'Enter') {
              event.preventDefault();
              void saveName();
            }
          }}
        />
        <Line said={nameSaid} name="name-said" />
      </label>

      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0" data-setting="together-finding">
        <legend className="mb-1 p-0 font-semibold text-sm" data-setting-label>
          {W.findingLabel}
        </legend>
        {(['default', 'none'] as const).map((stun) => (
          <Choice
            key={stun}
            input={
              <input
                type="radio"
                name={id('stun')}
                data-testid={id(`stun-${stun}`)}
                checked={(view?.stun ?? 'default') === stun}
                disabled={off}
                onChange={() => void change({ stun }, setSaid)}
              />
            }
            label={
              stun === 'none'
                ? W.findingNone
                : `${W.findingDefault}${stunDefault === null ? '' : ` (${stunHost(stunDefault)})`}`
            }
            sentence={
              stun === 'none' ? (
                W.noneSentence
              ) : (
                <span data-testid={id('stun-sentence')}>
                  {stunDefault === null ? '' : stunSentence(stunDefault)}
                </span>
              )
            }
          />
        ))}
      </fieldset>

      <div
        className="flex flex-col gap-2 rounded border border-border p-3 text-sm"
        data-setting="together-relay"
      >
        <span className="font-semibold" data-setting-label>
          {W.relayLabel}
        </span>
        <p className="m-0">{W.relayIntro}</p>
        {relayInput('address', W.relayAddress)}
        {relayInput('username', W.relayUsername)}
        {relayInput('password', W.relayPassword)}
        {!encryption && <Line said={[false, W.noEncryption]} name="relay-encryption" />}
        <Choice
          input={
            <input
              type="checkbox"
              data-testid={id('relay-only')}
              checked={relay?.only === true}
              disabled={relay === null || busy}
              onChange={(event) => {
                if (relay !== null) {
                  void change({ relay: { ...relay, only: event.target.checked } }, setSaid);
                }
              }}
            />
          }
          label={W.relayOnly}
          sentence={W.relayOnlyHint}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={primaryButtonClass}
            data-testid={id('relay-save')}
            disabled={off || busy || !encryption}
            onClick={() => void saveRelay()}
          >
            {W.relaySave}
          </button>
          <Button
            data-testid={id('relay-remove')}
            disabled={off || busy || (relay === null && !passwordSet)}
            onClick={() => void removeRelay()}
          >
            {W.relayRemove}
          </Button>
        </div>
        <span role="status" data-testid={id('relay-status')}>
          {off
            ? ''
            : `${relay === null ? W.relayNone : W.relaySaved + relay.address} · ${
                passwordSet ? W.passwordSaved : W.passwordNone
              }`}
        </span>
        <Line said={said} name="relay-said" />
      </div>
    </section>
  );
}
