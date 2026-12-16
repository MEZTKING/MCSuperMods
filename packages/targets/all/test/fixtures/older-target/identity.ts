/**
 * A made-up older target's identity module (ADR 0158 A2), as an older target package exports it
 * as `./identity`: plain data, what first paint holds. The version is invented (`1.90.1`, the
 * plan's made-up older version), so no real game's facts are claimed.
 */

import * as current from '@msm/target-mc-26.3';
import type { TargetIdentity } from '../../../src/registry';

/** The made-up older target's identity. */
export const identity: TargetIdentity = Object.freeze({
  id: 'mc-1.90.1',
  mcVersion: '1.90.1',
  channel: 'release',
  support: 'older',
  dataVersion: 1901,
  java: 21,
  packFormats: { resource: { major: 9, minor: 0 }, data: { major: 9, minor: 1 } },
  folders: {
    resource: current.target.folders.resource,
    data: current.target.folders.data,
    dataRenamed: { 'worldgen/thing': 'worldgen/configured_thing' },
  },
});
