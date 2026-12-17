/**
 * The body of a template's card (ADR 0161 D4, D7; B1460): its picture, title and sentence, then
 * **What it adds**, **Works on**, **Needs**, the maker, the licence in words and "Has scripts".
 * Shared by the card of **Open a template…** and Settings > **Templates**.
 *
 * @packageDocumentation
 */

import type { TemplateManifest } from '@msm/core/template';
import { templateCardLines } from '../../templates/use/card';
import { USE_WORDS } from '../../templates/use/words';
import { pictureAddress } from './picture';

/** The card's body. */
export function TemplateCardBody(props: {
  manifest: TemplateManifest;
  /** `picture.png` as base64, or `null`. */
  picture: string | null;
  testId?: string;
}) {
  const lines = templateCardLines(props.manifest);
  const id = props.testId ?? 'template-card';
  const list = (label: string, items: readonly string[], part: string) => (
    <div className="flex flex-col gap-0.5">
      <h4 className="m-0 font-semibold text-sm">{label}</h4>
      <ul className="m-0 list-none p-0 text-sm" data-testid={`${id}-${part}`}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid={id}>
      <div className="flex min-w-0 items-start gap-3">
        {props.picture !== null && (
          <img
            src={pictureAddress(props.picture)}
            alt=""
            width={64}
            height={64}
            className="size-16 shrink-0 rounded-control border border-border [image-rendering:pixelated]"
            data-testid={`${id}-picture`}
          />
        )}
        <div className="flex min-w-0 flex-col">
          <span className="font-semibold [overflow-wrap:anywhere]" data-testid={`${id}-title`}>
            {lines.title}
          </span>
          <span className="text-muted text-sm [overflow-wrap:anywhere]">{lines.description}</span>
          <span className="text-muted text-sm" data-testid={`${id}-by`}>
            {lines.by}
          </span>
        </div>
      </div>
      {list(USE_WORDS.whatItAdds, lines.adds, 'adds')}
      {list(USE_WORDS.worksOn, lines.worksOn, 'works-on')}
      {list(USE_WORDS.needs, lines.needs, 'needs')}
      <p className="m-0 text-sm" data-testid={`${id}-licence`}>
        {lines.licence}
      </p>
      {lines.hasScripts && (
        <p className="m-0 text-sm text-warning" data-testid={`${id}-scripts`}>
          <strong>{USE_WORDS.hasScripts}.</strong> {USE_WORDS.hasScriptsSentence}
        </p>
      )}
    </div>
  );
}
