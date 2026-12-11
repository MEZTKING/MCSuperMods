/**
 * Opening **Export for Bedrock…** (ADR 0155 D1, D15): the dialog over the window's session as a
 * lazy chunk. Tiny on purpose: it is in the window's first paint, and the dialog, its gatherer,
 * the record's writing and the exporter's identifier rules are not.
 *
 * @packageDocumentation
 */

import { lazy } from 'react';

/** The dialog over the session (`ExportBedrockHost`), loaded on first use. */
export const ExportBedrockDialog = lazy(() => import('./ExportBedrockDialog'));
