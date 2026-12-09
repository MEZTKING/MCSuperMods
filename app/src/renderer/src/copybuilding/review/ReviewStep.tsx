/**
 * The review step (ADR 0145 D7, D13, A8; B1125): every source ends here. The building view
 * shows the copy in block colours and follows each setting (**Turn**, **Mirror**, **Trim empty
 * edges**, **Use instead…**, a model's size and blocks): a new walk through `mesh` starts at
 * once and the view keeps the old picture until the first new piece arrives, with a progress
 * line above one piece. **Move the spot** marks the block that lands on the chosen spot.
 * **Blocks that change** names every block this Minecraft lacks, a property it lacks included
 * (`bad_state`), with what is used instead and why. **Add to project** adds the building and its
 * pieces (and a kept model) as one undo step.
 *
 * @packageDocumentation
 */

import type { Replaced } from '@msm/buildings';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CopyBuildingCopyInfo, CopyBuildingVec3 } from '../../../../shared/copy-building';
import type { ChangeItem } from '../../changeset/changeset';
import { Button, primaryButtonClass } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { type CopyClient, sentencesOf } from '../client';
import {
  blockWords,
  changeItems,
  choiceKey,
  clampSpot,
  FIRST_REVIEW,
  freeBuildingId,
  idFree,
  type ReviewSettings,
  reviewOf,
  validBuildingId,
  WHY_WORDS,
} from '../dialog-model';
import { ADD_TO_PROJECT, type SourceResult } from '../sources';
import { MeshSet } from '../view/mesh-set';
import { field, Sentences, useWork } from '../work';

const BuildingView = lazy(() => import('../view/BuildingView'));

const n = (value: number) => value.toLocaleString('en-GB');

export interface ReviewStepProps {
  client: CopyClient;
  result: SourceResult;
  namespace: string;
  /** Every element id of the project, for a free building id. */
  ids: readonly string[];
  add(items: ChangeItem[], label: string): Promise<{ applied: string[]; skipped: string[] }>;
  onAdded(id: string, message: string): void;
  onBack(): void;
}

/** One line of **Blocks that change**, with **Use instead…**. */
function ChangeLine(props: {
  line: Replaced;
  listId: string;
  chosen: string | undefined;
  onChoose(block: string | null): void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const { line } = props;
  const use = () => {
    const word = text.trim().toLowerCase();
    if (word === '') return;
    props.onChoose(word.includes(':') ? word : `minecraft:${word}`);
    setOpen(false);
  };
  return (
    <li
      className="flex flex-col gap-1 border-border border-b py-1"
      data-testid="copy-building-change"
    >
      <span className="text-sm">
        <strong>{blockWords(line.from)}</strong> becomes <strong>{blockWords(line.to)}</strong> (
        {n(line.count)})
      </span>
      <span className="text-muted text-xs">{WHY_WORDS[line.why]}</span>
      <span className="flex flex-wrap items-center gap-1">
        {open ? (
          <>
            <input
              className={field}
              list={props.listId}
              value={text}
              aria-label={`Use instead of ${blockWords(line.from)}`}
              placeholder="oak_planks"
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') use();
              }}
            />
            <Button onClick={use}>Use</Button>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
          </>
        ) : (
          <Button onClick={() => setOpen(true)} data-testid="copy-building-use-instead">
            Use instead…
          </Button>
        )}
        {props.chosen !== undefined && (
          <Button onClick={() => props.onChoose(null)}>Back to MSM’s choice</Button>
        )}
      </span>
    </li>
  );
}

export function ReviewStep(props: ReviewStepProps) {
  const { client } = props;
  const [result, setResult] = useState(props.result);
  const [info, setInfo] = useState<CopyBuildingCopyInfo>(props.result.copy);
  const [settings, setSettings] = useState<ReviewSettings>(FIRST_REVIEW);
  const [spot, setSpot] = useState<CopyBuildingVec3 | null>(null);
  const [path, setPath] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [coloured, setColoured] = useState(true);
  const [refused, setRefused] = useState<string[]>([]);
  const adding = useWork();
  const [blocks, setBlocks] = useState<string[]>([]);
  const [shown, setShown] = useState(50);
  const set = useRef(new MeshSet()).current;
  const round = useRef(0);
  const listId = useId();
  const review = reviewOf(settings);
  const reviewKey = JSON.stringify(review);

  // Draw the copy again after every setting.
  useEffect(() => {
    const mine = ++round.current;
    set.round();
    let done = 0;
    setRefused([]);
    client
      .meshAll(
        { type: 'copy', copy: result.copy.id, review },
        (part) => {
          for (const piece of part.pieces) set.put(piece);
          done += part.pieces.length;
          set.size = part.size;
          set.expected = part.total.pieces;
          if (part.copy !== undefined) setInfo(part.copy);
          setColoured(part.coloured);
          setProgress({ done, total: part.total.pieces });
        },
        { current: () => mine === round.current },
      )
      .then(() => {
        if (mine === round.current && done === 0) set.clear();
      })
      .catch((error: unknown) => {
        if (mine === round.current) setRefused(sentencesOf(error));
      });
  }, [result.copy.id, reviewKey]);

  // The block names **Use instead…** offers.
  useEffect(() => {
    client.platform
      .blockColours({ targetId: client.targetId })
      .then((answer) => setBlocks(answer.available ? answer.blocks : []))
      .catch(() => {});
  }, []);

  const name = title ?? info.name;
  const id = useMemo(
    () =>
      path === null
        ? freeBuildingId(props.namespace, name, props.ids)
        : `${props.namespace}:${path}`,
    [path, name, props.ids],
  );
  const idProblem = !validBuildingId(id)
    ? 'Use lower-case letters, digits and _ - . / only.'
    : idFree(id, props.ids)
      ? null
      : 'Something in your mod already has this id.';
  const errors = info.problems.filter((problem) => problem.severity === 'error');
  const origin = clampSpot(spot ?? info.origin, info.size);

  const change = (patch: Partial<ReviewSettings>) => setSettings({ ...settings, ...patch });
  const choose = (line: Replaced, block: string | null) => {
    const choices = { ...settings.choices };
    if (block === null) delete choices[choiceKey(line)];
    else choices[choiceKey(line)] = block;
    change({ choices });
  };

  const addIt = () =>
    adding.run('Making the pieces…', async (line) => {
      const made = await client.makeAll(
        {
          copy: result.copy.id,
          review,
          id,
          ...(spot === null ? {} : { origin }),
          ...(result.source === undefined ? {} : { source: result.source }),
        },
        (done, total) => line(`Making the pieces: ${n(done)} of ${n(total)}`),
      );
      line('Adding them to your mod…');
      const applied = await props.add(changeItems(made, result.asset), `Copy a building: ${name}`);
      if (applied.applied.length === 0)
        throw new Error('Nothing was added: is the id already used?');
      const skipped =
        applied.skipped.length > 0 ? ` ${applied.skipped.length} could not be added.` : '';
      props.onAdded(
        id,
        `Added ${name} in ${n(made.pieces.length)} piece${made.pieces.length === 1 ? '' : 's'}. Undo takes it all back in one step.${skipped}`,
      );
    });

  const turnWords = ['as it is', 'a quarter turn', 'half a turn', 'three quarters'][settings.turns];
  return (
    <div className="flex min-h-0 flex-col gap-3 md:flex-row" data-testid="copy-building-review">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Suspense fallback={<div className="h-96 rounded border border-border" />}>
          <BuildingView
            className="h-96"
            label={`${name}, drawn in block colours`}
            layers={[{ set }]}
            boxes={[{ from: origin, to: origin.map((v) => v + 1) as CopyBuildingVec3 }]}
            coloured={coloured}
            progress={progress}
          />
        </Suspense>
        <p className="m-0 text-sm" data-testid="copy-building-stats">
          {info.size.join(' × ')} blocks (wide, high, deep): {n(info.stats.blocks)} blocks in{' '}
          {n(info.stats.pieces)} piece{info.stats.pieces === 1 ? '' : 's'}.
        </p>
        <Sentences
          lines={[...errors.map((problem) => problem.message), ...refused, ...adding.problems]}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-auto">
        {result.panel?.((next) => setResult(next))}
        <section aria-label="Turn and trim" className="flex flex-wrap items-center gap-2 text-sm">
          <Button
            onClick={() => change({ turns: ((settings.turns + 1) % 4) as ReviewSettings['turns'] })}
            data-testid="copy-building-turn"
          >
            Turn
          </Button>
          <span className="text-muted">({turnWords})</span>
          <label className="flex items-center gap-1">
            Mirror
            <select
              className={field}
              value={settings.mirror}
              onChange={(event) =>
                change({ mirror: event.target.value as ReviewSettings['mirror'] })
              }
            >
              <option value="none">No</option>
              <option value="left_right">Left to right</option>
              <option value="front_back">Front to back</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={settings.trim}
              onChange={(event) => change({ trim: event.target.checked })}
            />
            Trim empty edges
          </label>
        </section>
        <section aria-label="Move the spot" className="flex flex-col gap-1 text-sm">
          <h3 className="m-0 font-semibold text-sm">Move the spot</h3>
          <p className="m-0 text-muted text-xs">
            The block that lands where you put the building (marked in yellow).
          </p>
          <span className="flex flex-wrap items-center gap-1">
            {(['X', 'Y', 'Z'] as const).map((axis, i) => (
              <label key={axis} className="flex items-center gap-1">
                {axis}
                <input
                  type="number"
                  className={`${field} w-16`}
                  value={origin[i]}
                  onChange={(event) => {
                    const next = [...origin] as CopyBuildingVec3;
                    next[i] = event.target.valueAsNumber || 0;
                    setSpot(clampSpot(next, info.size));
                  }}
                />
              </label>
            ))}
            <Button onClick={() => setSpot(null)} disabled={spot === null}>
              Middle of the bottom
            </Button>
          </span>
        </section>
        <section aria-label="Blocks that change" className="flex flex-col gap-1">
          <h3 className="m-0 font-semibold text-sm">Blocks that change</h3>
          {info.replaced.length === 0 ? (
            <p className="m-0 text-muted text-sm">None: this Minecraft has every block of it.</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {info.replaced.slice(0, shown).map((line) => (
                <ChangeLine
                  key={`${line.from}>${line.why}`}
                  line={line}
                  listId={listId}
                  chosen={settings.choices[choiceKey(line)]}
                  onChoose={(block) => choose(line, block)}
                />
              ))}
            </ul>
          )}
          {info.replaced.length > shown && (
            <Button onClick={() => setShown(info.replaced.length)}>
              Show all {n(info.replaced.length)}
            </Button>
          )}
          {info.droppedBlockEntities > 0 && (
            <p className="m-0 text-muted text-xs">
              {n(info.droppedBlockEntities)} chests, signs and the like lost their contents with
              their block.
            </p>
          )}
          <datalist id={listId}>
            {blocks.map((block) => (
              <option key={block} value={block} />
            ))}
          </datalist>
        </section>
        <label className="flex flex-col gap-1 text-sm">
          Name
          <input
            className={field}
            value={name}
            onChange={(event) => setTitle(event.target.value)}
            data-testid="copy-building-name"
          />
        </label>
        <MoreOptions storageKey="copy-building-review">
          <label className="flex flex-col gap-1 text-sm">
            Id
            <input
              className={`${field} font-mono`}
              value={id}
              onChange={(event) => {
                const text = event.target.value.trim();
                setPath(
                  text.startsWith(`${props.namespace}:`)
                    ? text.slice(props.namespace.length + 1)
                    : text,
                );
              }}
              data-testid="copy-building-id"
            />
          </label>
          {idProblem !== null && <p className="m-0 text-error text-xs">{idProblem}</p>}
          <p className="m-0 text-muted text-xs">
            Its pieces are structures named {id}/piece_X_Y_Z, each at most 32 blocks a side.
          </p>
        </MoreOptions>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={primaryButtonClass}
            disabled={adding.busy !== null || errors.length > 0 || idProblem !== null}
            onClick={() => void addIt()}
            data-testid="copy-building-add"
          >
            {ADD_TO_PROJECT}
          </button>
          <Button onClick={props.onBack} disabled={adding.busy !== null}>
            Back
          </Button>
          {adding.busy !== null && (
            <span role="status" className="text-muted text-sm">
              {adding.busy}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
