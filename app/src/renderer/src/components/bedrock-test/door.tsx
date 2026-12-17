/**
 * Test in Bedrock's door as the Bedrock surfaces' chunk hands it to the toolbar (ADR 0160 D5;
 * B1434): nothing in a Java project (the plan's store `off`), else the door, a lazy chunk of its
 * own (`TestInBedrock.tsx`), so the surfaces' chunk and the window's first paint name none of
 * its files.
 *
 * @packageDocumentation
 */

import { lazy, type ReactNode, Suspense } from 'react';
import type { BedrockPlanState } from '../../bedrock-project/plan-store';
import type { TestInBedrockSession } from './TestInBedrock';

const Door = lazy(() =>
  import('./TestInBedrock').then((module) => ({ default: module.TestInBedrock })),
);

/** The toolbar's door in a Bedrock or Both project, loaded on first render; else nothing. */
export function bedrockDoor(
  state: BedrockPlanState,
  session: TestInBedrockSession,
  onExport: (() => void) | undefined,
): ReactNode {
  if (state.kind === 'off' || onExport === undefined) return null;
  return (
    <Suspense fallback={null}>
      <Door session={session} onExport={onExport} />
    </Suspense>
  );
}
