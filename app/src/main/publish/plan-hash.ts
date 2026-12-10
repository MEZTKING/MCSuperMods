/**
 * The dry run (ADR 0152 D8, D11; B1263): the plan the window sent turned into the requests by the
 * same pure function the send uses (`@msm/interop`'s `publishRequests`), its hash (`planHash`)
 * and the lines the window shows (`describeRequests`, the token only as its last four
 * characters). Nothing is sent.
 *
 * @packageDocumentation
 */

import {
  describeRequests,
  type PlannedRequest,
  type PublishPlan,
  planHash,
  publishRequests,
} from '@msm/interop';
import type { PublishRequestSummary } from '../../shared/publish';
import { checkRequestLimits, requestDigests } from './guards';

/** A dry run before it is kept. */
export interface DryRun {
  hash: string;
  requests: PlannedRequest[];
  lines: string[];
  summaries: PublishRequestSummary[];
  digests: string[];
  totalBytes: number;
  /** The plan's file and picture bytes. */
  bytes: number;
}

/** What {@link dryRunOf} needs besides the plan. */
export interface DryRunOptions {
  /** The API base the send will use (Modrinth's, or an e2e stub's). */
  base: string;
  /** The token's last four characters, or `null` without one. */
  tokenTail: string | null;
}

/** The plan's file and picture bytes. */
export function planBytes(plan: PublishPlan): number {
  let total = plan.project.kind === 'new' ? (plan.project.icon?.bytes.byteLength ?? 0) : 0;
  for (const version of plan.versions) {
    for (const file of version.files) total += file.bytes.byteLength;
  }
  for (const item of plan.gallery) total += item.bytes.byteLength;
  return total;
}

/**
 * The dry run of `plan`.
 *
 * @throws ModrinthError `bad-request` or `too-large` for a plan Modrinth or D13 would refuse.
 */
export async function dryRunOf(plan: PublishPlan, options: DryRunOptions): Promise<DryRun> {
  const requests = await publishRequests(plan);
  checkRequestLimits(requests);
  const hash = await planHash(plan);
  return {
    hash,
    requests,
    lines: describeRequests(requests, { base: options.base, tokenTail: options.tokenTail }),
    summaries: requests.map((request) => ({
      kind: request.kind,
      route: request.route,
      bodyLength: request.bodyLength,
    })),
    digests: requestDigests(requests),
    totalBytes: requests.reduce((sum, request) => sum + request.bodyLength, 0),
    bytes: planBytes(plan),
  };
}
