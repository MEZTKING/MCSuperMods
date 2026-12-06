/**
 * **Signal strength** over Try it's picture (plan brief B904, F7): each piece of dust's number
 * (15 to 1) and a mark on each part or block that gets a signal, drawn as small labels the
 * canvas places over the picture every frame (`SignalLayer`, fed the view's clip matrix by
 * `render/TryItCanvas.tsx`). The labels themselves come from the area (`redstone-area.ts`
 * `TryItRedstone.labels`). The dust's own colour by strength is the client tint the game uses
 * (`dustColour`), the same deepslate applies to the dust's model.
 *
 * Part of the lazy Try it chunk.
 */

import type { Vec3 } from '@msm/sim';

/** One label: a dust's strength or a powered block's mark. */
export interface SignalLabel {
  /** Where it stands, in area blocks. */
  readonly pos: Vec3;
  readonly kind: 'strength' | 'powered';
  /** The strength (dust) or the signal reaching the block (a mark). */
  readonly strength: number;
  /** The words drawn: the number for dust, nothing for a mark. */
  readonly text: string;
}

/**
 * Dust's colour at a strength, 0 to 15, as 0..1 RGB: the game's client tint, which deepslate's
 * `BlockColors.redstone_wire` follows too (dark red at 0, bright red-orange at 15).
 */
export function dustColour(power: number): [number, number, number] {
  const a = Math.min(15, Math.max(0, power)) / 15;
  const r = a * 0.6 + (a > 0 ? 0.4 : 0.3);
  const g = Math.min(1, Math.max(0, a * a * 0.7 - 0.5));
  const b = Math.min(1, Math.max(0, a * a * 0.6 - 0.7));
  return [r, g, b];
}

/** The CSS colour of a dust strength. */
export function dustCss(power: number): string {
  const [r, g, b] = dustColour(power).map((v) => Math.round(v * 255));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Where a point lands on a picture `width` by `height` CSS pixels through `clip` (column-major,
 * as gl-matrix keeps it), or `null` behind the eye or outside the picture.
 */
export function projectToScreen(
  clip: ArrayLike<number>,
  pos: Vec3,
  width: number,
  height: number,
): { x: number; y: number } | null {
  const m = (i: number): number => clip[i] as number;
  const x = m(0) * pos.x + m(4) * pos.y + m(8) * pos.z + m(12);
  const y = m(1) * pos.x + m(5) * pos.y + m(9) * pos.z + m(13);
  const w = m(3) * pos.x + m(7) * pos.y + m(11) * pos.z + m(15);
  if (w <= 0.05) return null;
  const nx = x / w;
  const ny = y / w;
  if (nx < -1 || nx > 1 || ny < -1 || ny > 1) return null;
  return { x: ((nx + 1) / 2) * width, y: ((1 - ny) / 2) * height };
}

/**
 * The labels' layer: a pool of absolutely placed elements in `host`, moved each frame. Numbers
 * are written in white on the dust's own colour; marks are small red squares.
 */
export class SignalLayer {
  private readonly pool: HTMLSpanElement[] = [];
  private readonly host: HTMLElement;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  /** Places `labels` for this frame; hides the rest of the pool. */
  update(
    labels: readonly SignalLabel[],
    clip: ArrayLike<number>,
    width: number,
    height: number,
  ): number {
    let used = 0;
    for (const label of labels) {
      const at = projectToScreen(clip, label.pos, width, height);
      if (at === null) continue;
      const span = this.take(used);
      used += 1;
      span.dataset.kind = label.kind;
      span.dataset.strength = String(label.strength);
      if (span.textContent !== label.text) span.textContent = label.text;
      span.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -50%)`;
      span.style.background = label.kind === 'strength' ? dustCss(label.strength) : '#ff3218';
      span.style.display = '';
    }
    for (let i = used; i < this.pool.length; i += 1) {
      const span = this.pool[i] as HTMLSpanElement;
      if (span.style.display !== 'none') span.style.display = 'none';
    }
    return used;
  }

  private take(index: number): HTMLSpanElement {
    let span = this.pool[index];
    if (span === undefined) {
      span = document.createElement('span');
      span.className =
        'pointer-events-none absolute top-0 left-0 rounded-sm px-0.5 font-mono text-[10px] leading-none text-white shadow';
      span.setAttribute('data-testid', 'tryit-signal-label');
      span.style.minWidth = '6px';
      span.style.minHeight = '6px';
      this.pool.push(span);
      this.host.append(span);
    }
    return span;
  }

  /** Hides every label. */
  clear(): void {
    for (const span of this.pool) span.style.display = 'none';
  }
}

/** Props of {@link SignalLegend}. */
export interface SignalLegendProps {
  readonly on: boolean;
}

/** One line under the toggle saying what the numbers and marks mean. */
export function SignalLegend(props: SignalLegendProps) {
  if (!props.on) return null;
  return (
    <p className="text-xs text-muted" data-testid="tryit-signal-legend">
      <span
        aria-hidden
        className="mr-1 inline-block rounded-sm px-0.5 font-mono text-[10px] text-white"
        style={{ background: dustCss(15) }}
      >
        15
      </span>
      Numbers are the signal on each piece of dust, from 15 next to its source down to 1.
      <span
        aria-hidden
        className="mx-1 inline-block size-1.5 rounded-sm"
        style={{ background: '#ff3218' }}
      />
      A red mark is a block that gets a signal.
    </p>
  );
}
