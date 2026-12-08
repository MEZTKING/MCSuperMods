/**
 * The Structure Studio's **Redstone in this building** (plan brief B906): shown when the template
 * holds a redstone part (by the target's facts, `TargetFacts.redstone.parts`). Its parts are
 * listed in plain words, each with its settings as plain pickers ("Waits 2 ticks", "Takes away
 * the side signal"); what powers what is said for each lever, button, plate and redstone block (a
 * line from each to what it reaches is drawn in the preview while **Run its redstone** is on);
 * a sentence says what of a part happens only in Minecraft and when the build works differently
 * by place in Minecraft (F2). A building bigger than Try it's area is said not to run.
 *
 * Each picker writes the block's new state through `onChange('', data)`: the whole template at
 * once (its palette and blocks), one undo step. The Studio loads this file on demand
 * (`React.lazy`), so the signal engine stays out of the app's first paint.
 *
 * Live view: the structure preview's **Run its redstone** (`preview/RedstoneRunView.tsx`), which
 * follows every edit.
 *
 * Since redstone part 2 (B1085, ADR 0138 D17) a piston, dropper or dispenser says it is also
 * powered from the block above it, **What powers what** names a part a source powers from above,
 * and a slime or honey block lists the blocks it carries when a piston of the building pushes it.
 *
 * Test ids: `structure-redstone`, `structure-redstone-parts`, `structure-redstone-dust`,
 * `structure-redstone-part-<x>-<y>-<z>` and its pickers `-<property>` (a slime or honey block's
 * `-carries`), `structure-redstone-links`,
 * `structure-redstone-said`, `structure-redstone-place`, `structure-redstone-too-big`,
 * `structure-redstone-more` (More options: each part's block state).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { useEffect, useId, useMemo, useState } from 'react';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { inputClass } from '../../forms';
import { formatBlockState } from '../../preview/structure';
import type { StudioProps } from '../types';
import {
  carrySentence,
  fitsTheArea,
  hasRedstone,
  linkSentence,
  onlyInMinecraftLines,
  type PartSetting,
  type PowerLink,
  partSentence,
  placeSentence,
  posWords,
  type RedstonePart,
  redstonePartsOf,
  settingsOf,
  stickyCarries,
  templateBlocksOf,
  tooBigSentence,
  whatPowersWhat,
  withArticle,
  withBlockState,
  withProperty,
} from './redstone-model';

/** At most this many parts are listed (with a line for the rest). */
const LISTED = 40;
/** What powers what is worked out this long after the last edit. */
const LINKS_DELAY_MS = 250;

/** Props of {@link RedstoneSection}. */
export interface RedstoneSectionProps {
  studio: StudioProps;
}

/** The section (see the file's comment); nothing for a building without redstone. */
export default function RedstoneSection({ studio }: RedstoneSectionProps) {
  const { element, onChange, project } = studio;
  const facts = studio.target.redstone;
  const parts = useMemo(
    () => (facts === undefined ? [] : redstonePartsOf(element.data, facts)),
    [element.data, facts],
  );
  const shown = useMemo(() => hasRedstone(element.data, facts), [element.data, facts]);
  const size = useMemo(() => templateBlocksOf(element.data).size, [element.data]);
  const [links, setLinks] = useState<PowerLink[] | null>(null);
  // What each slime or honey block carries when a piston of the building pushes it (B1085).
  const carries = useMemo(() => {
    const out = new Map<string, string>();
    if (facts === undefined || !parts.some((part) => part.family === 'sticky')) return out;
    for (const carry of stickyCarries(element.data, facts)) {
      out.set(carry.sticky.pos.join(','), carrySentence(carry));
    }
    return out;
  }, [element.data, facts, parts]);

  useEffect(() => {
    if (facts === undefined || !shown) return;
    const timer = setTimeout(
      () => setLinks(whatPowersWhat(element.data, facts, project)),
      LINKS_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [element.data, facts, project, shown]);

  if (facts === undefined || !shown) return null;
  const fits = fitsTheArea(size);
  const dust = parts.filter((part) => part.family === 'dust');
  const others = parts.filter((part) => part.family !== 'dust');
  const place = placeSentence(parts);
  const said = onlyInMinecraftLines(parts);

  const write = (part: RedstonePart, property: string, value: string): void => {
    onChange(
      '',
      withBlockState(element.data, part.index, withProperty(part, property, value)) as Json,
    );
  };

  return (
    <section
      aria-label="Redstone in this building"
      data-testid="structure-redstone"
      className="flex flex-col gap-2"
    >
      <h3 className="font-semibold text-sm">Redstone in this building</h3>
      {fits ? (
        <p className="text-muted text-xs">
          Turn on Run its redstone in the preview to use its levers, buttons and plates and watch
          the signal travel.
        </p>
      ) : (
        <p className="text-muted text-xs" data-testid="structure-redstone-too-big">
          {tooBigSentence(size)}
        </p>
      )}
      <ol
        aria-label="Its redstone parts"
        data-testid="structure-redstone-parts"
        className="flex flex-col gap-1"
      >
        {dust.length > 0 && (
          <li className="text-xs" data-testid="structure-redstone-dust">
            Redstone dust: {dust.length} {dust.length === 1 ? 'piece' : 'pieces'}. It carries a
            signal, one weaker with each block.
          </li>
        )}
        {others.slice(0, LISTED).map((part) => (
          <PartRow
            key={part.pos.join(',')}
            part={part}
            sentence={partSentence(part, facts)}
            carries={carries.get(part.pos.join(','))}
            settings={settingsOf(part, facts)}
            onSet={(property, value) => write(part, property, value)}
          />
        ))}
        {others.length > LISTED && (
          <li className="text-muted text-xs">And {others.length - LISTED} more parts.</li>
        )}
      </ol>
      <h4 className="font-semibold text-xs">What powers what</h4>
      <ul
        aria-label="What powers what"
        data-testid="structure-redstone-links"
        className="flex flex-col text-xs"
      >
        {links === null ? (
          <li className="text-muted">Working it out…</li>
        ) : links.length === 0 ? (
          <li className="text-muted">
            {fits
              ? 'It has no lever, button, plate or redstone block to follow.'
              : 'Too big to follow here.'}
          </li>
        ) : (
          links.map((link) => <li key={link.source.pos.join(',')}>{linkSentence(link)}</li>)
        )}
      </ul>
      {place !== undefined && (
        <p className="text-xs text-warning" data-testid="structure-redstone-place">
          {place}
        </p>
      )}
      {said.length > 0 && (
        <ul data-testid="structure-redstone-said" className="flex flex-col text-muted text-xs">
          {said.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <MoreOptions storageKey="structure-redstone-more">
        <ul className="flex flex-col text-xs">
          {parts.slice(0, LISTED * 2).map((part) => (
            <li key={part.pos.join(',')} className="flex gap-2">
              <span className="text-muted">{posWords(part.pos)}</span>
              <code className="min-w-0 flex-1 truncate font-mono">
                {formatBlockState(part.state)}
              </code>
            </li>
          ))}
        </ul>
      </MoreOptions>
    </section>
  );
}

interface PartRowProps {
  part: RedstonePart;
  /** What the part does (`partSentence`). */
  sentence: string;
  /** What a slime or honey block carries (`carrySentence`). */
  carries?: string | undefined;
  settings: readonly PartSetting[];
  onSet(property: string, value: string): void;
}

function PartRow({ part, sentence, carries, settings, onSet }: PartRowProps) {
  const testId = `structure-redstone-part-${part.pos.join('-')}`;
  const words = withArticle(part.words);
  return (
    <li
      aria-label={`${words} at ${posWords(part.pos)}`}
      data-testid={testId}
      className="flex flex-col gap-1 rounded border border-border p-2 text-xs"
    >
      <div>
        <span className="font-medium">
          {words.charAt(0).toUpperCase()}
          {words.slice(1)}
        </span>{' '}
        <span className="text-muted">at {posWords(part.pos)}</span>
      </div>
      <p className="text-muted">{sentence}</p>
      {carries !== undefined && (
        <p className="text-muted" data-testid={`${testId}-carries`}>
          {carries}
        </p>
      )}
      {settings.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          {settings.map((setting) => (
            <SettingPicker
              key={setting.property}
              setting={setting}
              testId={`${testId}-${setting.property}`}
              onSet={(value) => onSet(setting.property, value)}
            />
          ))}
        </div>
      )}
    </li>
  );
}

function SettingPicker(props: {
  setting: PartSetting;
  testId: string;
  onSet(value: string): void;
}) {
  const id = useId();
  const { setting } = props;
  return (
    <div className="flex flex-col gap-0.5">
      <label htmlFor={id} className="text-muted">
        {setting.label}
      </label>
      <select
        id={id}
        data-testid={props.testId}
        className={inputClass}
        value={setting.value}
        onChange={(event) => props.onSet(event.target.value)}
      >
        {setting.choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.words}
          </option>
        ))}
      </select>
    </div>
  );
}
