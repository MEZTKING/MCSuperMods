/**
 * **From a 3D model** (ADR 0145 D5, A7; B1125): glTF, OBJ, STL or Blockbench made into blocks
 * by main's voxeliser. The settings are chosen before the model and stay beside the review
 * step's view, where each change makes the copy again (`voxelise` with `model: 'current'`) and
 * the view follows. The model's file is kept as the asset `buildings/<name>.<ext>` when main
 * hands it back (up to 16 MB), so **Make it again** works later.
 *
 * @packageDocumentation
 */

import { useEffect, useId, useRef, useState } from 'react';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { answered, type CopyClient } from '../client';
import { type KeptAsset, modelAssetPath, modelSource } from '../dialog-model';
import type { SourceResult, SourceStepProps } from '../sources';
import { field, Sentences, StartRow, useWork } from '../work';
import {
  BLOCK_WORDS,
  FIRST_MODEL_SETTINGS,
  type ModelSettings,
  SIZE_RANGE,
  settingsProblem,
  UP_WORDS,
  voxelSettings,
} from './settings';

/** The settings' fields. */
function SettingsForm(props: { value: ModelSettings; onChange(value: ModelSettings): void }) {
  const id = useId();
  const v = props.value;
  const set = (patch: Partial<ModelSettings>) => props.onChange({ ...v, ...patch });
  return (
    <fieldset
      className="m-0 flex flex-col gap-2 border-0 p-0"
      data-testid="copy-building-model-settings"
    >
      <label className="flex items-center gap-2 text-sm">
        Longest side in blocks
        <input
          type="number"
          className={`${field} w-20`}
          min={SIZE_RANGE.min}
          max={SIZE_RANGE.max}
          value={v.size}
          onChange={(event) => set({ size: event.target.valueAsNumber })}
          data-testid="copy-building-model-size"
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        Which way is up
        <select
          className={field}
          value={v.up}
          onChange={(event) => set({ up: event.target.value as ModelSettings['up'] })}
        >
          {UP_WORDS.map(([up, words]) => (
            <option key={up} value={up}>
              {words}
            </option>
          ))}
        </select>
      </label>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-fill`}
        className="flex items-center gap-3 text-sm"
      >
        <span id={`${id}-fill`}>Inside</span>
        {(
          [
            ['hollow', 'Hollow'],
            ['solid', 'Solid'],
          ] as const
        ).map(([fill, words]) => (
          <label key={fill} className="flex items-center gap-1">
            <input
              type="radio"
              name={`${id}-fill`}
              checked={v.fill === fill}
              onChange={() => set({ fill })}
            />
            {words}
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        Blocks to use
        <select
          className={field}
          value={v.blocks}
          onChange={(event) => set({ blocks: event.target.value as ModelSettings['blocks'] })}
          data-testid="copy-building-model-blocks"
        >
          {BLOCK_WORDS.map(([blocks, words]) => (
            <option key={blocks} value={blocks}>
              {words}
            </option>
          ))}
        </select>
      </label>
      {v.blocks === 'mine' && (
        <MoreOptions storageKey="copy-building-model-blocks" autoOpen>
          <label className="flex flex-col gap-1 text-sm">
            My blocks, one a line (stone, oak_planks, minecraft:bricks)
            <textarea
              className={`${field} h-20 font-mono`}
              value={v.mine}
              onChange={(event) => set({ mine: event.target.value })}
            />
          </label>
        </MoreOptions>
      )}
    </fieldset>
  );
}

/** A picked model and what to keep of it. */
interface Picked {
  name: string;
  asset: KeptAsset | null;
}

/** What the review step gets for a model copy. */
function resultFor(
  client: CopyClient,
  copy: SourceResult['copy'],
  picked: Picked,
  settings: ModelSettings,
): SourceResult {
  return {
    copy,
    ...(picked.asset === null
      ? {}
      : { asset: picked.asset, source: modelSource(picked.asset.path, voxelSettings(settings)) }),
    panel: (onCopy) => (
      <ModelPanel client={client} picked={picked} first={settings} onCopy={onCopy} />
    ),
  };
}

/** The settings beside the review step's view: each change makes the copy again. */
function ModelPanel(props: {
  client: CopyClient;
  picked: Picked;
  first: ModelSettings;
  onCopy(result: SourceResult): void;
}) {
  const { client } = props;
  const [settings, setSettings] = useState(props.first);
  const work = useWork();
  const round = useRef(0);
  const changed = useRef(false);
  useEffect(() => {
    if (!changed.current) return;
    const mine = ++round.current;
    const problem = settingsProblem(settings);
    work.say(problem === null ? [] : [problem]);
    if (problem !== null) return;
    const timer = setTimeout(() => {
      void work.run('Making it again…', async () => {
        const answer = answered(
          await client.platform.voxelise({
            session: client.session,
            targetId: client.targetId,
            model: 'current',
            settings: voxelSettings(settings),
          }),
        );
        if (mine === round.current)
          props.onCopy(resultFor(client, answer.copy, props.picked, settings));
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [settings]);
  return (
    <section
      aria-label="The model"
      className="flex flex-col gap-2 rounded border border-border p-2"
    >
      <h3 className="m-0 font-semibold text-sm">{props.picked.name}</h3>
      <SettingsForm
        value={settings}
        onChange={(value) => {
          changed.current = true;
          setSettings(value);
        }}
      />
      {props.picked.asset === null && (
        <p className="m-0 text-muted text-xs">
          Over 16 MB, so not kept in your mod: choose it again to make the building again later.
        </p>
      )}
      {work.busy !== null && <p className="m-0 text-muted text-xs">{work.busy}</p>}
      <Sentences lines={work.problems} />
    </section>
  );
}

export default function FromModel(props: SourceStepProps) {
  const { client } = props;
  const [settings, setSettings] = useState(FIRST_MODEL_SETTINGS);
  const work = useWork();
  const pick = () =>
    work.run('Making it into blocks…', async () => {
      const problem = settingsProblem(settings);
      if (problem !== null) return work.say([problem]);
      const answer = answered(
        await client.platform.voxelise({
          session: client.session,
          targetId: client.targetId,
          ...client.context(),
          model: 'pick',
          settings: voxelSettings(settings),
          keep: true,
        }),
      );
      const { name, file } = answer.model;
      props.onCopy(
        resultFor(
          client,
          answer.copy,
          {
            name,
            asset: file === null ? null : { path: modelAssetPath(name), bytes: file },
          },
          settings,
        ),
      );
    });
  return (
    <div className="flex flex-col gap-2" data-testid="copy-building-model">
      <p className="m-0 text-sm">
        glTF (.glb, .gltf), .obj, .stl or Blockbench (.bbmodel). Each block takes the model’s colour
        where it is; you can change all this on the next step too.
      </p>
      <SettingsForm value={settings} onChange={setSettings} />
      <StartRow
        work={work}
        label="Choose a model…"
        testId="copy-building-choose-model"
        onStart={() => void pick()}
      />
    </div>
  );
}
