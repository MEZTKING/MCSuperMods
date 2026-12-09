/**
 * Node adapters for the Bedrock reader (`@msm/interop/node`; main process and its worker only):
 * a folder's files with a "read a range" call over a file handle, so a table as large as the
 * world is never read whole, and the file calls `.mcworld` reading and writing stream through.
 * Everything a world is read with is opened for reading only.
 */

import { type FileHandle, mkdir, open, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { BedrockWorldFiles } from './level';
import type { BedrockFiles } from './leveldb';
import type { BedrockEnv } from './locations';
import type { McworldFileWriter, McworldFolder, McworldSink, McworldSource } from './mcworld';

interface OpenFile {
  handle: FileHandle;
  size: number;
}

/** Reads up to `length` bytes at `from`: fewer at the end of the file, none past it. */
async function readAt(file: OpenFile, from: number, length: number): Promise<Uint8Array> {
  const wanted = Math.max(0, Math.min(length, file.size - from));
  const buffer = new Uint8Array(wanted);
  let done = 0;
  while (done < wanted) {
    const { bytesRead } = await file.handle.read(buffer, done, wanted - done, from + done);
    if (bytesRead === 0) break;
    done += bytesRead;
  }
  return done === wanted ? buffer : buffer.subarray(0, done);
}

async function openForReading(path: string): Promise<OpenFile> {
  const handle = await open(path, 'r');
  try {
    return { handle, size: (await handle.stat()).size };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

/**
 * The files of one folder for the Bedrock reader. Handles are opened for reading on first use
 * and kept until `close`; a name is a plain file name, never a path.
 */
export function nodeBedrockFiles(folder: string): BedrockFiles & { close(): Promise<void> } {
  const opened = new Map<string, Promise<OpenFile>>();
  const file = (name: string): Promise<OpenFile> => {
    if (name === '' || name === '.' || name === '..' || /[/\\]/.test(name)) {
      return Promise.reject(new Error(`"${name}" is not a file name.`));
    }
    let entry = opened.get(name);
    if (entry === undefined) {
      entry = openForReading(join(folder, name));
      opened.set(name, entry);
      entry.catch(() => opened.delete(name));
    }
    return entry;
  };
  return {
    list: async () => {
      const entries = await readdir(folder, { withFileTypes: true });
      return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
    },
    read: async (name) => {
      const entry = await file(name);
      return readAt(entry, 0, entry.size);
    },
    readRange: async (name, from, length) => readAt(await file(name), from, length),
    close: async () => {
      const entries = [...opened.values()];
      opened.clear();
      for (const entry of entries) {
        try {
          await (await entry).handle.close();
        } catch {
          // Already closed, or never opened.
        }
      }
    },
  };
}

/** The two folders of a Bedrock world on disk: the world folder and its `db/`. */
export function nodeBedrockWorldFiles(worldDir: string): BedrockWorldFiles {
  return { world: nodeBedrockFiles(worldDir), db: nodeBedrockFiles(join(worldDir, 'db')) };
}

/** A `.mcworld` file on disk to read; `close` it when done. */
export async function nodeMcworldSource(
  path: string,
): Promise<McworldSource & { close(): Promise<void> }> {
  const file = await openForReading(path);
  return {
    size: file.size,
    readRange: (from, length) => readAt(file, from, length),
    close: () => file.handle.close(),
  };
}

function writerOver(handle: FileHandle): McworldFileWriter {
  return {
    write: async (chunk) => {
      let done = 0;
      while (done < chunk.length) {
        const { bytesWritten } = await handle.write(chunk, done, chunk.length - done);
        done += bytesWritten;
      }
    },
    close: () => handle.close(),
  };
}

/**
 * Unpacks into `folder`, which MSM made new and empty. A path that would resolve outside it is
 * refused here too, and a file that already exists is never replaced.
 */
export function nodeMcworldSink(folder: string): McworldSink {
  const root = resolve(folder);
  return {
    create: async (path) => {
      const target = resolve(root, path);
      if (!target.startsWith(root + sep)) throw new Error(`"${path}" leaves the folder.`);
      await mkdir(dirname(target), { recursive: true });
      return writerOver(await open(target, 'wx'));
    },
  };
}

/** A world folder on disk to pack: every file under it, symbolic links left out. */
export function nodeMcworldFolder(folder: string): McworldFolder {
  const root = resolve(folder);
  const walk = async (dir: string, found: { path: string; size: number }[]): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, found);
      else if (entry.isFile()) {
        found.push({
          path: relative(root, full).split(sep).join('/'),
          size: (await stat(full)).size,
        });
      }
    }
  };
  return {
    list: async () => {
      const found: { path: string; size: number }[] = [];
      await walk(root, found);
      return found;
    },
    readRange: async (path, from, length) => {
      const target = resolve(root, path);
      if (!target.startsWith(root + sep)) throw new Error(`"${path}" leaves the folder.`);
      const file = await openForReading(target);
      try {
        return await readAt(file, from, length);
      } finally {
        await file.handle.close();
      }
    },
  };
}

/** A new `.mcworld` file on disk to write; an existing file is never replaced. */
export async function nodeMcworldWriter(path: string): Promise<McworldFileWriter> {
  return writerOver(await open(path, 'wx'));
}

/** This process's platform, `%APPDATA%` and `%LOCALAPPDATA%`. */
export function nodeBedrockEnv(): BedrockEnv {
  return {
    platform: process.platform,
    appData: process.env.APPDATA,
    localAppData: process.env.LOCALAPPDATA,
  };
}
