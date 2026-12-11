/**
 * The Publish dialog's **Check** step (ADR 0152 D12): the mod built and checked as it would be
 * published (the version written into it first, D5), what blocks **Publish** and what is only
 * said, each in one sentence with a route's problems listed under it. B1267 adds the licence and
 * AI lines here.
 *
 * @packageDocumentation
 */

import { useEffect } from 'react';
import type { PublishCheck } from '../../../publish/checks';
import { Button } from '../../ui/Button';
import { PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { StepHeading } from './parts';

function CheckLine(props: { check: PublishCheck }) {
  const { check } = props;
  return (
    <li data-testid={`publish-check-${check.id}`} data-level={check.level}>
      {check.sentence}
      {check.problems !== undefined && check.problems.length > 0 && (
        <ul className="m-0 list-disc pl-4 text-muted">
          {check.problems.slice(0, 10).map((problem, index) => (
            <li key={`${problem.code}-${index}`}>{problem.message}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function CheckStep(props: { state: PublishState }) {
  const { state } = props;
  const { prepared, preparedFresh, prepare } = state;
  const building = prepared.kind === 'building';
  // The step builds when it is shown and the form or the mod changed since; only on entering
  // it: an edit elsewhere makes it stale for the next visit.
  useEffect(() => {
    if (!preparedFresh && !building) void prepare();
  }, []);
  const checks = prepared.kind === 'ready' ? prepared.checks : [];
  const blocks = checks.filter((check) => check.level === 'blocks');
  const says = checks.filter((check) => check.level === 'says');
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="publish-step-check">
      <StepHeading>{W.checkHeading}</StepHeading>
      {building && (
        <p role="status" data-testid="publish-checking">
          {W.checking}
        </p>
      )}
      {prepared.kind === 'failed' && (
        <p role="alert" className="text-error" data-testid="publish-check-failed">
          {W.checkFailed} {prepared.message}
        </p>
      )}
      {prepared.kind === 'ready' && (
        <>
          {blocks.length === 0 ? (
            <p role="status" data-testid="publish-checks-clear">
              {W.checksClear}
            </p>
          ) : (
            <section aria-label={W.checksBlock} data-testid="publish-checks-block">
              <p className="font-medium text-error">{W.checksBlock}</p>
              <ul className="m-0 list-disc pl-4">
                {blocks.map((check) => (
                  <CheckLine key={check.id} check={check} />
                ))}
              </ul>
            </section>
          )}
          {says.length > 0 && (
            <section aria-label={W.checksSay} data-testid="publish-checks-say">
              <p className="font-medium">{W.checksSay}</p>
              <ul className="m-0 list-disc pl-4">
                {says.map((check) => (
                  <CheckLine key={check.id} check={check} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <Button
        className="self-start"
        data-testid="publish-check-again"
        disabled={building}
        onClick={() => void prepare()}
      >
        {W.checkAgain}
      </Button>
    </div>
  );
}
