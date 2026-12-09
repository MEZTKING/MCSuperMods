/**
 * Chips and sound captions over Try it's picture (ADR 0085 D6, L13; B398). Chips about the player
 * sit above the hotbar, where the game shows its own messages; chips about a mob are placed over
 * that mob through the camera each frame (ADR 0147 D13, B1173: the mob pass notes the camera on
 * the mob field), and sit at the top of the picture with the mob's name while the mob is out of
 * sight. Captions list the sounds that just played at the top right, as the game's subtitles list
 * them; a Minecraft sound says it plays only in the game.
 *
 * Drawing only: the chips and captions come from `effects.ts`. Part of the lazy Try it chunk.
 */

import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { type ShownCaption, type ShownChip, VANILLA_SOUND_NOTE } from './effects';
import type { MobField } from './render/mobs';
import { interpolatedPosition, projectPoint } from './render/mobs';
import { useTryItStore } from './tryit-store';

/** Props of {@link Chips}. */
export interface ChipsProps {
  chips: readonly ShownChip[];
  captions: readonly ShownCaption[];
  /** A mob's name by its entity id, or `undefined` when it is gone. */
  mobName(entity: number): string | undefined;
  /** The mobs the canvas draws; absent: the store's area's. */
  mobs?: MobField | null;
  /** The partial tick, 0..1 (absent: 0). */
  partialTick?: () => number;
}

/** How far above a mob's hitbox a chip stands, in blocks (over its name plate). */
export const CHIP_LIFT = 1.1;

/**
 * Where a chip about `entity` goes on the picture, in CSS pixels from its top left: over the
 * mob's head through the camera the mob pass last drew with; `null` when the mob is gone, out of
 * sight or not drawn yet.
 */
export function chipPlace(
  mobs: MobField | null,
  entity: number,
  alpha = 0,
): { x: number; y: number } | null {
  const frame = mobs?.frame ?? null;
  const snapshot = mobs?.snapshots().find((one) => one.id === entity);
  if (mobs === null || mobs === undefined || frame === null || snapshot === undefined) return null;
  const height = mobs.entity(snapshot.type)?.height ?? 1.8;
  const feet = interpolatedPosition(snapshot, alpha);
  return projectPoint(
    frame.clip,
    { x: feet.x, y: feet.y + height + CHIP_LIFT, z: feet.z },
    frame.width,
    frame.height,
  );
}

/** Keeps the mob chips over their mobs each frame while there are any (see the module comment). */
function usePlacedChips(
  list: React.RefObject<HTMLUListElement | null>,
  props: Pick<ChipsProps, 'mobs' | 'partialTick'>,
  count: number,
): void {
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (count === 0 || typeof requestAnimationFrame !== 'function') return;
    let handle = 0;
    const place = () => {
      const host = list.current;
      if (host !== null) {
        const mobs = latest.current.mobs ?? useTryItStore.getState().area?.mobField ?? null;
        const alpha = latest.current.partialTick?.() ?? 0;
        for (const item of host.children) {
          const element = item as HTMLElement;
          const entity = Number(element.dataset.entity);
          const at = Number.isNaN(entity) ? null : chipPlace(mobs, entity, alpha);
          if (at === null) {
            if (element.dataset.placed === 'over') {
              element.style.cssText = '';
              element.dataset.placed = 'top';
            }
            continue;
          }
          // Placed against the list (itself placed and turned over the picture).
          const picture = host.offsetParent?.getBoundingClientRect();
          const own = host.getBoundingClientRect();
          element.dataset.placed = 'over';
          element.style.position = 'absolute';
          element.style.left = `${(picture?.left ?? own.left) + at.x - own.left}px`;
          element.style.top = `${(picture?.top ?? own.top) + at.y - own.top}px`;
          element.style.transform = 'translate(-50%, -100%)';
          element.style.whiteSpace = 'nowrap';
        }
      }
      handle = requestAnimationFrame(place);
    };
    handle = requestAnimationFrame(place);
    return () => cancelAnimationFrame(handle);
  }, [count, list]);
}

/** The chips and captions; see the module comment. */
export function Chips(props: ChipsProps) {
  const playerChips = props.chips.filter((chip) => chip.target === 'player');
  const mobChips = props.chips.filter((chip) => chip.target !== 'player');
  const mobList = useRef<HTMLUListElement>(null);
  usePlacedChips(mobList, props, mobChips.length);
  return (
    <>
      {mobChips.length > 0 && (
        <ul
          ref={mobList}
          aria-label="About the mobs"
          className="pointer-events-none absolute top-2 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1"
        >
          {mobChips.map((chip) => {
            const name = typeof chip.target === 'number' ? props.mobName(chip.target) : undefined;
            return (
              <li
                key={chip.serial}
                data-testid="tryit-chip-mob"
                data-entity={typeof chip.target === 'number' ? chip.target : undefined}
                data-placed="top"
                className="rounded bg-panel/90 px-2 py-0.5 text-xs shadow"
              >
                {name === undefined ? chip.text : `${name}: ${chip.text}`}
              </li>
            );
          })}
        </ul>
      )}
      {playerChips.length > 0 && (
        <ul
          aria-label="About you"
          className="pointer-events-none absolute bottom-16 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1"
        >
          {playerChips.map((chip) => (
            <li
              key={chip.serial}
              data-testid="tryit-chip"
              className="rounded bg-panel/90 px-2 py-0.5 text-sm shadow"
            >
              {chip.text}
            </li>
          ))}
        </ul>
      )}
      {props.captions.length > 0 && (
        <ul
          aria-label="Sounds"
          className="pointer-events-none absolute top-2 right-2 z-10 flex max-w-[45%] flex-col items-end gap-0.5"
        >
          {props.captions.map((caption) => (
            <li
              key={caption.id}
              data-testid="tryit-caption"
              data-played={caption.played ? 'true' : 'false'}
              title={caption.note}
              className="flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-xs text-white"
            >
              {caption.played ? (
                <Volume2 size={12} aria-hidden />
              ) : (
                <VolumeX size={12} aria-hidden />
              )}
              <span>{caption.text}</span>
              {caption.note !== undefined && (
                <span className="text-white/70">
                  ({caption.note === VANILLA_SOUND_NOTE ? 'plays in the game only' : caption.note})
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
