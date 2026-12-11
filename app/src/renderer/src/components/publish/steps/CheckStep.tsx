/**
 * The Publish dialog's **Check** step (ADR 0152 D12): the mod built and checked as it would be
 * published (the version written into it first, D5), what blocks **Publish** and what is only
 * said, each in one sentence with a route's problems listed under it; the brought-in licences'
 * tick boxes and the AI question with MCSuperMods' hints (B1267), answered here.
 *
 * @packageDocumentation
 */

import { useEffect } from 'react';
import type { PublishCheck } from '../../../publish/checks';
import {
  AI_ANSWER_WORDS,
  AI_QUESTION_ID,
  AI_YES_LINES,
  type AiHints,
  aiHintLines,
} from '../../../publish/checks-ai';
import { Button } from '../../ui/Button';
import { PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { StepHeading } from './parts';

/** The AI question (ADR 0152 D12): two answers, MCSuperMods' hints, and what "Yes" means. */
function AiQuestion(props: { state: PublishState; check: PublishCheck; hints: AiHints }) {
  const { state, check, hints } = props;
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0" data-testid="publish-ai-question">
      <legend className="font-medium">{check.sentence}</legend>
      <ul className="m-0 list-disc pl-4 text-muted" data-testid="publish-ai-hints">
        {aiHintLines(hints).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {(['yes', 'no'] as const).map((answer) => (
        <label key={answer} className="flex items-center gap-1.5">
          <input
            type="radio"
            name="publish-ai-answer"
            data-testid={`publish-ai-${answer}`}
            checked={state.aiAnswer === answer}
            onChange={() => state.answerAi(answer)}
          />
          {AI_ANSWER_WORDS[answer]}
        </label>
      ))}
      {state.aiAnswer === 'yes' &&
        AI_YES_LINES.map((line) => (
          <p key={line} className="m-0" data-testid="publish-ai-yes-line">
            {line}
          </p>
        ))}
    </fieldset>
  );
}

function CheckLine(props: { check: PublishCheck; state?: PublishState }) {
  const { check, state } = props;
  return (
    <li data-testid={`publish-check-${check.id}`} data-level={check.level}>
      {check.sentence}
      {check.confirm !== undefined && state !== undefined && (
        <label className="mt-1 flex items-center gap-1.5">
          <input
            type="checkbox"
            data-testid={`publish-check-${check.id}-tick`}
            checked={state.answered.has(check.id)}
            onChange={(event) => state.tick(check.id, event.currentTarget.checked)}
          />
          {check.confirm}
        </label>
      )}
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
  const all = prepared.kind === 'ready' ? prepared.checks : [];
  const aiCheck = all.find((check) => check.id === AI_QUESTION_ID);
  const checks = all.filter((check) => check.id !== AI_QUESTION_ID);
  const blocks = checks.filter((check) => check.level === 'blocks');
  const open = blocks.filter(
    (check) => check.confirm === undefined || !state.answered.has(check.id),
  );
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
          {open.length === 0 && (aiCheck === undefined || state.aiAnswer !== null) && (
            <p role="status" data-testid="publish-checks-clear">
              {W.checksClear}
            </p>
          )}
          {blocks.length > 0 && (
            <section aria-label={W.checksBlock} data-testid="publish-checks-block">
              <p className="font-medium text-error">{W.checksBlock}</p>
              <ul className="m-0 list-disc pl-4">
                {blocks.map((check) => (
                  <CheckLine key={check.id} check={check} state={state} />
                ))}
              </ul>
            </section>
          )}
          {aiCheck !== undefined && (
            <AiQuestion state={state} check={aiCheck} hints={prepared.aiHints} />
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
