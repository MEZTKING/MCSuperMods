/**
 * The library's examples and starters (the `examples/` mirror) read once, for the two Bedrock
 * library tests (B1305, B1306). Reading about 200 projects and 2,000 element files took about half
 * of each case's time and ran it near its 5 s limit on a busy machine (ADR 0158 F18); the tests
 * read them in a `beforeAll` hook instead, files in parallel, so a case times only the lowering.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BedrockAddonFacts, Element } from '@msm/plugin-api';
import { defaultTargetId } from '@msm/targets';
import { addonFacts } from './bedrock-support';

const EXAMPLES = fileURLToPath(new URL('../../../../examples/', import.meta.url));

/** One project of the mirror: its first target, that target's add-on facts and its elements. */
export interface LibraryProject {
  folder: string;
  targetId: string;
  facts: BedrockAddonFacts;
  /** Every element, sorted by id. */
  elements: Element[];
}

/** Every folder under `root` that holds an `msm.project.json`. */
async function projectFolders(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const out: string[] = [];
  if (entries.some((entry) => entry.isFile() && entry.name === 'msm.project.json')) out.push(root);
  const below = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name !== 'content' && entry.name !== 'assets')
      .map((entry) => projectFolders(join(root, entry.name))),
  );
  for (const folders of below) out.push(...folders);
  return out;
}

/** Every element file under a project's `content/`, sorted by id. */
async function elementsOf(folder: string): Promise<Element[]> {
  const files = await readdir(join(folder, 'content'), { recursive: true, withFileTypes: true });
  const out = await Promise.all(
    files
      .filter((file) => file.isFile() && file.name.endsWith('.json'))
      .map(
        async (file) =>
          JSON.parse(await readFile(join(file.parentPath, file.name), 'utf8')) as Element,
      ),
  );
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

async function readProject(folder: string): Promise<LibraryProject> {
  const project = JSON.parse(await readFile(join(folder, 'msm.project.json'), 'utf8')) as {
    targets: string[];
  };
  const targetId = project.targets[0] ?? defaultTargetId;
  const [facts, elements] = await Promise.all([addonFacts(targetId), elementsOf(folder)]);
  return { folder, targetId, facts, elements };
}

/** Every project of the mirror, in the order the folders are found (depth first, by name). */
export async function libraryProjects(): Promise<LibraryProject[]> {
  return Promise.all((await projectFolders(EXAMPLES)).map(readProject));
}
