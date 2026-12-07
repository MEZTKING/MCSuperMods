/**
 * The portal overlay (ADR 0142 D9; B1011): the Portal section's **Overlay** part. A portal draws
 * the Nether portal's wobble and overlay, none, or its own: a picture, a tint, an entry sound and
 * the wobble when asked. The preview draws the screen as a player stands in the portal and steps
 * out, the overlay's strength rising and falling by the target's `client.portalOverlay.curve`
 * (the simulation's `overlayStrengths`, shared with Try it); **Play** runs it once.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { overlayStrengths, readPortalOverlay, ticksToFull } from '@msm/sim';
import { useEffect, useId, useState } from 'react';
import { buttonClass } from '../../components/ui/Button';
import type { FormProblem } from '../../forms';
import { typingKey } from '../../forms/context';
import { IdField } from '../structures/pickers';
import { Section } from '../worldgen/parts';
import { asObject, pointerOf } from './blocks-items-model';
import { usePicture } from './FluidPicture';
import { CheckField, ProblemsAt } from './parts';

type JsonObject = { [key: string]: Json };

/** The curve without a target's facts (B1000: both targets). */
const FALLBACK_CURVE = { risePerTick: 0.0125, fallPerTick: 0.05, max: 0.8 } as const;
/** Ticks the preview stands in the portal before it steps out. */
export const PREVIEW_TICKS_INSIDE = 100;
/** Ticks the preview runs after stepping out. */
export const PREVIEW_TICKS_AFTER = 30;

const hex = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;

/** The overlay value after a change of its kind: vanilla (absent), none (`false`) or its own. */
export function withOverlayKind(kind: 'vanilla' | 'none' | 'own'): Json | undefined {
  if (kind === 'vanilla') return undefined;
  if (kind === 'none') return false;
  return { tint: 0x7f3fb2 };
}

/** The own overlay after setting one field (`undefined` removes it). */
export function withOverlayField(
  overlay: Json | undefined,
  key: string,
  value: Json | undefined,
): JsonObject {
  const out = { ...asObject(overlay) };
  if (value === undefined) delete out[key];
  else out[key] = value;
  return out;
}

/** The overlay in words. */
export function overlayWords(overlay: Json | undefined, ticksFull: number): string {
  const look = readPortalOverlay(overlay);
  if (look.kind === 'none') return 'No overlay, no wobble and no entry sound.';
  if (look.kind === 'vanilla') return 'The Nether portal’s purple swirl, wobble and entry sound.';
  const parts = [
    look.picture === undefined ? undefined : `the picture ${look.picture}`,
    look.tint === undefined ? undefined : `tinted ${hex(look.tint)}`,
    look.sound === undefined ? 'no entry sound' : `the sound ${look.sound} on entering`,
    look.wobble ? 'the wobble' : 'no wobble',
  ].filter((part): part is string => part !== undefined);
  return `Its own overlay: ${parts.join(', ')}. It is full after ${(ticksFull / 20).toFixed(1)} seconds in the portal.`;
}

/** Props of {@link PortalOverlaySection}. */
export interface PortalOverlaySectionProps {
  /** The `travel.overlay` value. */
  overlay: Json | undefined;
  target: Target;
  problems: readonly FormProblem[];
  suggest(registry: string, prefix: string): string[];
  /** Sets `travel.overlay` (`undefined` removes it), `typing` merging typed edits. */
  setOverlay(value: Json | undefined, typing?: string): void;
}

/** The overlay part; see the module comment. */
export function PortalOverlaySection(props: PortalOverlaySectionProps) {
  const { overlay, target, problems, suggest, setOverlay } = props;
  const look = readPortalOverlay(overlay);
  const facts = target.client?.portalOverlay;
  const curve = facts?.curve ?? FALLBACK_CURVE;
  const strengths = overlayStrengths(curve, PREVIEW_TICKS_INSIDE, PREVIEW_TICKS_AFTER);
  const [tick, setTick] = useState<number | null>(null);
  const tintId = useId();
  const picture = usePicture(look.picture ?? '');
  useEffect(() => {
    if (tick === null) return;
    if (tick >= strengths.length) {
      setTick(null);
      return;
    }
    const timer = setTimeout(() => setTick(tick + 1), 50);
    return () => clearTimeout(timer);
  }, [tick, strengths.length]);
  const shown = tick === null ? (look.kind === 'none' ? 0 : curve.max) : (strengths[tick] ?? 0);
  const own = asObject(overlay);
  const kind = look.kind;
  const at = (key?: string) => (
    <ProblemsAt
      problems={problems}
      pointer={pointerOf(key === undefined ? ['travel', 'overlay'] : ['travel', 'overlay', key])}
    />
  );
  const colour =
    look.kind === 'own' ? (look.tint === undefined ? undefined : hex(look.tint)) : '#7f3fb2';
  return (
    <Section title="Overlay" testId="portal-overlay">
      <fieldset className="flex flex-wrap gap-3 text-sm" data-testid="portal-overlay-kind">
        <legend className="text-muted text-xs">While a player stands in it</legend>
        {(
          [
            ['vanilla', 'The Nether portal’s'],
            ['none', 'None'],
            ['own', 'Its own'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex items-center gap-1">
            <input
              type="radio"
              name={`${tintId}-kind`}
              checked={kind === value}
              data-testid={`portal-overlay-kind-${value}`}
              onChange={() => setOverlay(withOverlayKind(value))}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-start gap-3">
        <div
          className="relative h-24 w-40 overflow-hidden rounded border border-border"
          style={{ background: 'linear-gradient(#86b0f5 50%, #6a8f4e 50%)' }}
          data-testid="portal-overlay-preview"
          data-strength={shown.toFixed(4)}
          role="img"
          aria-label={`The screen with the overlay at ${Math.round(shown * 100)}%`}
        >
          {kind !== 'none' && colour !== undefined && (
            <div className="absolute inset-0" style={{ backgroundColor: colour, opacity: shown }} />
          )}
          {kind === 'own' && picture !== null && (
            <img
              alt=""
              src={picture}
              className="absolute inset-0 size-full [image-rendering:pixelated]"
              style={{ opacity: shown, mixBlendMode: colour === undefined ? 'normal' : 'multiply' }}
            />
          )}
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            className={buttonClass}
            data-testid="portal-overlay-play"
            disabled={kind === 'none'}
            onClick={() => setTick(0)}
          >
            {tick === null ? 'Play' : 'Playing…'}
          </button>
          <p className="text-muted text-xs" data-testid="portal-overlay-tick">
            {tick === null
              ? 'Play stands in the portal for 5 seconds, then steps out.'
              : tick < PREVIEW_TICKS_INSIDE
                ? `In the portal: ${Math.round(shown * 100)}%`
                : `Stepped out: ${Math.round(shown * 100)}%`}
          </p>
        </div>
      </div>
      <p className="text-muted text-xs" data-testid="portal-overlay-words">
        {overlayWords(overlay, ticksToFull(curve))}
      </p>
      {kind === 'own' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end gap-2">
            <IdField
              className="w-72"
              label="Picture"
              value={typeof own.picture === 'string' ? own.picture : ''}
              registry="texture"
              suggest={suggest}
              testId="portal-overlay-picture"
              onCommit={(text) =>
                setOverlay(withOverlayField(overlay, 'picture', text === '' ? undefined : text))
              }
            />
            <CheckField
              label="Tinted"
              checked={typeof own.tint === 'number'}
              testId="portal-overlay-tint-on"
              onChange={(checked) =>
                setOverlay(withOverlayField(overlay, 'tint', checked ? 0x7f3fb2 : undefined))
              }
            />
            {typeof own.tint === 'number' && (
              <div className="flex min-w-0 flex-col gap-0.5 text-xs">
                <label htmlFor={tintId} className="text-muted">
                  Tint
                </label>
                <input
                  id={tintId}
                  type="color"
                  data-testid="portal-overlay-tint"
                  value={hex(own.tint)}
                  onChange={(event) => {
                    const tint = Number.parseInt(event.target.value.slice(1), 16);
                    if (Number.isFinite(tint)) {
                      setOverlay(
                        withOverlayField(overlay, 'tint', tint),
                        typingKey('/travel/overlay/tint'),
                      );
                    }
                  }}
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <IdField
              className="w-72"
              label="Entry sound"
              value={typeof own.sound === 'string' ? own.sound : ''}
              registry="sound_event"
              suggest={suggest}
              testId="portal-overlay-sound"
              onCommit={(text) =>
                setOverlay(withOverlayField(overlay, 'sound', text === '' ? undefined : text))
              }
            />
            <CheckField
              label="Wobble"
              checked={own.wobble === true}
              testId="portal-overlay-wobble"
              onChange={(checked) =>
                setOverlay(withOverlayField(overlay, 'wobble', checked ? true : undefined))
              }
            />
          </div>
          {['picture', 'tint', 'sound', 'wobble'].map((key) => (
            <span key={key}>{at(key)}</span>
          ))}
          <p className="text-muted text-xs">Its own overlay needs the Fabric mod jar.</p>
        </div>
      )}
      {at()}
    </Section>
  );
}

export default PortalOverlaySection;
