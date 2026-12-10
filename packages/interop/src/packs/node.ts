/**
 * The Node adapter of the pack folder reader (ADR 0151 D2), exported from `@msm/interop/node`.
 *
 * @packageDocumentation
 */

import { open, readdir, realpath, stat } from 'node:fs/promises';
import { normalize } from 'node:path';
import type { PackFolderItem, PackFolderReader } from './folder';

/** A {@link PackFolderReader} over `node:fs/promises`; it only reads. */
export function createNodePackFolderReader(): PackFolderReader {
  return {
    async list(absDir) {
      const dir = normalize(absDir);
      const items: PackFolderItem[] = [];
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        try {
          const info = await stat(normalize(`${dir}/${entry.name}`)); // Follows a link.
          const kind = info.isFile() ? 'file' : info.isDirectory() ? 'directory' : 'other';
          items.push({ name: entry.name, kind, size: kind === 'file' ? info.size : 0 });
        } catch {
          items.push({ name: entry.name, kind: 'other', size: 0 }); // A broken link.
        }
      }
      return items;
    },
    realpath: (absPath) => realpath(normalize(absPath)),
    async readFile(absPath, maxBytes) {
      const handle = await open(normalize(absPath), 'r');
      try {
        const info = await handle.stat();
        if (!info.isFile() || info.size > maxBytes) {
          throw new Error('The file is not the size it was listed at.');
        }
        const buffer = new Uint8Array(info.size);
        let done = 0;
        while (done < info.size) {
          const { bytesRead } = await handle.read(buffer, done, info.size - done, done);
          if (bytesRead === 0) break;
          done += bytesRead;
        }
        return done === info.size ? buffer : buffer.subarray(0, done);
      } finally {
        await handle.close();
      }
    },
  };
}
