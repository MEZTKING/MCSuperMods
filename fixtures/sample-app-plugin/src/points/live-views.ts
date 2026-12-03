/**
 * Live views (app point `liveViews`): how each kind of the plugin's own is seen while it is
 * edited (ADR 0137 D12, "everything visible live"). A welcome is read in the chat, so its live
 * view is the view `sample.welcome.chat` (`views.ts`). Other modes: `fromFiles` (the app draws
 * the lowered files), `canvas` (the plugin draws) and `none` with a reason.
 */
import type { LiveViewContribution } from '@msm/plugin-api';
import { WELCOME_KIND } from '../welcome';

export const liveViews: LiveViewContribution[] = [
  { kind: WELCOME_KIND, mode: 'view', view: 'sample.welcome.chat' },
];
