/**
 * The Creator's first opening, paid once in a test file's `beforeAll`. Its preview pane is a lazy
 * chunk (B1057), and the first flow opened pays for the schema context's first parse, the first
 * pictures drawn and encoded, and the `lazy`'s first reveal (held about 300 ms by React's fallback
 * throttle). Left to a test, all of that fell inside its one-second `findBy` and overran it on a
 * loaded machine ("Unable to find creator-tab-elements", 2026-12-11). After {@link warmCreator}
 * every `lazy` of the Creator has resolved, so a test's dialog shows its preview on its first
 * commits and the test's waits measure the flow it opens, not the bundling.
 */
import type { Project } from '@msm/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatorDialog } from '../../src/renderer/src/components/creator/CreatorDialog';
import { aiSession } from './ai-fixtures';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from './lazy-chunks';

/** A flow to open and the test id it shows once its preview has drawn. */
export interface CreatorWarmFlow {
  readonly flow: string;
  readonly shows: string;
}

/** The Gear set flow, whose preview draws ten pictures. */
export const GEAR_SET_WARM: CreatorWarmFlow = {
  flow: 'gear-set',
  shows: 'creator-item-demo:ruby_sword',
};

/**
 * Loads the Creator's lazy chunks, then opens each of `flows` once in a fresh project until its
 * preview shows, and cleans up. For a `beforeAll` with {@link PRELOAD_TIMEOUT_MS}.
 */
export async function warmCreator(flows: readonly CreatorWarmFlow[] = [GEAR_SET_WARM]) {
  await preloadChunks(() => import('../../src/renderer/src/components/creator/CreatorPreview'));
  for (const { flow, shows } of flows) {
    const { session } = await aiSession();
    render(
      <CreatorDialog
        session={session}
        project={session.snapshot.project as Project}
        namespaces={['demo']}
        edit={null}
        start={null}
        folders={session.target.folders.resource}
        readProjectAsset={(namespace, path) => session.readAsset(namespace, path).catch(() => null)}
        vanilla={null}
        onClose={() => {}}
        onCreated={() => {}}
        newSetId={() => 'warm'}
        webgl={false}
        debounceMs={5}
      />,
    );
    await userEvent.setup().click(screen.getByTestId(`creator-flow-${flow}`));
    await screen.findByTestId(shows, {}, { timeout: PRELOAD_TIMEOUT_MS });
    cleanup();
  }
}
