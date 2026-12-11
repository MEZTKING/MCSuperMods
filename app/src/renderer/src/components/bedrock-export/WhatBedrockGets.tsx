/**
 * The card **What Bedrock gets** (ADR 0155 D1, D12): what the add-on holds, by part, from the
 * same plan main runs for the export, with the add-on's version and the notes about the packs.
 *
 * @packageDocumentation
 */

import type { BedrockAddonPlan } from '@msm/exporters/bedrock-addon';
import { BEDROCK_WORDS, cardCounts, summaryLine, versionLine } from './export-bedrock-model';

/** The card's body for a plan. */
export function WhatBedrockGets(props: { plan: BedrockAddonPlan }) {
  const { plan } = props;
  const counts = cardCounts(plan);
  return (
    <div className="flex flex-col gap-2">
      {counts.length === 0 ? (
        <p className="text-sm" data-testid="bedrock-card-nothing">
          {BEDROCK_WORDS.nothing}
        </p>
      ) : (
        <ul
          className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-3 gap-y-0.5 p-0 text-sm"
          data-testid="bedrock-card-counts"
        >
          {counts.map((count) => (
            <li key={count.part} data-testid={`bedrock-count-${count.part}`}>
              {count.words}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm" data-testid="bedrock-card-summary">
        {summaryLine(plan)}
      </p>
      <p className="text-sm" data-testid="bedrock-version">
        {versionLine(plan)} <span className="text-muted">{BEDROCK_WORDS.versionHelp}</span>
      </p>
      {plan.notes.map((note) => (
        <p key={note} className="text-muted text-xs" data-testid="bedrock-card-note">
          {note}
        </p>
      ))}
    </div>
  );
}
