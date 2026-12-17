/**
 * The first-paint half of **Works on Bedrock** (B1435): the edition check and one lazy entry for
 * each of the Add dialog and the Creator. Everything else is in `./marks`, loaded only in a mod
 * made for Bedrock or both; a Java mod loads nothing.
 *
 * @packageDocumentation
 */

import { lazy } from 'react';

/** Whether a mod's settings make it for Bedrock or for both. */
export function forBedrock(settings: Readonly<Record<string, unknown>> | undefined): boolean {
  const edition = settings?.['msm.edition'];
  return edition === 'bedrock' || edition === 'both';
}

/** The Add dialog's marks. */
export const AddMarks = lazy(() => import('./add'));

/** The Creator's flows sorted. */
export const CreatorMarks = lazy(() => import('./creator'));
