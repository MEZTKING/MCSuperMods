/**
 * The Publish dialog's **Version** step (ADR 0152 D5): the number with the three bump buttons,
 * the type under More options, **What changed**, and the version as Modrinth lists it (a preview
 * card, one line a ticked route).
 *
 * @packageDocumentation
 */

import { useId } from 'react';
import { ROUTE_NAMES } from '../../../publish/routes';
import { lastPublishedNumber, nextNumbers } from '../../../publish/version';
import { Button } from '../../ui/Button';
import { MoreOptions } from '../../ui/MoreOptions';
import { PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { FillItIn } from './FillItIn';
import { inputClass, StepHeading, TextField } from './parts';

const TYPES = ['release', 'beta', 'alpha'] as const;

export function VersionStep(props: { state: PublishState }) {
  const { state } = props;
  const { draft } = state;
  const typeId = useId();
  const last = lastPublishedNumber(state.record);
  const next = nextNumbers(last ?? draft.number);
  const number = draft.number.trim();
  return (
    <div className="flex flex-col gap-2" data-testid="publish-step-version">
      <StepHeading>{W.versionHeading}</StepHeading>
      <p className="text-sm" data-testid="publish-last-number">
        {last === null ? W.firstPublish : W.lastPublished(last)}
      </p>
      <TextField
        label={W.numberLabel}
        value={draft.number}
        testId="publish-number"
        help={W.numberWritten}
        onChange={(value) => state.update({ number: value })}
      />
      {next !== null && (
        <div className="flex flex-wrap gap-1.5">
          <Button
            data-testid="publish-bump-patch"
            onClick={() => state.update({ number: next.patch })}
          >
            {W.bumpPatch} ({next.patch})
          </Button>
          <Button
            data-testid="publish-bump-minor"
            onClick={() => state.update({ number: next.minor })}
          >
            {W.bumpMinor} ({next.minor})
          </Button>
          <Button
            data-testid="publish-bump-major"
            onClick={() => state.update({ number: next.major })}
          >
            {W.bumpMajor} ({next.major})
          </Button>
        </div>
      )}
      <MoreOptions storageKey="publish-version">
        <label htmlFor={typeId} className="font-medium text-sm">
          {W.typeLabel}
        </label>
        <select
          id={typeId}
          className={inputClass}
          data-testid="publish-type"
          value={draft.type}
          onChange={(event) => state.update({ type: event.target.value as (typeof TYPES)[number] })}
        >
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {W.types[type]}
            </option>
          ))}
        </select>
      </MoreOptions>
      <TextField
        label={W.changelogLabel}
        value={draft.changelog}
        rows={6}
        testId="publish-changelog"
        help={W.changelogHelp}
        onChange={(changelog) => state.update({ changelog })}
      />
      {state.source.drafts !== undefined && (
        <FillItIn
          value={draft.changelog}
          testId="publish-fill-changelog"
          draft={() => state.source.drafts?.changelog(state.record) ?? Promise.resolve('')}
          apply={(changelog) => state.update({ changelog })}
        />
      )}
      <section
        aria-label={W.cardHeading}
        className="flex flex-col gap-1 rounded border border-border p-2 text-sm"
        data-testid="publish-version-card"
      >
        <span className="font-medium">{W.cardHeading}</span>
        {draft.routes.map((route) => (
          <p key={route} className="m-0">
            <span className="font-medium">
              {state.modName} {number}
            </span>{' '}
            <span className="text-muted">
              {ROUTE_NAMES[route]} · {W.types[draft.type]} · {W.cardGame(state.target.mcVersion)}
            </span>
          </p>
        ))}
      </section>
    </div>
  );
}
