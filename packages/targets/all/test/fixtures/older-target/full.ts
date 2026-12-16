/**
 * A made-up older target's full module (ADR 0158 A2): the identity spread over the remaining facts
 * (borrowed from a current target, hooks left out) and the vendored files. A renderer build loads
 * a module like this only through `import()`.
 */

import type { Target } from '@msm/plugin-api';
import * as current from '@msm/target-mc-26.3';
import type { TargetModule } from '../../../src/registry';
import { identity } from './identity';

const { loadJavaProject: _load, migrateFrom: _migrate, previous: _previous, ...facts } =
  current.target;

/** Marks the full module's facts, so a build can be searched for it. */
export const FULL_MODULE_MARKER = 'msm-made-up-older-target-full-module';

/** The made-up older target. */
export const target: Target = {
  ...facts,
  ...identity,
  mcmetaRef: FULL_MODULE_MARKER,
  convertLowered: (files) => ({ files: [...files], problems: [] }),
  migrateTo: () => ({ changes: [], problems: [] }),
};

/** Its vendored files: the current target's, as nothing reads them in the tests. */
export const vendored: TargetModule['vendored'] = current.vendored;

/** The module as `loadTarget` receives it. */
export const module: TargetModule = { target, vendored };
