/**
 * A structure on Bedrock (ADR 0155 D12; B1313): the existing building view, with the blocks that
 * change on the way named and counted (each line the structures part wrote).
 *
 * @packageDocumentation
 */

import { ON_BEDROCK_WORDS } from '../on-bedrock-model';
import { PartHeading, type PartProps, Sentences } from './shared';

/** A structure: the building and the blocks that change. */
export default function StructurePart(props: PartProps) {
  const changes = props.answer.leftOut
    .filter((line) => line.part?.startsWith('its blocks of ') === true)
    .map((line) => line.words);
  return (
    <div className="flex flex-col gap-3" data-testid="on-bedrock-structure">
      {props.java}
      {props.answer.element?.status !== 'left-out' && (
        <>
          <PartHeading>{ON_BEDROCK_WORDS.blocksChange}</PartHeading>
          <Sentences
            lines={changes}
            testId="on-bedrock-block-changes"
            empty={ON_BEDROCK_WORDS.noBlocksChange}
          />
        </>
      )}
    </div>
  );
}
