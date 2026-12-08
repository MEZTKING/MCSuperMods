/**
 * **Run its redstone** (plan brief B906, F8; ADR 0138 D1): the structure preview's run of a
 * building's redstone. `PreviewPanel` loads this file lazily for a structure template on a target
 * with redstone facts; it shows the usual preview (`still`) and, when the template holds a
 * redstone part, the button above it. Off by default, so editing a building never sets pistons
 * moving by itself.
 *
 * Once on, the template runs in a silent sim area of its own (`RedstoneRun`, over `@msm/sim`'s
 * signal engine): it plays 20 ticks a second, **Pause** and **Step one tick** hold and step it,
 * levers, buttons and plates are used by clicking them in the view (or from **Things you can
 * use**, for the keyboard), the signal strength is written over each piece of dust, and a line
 * runs from each source to what it reaches (**Show what powers what**). After an edit it is made
 * again within 150 ms and keeps the levers switched and the plates stood on where the same block
 * still stands. A building bigger than Try it's area is not run; a sentence says so.
 *
 * The view draws with deepslate's structure renderer over the same resources as the preview
 * (`createPreviewResources`), picks a block by drawing the structure in colours by position
 * (`drawColoredStructure`) and reading the pixel under the pointer, and draws numbers and lines
 * on a 2D canvas over it.
 *
 * Since redstone part 2 (B1085) the template's item frames hang in the run (quietly, as `place
 * template` hangs them) and are drawn over the view, and a push or a flow that reaches the run's
 * edge says "Keeps going in Minecraft" (RL14). {@link RunScene} is exported for the showroom.
 *
 * Test ids: `structure-run-redstone` (the button, `aria-pressed`), `structure-run-too-big`,
 * `structure-run` (the run), `structure-run-view` (the view, clickable), `structure-run-tick`,
 * `structure-run-play`, `structure-run-step`, `structure-run-restart`, `structure-run-links`,
 * `structure-run-uses` with `structure-run-use-<x>-<y>-<z>`, `structure-run-lines`,
 * `structure-run-said`, `structure-run-no-webgl` and the hidden readout `structure-run-state`
 * (JSON: `tick`, `parts` by `"x,y,z"`, `strengths`, `links`).
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { JsonObject, RedstoneFacts } from '@msm/plugin-api';
import { Structure } from 'deepslate/core';
import { StructureRenderer } from 'deepslate/render';
import { mat4, vec4 } from 'gl-matrix';
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '../components/ui/Button';
import {
  fitsTheArea,
  hasRedstone,
  type PartUse,
  type Pos,
  type PowerLink,
  posKey,
  posWords,
  RedstoneRun,
  saidLine,
  templateBlocksOf,
  tooBigSentence,
  whatPowersWhat,
} from '../studios/structures/redstone-model';
import { createPreviewResources, type PreviewResources } from './asset-source';
import type { ResourceFolders, VanillaAssetReader } from './model-chain';
import { framingFor } from './PreviewCanvas';
import { formatBlockState } from './structure';

/** Props of {@link RedstoneRunView}. */
export interface RedstoneRunViewProps {
  project: Project;
  element: Element;
  facts: RedstoneFacts;
  /** The usual preview, shown while the run is off. */
  still: ReactNode;
  /** Whether WebGL is there (the view draws nothing without it; the list still works). */
  webgl: boolean;
  folders: ResourceFolders;
  readProjectAsset(namespace: string, path: string): Promise<Uint8Array | null>;
  vanilla: VanillaAssetReader | null;
  vanillaJson?: ((path: string) => Promise<JsonObject | null>) | null;
  /** Test hook: the template position under a point of the view (replaces WebGL picking). */
  pickAt?(x: number, y: number): Pos | null;
  /** Test hook: whether the run plays by itself when turned on (default `true`). */
  autoPlay?: boolean;
}

/** Milliseconds of one game tick. */
const TICK_MS = 50;
/** How long after an edit the run is made again (the brief: within 150 ms). */
const REBUILD_MS = 100;

/** The button and, when on, the run (see the file's comment). */
export default function RedstoneRunView(props: RedstoneRunViewProps) {
  const { element, facts } = props;
  const [on, setOn] = useState(false);
  const has = useMemo(() => hasRedstone(element.data, facts), [element.data, facts]);
  const size = useMemo(() => templateBlocksOf(element.data).size, [element.data]);
  if (!has) return <>{props.still}</>;
  const fits = fitsTheArea(size);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {fits ? (
          <Button
            data-testid="structure-run-redstone"
            aria-pressed={on}
            onClick={() => setOn((before) => !before)}
          >
            {on ? 'Stop its redstone' : 'Run its redstone'}
          </Button>
        ) : (
          <p className="text-muted text-sm" data-testid="structure-run-too-big">
            {tooBigSentence(size)}
          </p>
        )}
      </div>
      {on && fits ? <RunPanel {...props} /> : props.still}
    </div>
  );
}

/** Words for using a part, with its state. */
function useWords(use: PartUse, words: string, pos: Pos, onNow: boolean): string {
  const at = `the ${words} at ${posWords(pos)}`;
  if (use === 'switch') return `Switch ${at} (${onNow ? 'on' : 'off'})`;
  if (use === 'press') return `Press ${at}${onNow ? ' (pressed)' : ''}`;
  return onNow ? `Step off ${at}` : `Stand on ${at}`;
}

function RunPanel(props: RedstoneRunViewProps) {
  const { element, facts, project } = props;
  const runRef = useRef<RedstoneRun | null>(null);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((n) => n + 1), []);
  const [playing, setPlaying] = useState(props.autoPlay ?? true);
  const [showLinks, setShowLinks] = useState(true);
  const [links, setLinks] = useState<PowerLink[]>([]);
  const builtOnce = useRef(false);

  const build = useCallback(
    (keep: boolean) => {
      runRef.current = new RedstoneRun({
        facts,
        data: element.data,
        project,
        ...(keep && runRef.current !== null ? { keep: runRef.current.kept() } : {}),
      });
      bump();
    },
    [element.data, facts, project, bump],
  );

  // Made at once the first time, then again shortly after each edit, keeping what was switched.
  useEffect(() => {
    if (!builtOnce.current) {
      builtOnce.current = true;
      build(true);
      setLinks(whatPowersWhat(element.data, facts, project));
      return;
    }
    const timer = setTimeout(() => {
      build(true);
      setLinks(whatPowersWhat(element.data, facts, project));
    }, REBUILD_MS);
    return () => clearTimeout(timer);
  }, [build, element.data, facts, project]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      runRef.current?.step();
      bump();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, bump]);

  const run = runRef.current;
  const use = (pos: Pos): void => {
    if (runRef.current?.use(pos) === true) bump();
  };

  // `version` changes on every tick and use: the readout follows the run, mutated in place.
  const readout = useMemo(() => {
    if (run === null) return '{}';
    const parts: Record<string, string> = {};
    const strengths: Record<string, number> = {};
    for (const part of run.parts) {
      const state = run.stateAt(part.pos);
      parts[posKey(part.pos)] = state === null ? 'air' : formatBlockState(state);
      const strength = run.strengthAt(part.pos);
      if (strength > 0) strengths[posKey(part.pos)] = strength;
    }
    return JSON.stringify({
      tick: run.ticks,
      parts,
      strengths,
      links: links.map((link) => ({
        source: posKey(link.source.pos),
        reaches: link.reaches.map((part) => posKey(part.pos)),
      })),
    });
  }, [run, version, links]);

  if (run === null) return <p className="text-muted text-sm">Placing the building…</p>;
  const usable = run.parts.filter((part) => part.use !== undefined);

  return (
    <>
      <section
        aria-label="Its redstone running"
        data-testid="structure-run"
        className="flex flex-col gap-2"
      >
        <RunScene
          {...props}
          run={run}
          version={version}
          links={showLinks ? links : []}
          onUse={use}
        />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button data-testid="structure-run-play" onClick={() => setPlaying((before) => !before)}>
            {playing ? 'Pause' : 'Play'}
          </Button>
          <Button
            data-testid="structure-run-step"
            onClick={() => {
              setPlaying(false);
              runRef.current?.step();
              bump();
            }}
          >
            Step one tick
          </Button>
          <Button data-testid="structure-run-restart" onClick={() => build(false)}>
            Start again
          </Button>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              data-testid="structure-run-links"
              checked={showLinks}
              onChange={(event) => setShowLinks(event.target.checked)}
            />
            Show what powers what
          </label>
          <span className="ml-auto text-muted" data-testid="structure-run-tick">
            Tick {run.ticks}
          </span>
        </div>
        {usable.length > 0 && (
          <div className="flex flex-col gap-1">
            <h4 className="font-semibold text-xs">Things you can use</h4>
            <ul
              aria-label="Things you can use"
              data-testid="structure-run-uses"
              className="flex flex-wrap gap-1"
            >
              {usable.map((part) => {
                const state = run.stateAt(part.pos);
                const onNow =
                  part.use === 'stand'
                    ? run.standsOn(part.pos)
                    : state?.properties.powered === 'true';
                return (
                  <li key={posKey(part.pos)}>
                    <Button
                      className="text-xs"
                      data-testid={`structure-run-use-${part.pos.join('-')}`}
                      aria-pressed={part.use === 'press' ? undefined : onNow}
                      onClick={() => use(part.pos)}
                    >
                      {useWords(part.use as PartUse, part.words, part.pos, onNow)}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-1 text-xs">
          <h4 className="font-semibold">What happened</h4>
          <ol
            aria-label="What happened"
            data-testid="structure-run-lines"
            className="flex flex-col"
          >
            {run.lines.length === 0 ? (
              <li className="text-muted">Nothing yet. Use a lever, a button or a plate.</li>
            ) : (
              run.lines.slice(-6).map((line, index) => (
                <li key={`${run.lines.length}-${index}`}>
                  {line.charAt(0).toUpperCase()}
                  {line.slice(1)}
                </li>
              ))
            )}
          </ol>
          {run.said.length > 0 && (
            <ul data-testid="structure-run-said" className="flex flex-col text-muted">
              {run.said.map((what) => (
                <li key={what}>{saidLine(what)}</li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <output hidden data-testid="structure-run-state">
        {readout}
      </output>
    </>
  );
}

/** Each item frame facing's direction (out of the block it hangs on). */
const FRAME_NORMALS: Readonly<Record<string, readonly [number, number, number]>> = {
  down: [0, -1, 0],
  up: [0, 1, 0],
  north: [0, 0, -1],
  south: [0, 0, 1],
  west: [-1, 0, 0],
  east: [1, 0, 0],
};

interface View {
  yaw: number;
  pitch: number;
  distance: number;
}

/** Props of {@link RunScene}: the view's own and the run it draws. */
export interface RunSceneProps extends RedstoneRunViewProps {
  run: RedstoneRun;
  /** Changes on every tick and use: the scene draws again. */
  version: number;
  links: readonly PowerLink[];
  onUse(pos: Pos): void;
}

/** The run's blocks as a deepslate structure (pistons' moving blocks where they are going). */
function structureOf(run: RedstoneRun): Structure {
  const world = run.world;
  const structure = new Structure([world.sizeX, world.sizeY, world.sizeZ]);
  const taken = new Set<string>();
  for (const { pos, state } of run.blocks()) {
    if (state.name === 'minecraft:moving_piston') continue;
    structure.addBlock([pos.x, pos.y, pos.z], state.name, { ...state.properties });
    taken.add(`${pos.x},${pos.y},${pos.z}`);
  }
  for (const move of run.engine.movingPistons?.() ?? []) {
    for (const block of move.blocks) {
      const at = move.progress >= 0.5 ? block.to : block.from;
      const key = `${at.x},${at.y},${at.z}`;
      if (taken.has(key) || !world.inBounds(at)) continue;
      structure.addBlock([at.x, at.y, at.z], block.state.name, { ...block.state.properties });
      taken.add(key);
    }
  }
  return structure;
}

/** The template's palette with the blocks a run adds (a piston's head), for the resources. */
function resourceData(data: unknown, run: RedstoneRun): unknown {
  const template = typeof data === 'object' && data !== null && !Array.isArray(data) ? data : {};
  const palette = Array.isArray((template as { palette?: unknown }).palette)
    ? [...((template as { palette: unknown[] }).palette as unknown[])]
    : [];
  if (run.parts.some((part) => part.family === 'piston')) palette.push('minecraft:piston_head');
  // Every palette entry placed once in a row, so the resources hold every block the run shows.
  const blocks = palette.map((_, index) => [index, 0, 0, index]);
  return { size: [Math.max(1, palette.length), 1, 1], palette, blocks };
}

interface Scene {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  renderer: StructureRenderer;
}

/**
 * The run drawn with deepslate's structure renderer, numbers, lines from each source to what it
 * reaches and the item frames over it (B906; exported for the showroom to share, B1085).
 */
export function RunScene(props: RunSceneProps) {
  const { run, version, links, element, project, folders, vanilla, webgl } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const viewRef = useRef<View>({ yaw: Math.PI / 4, pitch: Math.PI / 6, distance: 6 });
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const runRef = useRef(run);
  runRef.current = run;
  const linksRef = useRef(links);
  linksRef.current = links;
  const callbacks = useRef(props);
  callbacks.current = props;
  const [problem, setProblem] = useState<string | null>(null);
  const framing = useMemo(
    () => framingFor([run.world.sizeX, run.world.sizeY, run.world.sizeZ]),
    [run.world],
  );
  const framingRef = useRef(framing);
  framingRef.current = framing;
  const paletteKey = useMemo(
    () => JSON.stringify(resourceData(element.data, run)),
    [element.data, run],
  );

  const matrices = useCallback((canvas: HTMLCanvasElement): { view: mat4; proj: mat4 } => {
    const view = mat4.create();
    const v = viewRef.current;
    mat4.translate(view, view, [0, 0, -v.distance]);
    mat4.rotateX(view, view, v.pitch);
    mat4.rotateY(view, view, v.yaw);
    const [cx, cy, cz] = framingRef.current.centre;
    mat4.translate(view, view, [-cx, -cy, -cz]);
    const proj = mat4.create();
    mat4.perspective(
      proj,
      (70 * Math.PI) / 180,
      canvas.clientWidth / Math.max(1, canvas.clientHeight),
      0.1,
      500,
    );
    return { view, proj };
  }, []);

  const drawOverlay = useCallback(() => {
    const overlay = overlayRef.current;
    const host = hostRef.current;
    if (overlay === null || host === null) return;
    const ratio = window.devicePixelRatio || 1;
    overlay.width = Math.max(1, Math.round(host.clientWidth * ratio));
    overlay.height = Math.max(1, Math.round(host.clientHeight * ratio));
    const ctx = overlay.getContext('2d');
    if (ctx === null) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    const { view, proj } = matrices(overlay);
    const toScreen = (x: number, y: number, z: number): [number, number] | null => {
      const p = vec4.fromValues(x, y, z, 1);
      vec4.transformMat4(p, p, view);
      vec4.transformMat4(p, p, proj);
      if (p[3] <= 0) return null;
      return [((p[0] / p[3] + 1) / 2) * overlay.width, ((1 - p[1] / p[3]) / 2) * overlay.height];
    };
    const current = runRef.current;
    const centre = (pos: Pos): [number, number] | null => {
      const at = current.toArea(pos);
      return toScreen(at.x + 0.5, at.y + 0.5, at.z + 0.5);
    };
    // Each line from a source to what it reaches: gold over a dark edge, a dot at the end.
    const line = (from: [number, number], to: [number, number], width: number, colour: string) => {
      ctx.lineWidth = width * ratio;
      ctx.strokeStyle = colour;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(to[0], to[1], (width + 2) * ratio, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const link of linksRef.current) {
      const from = centre(link.source.pos);
      if (from === null) continue;
      for (const part of link.reaches) {
        const to = centre(part.pos);
        if (to === null) continue;
        line(from, to, 4, 'rgba(0, 0, 0, 0.6)');
        line(from, to, 2, '#ffc940');
      }
    }
    // Item frames (B1085, read from the template, `RedstoneEngine.frames`): a wooden square on
    // the face they hang on, the item's turn written in it.
    for (const frame of current.engine.frames?.() ?? []) {
      const n = FRAME_NORMALS[frame.facing] ?? [0, 0, 0];
      const p = toScreen(
        frame.pos.x + 0.5 - n[0] * 0.45,
        frame.pos.y + 0.5 - n[1] * 0.45,
        frame.pos.z + 0.5 - n[2] * 0.45,
      );
      if (p === null) continue;
      const size = 7 * ratio;
      ctx.fillStyle = '#8a6a44';
      ctx.fillRect(p[0] - size, p[1] - size, size * 2, size * 2);
      ctx.fillStyle = frame.item === undefined ? '#3a2a1a' : '#f0d070';
      ctx.fillRect(p[0] - size / 2, p[1] - size / 2, size, size);
    }
    // The signal strength over each piece of dust (dust is drawn flat; the number sits just above).
    ctx.font = `bold ${11 * ratio}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const part of current.parts) {
      if (part.family !== 'dust' && part.family !== 'comparator') continue;
      const strength = current.strengthAt(part.pos);
      const at = current.toArea(part.pos);
      const p = toScreen(at.x + 0.5, at.y + 0.2, at.z + 0.5);
      if (p === null) continue;
      ctx.lineWidth = 3 * ratio;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(String(strength), p[0], p[1]);
      ctx.fillStyle = strength > 0 ? '#ff6b5b' : '#e5e5e5';
      ctx.fillText(String(strength), p[0], p[1]);
    }
  }, [matrices]);

  const draw = useCallback(() => {
    const scene = sceneRef.current;
    if (scene !== null) {
      const { canvas, gl, renderer } = scene;
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      renderer.setViewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const { view } = matrices(canvas);
      renderer.drawGrid(view);
      renderer.drawStructure(view);
    }
    drawOverlay();
  }, [matrices, drawOverlay]);

  // The renderer's resources: made again when the blocks the building can show change.
  useEffect(() => {
    if (!webgl) return;
    let cancelled = false;
    const { readProjectAsset, vanillaJson } = callbacks.current;
    createPreviewResources({
      project,
      folders,
      subject: { previewKind: 'structure', id: element.id, data: JSON.parse(paletteKey) },
      readProjectAsset,
      vanilla,
      ...(vanillaJson === undefined ? {} : { vanillaJson }),
    })
      .then((prepared: PreviewResources) => {
        if (cancelled) return;
        const canvas = document.createElement('canvas');
        canvas.className = 'block size-full';
        const gl = canvas.getContext('webgl');
        if (gl === null) {
          setProblem('The view needs WebGL; use the list below.');
          return;
        }
        const renderer = new StructureRenderer(
          gl,
          structureOf(runRef.current),
          prepared.resources,
          {
            chunkSize: 16,
            useInvisibleBlockBuffer: false,
          },
        );
        const old = sceneRef.current;
        old?.gl.getExtension('WEBGL_lose_context')?.loseContext();
        old?.canvas.remove();
        sceneRef.current = { canvas, gl, renderer };
        hostRef.current?.prepend(canvas);
        setProblem(null);
        draw();
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setProblem(
            `The view could not be drawn: ${error instanceof Error ? error.message : String(error)}`,
          );
      });
    return () => {
      cancelled = true;
    };
  }, [paletteKey, project, folders, vanilla, webgl, element.id, draw]);

  // Each tick, use and new run: the blocks again, then a frame.
  useEffect(() => {
    const scene = sceneRef.current;
    if (scene !== null) {
      try {
        scene.renderer.setStructure(structureOf(run));
      } catch {
        // A block the resources do not hold yet: the next resources draw it.
      }
    }
    draw();
  }, [run, version, links, draw]);

  // The renderer goes with the view.
  useEffect(
    () => () => {
      const scene = sceneRef.current;
      scene?.gl.getExtension('WEBGL_lose_context')?.loseContext();
      scene?.canvas.remove();
      sceneRef.current = null;
    },
    [],
  );

  // Wheel zoom (React's wheel is passive).
  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const limits = framingRef.current;
      viewRef.current.distance = Math.min(
        limits.maxDistance,
        Math.max(limits.minDistance, viewRef.current.distance * Math.exp(event.deltaY / 500)),
      );
      draw();
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [draw]);

  // A new building size frames the camera again.
  useEffect(() => {
    viewRef.current = { ...viewRef.current, distance: framing.distance };
  }, [framing]);

  const pick = (clientX: number, clientY: number): Pos | null => {
    const host = hostRef.current;
    if (host === null) return null;
    const rect = host.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (props.pickAt !== undefined) return props.pickAt(x, y);
    const scene = sceneRef.current;
    if (scene === null) return null;
    const { canvas, gl, renderer } = scene;
    const ratio = canvas.width / Math.max(1, canvas.clientWidth);
    renderer.setViewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    renderer.drawColoredStructure(matrices(canvas).view);
    const pixel = new Uint8Array(4);
    gl.readPixels(
      Math.round(x * ratio),
      Math.round(canvas.height - y * ratio),
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixel,
    );
    draw();
    if (pixel[3] !== 255) return null;
    // deepslate writes a block's position as its colour, `pos / 256`.
    const area = [0, 1, 2].map((i) => Math.round(((pixel[i] as number) * 256) / 255));
    return runRef.current.toTemplate({
      x: area[0] as number,
      y: area[1] as number,
      z: area[2] as number,
    });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const last = dragRef.current;
    if (last === null) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    if (!last.moved && Math.hypot(dx, dy) < 4) return;
    dragRef.current = { x: event.clientX, y: event.clientY, moved: true };
    viewRef.current.yaw += dx / 100;
    viewRef.current.pitch = Math.min(
      Math.PI / 2,
      Math.max(-Math.PI / 2, viewRef.current.pitch + dy / 100),
    );
    draw();
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    const last = dragRef.current;
    dragRef.current = null;
    if (last === null || last.moved) return;
    const pos = pick(event.clientX, event.clientY);
    if (pos !== null && runRef.current.useOf(pos) !== undefined) props.onUse(pos);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = Math.PI / 24;
    const v = viewRef.current;
    const changes: Record<string, () => void> = {
      ArrowLeft: () => {
        v.yaw -= step;
      },
      ArrowRight: () => {
        v.yaw += step;
      },
      ArrowUp: () => {
        v.pitch = Math.max(-Math.PI / 2, v.pitch - step);
      },
      ArrowDown: () => {
        v.pitch = Math.min(Math.PI / 2, v.pitch + step);
      },
    };
    const change = changes[event.key];
    if (change === undefined) return;
    event.preventDefault();
    change();
    draw();
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="relative aspect-square w-full overflow-hidden rounded border border-border bg-bg">
        <div
          ref={hostRef}
          role="img"
          aria-label="The building's redstone running. Click a lever, button or plate to use it; drag or use the arrow keys to turn the view."
          data-testid="structure-run-view"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the view turns with the arrow keys once focused
          tabIndex={0}
          className="size-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onKeyDown={onKeyDown}
        >
          <canvas
            ref={overlayRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full"
          />
        </div>
      </div>
      {(!webgl || problem !== null) && (
        <p className="text-muted text-xs" data-testid="structure-run-no-webgl">
          {problem ?? 'The view needs WebGL; use the list below.'}
        </p>
      )}
    </div>
  );
}
