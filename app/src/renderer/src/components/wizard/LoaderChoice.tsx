/**
 * **Which mod loader is it for?** (ADR 0159 D6): three radios, **Fabric**, **NeoForge** and
 * **Both**, each with its line; a choice the version lacks is greyed with the reason ("NeoForge
 * has no build for Minecraft <version> yet"). Used by New project, New's More options (loaded
 * lazily, so the first paint holds none of it) and Pack settings.
 *
 * Test ids: `loader-choice` (the fieldset), `loader-choice-<fabric|neoforge|both>` (the radios),
 * `loader-choice-test-build` (a `beta` pin's line), `loader-choice-reason` (the greyed choices'
 * reason).
 *
 * @packageDocumentation
 */

import type { ProjectLoader } from '@msm/core';
import { useId } from 'react';
import {
  choiceOfLoaders,
  LOADER_CHOICES,
  LOADER_QUESTION,
  type LoaderChoice,
  type LoaderFacts,
  loaderChoiceOffered,
  loaderChoiceReason,
  NEOFORGE_TEST_BUILD_LINE,
  newModLoaders,
  offeredChoice,
} from './loader-choice';

/** Props of {@link LoaderChoiceField}. */
export interface LoaderChoiceFieldProps {
  /** The chosen version's facts; `undefined` while none is known: the question is not shown. */
  facts: LoaderFacts | undefined;
  value: LoaderChoice;
  onChange(choice: LoaderChoice): void;
  /** While `true`, every radio is greyed (a change is being applied). */
  disabled?: boolean;
}

/** The loader question as a group of radios. */
export function LoaderChoiceField({ facts, value, onChange, disabled }: LoaderChoiceFieldProps) {
  const name = useId();
  // Without a version (a dialog given no targets) there is nothing to choose between.
  if (facts === undefined) return null;
  const chosen = offeredChoice(value, facts);
  const reason = loaderChoiceReason('neoforge', facts);
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0 text-sm" data-testid="loader-choice">
      <legend className="mb-1 p-0">{LOADER_QUESTION}</legend>
      {LOADER_CHOICES.map((entry) => {
        const offered = loaderChoiceOffered(entry.choice, facts);
        return (
          <label
            key={entry.choice}
            className={`flex min-h-6 items-start gap-2 ${offered ? 'cursor-pointer' : 'text-muted'}`}
          >
            <input
              type="radio"
              name={name}
              className="mt-1"
              data-testid={`loader-choice-${entry.choice}`}
              checked={chosen === entry.choice}
              disabled={!offered || disabled === true}
              onChange={() => onChange(entry.choice)}
            />
            <span>{entry.line}</span>
          </label>
        );
      })}
      {facts?.neoforge === 'beta' && (
        <p className="m-0 text-muted text-xs" data-testid="loader-choice-test-build">
          {NEOFORGE_TEST_BUILD_LINE}
        </p>
      )}
      {reason !== null && (
        <p className="m-0 text-muted text-xs" data-testid="loader-choice-reason">
          {reason}
        </p>
      )}
    </fieldset>
  );
}

/**
 * New's More options (the module's default export, loaded lazily): the question over the loaders
 * the dialog keeps, `undefined` for Fabric (a new Fabric mod writes no setting, ADR 0159 D12).
 */
export default function NewModLoaders({
  facts,
  loaders,
  onChange,
}: {
  facts: LoaderFacts;
  loaders: readonly ProjectLoader[] | undefined;
  onChange(loaders: ProjectLoader[] | undefined): void;
}) {
  return (
    <LoaderChoiceField
      facts={facts}
      value={choiceOfLoaders(loaders ?? ['fabric'])}
      onChange={(choice) => onChange(newModLoaders(choice, facts))}
    />
  );
}
