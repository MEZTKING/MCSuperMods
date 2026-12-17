import { bedrockWorldOpenState, type WorldLockFileSystem } from '@msm/interop';
import { describe, expect, it } from 'vitest';
import { isBedrockWorldOpen } from '../../src/main/convert-world/node';

/** ADR 0160 F6, ADR 0163 D7: Convert a world and the development packs' writer read one rule. */

const WORLD = '/worlds/Bedrock level';

type Lock = 'held' | 'free' | 'missing' | 'odd';

const fake = (platform: string, lock: Lock): WorldLockFileSystem => ({
  platform,
  async inode(path) {
    return lock === 'missing' || !path.endsWith('LOCK') ? null : 42n;
  },
  async readFile(path) {
    if (path === '/proc/locks')
      return new TextEncoder().encode('1: POSIX ADVISORY WRITE 9 08:01:42 0 EOF\n');
    if (lock === 'held') throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    if (lock === 'odd') throw new Error('odd');
    return lock === 'missing' ? null : new Uint8Array(0);
  },
});

describe('the Bedrock world lock', () => {
  it('gives Convert a world the same answer as the development packs for the same folder', async () => {
    for (const platform of ['win32', 'linux', 'darwin']) {
      for (const lock of ['held', 'free', 'missing', 'odd'] as const) {
        const machine = fake(platform, lock);
        const writer = await bedrockWorldOpenState(
          { platform, readFile: (path) => machine.readFile(path) },
          WORLD,
        );
        expect(await isBedrockWorldOpen(machine, WORLD), `${platform} ${lock}`).toBe(writer);
      }
    }
  });

  it('refuses a world whose db/LOCK Windows holds', async () => {
    const asked: string[] = [];
    const machine = fake('win32', 'held');
    const state = await isBedrockWorldOpen(
      {
        ...machine,
        readFile: (path) => {
          asked.push(path);
          return machine.readFile(path);
        },
      },
      WORLD,
    );
    expect(state).toBe('open');
    expect(asked).toEqual([`${WORLD}/db/LOCK`]);
  });
});
