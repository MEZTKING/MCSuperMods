/**
 * Emitters (ADR 0142 D8; B1011): the list editor and its live preview, shared by the Mob
 * Studio's **Particles**, the Item Studio's **Particles in the hand** and **Trail**. The preview
 * runs `EmitterPreview` (the simulation's runner, within the target's `emitters.maxPerTick`, and
 * `particle-sim.ts`) twenty ticks a second on a small canvas, side on; a thrown item's anchor
 * moves along an arc. Follows edits by itself.
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/core';
import { particlesPerSecond, readEmitters } from '@msm/sim';
import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, iconButtonClass } from '../../components/ui/Button';
import { projectElementsOfKind } from '../../preview/model-chain';
import { PARTICLE_KIND } from '../blocks-items/blocks-items-model';
import { rgba, size } from '../blocks-items/particle-sim';
import { IdField, NumberField } from '../structures/pickers';
import {
  axisOf,
  DEFAULT_MAX_PER_TICK,
  EmitterPreview,
  emitterEntries,
  emitterWords,
  WHEN_LABELS,
  withAxis,
  withEmitterAdded,
  withEmitterField,
  withEmitterRemoved,
} from './emitter-model';
import { ChoiceField } from './MobKindSection';

const AXES = ['x', 'y', 'z'] as const;
const VECTORS = [
  ['offset', 'Offset'],
  ['spread', 'Spread'],
  ['motion', 'Motion'],
] as const;

/** Props of {@link EmitterPreviewCanvas}. */
export interface EmitterPreviewCanvasProps {
  project: Project;
  emitters: Json | undefined;
  maxPerTick?: number | undefined;
  /** A thrown item: the anchor flies along an arc and starts again. */
  thrown?: boolean;
  testId: string;
}

/** The preview canvas; see the module comment. */
export function EmitterPreviewCanvas(props: EmitterPreviewCanvasProps) {
  const { project, emitters, thrown, testId } = props;
  const maxPerTick = props.maxPerTick ?? DEFAULT_MAX_PER_TICK;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dropped, setDropped] = useState(0);
  const particleData = useMemo(() => {
    const map = new Map<string, Json>();
    for (const [id, element] of projectElementsOfKind(project, PARTICLE_KIND)) {
      map.set(id, element.data);
    }
    return map;
  }, [project]);
  const preview = useMemo(
    () => new EmitterPreview(maxPerTick, (type) => particleData.get(type)),
    [maxPerTick, particleData],
  );
  useEffect(() => {
    preview.setEmitters(emitters);
  }, [preview, emitters]);
  useEffect(() => {
    let tick = 0;
    const timer = setInterval(() => {
      tick += 1;
      const along = thrown === true ? (tick % 40) / 40 : 0;
      const anchor =
        thrown === true
          ? { x: -2 + along * 4, y: 0.5 + Math.sin(along * Math.PI) * 1.2, z: 0 }
          : { x: 0, y: 0.5, z: 0 };
      const result = preview.tick(anchor);
      if (result.dropped > 0) setDropped(result.dropped);
      const canvas = canvasRef.current;
      const context = canvas?.getContext?.('2d');
      if (canvas === null || canvas === undefined || context === null || context === undefined)
        return;
      const scale = canvas.width / 6;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = 'rgba(128,128,128,0.35)';
      context.fillRect(
        canvas.width / 2 + anchor.x * scale - 4,
        canvas.height - 12 - anchor.y * scale - 4,
        8,
        8,
      );
      for (const particle of result.particles) {
        const [r, g, b, a] = rgba(particle.spec, particle.age, particle.life);
        const half = Math.max(1, size(particle.spec, particle.age, particle.life, 0) * scale);
        context.fillStyle = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
        context.fillRect(
          canvas.width / 2 + particle.x * scale - half,
          canvas.height - 12 - particle.y * scale - half,
          half * 2,
          half * 2,
        );
      }
    }, 50);
    return () => {
      clearInterval(timer);
      preview.reset();
    };
  }, [preview, thrown]);
  const perSecond = particlesPerSecond(readEmitters(emitters));
  return (
    <figure className="flex flex-col gap-1" data-testid={testId}>
      <canvas
        ref={canvasRef}
        width={192}
        height={96}
        className="rounded border border-border"
        style={{ background: '#1f2430' }}
        role="img"
        aria-label="The particles as they spawn"
      />
      <figcaption className="text-muted text-xs" data-testid={`${testId}-words`}>
        {emitterWords(perSecond, dropped, maxPerTick)}
      </figcaption>
    </figure>
  );
}

/** Props of {@link EmitterList}. */
export interface EmitterListProps {
  /** The `[Emitter]` value. */
  list: Json | undefined;
  max: number;
  /** Offer `when` (mobs only). */
  when: boolean;
  suggest(registry: string, prefix: string): string[];
  testId: string;
  onChange(next: Json[], typing?: boolean): void;
}

/** The emitters' fields, with add and remove. */
export function EmitterList(props: EmitterListProps) {
  const { list, max, when, suggest, testId, onChange } = props;
  const entries = emitterEntries(list);
  return (
    <div className="flex flex-col gap-2" data-testid={`${testId}-list`}>
      {entries.map((entry, index) => {
        const id = `${testId}-${index}`;
        const particle =
          typeof entry.particle === 'string'
            ? entry.particle
            : typeof (entry.particle as { type?: Json } | undefined)?.type === 'string'
              ? ((entry.particle as { type: string }).type as string)
              : '';
        return (
          <div
            key={index}
            className="flex flex-col gap-1 rounded border border-border p-2"
            data-testid={id}
          >
            <div className="flex flex-wrap items-end gap-2">
              <IdField
                label={`Emitter ${index + 1} particle`}
                value={particle}
                registry="particle_type"
                suggest={suggest}
                testId={`${id}-particle`}
                onCommit={(text) => onChange(withEmitterField(list, index, 'particle', text))}
              />
              <NumberField
                label="A tick (0.05 to 20)"
                value={entry.rate}
                testId={`${id}-rate`}
                onCommit={(value) =>
                  onChange(withEmitterField(list, index, 'rate', value ?? 0.2), true)
                }
              />
              {when && (
                <ChoiceField
                  label="When"
                  value={typeof entry.when === 'string' ? entry.when : undefined}
                  choices={Object.keys(WHEN_LABELS).filter((key) => key !== 'always')}
                  labels={WHEN_LABELS}
                  emptyLabel="Always"
                  testId={`${id}-when`}
                  onChange={(value) => onChange(withEmitterField(list, index, 'when', value))}
                />
              )}
              <button
                type="button"
                aria-label={`Remove emitter ${index + 1}`}
                className={iconButtonClass}
                disabled={entries.length === 1}
                data-testid={`${id}-remove`}
                onClick={() => onChange(withEmitterRemoved(list, index))}
              >
                <X size={12} aria-hidden />
              </button>
            </div>
            {VECTORS.map(([key, label]) => (
              <div key={key} className="flex flex-wrap items-end gap-1">
                {AXES.map((axis, at) => (
                  <NumberField
                    key={axis}
                    label={`${label} ${axis}`}
                    value={axisOf(entry[key], at as 0 | 1 | 2)}
                    allowEmpty
                    testId={`${id}-${key}-${axis}`}
                    onCommit={(value) =>
                      onChange(
                        withEmitterField(
                          list,
                          index,
                          key,
                          withAxis(entry[key], at as 0 | 1 | 2, value ?? 0),
                        ),
                        true,
                      )
                    }
                  />
                ))}
              </div>
            ))}
          </div>
        );
      })}
      <div>
        <Button
          className="text-xs"
          data-testid={`${testId}-add`}
          disabled={entries.length >= max}
          onClick={() => onChange(withEmitterAdded(list, max))}
        >
          <Plus size={12} aria-hidden />
          Add an emitter
        </Button>
      </div>
      <p className="text-muted text-xs">
        Offset and spread are in blocks, motion in blocks a tick; 0.05 a tick is one a second.
      </p>
    </div>
  );
}
