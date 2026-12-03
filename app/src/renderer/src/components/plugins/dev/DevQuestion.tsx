/**
 * The question about what a plugin being built asks for (ADR 0137 D4, D11; B859): the same
 * plain sentences as the question before install, asked once for each new permission, in the
 * inspector and in Settings > Plugins > More options.
 *
 * @packageDocumentation
 */

import { useCallback, useState, useSyncExternalStore } from 'react';
import { Button } from '../../ui/Button';
import { permissionLines } from '../permission-words';
import type { DevMode } from './dev-mode';

/** The question, while one is waiting. */
export function DevQuestionBlock({ devMode }: { devMode: DevMode }) {
  const snapshot = useSyncExternalStore(
    useCallback((listener: () => void) => devMode.subscribe(listener), [devMode]),
    () => devMode.snapshot,
  );
  const [busy, setBusy] = useState(false);
  const question = snapshot.question;
  if (question === null) return null;
  const answer = (agreed: boolean): void => {
    setBusy(true);
    void devMode.answer(agreed).finally(() => setBusy(false));
  };
  return (
    <fieldset
      className="m-0 flex flex-col gap-1.5 rounded border border-border bg-bg p-2"
      aria-label={`What ${question.name} asks for`}
      data-testid="plugins-dev-question"
    >
      <p className="m-0 text-sm">
        {question.name} now asks for more. You are building it, so it is not checked by MCSuperMods.
        It may:
      </p>
      {permissionLines(question.permissions).map((line) => (
        <p key={line.text} className="m-0 text-sm">
          {line.text}
        </p>
      ))}
      <div className="flex gap-1.5">
        <Button data-testid="plugins-dev-allow" disabled={busy} onClick={() => answer(true)}>
          Allow
        </Button>
        <Button data-testid="plugins-dev-not-now" disabled={busy} onClick={() => answer(false)}>
          Not now
        </Button>
      </div>
      <p className="m-0 text-muted text-xs">
        You are asked once about each. Until you allow it, a call that needs it is refused and the
        inspector lists it.
      </p>
    </fieldset>
  );
}
