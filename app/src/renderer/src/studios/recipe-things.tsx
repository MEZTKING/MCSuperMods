/**
 * The Recipe Studio's plain view (ADR 0130 D2, ADR 0143 D16): an ingredient or result named by
 * its words (the project's display name, Minecraft's own name, "Any planks" for a tag, "Stick
 * or Bone" for several), as a chip that opens the ThingPicker; the ids stay in the Studio's
 * More options. A recipe book category in words.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { useContext, useMemo, useState } from 'react';
import {
  ThingPicker,
  type ThingPictures,
  thingSections,
} from '../components/thing-picker/ThingPicker';
import { useBlocksItemsStudioHost } from './blocks-items/host';
import { PlainThingsContext, plainIdWords } from './plain-things';

/** A recipe book category in words (the value written stays Minecraft's). */
export const RECIPE_CATEGORY_WORDS: Readonly<Record<string, string>> = Object.freeze({
  building: 'Building',
  redstone: 'Redstone',
  equipment: 'Equipment',
  misc: 'Other things',
  food: 'Food',
  blocks: 'Blocks',
});

/**
 * The words of an ingredient as the grid's text has it (`ingredientText`): one item, a `#tag`
 * or several ids separated by commas ("Stick or Bone"); `''` for an empty one.
 */
export function ingredientWords(project: Project | null | undefined, text: string): string {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => plainIdWords(project, part, part.startsWith('#') ? undefined : 'item'))
    .join(' or ');
}

/** Props of {@link ThingChip}. */
export interface ThingChipProps {
  /** The ingredient's text (`ingredientText`) or an item id; `''` when empty. */
  value: string;
  /** What the chip is for, read by screen readers and the picker's title. */
  label: string;
  testId: string;
  /** The words of an empty chip ("Empty"). */
  emptyLabel: string;
  /** Picks an item id, or `null` to empty it. */
  onPick(id: string | null): void;
  className?: string;
}

/** An ingredient or result by name; picking opens the ThingPicker over items. */
export function ThingChip(props: ThingChipProps) {
  const things = useContext(PlainThingsContext);
  const host = useBlocksItemsStudioHost();
  const [open, setOpen] = useState(false);
  const words = props.value.trim() === '' ? '' : ingredientWords(things?.project, props.value);
  const sections = useMemo(
    () =>
      open && things !== null
        ? thingSections({
            project: things.project,
            registries: things.registries,
            sort: 'item',
            texturesFolder: things.texturesFolder,
          })
        : [],
    [open, things],
  );
  const pictures = useMemo<ThingPictures | null>(
    () => (host === null ? null : { project: host.thumbnail, revision: host.revision }),
    [host],
  );
  const shown = words === '' ? props.emptyLabel : words;
  const look =
    'inline-flex min-h-8 min-w-0 items-center rounded-control border px-2 text-left text-sm ' +
    (words === '' ? 'border-dashed border-border text-muted' : 'border-border-strong bg-bg');
  if (things === null) {
    return (
      <span className={`${look} ${props.className ?? ''}`} data-testid={props.testId} title={shown}>
        <span className="truncate">{shown}</span>
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        className={`${look} cursor-pointer hover:border-accent ${props.className ?? ''}`}
        data-testid={props.testId}
        aria-label={`${props.label}: ${shown}`}
        title={shown}
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{shown}</span>
      </button>
      {open && (
        <ThingPicker
          title={`${props.label}: pick one`}
          sort="item"
          sections={sections}
          value={props.value.includes(',') || props.value === '' ? undefined : props.value}
          pictures={pictures}
          noneLabel={props.emptyLabel}
          onCancel={() => setOpen(false)}
          onPick={(id) => {
            setOpen(false);
            props.onPick(id);
          }}
        />
      )}
    </>
  );
}
