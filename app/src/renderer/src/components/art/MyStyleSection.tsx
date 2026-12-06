/**
 * Settings > Pictures > **My style** (ADR 0140 D4), a lazy chunk of its own: on or off, how
 * many picks the style has learned from, **Forget my style**, **Save my style as a file…** and
 * **Use a style file…**. Each line carries its `data-setting` id from `settings-catalogue.ts`.
 *
 * @packageDocumentation
 */

import { useId, useState } from 'react';
import { Button } from '../ui/Button';
import {
  MY_STYLE_AUTO_PICKS,
  type MyStyleStore,
  useMyStyle,
  windowMyStyleStore,
} from './use-my-style';

/** Props of {@link MyStyleSection}. */
export interface MyStyleSectionProps {
  /** The store to show; defaults to the window's (`window.msm.artStyle`). */
  store?: MyStyleStore | undefined;
}

/** "1 pick" or "5 picks". */
const picksText = (count: number): string => (count === 1 ? '1 pick' : `${count} picks`);

/** What the count line says. */
export function myStyleCountText(picks: number, active: boolean): string {
  if (picks === 0) {
    return `No picks yet. Press I like this on the pictures you like in Draw; My style starts helping after ${MY_STYLE_AUTO_PICKS}.`;
  }
  return `Learned from ${picksText(picks)}.${active ? '' : ' Off: Draw shows its usual pictures.'}`;
}

/** Settings > Pictures > **My style**. */
export default function MyStyleSection(props: MyStyleSectionProps) {
  const { state, store } = useMyStyle(props.store ?? windowMyStyleStore());
  const onId = useId();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (store === null) return null;
  const loading = state.status === 'loading';
  const empty = state.text === null;

  const act = async (run: () => Promise<string | null>): Promise<void> => {
    setBusy(true);
    setStatus(null);
    try {
      setStatus(await run());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="flex flex-col gap-1.5"
      aria-label="My style"
      data-testid="settings-my-style"
    >
      <h4 className="mt-1 text-sm font-semibold">My style</h4>
      <div className="flex items-center gap-1.5" data-setting="my-style">
        <input
          id={onId}
          type="checkbox"
          data-testid="settings-my-style-on"
          disabled={loading}
          checked={state.active}
          onChange={(event) => store.setActive(event.target.checked)}
        />
        <label htmlFor={onId}>Use my style</label>
      </div>
      <p className="text-sm" data-testid="settings-my-style-count" aria-live="polite">
        {loading ? 'Loading…' : myStyleCountText(state.picks, state.active)}
      </p>
      <p className="text-xs text-muted">
        The pictures you like in Draw teach MCSuperMods your taste in block pictures. It is yours,
        kept on this computer for every mod, never inside a mod.
      </p>
      <div className="flex flex-wrap items-center gap-1.5" data-setting="my-style-forget">
        {confirming ? (
          <>
            <span className="text-sm">Forget all {picksText(state.picks)}?</span>
            <Button
              data-testid="settings-my-style-forget-yes"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                void act(async () => {
                  await store.forget();
                  return 'Your style is forgotten.';
                });
              }}
            >
              Forget
            </Button>
            <Button data-testid="settings-my-style-forget-no" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </>
        ) : (
          <Button
            data-setting-label
            data-testid="settings-my-style-forget"
            disabled={loading || busy || empty}
            onClick={() => setConfirming(true)}
          >
            Forget my style
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" data-setting="my-style-save">
        <Button
          data-setting-label
          data-testid="settings-my-style-save"
          disabled={loading || busy || empty}
          onClick={() =>
            void act(async () => {
              const path = await store.saveAsFile();
              return path === null ? null : `Saved as ${path}.`;
            })
          }
        >
          Save my style as a file…
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" data-setting="my-style-use-file">
        <Button
          data-setting-label
          data-testid="settings-my-style-use-file"
          disabled={loading || busy}
          onClick={() =>
            void act(async () => {
              const result = await store.useFile();
              if (result === null) return null;
              return result.ok
                ? `Now using that style, learned from ${picksText(result.picks)}.`
                : null;
            })
          }
        >
          Use a style file…
        </Button>
      </div>
      <p className="text-xs text-muted">
        Save it as a file to keep it or give it to a friend; use a style file to take one on. Using
        one replaces your own.
      </p>
      {status !== null && (
        <p className="text-sm" role="status" data-testid="settings-my-style-status">
          {status}
        </p>
      )}
      {state.notice !== null && (
        <p
          className="whitespace-pre-line text-sm text-error"
          role="alert"
          data-testid="settings-my-style-notice"
        >
          {state.notice}
        </p>
      )}
      {state.problem !== null && (
        <p
          className="whitespace-pre-line text-sm text-error"
          role="alert"
          data-testid="settings-my-style-problem"
        >
          {state.problem}
        </p>
      )}
    </section>
  );
}
