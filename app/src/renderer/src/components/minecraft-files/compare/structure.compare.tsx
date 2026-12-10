/**
 * Compare a building (ADR 0150 D7, B1229): Minecraft's structure template, read from the user's
 * own jar, and the user's change of it, as two 3D views that turn together (drag either, or the
 * arrow keys and plus and minus on either), with a line in words saying how big each is and how
 * many blocks differ. The line follows each edit (the subject is read again with the element's
 * data); the 3D views are the preview's own (`preview/PreviewCanvas.tsx`, a lazy chunk), and
 * without a graphics card only the line is shown.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import { readNbt, structureTemplateFromNbt } from '@msm/plugin-structures';
import { targetById } from '@msm/targets';
import { lazy, type RefObject, Suspense, useEffect, useMemo, useRef } from 'react';
import { resourceFoldersOf } from '../../../liveviews/frame/item-picture';
import type { VanillaAssetReader } from '../../../preview/model-chain';
import { hasWebGL } from '../../../preview/webgl';
import { useUiStore } from '../../../store/ui-store';
import type { CompareEntry, CompareSubject } from './index';

const PreviewCanvas = lazy(() => import('../../../preview/PreviewCanvas'));

/** The kind of a building template. */
const TEMPLATE_KIND = 'minecraft:structure_template';

/** What the views draw of a template: its size, palette and blocks. */
export interface FlatTemplate {
  readonly size: [number, number, number];
  readonly palette: string[];
  readonly blocks: [number, number, number, number][];
}

/** Whether `value` has a template's size, palette and blocks. */
function isFlat(value: unknown): value is FlatTemplate {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<FlatTemplate>;
  return (
    Array.isArray(data.size) &&
    data.size.length === 3 &&
    Array.isArray(data.palette) &&
    Array.isArray(data.blocks)
  );
}

/** Minecraft's `.nbt` as a template, or `null` when it cannot be read. */
export function minecraftTemplate(bytes: Uint8Array | null): FlatTemplate | null {
  if (bytes === null) return null;
  try {
    const { data } = structureTemplateFromNbt(readNbt(bytes).root);
    return isFlat(data) ? data : null;
  } catch {
    return null;
  }
}

/** The user's element data (JSON text) as a template, or `null`. */
export function yourTemplate(bytes: Uint8Array | null): FlatTemplate | null {
  if (bytes === null) return null;
  try {
    const data: unknown = JSON.parse(utf8.decode(bytes));
    return isFlat(data) ? data : null;
  } catch {
    return null;
  }
}

/** The blocks of a template by position (`x,y,z`), as their block-state text. */
function blocksAt(template: FlatTemplate): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of template.blocks) {
    const [x, y, z, state] = block;
    out.set(`${x},${y},${z}`, template.palette[state] ?? '');
  }
  return out;
}

/** How Minecraft's building and the user's compare. */
export interface TemplateComparison {
  readonly minecraft: { readonly size: readonly number[]; readonly blocks: number } | null;
  readonly yours: { readonly size: readonly number[]; readonly blocks: number } | null;
  /** Positions whose block differs (one side has none, or another block); `null` without both. */
  readonly differ: number | null;
}

/** Compares two templates block by block. */
export function compareTemplates(
  minecraft: FlatTemplate | null,
  yours: FlatTemplate | null,
): TemplateComparison {
  const summary = (template: FlatTemplate | null) =>
    template === null ? null : { size: template.size, blocks: template.blocks.length };
  let differ: number | null = null;
  if (minecraft !== null && yours !== null) {
    const theirs = blocksAt(minecraft);
    const ours = blocksAt(yours);
    differ = 0;
    for (const [at, state] of theirs) if (ours.get(at) !== state) differ += 1;
    for (const at of ours.keys()) if (!theirs.has(at)) differ += 1;
  }
  return { minecraft: summary(minecraft), yours: summary(yours), differ };
}

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;

/** One side's size in words: "9 by 6 by 9 blocks, 210 blocks placed". */
function sizeWords(side: { readonly size: readonly number[]; readonly blocks: number }) {
  return `${side.size.join(' by ')} blocks, ${plural(side.blocks, 'block', 'blocks')} placed`;
}

/** The comparison in words, one sentence a line. */
export function comparisonWords(comparison: TemplateComparison): string[] {
  const lines: string[] = [];
  lines.push(
    comparison.minecraft === null
      ? "Minecraft's building could not be read."
      : `Minecraft's: ${sizeWords(comparison.minecraft)}.`,
  );
  lines.push(
    comparison.yours === null
      ? 'Your building could not be read.'
      : `Yours: ${sizeWords(comparison.yours)}.`,
  );
  if (comparison.differ !== null) {
    lines.push(
      comparison.differ === 0
        ? "Yours is the same as Minecraft's."
        : `${plural(comparison.differ, 'block differs', 'blocks differ')} from Minecraft's.`,
    );
  }
  return lines;
}

/** The pointer and key events a view turns on, handed from one view to its twin. */
const TURN_EVENTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'keydown',
  'wheel',
];

/** A copy of `event` to dispatch on the twin view. */
function copyOf(event: Event): Event | null {
  const init = { bubbles: true, cancelable: true };
  if (event.type === 'keydown' && event instanceof KeyboardEvent) {
    return new KeyboardEvent('keydown', { ...init, key: event.key });
  }
  if (event.type === 'wheel' && event instanceof WheelEvent) {
    return new WheelEvent('wheel', { ...init, deltaY: event.deltaY });
  }
  if (typeof PointerEvent === 'function' && event instanceof PointerEvent) {
    return new PointerEvent(event.type, {
      ...init,
      clientX: event.clientX,
      clientY: event.clientY,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      button: event.button,
      buttons: event.buttons,
    });
  }
  return null;
}

/**
 * Makes the two views under `ref` turn together: a drag, an arrow key, plus or minus or the wheel
 * on one view's turning surface (`[data-twin] [role="img"]`) is handed to the other's as the same
 * event, so both cameras move by the same amount. A copy handed on is not handed back.
 */
export function useTwinTurn(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current;
    if (root === null) return;
    const handedOn = new WeakSet<Event>();
    const surfaces = (): HTMLElement[] =>
      [...root.querySelectorAll<HTMLElement>('[data-twin]')].map(
        (half) => half.querySelector<HTMLElement>('[role="img"]') ?? half,
      );
    const listener = (event: Event): void => {
      if (handedOn.has(event)) return;
      const [first, second] = surfaces();
      if (first === undefined || second === undefined) return;
      const target = event.target instanceof Node ? event.target : null;
      const twin = target !== null && first.contains(target) ? second : first;
      if (target === null || !(first.contains(target) || second.contains(target))) return;
      const copy = copyOf(event);
      if (copy === null) return;
      handedOn.add(copy);
      twin.dispatchEvent(copy);
    };
    for (const type of TURN_EVENTS) root.addEventListener(type, listener, true);
    return () => {
      for (const type of TURN_EVENTS) root.removeEventListener(type, listener, true);
    };
  }, [ref]);
}

/** A picture of the open project (`assets/<namespace>/<path>`) through the bridge, or `null`. */
async function readAsset(namespace: string, path: string): Promise<Uint8Array | null> {
  const msm = (window as Partial<Window>).msm;
  if (msm === undefined) return null;
  return await msm.fs.readFile(`assets/${namespace}/${path}`).catch(() => null);
}

/** The two 3D views; needs WebGL and the project's resource folders. */
function TwinViews(props: { minecraft: FlatTemplate; yours: FlatTemplate }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useTwinTurn(ref);
  const project = useUiStore((state) => state.snapshot?.project ?? null);
  const cacheReady = useUiStore((state) => state.minecraft.status?.cache != null);
  const targetId = project?.targets[0];
  const mcVersion =
    targetId === undefined ? null : (targetById(targetId)?.target.mcVersion ?? null);
  const vanilla = useMemo<VanillaAssetReader | null>(() => {
    const msm = (window as Partial<Window>).msm;
    return cacheReady && mcVersion !== null && msm !== undefined
      ? { readAsset: (path) => msm.minecraft.readAsset(mcVersion, path) }
      : null;
  }, [cacheReady, mcVersion]);
  const folders = project === null ? null : resourceFoldersOf(project);
  if (project === null || folders === null) return null;
  const view = (label: string, id: string, data: FlatTemplate) => (
    <figure className="flex min-w-0 flex-1 flex-col gap-1" data-twin={id}>
      <figcaption className="font-medium text-sm">{label}</figcaption>
      <Suspense fallback={<p className="text-muted text-sm">Loading the 3D view…</p>}>
        <PreviewCanvas
          project={project}
          folders={folders}
          subject={{ previewKind: 'structure', id: `msm:compare_${id}`, data }}
          readProjectAsset={readAsset}
          vanilla={vanilla}
        />
      </Suspense>
    </figure>
  );
  return (
    <div ref={ref} className="flex flex-wrap gap-3" data-testid="compare-structure-views">
      {view("Minecraft's", 'minecraft', props.minecraft)}
      {view('Yours', 'yours', props.yours)}
    </div>
  );
}

/** Minecraft's building and the user's side by side. */
export function StructureCompare({ subject }: { subject: CompareSubject }) {
  const minecraft = useMemo(() => minecraftTemplate(subject.minecraft), [subject.minecraft]);
  const yours = useMemo(() => yourTemplate(subject.yours), [subject.yours]);
  const lines = comparisonWords(compareTemplates(minecraft, yours));
  const webgl = useMemo(() => hasWebGL(), []);
  return (
    <div className="flex flex-col gap-2" data-testid="compare-structure">
      <ul className="flex flex-col gap-0.5 text-sm" data-testid="compare-structure-words">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {minecraft !== null && yours !== null && webgl && (
        <>
          <p className="text-muted text-xs">
            Drag either view, or use the arrow keys on it: both turn together.
          </p>
          <TwinViews minecraft={minecraft} yours={yours} />
        </>
      )}
      {minecraft !== null && yours !== null && !webgl && (
        <p className="text-muted text-xs" data-testid="compare-structure-no-webgl">
          The 3D views need a graphics card that draws in 3D; the lines above still follow your
          edits.
        </p>
      )}
    </div>
  );
}

export const compare: CompareEntry = {
  id: 'structure',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) =>
    subject.kindId === TEMPLATE_KIND ||
    (subject.kindId === undefined && /^data\/[^/]+\/structure\/.+\.nbt$/.test(subject.packPath)),
  component: StructureCompare,
};
