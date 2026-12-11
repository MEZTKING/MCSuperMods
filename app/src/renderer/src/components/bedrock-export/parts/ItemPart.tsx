/**
 * An item on Bedrock (ADR 0155 D12; B1313): its icon and its components in words.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import {
  bodyOf,
  componentWords,
  definition,
  flipbooksOf,
  ON_BEDROCK_WORDS,
  picturesOf,
} from '../on-bedrock-model';
import { FlipbookView } from './FlipbookView';
import { PartHeading, type PartProps, Sentences, usePictureUrl } from './shared';

/** An item: its icon and what it does on Bedrock. */
export default function ItemPart(props: PartProps) {
  const body = useMemo(
    () => bodyOf(definition(props.answer.files, 'minecraft:item'), 'minecraft:item'),
    [props.answer],
  );
  const components = body?.components;
  const icon =
    typeof components === 'object' && components !== null && !Array.isArray(components)
      ? components['minecraft:icon']
      : undefined;
  const name =
    typeof icon === 'string'
      ? icon
      : typeof icon === 'object' && icon !== null && !Array.isArray(icon)
        ? icon.texture
        : undefined;
  const path = typeof name === 'string' ? picturesOf(props.lowering).get(name) : undefined;
  const url = usePictureUrl(props.readProjectAsset, path);
  if (body === undefined) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="on-bedrock-item">
      <div className="grid size-16 place-items-center rounded border border-border bg-bg">
        {url !== undefined && (
          <img
            alt={props.element.id}
            src={url}
            className="size-12 [image-rendering:pixelated]"
            data-testid="on-bedrock-icon"
          />
        )}
      </div>
      {flipbooksOf(props.lowering).map((flipbook) => (
        <FlipbookView
          key={flipbook.name}
          java={flipbook.java}
          readProjectAsset={props.readProjectAsset}
        />
      ))}
      <PartHeading>{ON_BEDROCK_WORDS.components}</PartHeading>
      <Sentences
        lines={componentWords(body)}
        testId="on-bedrock-components"
        empty={ON_BEDROCK_WORDS.noComponents}
      />
    </div>
  );
}
