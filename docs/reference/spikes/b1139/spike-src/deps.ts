/**
 * B1139 spike, throwaway: the two libraries the spike borrows from `@msm/interop`'s own
 * dependencies (no dependency is added anywhere): fflate for zlib and zip, deepslate's NBT module.
 */
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../../../../../packages/interop/package.json', import.meta.url),
);

// biome-ignore lint/suspicious/noExplicitAny: throwaway spike code, run with node's type stripping.
export const fflate: any = require('fflate');
// biome-ignore lint/suspicious/noExplicitAny: throwaway spike code.
export const deepslateNbt: any = require('deepslate/nbt');
