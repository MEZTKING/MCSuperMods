/**
 * The Publish dialog's **Where** step (ADR 0152 D4): a new project, the project MCSuperMods
 * recorded for this mod with **Find my project**, or a project the user already has.
 *
 * @packageDocumentation
 */

import { useId } from 'react';
import { Button } from '../../ui/Button';
import { PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState, WhereChoice } from '../use-publish';
import { AskedLine, StepHeading, TextField } from './parts';

function Found(props: { state: PublishState }) {
  const { found } = props.state;
  if (found.kind !== 'done') return null;
  const project = found.value;
  if (project === null) {
    return (
      <p role="alert" className="text-error text-sm" data-testid="publish-found">
        {W.notFound}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-0.5 text-sm" data-testid="publish-found">
      <p role="status">
        {W.found(project.title)} {W.foundVersions(project.versions.length)}
      </p>
      {!project.member && (
        <p role="alert" className="text-error">
          {W.notMember}
        </p>
      )}
    </div>
  );
}

export function WhereStep(props: { state: PublishState }) {
  const { state } = props;
  const { draft, record } = state;
  const name = useId();
  const recorded = record.modrinth;
  const choices: { value: WhereChoice; label: string; help: string }[] = [
    ...(recorded === undefined
      ? []
      : [
          {
            value: 'recorded' as const,
            label: W.whereRecorded(recorded.title),
            help: W.whereRecordedHelp,
          },
        ]),
    { value: 'new', label: W.whereNew, help: W.whereNewHelp },
    { value: 'existing', label: W.whereExisting, help: W.whereExistingHelp },
  ];
  const finds = draft.where !== 'new';
  return (
    <div className="flex flex-col gap-2" data-testid="publish-step-where">
      <StepHeading>{W.whereHeading}</StepHeading>
      {state.recordProblem !== null && (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="publish-record">
          <p role="alert" className="text-error">
            {state.recordProblem}
          </p>
          <Button data-testid="publish-forget-record" onClick={() => void state.forgetRecord()}>
            {W.brokenRecord}
          </Button>
        </div>
      )}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="sr-only">{W.whereHeading}</legend>
        {choices.map((choice) => (
          <label key={choice.value} className="flex items-start gap-1.5 text-sm">
            <input
              type="radio"
              name={name}
              className="mt-1"
              checked={draft.where === choice.value}
              data-testid={`publish-where-${choice.value}`}
              onChange={() => state.update({ where: choice.value })}
            />
            <span>
              {choice.label} <span className="text-muted">{choice.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {draft.where === 'existing' && (
        <TextField
          label={W.existingLabel}
          value={draft.existing}
          testId="publish-existing"
          placeholder="https://modrinth.com/mod/my-mod"
          onChange={(existing) => state.update({ existing })}
        />
      )}
      {finds && (
        <div className="flex flex-col items-start gap-1">
          <Button
            data-testid="publish-find-project"
            disabled={state.found.kind === 'asking' || state.token?.set !== true}
            onClick={() => void state.findProject()}
          >
            {W.findProject}
          </Button>
          <AskedLine asked={state.found} asking={W.finding} testId="publish-find-state" />
          <Found state={state} />
        </div>
      )}
    </div>
  );
}
