/**
 * A loot table on Bedrock (ADR 0155 D12; B1313): its pools in words. Roll it stays on the Java
 * table, and says so when every part carried.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { fileJson, ON_BEDROCK_WORDS, poolWords } from '../on-bedrock-model';
import { PartHeading, type PartProps, Sentences } from './shared';

/** A loot table: what it drops on Bedrock. */
export default function LootPart(props: PartProps) {
  const pools = useMemo(
    () => poolWords(props.answer.files.map(fileJson).find((json) => json !== undefined)),
    [props.answer],
  );
  if (props.answer.element?.status === 'left-out') return null;
  return (
    <div className="flex flex-col gap-2" data-testid="on-bedrock-loot">
      <PartHeading>{ON_BEDROCK_WORDS.pools}</PartHeading>
      <Sentences lines={pools} testId="on-bedrock-pools" empty={ON_BEDROCK_WORDS.noPools} />
      {props.answer.element?.status === 'goes' && (
        <p className="text-sm text-muted" data-testid="on-bedrock-roll-it">
          {ON_BEDROCK_WORDS.rollItSame}
        </p>
      )}
    </div>
  );
}
