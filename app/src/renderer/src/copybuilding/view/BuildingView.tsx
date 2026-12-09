/**
 * The building view (ADR 0145 A8, D7, D11, D13; B1125): a whole building in block colours, drawn
 * with WebGL 2 from the typed arrays main's `copyBuilding:mesh` answers. One set of buffers a
 * piece (a vertex array with positions and colours), uploaded again only when that piece's
 * version changes; one shared index buffer. Its own lazy chunk of at most 8 KB: it imports no
 * value but {@link MeshSet}'s constants and React.
 *
 * **Props for the Building Studio (B1128) and Put it in my world (B1129)**
 * - `layers`: what to draw, in order, each a {@link MeshSet} placed at `at` (blocks, in the
 *   view's frame; the first layer's box frames the camera). A layer with `alpha` below 1 is the
 *   see-through pass: drawn last, blended, without writing depth (the building over its land).
 * - `boxes`: highlight boxes drawn as outlines over everything (the spot, a chosen piece, the
 *   covered box), corners in blocks in the view's frame, `to` exclusive.
 * - `coloured`: `false` says "Colours need Minecraft's files" (the mesh is in greys then).
 * - `progress`: the line while pieces arrive (`done` of `total`).
 * - `onPick(layer, index)`: a click (without a drag) on a piece's box, nearest first; `null` for
 *   a click on nothing.
 * - `label`: the canvas's accessible name. Arrow keys turn the view, + and − zoom, drag turns,
 *   Shift or right drag moves it, the wheel zooms.
 *
 * Without WebGL 2 it draws a still picture (the quads from one fixed angle on a 2D canvas, far
 * to near). Glass and leaves are drawn solid, as the mesher makes them.
 *
 * **Large buildings (B1128).** A piece wholly outside the picture is not drawn; while the camera
 * moves, a piece whose blocks are under {@link COARSE_PIXELS} pixels on the screen is drawn as
 * its coarse mesh (`coarse.ts`, made the first time it is needed), and the full picture comes
 * back {@link REST_MS} ms after the last move.
 *
 * @packageDocumentation
 */

import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import type { CopyBuildingVec3 } from '../../../../shared/copy-building';
import { type CoarseMesh, coarseMesh, outside } from './coarse';
import { MESH_UNITS, type MeshSet, quadIndices } from './mesh-set';

/** Below this many pixels a block, a moving view draws a piece's coarse mesh. */
export const COARSE_PIXELS = 3;
/** How long after the last move the full picture is drawn again. */
export const REST_MS = 200;

/** One thing the view draws. */
export interface ViewLayer {
  set: MeshSet;
  /** Where the set's lowest corner goes, in blocks; `[0, 0, 0]` when left out. */
  at?: CopyBuildingVec3;
  /** Below 1: drawn see-through, after the others. */
  alpha?: number;
}

/** A highlight box, corners in blocks (`to` exclusive). */
export interface ViewBox {
  from: CopyBuildingVec3;
  to: CopyBuildingVec3;
  /** Red, green, blue and alpha from 0 to 1; the accent yellow when left out. */
  colour?: [number, number, number, number];
}

export interface BuildingViewProps {
  layers: readonly ViewLayer[];
  boxes?: readonly ViewBox[];
  coloured?: boolean;
  progress?: { done: number; total: number } | null;
  onPick?(layer: number, index: number | null): void;
  label: string;
  className?: string;
}

const VS = `#version 300 es
in vec3 p;in vec4 c;uniform mat4 m;uniform vec3 o;out vec4 v;
void main(){v=c;gl_Position=m*vec4(p/${MESH_UNITS}.0+o,1.0);}`;
const FS = `#version 300 es
precision mediump float;in vec4 v;uniform float a;uniform vec4 h;out vec4 f;
void main(){f=h.a>0.0?h:vec4(v.rgb,a);}`;

interface Camera {
  yaw: number;
  pitch: number;
  dist: number;
  t: number[];
}

/** The camera's basis: eye, forward, right and up. */
function basis(c: Camera) {
  const cp = Math.cos(c.pitch);
  const f = [-cp * Math.sin(c.yaw), -Math.sin(c.pitch), -cp * Math.cos(c.yaw)];
  const l = Math.hypot(f[0] as number, f[2] as number) || 1;
  const r = [-(f[2] as number) / l, 0, (f[0] as number) / l];
  const u = [
    -(r[2] as number) * (f[1] as number),
    (r[2] as number) * (f[0] as number) - (r[0] as number) * (f[2] as number),
    (r[0] as number) * (f[1] as number),
  ];
  const e = c.t.map((t, i) => t - (f[i] as number) * c.dist);
  return { e, f, r, u };
}

const dot = (a: number[], b: number[]): number =>
  (a[0] as number) * (b[0] as number) +
  (a[1] as number) * (b[1] as number) +
  (a[2] as number) * (b[2] as number);

const TAN = Math.tan(Math.PI / 8);

/** Projection times view, column-major. */
function matrix(c: Camera, aspect: number): Float32Array {
  const { e, f, r, u } = basis(c);
  const n = Math.max(0.05, c.dist / 200);
  const far = c.dist * 4 + 2000;
  const a = (far + n) / (n - far);
  const k = (2 * far * n) / (n - far);
  const sx = 1 / TAN / aspect;
  const sy = 1 / TAN;
  const R = [...r, -dot(r, e)];
  const U = [...u, -dot(u, e)];
  const B = [-(f[0] as number), -(f[1] as number), -(f[2] as number), dot(f, e)];
  const m = new Float32Array(16);
  for (let i = 0; i < 4; i += 1) {
    m[i * 4] = (R[i] as number) * sx;
    m[i * 4 + 1] = (U[i] as number) * sy;
    m[i * 4 + 2] = (B[i] as number) * a + (i === 3 ? k : 0);
    m[i * 4 + 3] = -(B[i] as number);
  }
  return m;
}

/** The distance along the ray to a box, or `Infinity`. */
function hit(o: number[], d: number[], min: number[], max: number[]): number {
  let near = 0;
  let far = Infinity;
  for (let i = 0; i < 3; i += 1) {
    const a = ((min[i] as number) - (o[i] as number)) / (d[i] as number);
    const b = ((max[i] as number) - (o[i] as number)) / (d[i] as number);
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

const at = (layer: ViewLayer): CopyBuildingVec3 => layer.at ?? [0, 0, 0];

/** See the module comment. */
export default function BuildingView(props: BuildingViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Camera>({ yaw: 0.7, pitch: 0.5, dist: 40, t: [0, 0, 0] });
  const draw = useRef<() => void>(() => {});
  const live = useRef(props);
  live.current = props;
  const moving = useRef(false);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [noGl, setNoGl] = useState(false);
  const first = props.layers[0]?.set;
  const frame = first?.bounds();
  const key = frame === null || frame === undefined ? '' : `${frame.min}|${frame.max}`;

  // Frame the first layer whenever its box changes.
  useEffect(() => {
    if (frame === null || frame === undefined || first === undefined) return;
    const o = at(props.layers[0] as ViewLayer);
    const c = cam.current;
    c.t = [0, 1, 2].map(
      (i) => (o[i] as number) + ((frame.min[i] as number) + (frame.max[i] as number)) / 2,
    );
    c.dist = Math.max(
      8,
      Math.hypot(...frame.max.map((v, i) => v - (frame.min[i] as number))) * 1.4,
    );
    draw.current();
  }, [key]);

  useEffect(() => {
    const el = canvas.current;
    if (el === null) return;
    const gl = el.getContext('webgl2', { antialias: true });
    if (gl === null) {
      setNoGl(true);
      return;
    }
    const shader = (type: number, text: string) => {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram() as WebGLProgram;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, 'p');
    gl.bindAttribLocation(prog, 1, 'c');
    gl.linkProgram(prog);
    const loc = (name: string) => gl.getUniformLocation(prog, name);
    const uM = loc('m');
    const uO = loc('o');
    const uA = loc('a');
    const uH = loc('h');
    const index = gl.createBuffer();
    const lines = gl.createBuffer();
    let indexQuads = 0;
    // Per layer: piece index to its vertex array, buffers, quads and coarse mesh (made when first
    // needed), and the uploaded versions.
    interface Held {
      vao: WebGLVertexArrayObject;
      b: WebGLBuffer[];
      q: number;
      c?: Held;
    }
    const held: Map<number, Held>[] = [];
    const versions: Map<number, number>[] = [];
    let frameId = 0;

    const free = (item: Held | undefined) => {
      if (item === undefined) return;
      gl.deleteVertexArray(item.vao);
      for (const b of item.b) gl.deleteBuffer(b);
      free(item.c);
    };
    const upload = (mesh: CoarseMesh): Held => {
      if (mesh.quads > indexQuads) {
        indexQuads = Math.max(mesh.quads, indexQuads * 2);
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, quadIndices(indexQuads), gl.STATIC_DRAW);
      }
      const vao = gl.createVertexArray() as WebGLVertexArrayObject;
      gl.bindVertexArray(vao);
      const b = [mesh.positions, mesh.colours].map((data, n) => {
        const buffer = gl.createBuffer() as WebGLBuffer;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(n);
        if (n === 0) gl.vertexAttribPointer(0, 3, gl.SHORT, false, 0, 0);
        else gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 0, 0);
        return buffer;
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
      gl.bindVertexArray(null);
      return { vao, b, q: mesh.quads };
    };

    const sync = (li: number, set: MeshSet) => {
      held[li] ??= new Map();
      versions[li] ??= new Map();
      const h = held[li];
      const v = versions[li];
      const plan = set.plan(v);
      const drop = (i: number) => {
        free(h.get(i));
        h.delete(i);
        v.delete(i);
      };
      for (const i of plan.remove) drop(i);
      for (const i of plan.upload) {
        drop(i);
        const piece = set.pieces.get(i);
        if (piece === undefined) continue;
        h.set(i, upload(piece));
        v.set(i, piece.version);
      }
    };

    const render = () => {
      frameId = 0;
      const p = live.current;
      const w = Math.max(1, Math.round(el.clientWidth * devicePixelRatio));
      const hgt = Math.max(1, Math.round(el.clientHeight * devicePixelRatio));
      if (el.width !== w || el.height !== hgt) {
        el.width = w;
        el.height = hgt;
      }
      gl.viewport(0, 0, w, hgt);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      const m = matrix(cam.current, w / hgt);
      const eye = basis(cam.current).e;
      gl.uniformMatrix4fv(uM, false, m);
      gl.uniform4f(uH, 0, 0, 0, 0);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      const order = p.layers
        .map((layer, li) => ({ layer, li }))
        .sort((x, y) => (y.layer.alpha ?? 1) - (x.layer.alpha ?? 1));
      for (const { layer, li } of order) {
        sync(li, layer.set);
        const alpha = layer.alpha ?? 1;
        if (alpha < 1) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
        }
        gl.uniform1f(uA, alpha);
        for (const [i, item] of held[li] ?? []) {
          const piece = layer.set.pieces.get(i);
          if (piece === undefined) continue;
          const min = piece.offset.map((v, n) => v + (at(layer)[n] as number)) as CopyBuildingVec3;
          const max = min.map((v, n) => v + (piece.size[n] as number));
          if (outside(m, min, max)) continue;
          let draw = item;
          if (moving.current) {
            // How far the eye is from the piece's box, and so how large its blocks look.
            const far = Math.hypot(
              ...eye.map((e, n) => Math.max((min[n] as number) - e, 0, e - (max[n] as number))),
            );
            if (hgt / (2 * Math.max(1, far) * TAN) < COARSE_PIXELS) {
              item.c ??= upload(
                coarseMesh(piece.size, piece.quads, piece.positions, piece.colours),
              );
              if (item.c.q < item.q) draw = item.c;
            }
          }
          gl.uniform3f(uO, ...min);
          gl.bindVertexArray(draw.vao);
          gl.drawElements(gl.TRIANGLES, draw.q * 6, gl.UNSIGNED_INT, 0);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      for (let li = p.layers.length; li < held.length; li += 1) {
        for (const item of held[li]?.values() ?? []) free(item);
        held[li]?.clear();
        versions[li]?.clear();
      }
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform3f(uO, 0, 0, 0);
      gl.disableVertexAttribArray(1);
      for (const box of p.boxes ?? []) {
        const ends = [box.from, box.to];
        const pts: number[] = [];
        for (let e = 0; e < 12; e += 1) {
          const axis = e >> 2;
          const s = e & 3;
          for (const end of [0, 1]) {
            const pick = [s & 1, s >> 1];
            const v = [0, 0, 0];
            v[axis] = end;
            v[(axis + 1) % 3] = pick[0] as number;
            v[(axis + 2) % 3] = pick[1] as number;
            for (let k = 0; k < 3; k += 1) {
              pts.push(((ends[v[k] as number] as CopyBuildingVec3)[k] as number) * MESH_UNITS);
            }
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, lines);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.uniform4f(uH, ...(box.colour ?? [1, 0.8, 0.1, 1]));
        gl.drawArrays(gl.LINES, 0, 24);
      }
    };
    draw.current = () => {
      if (frameId === 0) frameId = requestAnimationFrame(render);
    };
    const resize = new ResizeObserver(() => draw.current());
    resize.observe(el);
    draw.current();
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(rest.current);
      draw.current = () => {};
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  // Draw again after every change of what is drawn.
  const stamp = props.layers.map((layer) => layer.set.version).join();
  useEffect(() => draw.current(), [stamp, props.boxes, props.layers.length]);

  // The still picture without WebGL 2.
  useEffect(() => {
    const el = canvas.current;
    const g = noGl ? el?.getContext('2d') : null;
    if (el === null || g === null || g === undefined) return;
    el.width = el.clientWidth;
    el.height = el.clientHeight;
    const m = matrix(cam.current, el.width / Math.max(1, el.height));
    const quads: [number, number[], number[]][] = [];
    for (const layer of props.layers) {
      for (const piece of layer.set.pieces.values()) {
        for (let q = 0; q < piece.quads; q += 1) {
          const pts: number[] = [];
          let depth = 0;
          for (let k = 0; k < 4; k += 1) {
            const v = [0, 1, 2].map(
              (n) =>
                (piece.positions[(q * 4 + k) * 3 + n] as number) / MESH_UNITS +
                (piece.offset[n] as number) +
                (at(layer)[n] as number),
            );
            const w =
              (m[3] as number) * (v[0] as number) +
              (m[7] as number) * (v[1] as number) +
              (m[11] as number) * (v[2] as number) +
              (m[15] as number);
            for (const r of [0, 1]) {
              const s =
                ((m[r] as number) * (v[0] as number) +
                  (m[4 + r] as number) * (v[1] as number) +
                  (m[8 + r] as number) * (v[2] as number) +
                  (m[12 + r] as number)) /
                w;
              pts.push(r === 0 ? ((s + 1) * el.width) / 2 : ((1 - s) * el.height) / 2);
            }
            depth += w;
          }
          const c = [...piece.colours.subarray(q * 16, q * 16 + 3)];
          quads.push([depth, pts, c]);
        }
      }
    }
    quads.sort((x, y) => y[0] - x[0]);
    for (const [, pts, c] of quads) {
      g.fillStyle = `rgb(${c})`;
      g.beginPath();
      for (let k = 0; k < 8; k += 2) g.lineTo(pts[k] as number, pts[k + 1] as number);
      g.fill();
    }
  }, [noGl, stamp]);

  // Dragging and picking.
  const drag = useRef<{ x: number; y: number; moved: boolean; pan: boolean } | null>(null);
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      moved: false,
      pan: event.shiftKey || event.button === 2,
    };
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (d === null) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    d.x = event.clientX;
    d.y = event.clientY;
    const c = cam.current;
    if (d.pan) {
      const { r, u } = basis(c);
      const k = c.dist * 0.002;
      c.t = c.t.map((t, i) => t - (r[i] as number) * dx * k + (u[i] as number) * dy * k);
      moved();
    } else turn(-dx * 0.01, dy * 0.01);
  };
  // A move draws the coarse picture at once and the full one when the camera rests.
  const moved = () => {
    moving.current = true;
    clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      moving.current = false;
      draw.current();
    }, REST_MS);
    draw.current();
  };
  const turn = (yaw: number, pitch: number) => {
    const c = cam.current;
    c.yaw += yaw;
    c.pitch = Math.max(-1.5, Math.min(1.5, c.pitch + pitch));
    moved();
  };
  const zoom = (by: number) => {
    cam.current.dist = Math.max(2, cam.current.dist * by);
    moved();
  };
  const up = (event: MouseEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d === null || d.moved || props.onPick === undefined) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((event.clientY - rect.top) / rect.height) * 2;
    const { e, f, r, u } = basis(cam.current);
    const aspect = rect.width / Math.max(1, rect.height);
    const dir = f.map(
      (v, i) => v + (r[i] as number) * nx * TAN * aspect + (u[i] as number) * ny * TAN,
    );
    let best: [number, number, number | null] = [Infinity, 0, null];
    props.layers.forEach((layer, li) => {
      for (const piece of layer.set.pieces.values()) {
        const min = piece.offset.map((v, n) => v + (at(layer)[n] as number));
        const t = hit(
          e,
          dir,
          min,
          min.map((v, n) => v + (piece.size[n] as number)),
        );
        if (t < best[0]) best = [t, li, piece.index];
      }
    });
    props.onPick(best[1], best[2]);
  };

  return (
    <div className={`relative ${props.className ?? 'h-72'}`} data-testid="building-view">
      <canvas
        ref={canvas}
        className="size-full cursor-grab touch-none rounded border border-border bg-surface"
        tabIndex={0}
        role="img"
        aria-label={props.label}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onContextMenu={(event) => event.preventDefault()}
        onWheel={(event) => zoom(event.deltaY > 0 ? 1.1 : 1 / 1.1)}
        onKeyDown={(event) => {
          const keys: Record<string, () => void> = {
            ArrowLeft: () => turn(0.2, 0),
            ArrowRight: () => turn(-0.2, 0),
            ArrowUp: () => turn(0, 0.15),
            ArrowDown: () => turn(0, -0.15),
            '+': () => zoom(1 / 1.2),
            '=': () => zoom(1 / 1.2),
            '-': () => zoom(1.2),
          };
          const act = keys[event.key];
          if (act === undefined) return;
          event.preventDefault();
          act();
        }}
      />
      <div className="pointer-events-none absolute bottom-1 left-2 flex flex-col text-muted text-xs">
        {props.progress != null && props.progress.done < props.progress.total && (
          <span role="status" data-testid="building-view-progress">
            Drawing the building: {props.progress.done} of {props.progress.total} parts
          </span>
        )}
        {props.coloured === false && (
          <span data-testid="building-view-greys">Colours need Minecraft's files</span>
        )}
        {noGl && <span>A still picture: this computer cannot draw in 3D here.</span>}
      </div>
    </div>
  );
}
