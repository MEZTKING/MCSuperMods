/**
 * The showroom's groups of cards (plan brief B907, F4 and F5): the seven groups in the library's
 * order (`REDSTONE_SHOWROOM_GROUPS`), each a heading over its contraptions' cards; a group a
 * plugin adds contraptions to with no title of the library's comes last under its own words.
 *
 * At most one card plays its clip, chosen by the Showcase's own policy (ADR 0118 D6, D8;
 * `showcase/live-clip.ts` `chooseLiveClip`): the card under the pointer, else the one with
 * keyboard focus, else the one whose picture was pressed, else the first fully in view; with
 * reduced motion, with **Play showcase clips** off or after **Pause clips**, only a pressed card
 * plays. The clips are drawn without WebGL ({@link ContraptionPicture}), so the policy's WebGL
 * test always passes here.
 *
 * Test ids: `redstone-groups`, `redstone-group-<group>`, `redstone-pause`, and the cards'.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import { REDSTONE_PLACE_SENSITIVE_IDS, REDSTONE_SHOWROOM_GROUPS } from '@msm/plugin-library';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import {
  browserLiveEnvironment,
  cardUnder,
  chooseLiveClip,
  type LiveClipEnvironment,
} from '../showcase/live-clip';
import { ContraptionCard } from './ContraptionCard';
import type { ShowroomContraption } from './contraption-run';

/** One group with its contraptions, in order. */
export interface ShowroomGroup {
  readonly id: string;
  readonly title: string;
  readonly contraptions: readonly ShowroomContraption[];
}

/** A group id in words, for a group the library has no title for. */
const groupWords = (id: string): string => {
  const words = id.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The contraptions by group, in the showroom's order; empty groups are left out. */
export function groupContraptions(contraptions: readonly ShowroomContraption[]): ShowroomGroup[] {
  const order = REDSTONE_SHOWROOM_GROUPS.map((group) => group.id as string);
  const ids = [...order];
  for (const one of contraptions) if (!ids.includes(one.entry.group)) ids.push(one.entry.group);
  return ids.flatMap((id) => {
    const members = contraptions.filter((one) => one.entry.group === id);
    if (members.length === 0) return [];
    const title =
      REDSTONE_SHOWROOM_GROUPS.find((group) => group.id === id)?.title ?? groupWords(id);
    return [{ id, title, contraptions: members }];
  });
}

const NONE: ReadonlySet<string> = new Set();

/** Props of {@link ShowroomGroups}. */
export interface ShowroomGroupsProps {
  readonly groups: readonly ShowroomGroup[];
  readonly target: Target;
  /** The setting **Play showcase clips** (default on). */
  readonly playClips?: boolean;
  /** False while another view covers the showroom (default true). */
  readonly visible?: boolean;
  readonly onSee: (example: ExampleProject) => void;
  readonly onPut: (example: ExampleProject) => void;
  /** Test hook: the browser's media query, window and in-view observer. */
  readonly environment?: LiveClipEnvironment;
}

/** The groups (see the file's comment). */
export function ShowroomGroups(props: ShowroomGroupsProps) {
  const { groups, target } = props;
  const environment = useMemo(
    () => props.environment ?? browserLiveEnvironment(),
    [props.environment],
  );
  const ids = useMemo(
    () => groups.flatMap((group) => group.contraptions.map((one) => one.example.id)),
    [groups],
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [requested, setRequested] = useState<string | null>(null);
  const [stopped, setStopped] = useState<ReadonlySet<string>>(NONE);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState<ReadonlySet<string>>(NONE);
  const [reducedMotion, setReducedMotion] = useState(() => environment.reducedMotion());
  const [windowShown, setWindowShown] = useState(() => environment.windowShown());

  useEffect(() => {
    setReducedMotion(environment.reducedMotion());
    setWindowShown(environment.windowShown());
    const stopMotion = environment.onReducedMotion(() =>
      setReducedMotion(environment.reducedMotion()),
    );
    const stopShown = environment.onWindowShown(() => setWindowShown(environment.windowShown()));
    return () => {
      stopMotion();
      stopShown();
    };
  }, [environment]);

  // The hovered card, from the document's pointer events (as the showcase gallery finds it).
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const section = root.current;
    if (section === null) return;
    const doc = section.ownerDocument;
    const onOver = (event: Event): void => setHovered(cardUnder(event.target, section));
    const onOut = (event: Event): void => {
      if ((event as MouseEvent).relatedTarget === null) setHovered(null);
    };
    doc.addEventListener('pointerover', onOver);
    doc.addEventListener('pointerout', onOut);
    return () => {
      doc.removeEventListener('pointerover', onOver);
      doc.removeEventListener('pointerout', onOut);
    };
  }, []);

  const elements = useRef(new Map<string, Element>());
  const refFor = useCallback(
    (id: string) => (element: HTMLLIElement | null) => {
      if (element === null) elements.current.delete(id);
      else elements.current.set(id, element);
    },
    [],
  );
  const idsKey = ids.join('\n');
  useEffect(() => {
    const watched = new Map(elements.current);
    return environment.watchInView(watched, (seen) => setInView(seen));
  }, [environment, idsKey]);

  const live = chooseLiveClip({
    cards: ids,
    hovered,
    focused,
    requested,
    inView,
    stopped,
    // The clips are drawn without WebGL.
    webgl: true,
    reducedMotion,
    setting: props.playClips ?? true,
    paused,
    windowShown,
    visible: props.visible ?? true,
  });

  const toggle = (id: string): void => {
    if (id === live) {
      setStopped((before) => new Set([...before, id]));
      if (requested === id) setRequested(null);
      return;
    }
    setStopped((before) => {
      if (!before.has(id)) return before;
      const next = new Set(before);
      next.delete(id);
      return next;
    });
    setRequested(id);
  };

  const placeSensitive = new Set(REDSTONE_PLACE_SENSITIVE_IDS);
  return (
    <div ref={root} className="flex flex-col gap-4" data-testid="redstone-groups">
      <div className="flex items-center gap-2">
        <Button
          data-testid="redstone-pause"
          aria-pressed={paused}
          onClick={() => setPaused((before) => !before)}
        >
          {paused ? 'Play clips' : 'Pause clips'}
        </Button>
        {reducedMotion && (
          <span className="text-muted text-xs">
            Your computer asks for less motion: press a picture to play it once.
          </span>
        )}
      </div>
      {groups.map((group) => (
        <section
          key={group.id}
          aria-label={group.title}
          className="flex flex-col gap-2"
          data-testid={`redstone-group-${group.id}`}
        >
          <h2 className="font-semibold text-base">{group.title}</h2>
          <ul className="flex flex-wrap gap-3">
            {group.contraptions.map(({ example }) => (
              <ContraptionCard
                key={example.id}
                example={example}
                target={target}
                live={live === example.id}
                placeSensitive={placeSensitive.has(example.id)}
                cardRef={refFor(example.id)}
                onTogglePlay={() => toggle(example.id)}
                onFocusChange={(inside) =>
                  setFocused((before) =>
                    inside ? example.id : before === example.id ? null : before,
                  )
                }
                onSee={() => props.onSee(example)}
                onPut={() => props.onPut(example)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
