/**
 * **What this Bedrock pack is made of** (ADR 0151 R4, B1344): B1260's `bedrockReport` as the
 * review shows it in place of `MadeOf.tsx` for a Bedrock pack or add-on. One sentence of what
 * comes in, then each group with its lines: pictures matched to Minecraft's, pictures for the
 * mod, sounds, words by language, left out with each reason, and a behaviour pack's parts named
 * but not brought in. Names in words; no path or id.
 *
 * Test ids: `bring-in-bedrock`, `bring-in-bedrock-summary`, `bring-in-bedrock-group-<id>`,
 * `bring-in-bedrock-note-<id>`.
 *
 * @packageDocumentation
 */

import type { BedrockReport } from '../../bring-in/bedrock/report';

/** The heading of the card, for a pack or an add-on of several packs. */
export function bedrockHeading(addon: boolean): string {
  return addon ? 'What this Bedrock add-on is made of' : 'What this Bedrock pack is made of';
}

/** The card. */
export function BedrockReview(props: { report: BedrockReport; addon: boolean }) {
  const { report } = props;
  const heading = bedrockHeading(props.addon);
  return (
    <section className="flex flex-col gap-2" aria-label={heading} data-testid="bring-in-bedrock">
      <h4 className="m-0 font-semibold text-sm">{heading}</h4>
      <p className="m-0 text-sm" data-testid="bring-in-bedrock-summary">
        {report.summary}
      </p>
      {report.groups.map((group) => (
        <div
          key={group.id}
          className="flex flex-col gap-1"
          data-testid={`bring-in-bedrock-group-${group.id}`}
        >
          <h5 className="m-0 font-semibold text-sm">
            {group.title}{' '}
            <span className="font-normal text-muted">
              ({group.lines.length.toLocaleString('en-GB')})
            </span>
          </h5>
          {group.note !== null && (
            <p className="m-0 text-muted text-xs" data-testid={`bring-in-bedrock-note-${group.id}`}>
              {group.note}
            </p>
          )}
          {group.lines.length > 0 && (
            <ul className="m-0 flex max-h-48 list-disc flex-col gap-0.5 overflow-auto pl-5 text-sm">
              {group.lines.map((line, index) => (
                // Two lines may say the same words (two pictures of one short name); the lines
                // never move, so their place is their key.
                <li key={index}>
                  {line.name}
                  {line.detail === null ? null : (
                    <span className="text-muted">: {line.detail}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}
