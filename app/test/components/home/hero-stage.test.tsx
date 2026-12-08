// @vitest-environment happy-dom
/**
 * The hero's stage (ADR 0143 D6; B1059) with a stand-in clip view, a fake environment and a
 * stand-in codec: it plays the first Featured clip with its title and Make this; five thumbnails
 * as one Tab stop that switch it with the arrow keys; the 12-second turn, held by the pointer
 * and focus; stills (no clip, no turn) under reduced motion, with the setting off and without
 * WebGL; a card the user asks for takes the one clip on Home and the stage shows a still until
 * it lets go; a card that plays only for being in view yields to the stage.
 */

import type { ExampleProject } from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HeroStage,
  type HeroStageProps,
  STAGE_TURN_MS,
  stageKeyIndex,
  stagePlays,
} from '../../../src/renderer/src/components/home/gallery/HeroStage';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import type { ClipViewProps } from '../../../src/renderer/src/showcase/ClipView';
import type { ShowcaseClip } from '../../../src/renderer/src/showcase/clip';
import { clearDrawnStills, type StillCodec } from '../../../src/renderer/src/showcase/drawn-still';
import {
  createHomeLive,
  type DatedClaim,
  homeLiveOwner,
} from '../../../src/renderer/src/showcase/home-live';
import type { LiveClipEnvironment } from '../../../src/renderer/src/showcase/live-clip';
import { SHOWCASES } from '../../../src/renderer/src/showcase/showcases';
import { clearStills } from '../../../src/renderer/src/showcase/still-cache';
import { exampleById, TARGETS, theRegistry } from '../showcase/showcase-fixture';

const woodSet = SHOWCASES[0] as ShowcaseClip;
const ids = ['wood-set', 'two', 'three', 'four', 'five', 'six'];
const clips: ShowcaseClip[] = ids.map((id, at) =>
  at === 0 ? woodSet : { ...woodSet, id, title: `Clip ${at + 1}` },
);
const examples: ExampleProject[] = [exampleById('example_msm_wood_set')];
const target = TARGETS[0];
if (target === undefined) throw new Error('no target');

const mounted = new Set<string>();
function FakeClipView(props: ClipViewProps) {
  useEffect(() => {
    mounted.add(props.clip.id);
    return () => {
      mounted.delete(props.clip.id);
    };
  }, [props.clip.id]);
  return <span data-testid={`live-${props.clip.id}`} />;
}

const codec: StillCodec = {
  decode: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray([9, 9, 9, 255]) }),
  encode: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
};

function environment(start: { reducedMotion?: boolean } = {}): LiveClipEnvironment {
  return {
    reducedMotion: () => start.reducedMotion ?? false,
    onReducedMotion: () => () => {},
    windowShown: () => true,
    onWindowShown: () => () => {},
    watchInView: (elements, listener) => {
      listener(new Set(elements.keys()));
      return () => {};
    },
  };
}

function stage(extra: Partial<HeroStageProps> = {}) {
  const onMake = vi.fn();
  const onSeeExample = vi.fn();
  const utils = render(
    <HeroStage
      clips={clips}
      examples={examples}
      target={target as NonNullable<typeof target>}
      deps={{ registry: theRegistry(), plugins: builtInPlugins }}
      onMake={onMake}
      onSeeExample={onSeeExample}
      environment={environment()}
      webgl
      clipView={FakeClipView}
      codec={codec}
      live={null}
      {...extra}
    />,
  );
  return { ...utils, onMake, onSeeExample };
}

beforeEach(() => {
  clearDrawnStills();
  clearStills();
});

afterEach(() => {
  cleanup();
  mounted.clear();
  vi.useRealTimers();
});

describe("Home's hero stage", () => {
  it('plays the first Featured clip with its title and Make this', async () => {
    const { onMake } = stage();
    const root = screen.getByTestId('home-stage');
    expect(root.getAttribute('data-live')).toBe('true');
    expect(await screen.findByTestId('live-wood-set')).toBeTruthy();
    expect(screen.getByTestId('home-stage-title').textContent).toBe(woodSet.title);
    fireEvent.click(screen.getByTestId('home-stage-make'));
    expect(onMake).toHaveBeenCalledWith(woodSet);
  });

  it('has five thumbnails, one Tab stop, that switch the clip with the arrow keys', async () => {
    stage();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(5);
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tabs[0] as HTMLElement, { key: 'ArrowRight' });
    expect(screen.getByTestId('home-stage').getAttribute('data-clip')).toBe('two');
    expect(await screen.findByTestId('live-two')).toBeTruthy();
    expect(mounted.size).toBe(1);
    fireEvent.keyDown(screen.getAllByRole('tab')[1] as HTMLElement, { key: 'End' });
    expect(screen.getByTestId('home-stage').getAttribute('data-clip')).toBe('five');
    fireEvent.click(screen.getByTestId('home-stage-tab-three'));
    expect(screen.getByTestId('home-stage').getAttribute('data-clip')).toBe('three');
  });

  it('turns to the next clip every 12 seconds unless the pointer or focus holds it', () => {
    vi.useFakeTimers();
    stage();
    const root = screen.getByTestId('home-stage');
    act(() => vi.advanceTimersByTime(STAGE_TURN_MS));
    expect(root.getAttribute('data-clip')).toBe('two');
    fireEvent.pointerEnter(root);
    act(() => vi.advanceTimersByTime(STAGE_TURN_MS * 2));
    expect(root.getAttribute('data-clip')).toBe('two');
    fireEvent.pointerLeave(root);
    act(() => vi.advanceTimersByTime(STAGE_TURN_MS));
    expect(root.getAttribute('data-clip')).toBe('three');
    fireEvent.focus(screen.getByTestId('home-stage-make'));
    act(() => vi.advanceTimersByTime(STAGE_TURN_MS * 2));
    expect(root.getAttribute('data-clip')).toBe('three');
  });

  it('shows stills and runs no turn under reduced motion, with the setting off and without WebGL', () => {
    vi.useFakeTimers();
    for (const extra of [
      { environment: environment({ reducedMotion: true }) },
      { playClips: false },
      { webgl: false },
      { visible: false },
    ] satisfies Partial<HeroStageProps>[]) {
      stage(extra);
      const root = screen.getByTestId('home-stage');
      expect(root.getAttribute('data-live')).toBe('false');
      act(() => vi.advanceTimersByTime(STAGE_TURN_MS * 2));
      expect(root.getAttribute('data-clip')).toBe('wood-set');
      expect(mounted.size).toBe(0);
      cleanup();
    }
  });

  it('gives the clip to a card the user asks for, and takes it back when it lets go', async () => {
    const live = createHomeLive();
    stage({ live });
    expect(await screen.findByTestId('live-wood-set')).toBeTruthy();
    // A card in view that would play by itself yields to the stage.
    act(() => live.report('featured', { id: 'pet', by: 'self' }));
    expect(screen.getByTestId('home-stage').getAttribute('data-live')).toBe('true');
    // A hovered card takes it: the stage stills.
    act(() => live.report('gallery', { id: 'b', by: 'user' }));
    expect(screen.getByTestId('home-stage').getAttribute('data-live')).toBe('false');
    expect(mounted.size).toBe(0);
    act(() => live.report('gallery', null));
    expect(screen.getByTestId('home-stage').getAttribute('data-live')).toBe('true');
    expect(await screen.findByTestId('live-wood-set')).toBeTruthy();
  });
});

describe('the stage in the shared choice', () => {
  it('ranks the user over the stage over a card in view', () => {
    const claims = new Map<string, DatedClaim>([
      ['featured', { id: 'a', by: 'self', at: 2 }],
      ['stage', { id: 'b', by: 'stage', at: 1 }],
    ]);
    expect(homeLiveOwner(claims)).toBe('stage');
    claims.set('gallery', { id: 'c', by: 'user', at: 0 });
    expect(homeLiveOwner(claims)).toBe('gallery');
  });

  it('plays only when nothing stops it, and the keys move round the five', () => {
    const on = {
      setting: true,
      reducedMotion: false,
      windowShown: true,
      webgl: true,
      visible: true,
      inView: true,
    };
    expect(stagePlays(on)).toBe(true);
    for (const key of Object.keys(on) as (keyof typeof on)[]) {
      expect(stagePlays({ ...on, [key]: key === 'reducedMotion' })).toBe(false);
    }
    expect(stageKeyIndex('ArrowRight', 4, 5)).toBe(0);
    expect(stageKeyIndex('ArrowLeft', 0, 5)).toBe(4);
    expect(stageKeyIndex('Home', 3, 5)).toBe(0);
    expect(stageKeyIndex('End', 0, 5)).toBe(4);
    expect(stageKeyIndex('a', 0, 5)).toBeNull();
  });
});
