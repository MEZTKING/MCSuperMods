/**
 * **From one of my worlds** (ADR 0145 D4; B1126): a world of a known game folder, or one the user
 * points at with **Choose a world folder…** (a server's world too, its `_nether` and `_the_end`
 * folders beside it), a dimension, and a box by two corners or around a spot, dragged on the
 * top-down map. The size and D9's limits are said before the read; main's copy process reads the
 * box from the save by its path, and the review step takes it from there. What was chosen is
 * remembered for the project. While Play's game has the chosen world open, **Where I am standing
 * now** takes the player's place from Play's status (B1122, B1129b).
 *
 * @packageDocumentation
 */

import { lazy, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CopyBuildingReadWorldBoxAnswer,
  CopyBuildingVec3,
  CopyBuildingWorld,
  CopyBuildingWorldDetail,
} from '../../../../shared/copy-building';
import type { MsmBridge, PlayStatus } from '../../../../shared/platform';
import { Button } from '../../components/ui/Button';
import { useUiStore } from '../../store/ui-store';
import { answered, sentencesOf } from '../client';
import type { SourceStepProps } from '../sources';
import { field, Sentences, StartRow, useWork } from '../work';
import {
  aroundOf,
  type Box,
  boxAround,
  boxFromCorners,
  centreOf,
  chunkLines,
  chunksWord,
  dimensionName,
  type HeightsMap,
  limitLines,
  mapCovers,
  mapRadiusFor,
  memoryKey,
  noteChosen,
  parseMemory,
  parseWhole,
  sizeLine,
  TOO_OLD,
  type WorldMemory,
  worldsFor,
} from './box-model';

/** The map is its own chunk, loaded with the first map read (it keeps this chunk under 15 KB). */
const HeightsMapView = lazy(() => import('./HeightsMap'));

const drawing = <p className="m-0 text-muted text-sm">Drawing the map around the box…</p>;

const load = (key: string): WorldMemory => {
  try {
    return parseMemory(window.localStorage.getItem(key));
  } catch {
    return parseMemory(null);
  }
};

/** A whole-number field that keeps what is being typed until it is a number. */
function Whole(props: { label: string; value: number; onChange(n: number): void; testId: string }) {
  const [text, setText] = useState(String(props.value));
  useEffect(() => {
    if (parseWhole(text) !== props.value) setText(String(props.value));
  }, [props.value]);
  return (
    <label className="flex items-center gap-1 text-sm">
      {props.label}
      <input
        className={`${field} w-20`}
        inputMode="numeric"
        value={text}
        data-testid={props.testId}
        onChange={(event) => {
          setText(event.target.value);
          const n = parseWhole(event.target.value);
          if (n !== null) props.onChange(n);
        }}
      />
    </label>
  );
}

const Line = (props: { children: ReactNode; error?: boolean; testId?: string }) => (
  <p className={`m-0 text-sm${props.error ? ' text-error' : ''}`} data-testid={props.testId}>
    {props.children}
  </p>
);

/** A labelled row of fields. */
const Row = (props: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="text-sm">{props.label}</span>
    {props.children}
  </div>
);

const XYZ: [string, string, string] = ['X', 'Y', 'Z'];

/** Three fields, X Y Z or wide, high, deep. */
function Three(props: {
  names: [string, string, string];
  value: CopyBuildingVec3;
  onChange(value: CopyBuildingVec3): void;
  testId: string;
}) {
  return (
    <>
      {props.names.map((name, axis) => (
        <Whole
          key={name}
          label={name}
          value={props.value[axis] as number}
          testId={`${props.testId}-${axis}`}
          onChange={(n) => {
            const next: CopyBuildingVec3 = [...props.value];
            next[axis] = n;
            props.onChange(next);
          }}
        />
      ))}
    </>
  );
}

export default function FromWorld(props: SourceStepProps) {
  const { client, onCopy } = props;
  const project = useUiStore((state) => state.snapshot?.root ?? '');
  const key = memoryKey(project);
  const [memory, setMemory] = useState(() => load(key));
  const [all, setAll] = useState<CopyBuildingWorld[] | null>(null);
  const [detail, setDetail] = useState<CopyBuildingWorldDetail | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [map, setMap] = useState<{ of: string; map: HeightsMap } | null>(null);
  const work = useWork();
  const asked = useRef(0);
  const [play, setPlay] = useState<PlayStatus | null>(null);
  useEffect(() => {
    const bridge = (window.msm as Partial<MsmBridge> | undefined)?.play;
    if (bridge === undefined) return;
    const take = (status: PlayStatus) => {
      if (status.targetId === client.targetId) setPlay(status);
    };
    bridge.status(client.targetId).then(take, () => {});
    return bridge.onStatus(take);
  }, [client.targetId]);

  const change = (next: Partial<WorldMemory>) => setMemory((old) => ({ ...old, ...next }));
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(memory));
    } catch {
      // Not kept: the step still works.
    }
  }, [key, memory]);

  const worlds = useMemo(() => (all === null ? null : worldsFor(project, all)), [all, project]);
  const world = worlds?.find((one) => one.id === memory.world) ?? null;
  const box: Box =
    memory.mode === 'around'
      ? boxAround(memory.around)
      : boxFromCorners(memory.corners.from, memory.corners.to);
  const limits = limitLines(box);
  // Play's world as `place-model`'s `isPlayWorld` tells it (not imported: its chunk is B1129's).
  const standing =
    world !== null &&
    play?.player !== undefined &&
    play.world === world.folder &&
    (world.gameFolder?.id === 'msm-play' || world.gameFolder?.name === play.instanceName)
      ? play.player
      : null;

  const open = async (id: string, given?: CopyBuildingWorldDetail) => {
    setNotes([]);
    try {
      const found =
        given ??
        (await client.platform.listWorldBox({ targetId: client.targetId, world: id })).detail;
      if (found === undefined) {
        setDetail(null);
        setNotes(['This world cannot be found any more.']);
        return;
      }
      setDetail(found);
      setMemory((old) => ({
        ...old,
        world: id,
        chosenName: found.gameFolder === null ? found.folder : null,
        dimension: found.dimensions.includes(old.dimension)
          ? old.dimension
          : (found.dimensions[0] ?? old.dimension),
      }));
    } catch (error) {
      setNotes(sentencesOf(error));
    }
  };

  useEffect(() => {
    void client.platform.listWorldBox({ targetId: client.targetId }).then(
      (answer) => {
        setAll(answer.worlds);
        const seen = worldsFor(project, answer.worlds);
        const kept = seen.find((one) => one.id === memory.world && one.readable);
        if (kept !== undefined) void open(kept.id);
      },
      (error: unknown) => {
        setAll([]);
        setNotes(sentencesOf(error));
      },
    );
  }, []);

  const chooseFolder = async () => {
    setNotes([]);
    try {
      const answer = await client.platform.listWorldBox({
        targetId: client.targetId,
        chooseFolder: true,
      });
      setAll(answer.worlds);
      if (answer.refused !== undefined) setNotes([answer.refused]);
      if (answer.chosen == null) return;
      noteChosen(project, answer.chosen);
      await open(answer.chosen, answer.detail);
    } catch (error) {
      setNotes(sentencesOf(error));
    }
  };

  // The map follows the box: read again when the box leaves it, the world or dimension changes.
  const mapOf = detail === null ? '' : `${detail.id}|${memory.dimension}`;
  const shown = map !== null && map.of === mapOf ? map.map : null;
  const covered = mapCovers(shown, box);
  useEffect(() => {
    if (detail === null || !detail.readable || covered) return;
    const seq = ++asked.current;
    const timer = setTimeout(() => {
      void client.platform
        .readHeights({
          session: client.session,
          targetId: client.targetId,
          world: detail.id,
          dimension: memory.dimension,
          centre: centreOf(box),
          radius: mapRadiusFor(box),
        })
        .then(
          (answer) => {
            if (seq !== asked.current) return;
            if (answer.ok) {
              setMap({ of: mapOf, map: answer });
            } else setNotes(answer.problems.map((one) => one.message));
          },
          (error: unknown) => {
            if (seq === asked.current) setNotes(sentencesOf(error));
          },
        );
    }, 250);
    return () => clearTimeout(timer);
  }, [mapOf, covered, box.min.join(), box.max.join()]);

  const move = (dx: number, dz: number) =>
    setMemory((old) => {
      if (old.mode === 'around') {
        const [x, y, z] = old.around.spot;
        return { ...old, around: { ...old.around, spot: [x + dx, y, z + dz] } };
      }
      const shift = (v: CopyBuildingVec3): CopyBuildingVec3 => [v[0] + dx, v[1], v[2] + dz];
      return { ...old, corners: { from: shift(old.corners.from), to: shift(old.corners.to) } };
    });

  const setMode = (mode: WorldMemory['mode']) => {
    if (mode === memory.mode) return;
    if (mode === 'corners') change({ mode, corners: { from: box.min, to: box.max } });
    else change({ mode, around: aroundOf(box, memory.around.below) });
  };

  const copy = () =>
    work.run('Reading the box from the save…', async () => {
      if (detail === null) return;
      const answer = answered<CopyBuildingReadWorldBoxAnswer>(
        await client.platform.readWorldBox({
          session: client.session,
          targetId: client.targetId,
          ...client.context(),
          world: detail.id,
          dimension: memory.dimension,
          from: box.min,
          to: box.max,
        }),
      );
      if (!('copy' in answer)) return;
      const { report } = answer;
      const lines = [
        `Copied from ${detail.name}, ${dimensionName(memory.dimension)}, at ${report.origin.join(' ')} (${chunksWord(report.chunks.read)} read).`,
      ];
      const { missing, notFull } = report.chunks;
      if (missing > 0) lines.push(`Never made, so empty: ${chunksWord(missing)}.`);
      if (notFull > 0) lines.push(`Not finished, copied as they are: ${chunksWord(notFull)}.`);
      if (report.entitiesLeft > 0) {
        lines.push(`${report.entitiesLeft} mobs and dropped items were left behind.`);
      }
      if (detail.open !== 'closed') lines.push('It was read as the game last saved it.');
      onCopy({
        copy: answer.copy,
        panel: () => (
          <ul className="m-0 pl-5 text-sm" data-testid="copy-building-world-report">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ),
      });
    });

  const forgotten =
    memory.world !== null && world === null && memory.chosenName !== null && worlds !== null
      ? `Choose the folder ${memory.chosenName} again to copy from it.`
      : null;
  const groups = useMemo(() => {
    const out = new Map<string, CopyBuildingWorld[]>();
    for (const one of worlds ?? []) {
      const name = one.gameFolder?.name ?? 'Folders you chose';
      out.set(name, [...(out.get(name) ?? []), one]);
    }
    return [...out];
  }, [worlds]);

  return (
    <div className="flex flex-col gap-2" data-testid="copy-building-world">
      {props.notice !== undefined && <Line>{props.notice}</Line>}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm">
          World
          <select
            className={field}
            value={world?.id ?? ''}
            data-testid="copy-building-world-select"
            disabled={worlds === null}
            onChange={(event) => void open(event.target.value)}
          >
            <option value="" disabled>
              Choose a world
            </option>
            {groups.map(([group, list]) => (
              <optgroup key={group} label={group}>
                {list.map((one) => (
                  <option key={one.id} value={one.id} disabled={!one.readable}>
                    {one.name}
                    {one.versionName === null ? '' : `, ${one.versionName}`}
                    {one.readable ? '' : ' (too old)'}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <Button onClick={() => void chooseFolder()} data-testid="copy-building-choose-folder">
          Choose a world folder…
        </Button>
        {detail !== null && (
          <label className="flex items-center gap-1 text-sm">
            Dimension
            <select
              className={field}
              value={memory.dimension}
              data-testid="copy-building-dimension"
              onChange={(event) => change({ dimension: event.target.value })}
            >
              {detail.dimensions.map((id) => (
                <option key={id} value={id}>
                  {dimensionName(id)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="m-0 text-muted text-xs">
        A server’s world works too: choose the folder named in its level-name (its _nether and
        _the_end folders are read with it).
      </p>
      {worlds !== null && worlds.length === 0 && (
        <Line>
          No worlds found. Set up your Minecraft folder or launcher in Settings, or choose a world
          folder.
        </Line>
      )}
      {forgotten !== null && <Line>{forgotten}</Line>}
      {worlds?.some((one) => !one.readable) && <Line>Worlds marked too old: {TOO_OLD}</Line>}
      {detail !== null && detail.open !== 'closed' && (
        <Line testId="copy-building-world-open">
          {detail.open === 'open'
            ? 'Minecraft has this world open'
            : 'Minecraft may have this world open'}
          : it is read as the game last saved it.
        </Line>
      )}
      <Sentences lines={notes} />

      {detail?.readable && (
        <>
          <fieldset className="flex flex-col gap-2 rounded border border-border p-2">
            <legend className="px-1 text-sm">The box to copy</legend>
            <div className="flex gap-3 text-sm">
              {(
                [
                  ['around', 'Around a spot'],
                  ['corners', 'Two corners'],
                ] as const
              ).map(([mode, label]) => (
                <label key={mode} className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="copy-building-box"
                    checked={memory.mode === mode}
                    onChange={() => setMode(mode)}
                    data-testid={`copy-building-box-${mode}`}
                  />
                  {label}
                </label>
              ))}
            </div>
            {memory.mode === 'around' ? (
              <>
                <Row label="Spot">
                  <Three
                    names={XYZ}
                    value={memory.around.spot}
                    testId="copy-building-spot"
                    onChange={(spot) => change({ around: { ...memory.around, spot } })}
                  />
                  <Button
                    disabled={detail.player === null}
                    data-testid="copy-building-where-i-stood"
                    onClick={() => {
                      const player = detail.player;
                      if (player === null) return;
                      change({
                        around: { ...memory.around, spot: player.pos },
                        ...(detail.dimensions.includes(player.dimension)
                          ? { dimension: player.dimension }
                          : {}),
                      });
                    }}
                  >
                    Where I stood when the game last saved
                  </Button>
                  {standing !== null && (
                    <Button
                      data-testid="copy-building-standing"
                      onClick={() =>
                        change({
                          around: {
                            ...memory.around,
                            spot: [standing.x, standing.y, standing.z].map(
                              Math.floor,
                            ) as CopyBuildingVec3,
                          },
                          ...(detail.dimensions.includes(standing.dimension)
                            ? { dimension: standing.dimension }
                            : {}),
                        })
                      }
                    >
                      Where I am standing now
                    </Button>
                  )}
                </Row>
                <Row label="Size">
                  <Three
                    names={['Wide', 'High', 'Deep']}
                    value={memory.around.size}
                    testId="copy-building-size"
                    onChange={(size) => change({ around: { ...memory.around, size } })}
                  />
                  <Whole
                    label="Below the spot"
                    value={memory.around.below}
                    testId="copy-building-below"
                    onChange={(below) =>
                      change({ around: { ...memory.around, below: Math.max(0, below) } })
                    }
                  />
                </Row>
              </>
            ) : (
              (['from', 'to'] as const).map((end) => (
                <Row key={end} label={end === 'from' ? 'One corner' : 'The other corner'}>
                  <Three
                    names={XYZ}
                    value={memory.corners[end]}
                    testId={`copy-building-${end}`}
                    onChange={(at) => change({ corners: { ...memory.corners, [end]: at } })}
                  />
                </Row>
              ))
            )}
          </fieldset>
          {shown === null ? (
            drawing
          ) : (
            <Suspense fallback={drawing}>
              <HeightsMapView
                map={shown}
                box={box}
                label={`Map of ${detail.name} around the box, ${dimensionName(memory.dimension)}`}
                onMove={move}
                onPoint={(x, z) => {
                  const c = centreOf(box);
                  move(x - c.x, z - c.z);
                }}
              />
            </Suspense>
          )}
          <Line testId="copy-building-world-size">
            {sizeLine(box)} {limits.note}
          </Line>
          {shown !== null && chunkLines(shown, box).map((line) => <Line key={line}>{line}</Line>)}
          {limits.refusal !== null && <Line error>{limits.refusal}</Line>}
          {limits.refusal === null && (
            <StartRow
              work={work}
              label="Copy this box"
              testId="copy-building-read-box"
              onStart={() => void copy()}
            >
              <Button onClick={() => void client.cancel()}>Stop</Button>
            </StartRow>
          )}
        </>
      )}
    </div>
  );
}
