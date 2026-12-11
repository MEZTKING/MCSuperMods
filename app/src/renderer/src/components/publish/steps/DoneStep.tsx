/**
 * The Publish dialog's **Done** step (ADR 0152 D4, D9): what reached Modrinth with links, **Open
 * on Modrinth**, the review sentence for a new project, and Modrinth's refusal in words when it
 * did not take everything; after the AI question's "Yes", where to add Modrinth's disclosure
 * (B1267: Modrinth's API has no field for it).
 *
 * @packageDocumentation
 */

import { AI_DISCLOSURE_DONE } from '../../../publish/checks-ai';
import { ROUTE_NAMES } from '../../../publish/routes';
import { primaryButtonClass } from '../../ui/Button';
import { projectAddress, versionAddress, PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { StepHeading } from './parts';

export function DoneStep(props: { state: PublishState }) {
  const { sending, draft } = props.state;
  if (sending.kind !== 'done') return null;
  const { answer, page } = sending;
  const sent = answer.ok ? answer.answer : answer.sent;
  const reached = sent !== null && sent.sent > 0;
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="publish-step-done">
      <StepHeading>{W.doneHeading}</StepHeading>
      {!answer.ok && (
        <p role="alert" className="text-error" data-testid="publish-done-failed">
          {W.doneFailed} {answer.message}
        </p>
      )}
      {sent?.stopped === true && (
        <p role="status" data-testid="publish-done-stopped">
          {W.doneStopped}
        </p>
      )}
      {!reached ? (
        <p data-testid="publish-done-nothing">{W.doneNothing}</p>
      ) : (
        <>
          <p>{W.doneReached}</p>
          <ul className="m-0 list-disc pl-4" data-testid="publish-done-list">
            {page !== null && (
              <li>
                <a href={projectAddress(page.ref)} target="_blank" rel="noreferrer noopener">
                  {W.doneProject(page.title)}
                </a>
              </li>
            )}
            {sent.versions.map((version) => (
              <li key={version.versionId}>
                {page === null ? (
                  W.doneVersion(
                    version.versionNumber,
                    version.route === null ? '' : ROUTE_NAMES[version.route],
                  )
                ) : (
                  <a
                    href={versionAddress(page.ref, version.versionId)}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {W.doneVersion(
                      version.versionNumber,
                      version.route === null ? '' : ROUTE_NAMES[version.route],
                    )}
                  </a>
                )}
              </li>
            ))}
            {sent.gallery.length > 0 && <li>{W.donePictures(sent.gallery.length)}</li>}
          </ul>
          {page !== null && (
            <a
              href={projectAddress(page.ref)}
              target="_blank"
              rel="noreferrer noopener"
              className={`${primaryButtonClass} self-start`}
              data-testid="publish-open-on-modrinth"
            >
              {W.openOnModrinth}
            </a>
          )}
          {draft.where === 'new' && sent.projectId !== null && (
            <p data-testid="publish-review">{W.review}</p>
          )}
          {props.state.aiAnswer === 'yes' && (
            <p data-testid="publish-ai-disclosure">{AI_DISCLOSURE_DONE}</p>
          )}
        </>
      )}
      {sending.recordError !== null && (
        <p role="alert" className="text-error" data-testid="publish-record-failed">
          {W.recordFailed} {sending.recordError}
        </p>
      )}
    </div>
  );
}
