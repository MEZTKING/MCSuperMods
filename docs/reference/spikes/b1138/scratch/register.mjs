// Throwaway (B1138): lets Node import the repository's extensionless TypeScript imports, and
// resolves bare packages (deepslate, fflate) from @msm/interop's folder.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const interop = pathToFileURL(new URL('../../../../../packages/interop/src/index.ts', import.meta.url).pathname).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(`
const INTEROP = ${JSON.stringify(interop)};
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    if (!(specifier.startsWith('.') || specifier.startsWith('/'))) {
      return next(specifier, { ...context, parentURL: INTEROP });
    }
    for (const suffix of ['.ts', '/index.ts']) {
      try { return await next(specifier + suffix, context); } catch {}
    }
    throw error;
  }
}`),
);
