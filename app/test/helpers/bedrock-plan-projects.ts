/**
 * Projects for the project plan's tests (B1432): MSM's own Bedrock sample read as the app opens
 * it, through `tools/check-bedrock-addon` (loaded by its path, as `gather.test.ts` loads it), and
 * a made-up project of about 300 elements made of the sample's elements copied into namespaces
 * of their own, with the sample's pictures and sounds copied beside them. Nothing of Mojang's.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Element, Project, ResourceLocation } from '@msm/core';
import type { BedrockAddonElement } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, ElementKind, TargetFacts } from '@msm/plugin-api';
import type { BedrockExportRequest } from '../../src/shared/bedrock-export';

/** The sample's namespace. */
export const SAMPLE_NAMESPACE = 'msm_sample_bedrock';

/** `tools/check-bedrock-addon`'s gatherer and sample reader, as far as these tests use them. */
export interface CheckTool {
  gather(
    project: unknown,
    addon: unknown,
  ): Promise<{ input: { elements: readonly BedrockAddonElement[] } }>;
  kindRegistry(): { get(kind: string): ElementKind | undefined };
  targetAddon(targetId: string): Promise<{ facts: BedrockAddonFacts; targetFacts: TargetFacts }>;
  readProject(folder: string): Promise<{
    name: string;
    description: string;
    elements: readonly Element[];
    assets: readonly { path: string; bytes: Uint8Array }[];
  }>;
  SAMPLE_FOLDER: string;
}

/**
 * The check tool, loaded by its path: the app's typecheck does not reach `tools/`, which Node
 * runs as it is (its imports end in `.ts`).
 */
export async function checkTool(): Promise<CheckTool> {
  const folder = new URL('../../../tools/check-bedrock-addon/', import.meta.url);
  const [gatherModule, sampleModule] = await Promise.all([
    import(/* @vite-ignore */ new URL('gather.ts', folder).href),
    import(/* @vite-ignore */ new URL('sample.ts', folder).href),
  ]);
  return { ...gatherModule, ...sampleModule } as CheckTool;
}

/** The project files an add-on may carry. */
const CARRIED = /\.(png|ogg)$/;

/** The sample's request as the window sends it, and the folder main reads its files from. */
export async function sampleRequest(
  tool: CheckTool,
  targetId: string,
): Promise<{ request: BedrockExportRequest; folder: string }> {
  const content = await tool.readProject(tool.SAMPLE_FOLDER);
  const gathered = await tool.gather(content, await tool.targetAddon(targetId));
  const paths = content.assets.map((asset) => asset.path);
  const packPicture = paths.find((path) => /^assets\/[^/]+\/pack\.png$/.test(path));
  return {
    folder: tool.SAMPLE_FOLDER,
    request: {
      targetId,
      projectName: content.name,
      description: content.description,
      elements: [...gathered.input.elements],
      assets: paths.filter((path) => CARRIED.test(path)).sort(),
      ...(packPicture === undefined ? {} : { packPicture }),
      output: 'mcaddon',
    },
  };
}

/** An element of the sample moved to another namespace (its references with it). */
function moved(element: Element, namespace: string): Element {
  const text = JSON.stringify(element).replaceAll(`${SAMPLE_NAMESPACE}:`, `${namespace}:`);
  return JSON.parse(text) as Element;
}

/**
 * A project as the window holds it: the sample's elements copied into `copies` namespaces
 * (`msm_sample_bedrock_0`…), each with the sample's pictures and sounds written under `root`.
 */
export async function madeUpProject(
  tool: CheckTool,
  copies: number,
  root: string,
  targetId: string,
): Promise<Project> {
  const content = await tool.readProject(tool.SAMPLE_FOLDER);
  const prefix = `assets/${SAMPLE_NAMESPACE}/`;
  const namespaces: Project['namespaces'] = [];
  for (let i = 0; i < copies; i++) {
    const name = `${SAMPLE_NAMESPACE}_${i}`;
    const assets: Project['namespaces'][number]['assets'] = [];
    for (const asset of content.assets) {
      if (!asset.path.startsWith(prefix)) continue;
      const path = asset.path.slice(prefix.length);
      const file = join(root, 'assets', name, ...path.split('/'));
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, asset.bytes);
      assets.push({ path, mediaType: 'application/octet-stream' });
    }
    namespaces.push({
      name,
      elements: content.elements.map((element) => moved(element, name)),
      assets,
    });
  }
  return {
    formatVersion: 1,
    name: content.name,
    namespaces,
    targets: [targetId],
    plugins: [],
    settings: { 'msm.edition': 'bedrock' },
  };
}

/** The project with its first block renamed (an edit that changes the plan). */
export function renamedOne(project: Project, suffix: string): Project {
  const [first, ...rest] = project.namespaces;
  if (first === undefined) return project;
  const index = first.elements.findIndex((element) => element.kind === 'msm:block');
  const element = first.elements[index];
  if (element === undefined) return project;
  const id = `${element.id.replace(/_e\d+$/, '')}_${suffix}` as ResourceLocation;
  const elements = [...first.elements];
  elements[index] = { ...element, id };
  return { ...project, namespaces: [{ ...first, elements }, ...rest] };
}
