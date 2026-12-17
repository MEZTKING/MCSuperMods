/**
 * The door of working together's panel (ADR 0162 D1, D12; brief B1484): the panel with its
 * controller made here and kept in the caller's `made`, so the palette's **Stop sharing**
 * (`App.tsx`) reaches the same controller the panel's button does. Lazy, like the panel.
 *
 * @packageDocumentation
 */

import type { TogetherPlatform } from '../../../../shared/together';
import { TogetherController } from './controller';
import { TogetherPanel, type TogetherPanelProps } from './TogetherPanel';

/** Props of {@link TogetherDoor}: the panel's, and where its controller is kept. */
export interface TogetherDoorProps extends TogetherPanelProps {
  readonly made: { current: TogetherController | undefined };
}

/** The panel over the window's one controller. */
export default function TogetherDoor({ made, ...props }: TogetherDoorProps) {
  made.current ??=
    props.controller ??
    new TogetherController({
      session: props.session,
      platform: props.bridge.together as TogetherPlatform,
      appVersion: async () => (await props.bridge.app.info()).version,
    });
  return <TogetherPanel {...props} controller={made.current} />;
}
