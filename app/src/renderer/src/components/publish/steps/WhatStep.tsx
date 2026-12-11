/**
 * The Publish dialog's **What** step (ADR 0152 D3): the routes, each with what it holds and, when
 * it is not offered, why.
 *
 * @packageDocumentation
 */

import { ROUTE_HOLDS, PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { StepHeading } from './parts';

export function WhatStep(props: { state: PublishState }) {
  const { state } = props;
  const ticked = state.draft.routes;
  return (
    <div className="flex flex-col gap-2" data-testid="publish-step-what">
      <StepHeading>{W.whatHeading}</StepHeading>
      <p className="text-muted text-sm">{W.whatHelp}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {state.routes.map((option) => (
          <li key={option.route} className="flex items-start gap-1.5 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              id={`publish-route-${option.route}`}
              data-testid={`publish-route-${option.route}`}
              disabled={!option.offered}
              checked={option.offered && ticked.includes(option.route)}
              onChange={(event) =>
                state.update({
                  routes: event.target.checked
                    ? [...ticked, option.route]
                    : ticked.filter((route) => route !== option.route),
                })
              }
            />
            <label htmlFor={`publish-route-${option.route}`} className="flex flex-col gap-0.5">
              <span className="font-medium">{option.name}</span>
              <span className="text-muted">{ROUTE_HOLDS[option.route]}</span>
              {option.note !== null && (
                <span data-testid={`publish-route-note-${option.route}`}>
                  {option.offered ? option.note : `${W.notOffered} ${option.note}`}
                </span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
