/**
 * Test in Bedrock's door as the Bedrock surfaces' chunk hands it to the toolbar (ADR 0160 D5;
 * B1434): nothing in a Java project (the plan's store `off`), else the door, a lazy chunk of its
 * own (`TestInBedrock.tsx`), so the surfaces' chunk and the window's first paint name none of
 * its files.
 *
 * @packageDocumentation
 */

import { projectEdition } from '@msm/core/edition';
import { type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import type { BedrockPlanState } from '../../bedrock-project/plan-store';
import type { BedrockRuns } from '../../bedrock-project/start';
import type { TestInBedrockSession } from './TestInBedrock';

const Door = lazy(() =>
  import('./TestInBedrock').then((module) => ({ default: module.TestInBedrock })),
);

/**
 * The toolbar's door in a Bedrock or Both project, loaded on first render; else nothing. The
 * toolbar shows it in Play's place: in a Bedrock project alone, in a Both project after `Play`
 * (the toolbar's Play controls, handed in by the window so this chunk imports none of them),
 * so a mod made for Java too keeps Java's Play (FX11). `runs` is filled while the door is
 * mounted, so File > Play and the game commands reach it.
 */
export function bedrockDoor(
  state: BedrockPlanState,
  session: TestInBedrockSession,
  onExport: (() => void) | undefined,
  Play?: ComponentType,
  runs?: BedrockRuns,
): ReactNode {
  if (state.kind === 'off' || onExport === undefined) return null;
  const door = (
    <Suspense fallback={null}>
      <Door session={session} onExport={onExport} {...(runs === undefined ? {} : { runs })} />
    </Suspense>
  );
  if (Play === undefined || projectEdition(session.snapshot.project?.settings ?? {}) !== 'both') {
    return door;
  }
  return (
    <>
      <Play />
      {door}
    </>
  );
}
