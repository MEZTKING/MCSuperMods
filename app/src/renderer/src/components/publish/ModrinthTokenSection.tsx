/**
 * Settings > **Modrinth** (ADR 0152 D2; B1265): the token card in the AI key's three steps (ADR
 * 0125): where to make a token on Modrinth's site, the six scopes to tick in words, paste it,
 * **Save and check**; then the saved token's line with its last four characters and the user
 * name **Check my token** read, **Check my token** and **Forget my token**. The token goes from
 * the field to main and is never read back.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { PublishPlatform, PublishTokenStatus } from '../../../../shared/publish';
import { Button, buttonClass, primaryButtonClass } from '../ui/Button';

/** Modrinth's page for personal access tokens. */
export const MODRINTH_TOKENS_URL = 'https://modrinth.com/settings/pats';

export const TOKEN_WORDS = {
  heading: 'Modrinth',
  label: 'Your Modrinth token',
  intro:
    'Publish to Modrinth uses a token you make on Modrinth, so MCSuperMods can upload your mod as you. It is kept encrypted on this computer and sent only to Modrinth.',
  stepMake: '1. Make a token on Modrinth',
  stepMakeHint: 'Sign in to Modrinth, make a personal access token, and tick these six:',
  scopes: [
    'Create projects',
    'Read projects',
    'Write projects',
    'Create versions',
    'Read versions',
    'Read user data',
  ],
  openSite: 'Open Modrinth’s token page',
  stepPaste: '2. Paste it here',
  placeholder: 'Your token',
  placeholderReplace: 'Paste a new token to replace the saved one',
  stepSave: '3.',
  saveAndCheck: 'Save and check',
  checking: 'Asking Modrinth whose token this is…',
  checked: (username: string) => `The token works: it is ${username}’s.`,
  noEncryption:
    'This computer cannot encrypt the token, so MCSuperMods cannot keep it. On Linux, a keyring such as GNOME Keyring or KWallet fixes this.',
  none: 'No token saved',
  saved: (tail: string | null, username: string | null) =>
    `Token saved${tail === null ? '' : ` (…${tail})`}${username === null ? '' : `, ${username}’s`}`,
  check: 'Check my token',
  forget: 'Forget my token',
  forgotten: 'The token is forgotten.',
} as const;

function errorText(problem: unknown): string {
  return problem instanceof Error ? problem.message : String(problem);
}

type Result = { ok: boolean; text: string } | null;

/** The card; `publish` is main's publish services. */
export function ModrinthTokenSection(props: { publish: PublishPlatform }) {
  const { publish } = props;
  const [status, setStatus] = useState<PublishTokenStatus | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'idle' | 'saving' | 'checking'>('idle');
  const [result, setResult] = useState<Result>(null);
  const fieldId = useId();
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const read = useCallback(async () => {
    try {
      const next = await publish.tokenStatus();
      if (live.current) setStatus(next);
    } catch (problem) {
      if (live.current) setResult({ ok: false, text: errorText(problem) });
    }
  }, [publish]);
  useEffect(() => {
    void read();
  }, [read]);

  const check = async (): Promise<void> => {
    setBusy('checking');
    setResult(null);
    try {
      const answer = await publish.checkToken();
      if (!live.current) return;
      if (answer.ok) {
        setStatus(answer.status);
        setResult({ ok: true, text: TOKEN_WORDS.checked(answer.username) });
      } else {
        setResult({ ok: false, text: answer.message });
      }
    } catch (problem) {
      if (live.current) setResult({ ok: false, text: errorText(problem) });
    } finally {
      if (live.current) setBusy('idle');
    }
  };

  const saveAndCheck = async (): Promise<void> => {
    const trimmed = token.trim();
    if (trimmed === '' || busy !== 'idle') return;
    setBusy('saving');
    setResult(null);
    const answer = await publish.setToken({ token: trimmed }).catch((problem: unknown) => ({
      ok: false as const,
      code: 'bad-request' as const,
      message: errorText(problem),
    }));
    if (!live.current) return;
    // The field never keeps the token once it is in main.
    setToken('');
    if (!answer.ok) {
      setBusy('idle');
      setResult({
        ok: false,
        text: answer.code === 'encryption-unavailable' ? TOKEN_WORDS.noEncryption : answer.message,
      });
      return;
    }
    setStatus(answer.status);
    await check();
  };

  const forget = async (): Promise<void> => {
    setBusy('saving');
    setResult(null);
    const answer = await publish.clearToken().catch((problem: unknown) => ({
      ok: false as const,
      message: errorText(problem),
    }));
    if (!live.current) return;
    setBusy('idle');
    if (answer.ok) {
      setStatus(answer.status);
      setResult({ ok: true, text: TOKEN_WORDS.forgotten });
    } else {
      setResult({ ok: false, text: answer.message });
    }
  };

  const encryption = status?.encryptionAvailable !== false;
  const set = status?.set === true;
  return (
    <section
      className="flex flex-col gap-2"
      data-testid="settings-modrinth"
      aria-label={TOKEN_WORDS.heading}
    >
      <h3>{TOKEN_WORDS.heading}</h3>
      <div
        className="flex flex-col gap-2 rounded border border-border p-3 text-sm"
        data-setting="modrinth-token"
      >
        <span className="font-semibold" data-setting-label>
          {TOKEN_WORDS.label}
        </span>
        <p>{TOKEN_WORDS.intro}</p>
        <div className="flex flex-col items-start gap-1">
          <span className="font-medium">{TOKEN_WORDS.stepMake}</span>
          <span className="text-muted">{TOKEN_WORDS.stepMakeHint}</span>
          <ul className="m-0 list-disc pl-4" data-testid="settings-modrinth-scopes">
            {TOKEN_WORDS.scopes.map((scope) => (
              <li key={scope}>{scope}</li>
            ))}
          </ul>
          <a
            href={MODRINTH_TOKENS_URL}
            target="_blank"
            rel="noreferrer noopener"
            className={buttonClass}
            data-testid="settings-modrinth-site"
          >
            {TOKEN_WORDS.openSite}
          </a>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={fieldId} className="font-medium">
            {TOKEN_WORDS.stepPaste}
          </label>
          <input
            id={fieldId}
            type="password"
            autoComplete="off"
            spellCheck={false}
            className="rounded border border-border bg-bg px-2 py-1"
            data-testid="settings-modrinth-token"
            value={token}
            disabled={!encryption}
            placeholder={set ? TOKEN_WORDS.placeholderReplace : TOKEN_WORDS.placeholder}
            onChange={(event) => setToken(event.target.value)}
            onKeyDown={(event) => {
              // Settings is a form: Enter here saves the token, nothing else.
              if (event.key === 'Enter') {
                event.preventDefault();
                void saveAndCheck();
              }
            }}
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-medium">{TOKEN_WORDS.stepSave}</span>
          <button
            type="button"
            className={primaryButtonClass}
            data-testid="settings-modrinth-save"
            disabled={!encryption || busy !== 'idle' || token.trim() === ''}
            onClick={() => void saveAndCheck()}
          >
            {TOKEN_WORDS.saveAndCheck}
          </button>
        </div>
        {!encryption && (
          <p className="text-error" data-testid="settings-modrinth-encryption">
            {TOKEN_WORDS.noEncryption}
          </p>
        )}
        {busy === 'checking' && <p role="status">{TOKEN_WORDS.checking}</p>}
        {result !== null && (
          <p
            className={result.ok ? '' : 'text-error'}
            role={result.ok ? 'status' : 'alert'}
            data-testid="settings-modrinth-result"
          >
            {result.text}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span role="status" data-testid="settings-modrinth-status">
            {status === null
              ? 'Checking…'
              : set
                ? TOKEN_WORDS.saved(status.tail, status.username)
                : TOKEN_WORDS.none}
          </span>
          <Button
            data-testid="settings-modrinth-check"
            disabled={busy !== 'idle' || !set}
            onClick={() => void check()}
          >
            {TOKEN_WORDS.check}
          </Button>
          <Button
            data-testid="settings-modrinth-forget"
            disabled={busy !== 'idle' || !set}
            onClick={() => void forget()}
          >
            {TOKEN_WORDS.forget}
          </Button>
        </div>
      </div>
    </section>
  );
}
