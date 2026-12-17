/**
 * Test in Bedrock's service loaded on first use (ADR 0160 D5; B1434, as `bedrock-export-lazy.ts`):
 * `bedrock-dev.ts`, with the assembler it shares with Export for Bedrock, is a lazy main chunk,
 * so main's own file grows only by these lines and the channels' checks. The service is made
 * once, on its first call.
 *
 * End-to-end runs set `MSM_E2E_BEDROCK_DEV_DIR` to a scratch folder: it stands for `%APPDATA%`
 * on a Windows computer (the spec makes `Minecraft Bedrock/Users/Shared/games/com.mojang` and its
 * worlds there), and every link main would open is written as a line of `opened-links.txt` in it
 * instead, so no game is started.
 *
 * @packageDocumentation
 */

import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BedrockDevDeps, BedrockDevService } from './bedrock-dev';

/** The Test in Bedrock service, made on its first call. */
export function createLazyBedrockDevService(deps: BedrockDevDeps): BedrockDevService {
  let made: Promise<BedrockDevService> | null = null;
  const service = (): Promise<BedrockDevService> => {
    made ??= import('./bedrock-dev').then(({ createBedrockDevService }) =>
      createBedrockDevService(deps),
    );
    return made;
  };
  return {
    status: async () => (await service()).status(),
    test: async (request) => (await service()).test(request),
    reload: async (request) => (await service()).reload(request),
    worlds: async () => (await service()).worlds(),
    putInWorld: async (request) => (await service()).putInWorld(request),
    chooseFolder: async () => (await service()).chooseFolder(),
    useFoundFolder: async () => (await service()).useFoundFolder(),
  };
}

/** The file an end-to-end run's opened links are written to, inside its folder. */
export const E2E_OPENED_LINKS_FILE = 'opened-links.txt';

/**
 * The machine and the link opener of an end-to-end run, or `null` outside one: a Windows
 * computer whose `%APPDATA%` is `MSM_E2E_BEDROCK_DEV_DIR`.
 */
export function bedrockDevE2eDeps(
  env: Readonly<Record<string, string | undefined>>,
): Pick<BedrockDevDeps, 'env' | 'openExternal'> | null {
  const dir = env.MSM_E2E_BEDROCK_DEV_DIR;
  if (dir === undefined || dir === '') return null;
  return {
    env: { platform: 'win32', appData: dir },
    openExternal: (url) => appendFile(join(dir, E2E_OPENED_LINKS_FILE), `${url}\n`, 'utf8'),
  };
}
