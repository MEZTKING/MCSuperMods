/**
 * Opening **Publish to Modrinth…** (ADR 0152 D1): the dialog over the window's session as a lazy
 * chunk. Tiny on purpose: it is in the window's first paint, and the dialog and the planner of
 * `publish/` are not.
 *
 * @packageDocumentation
 */

import { lazy } from 'react';

/** The dialog over the session (`PublishHost`), loaded on first use. */
export const PublishToModrinthDialog = lazy(() => import('./PublishDialog'));
