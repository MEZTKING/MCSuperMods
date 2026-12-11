/**
 * Compare a tag (ADR 0150 D7, B1228): Minecraft's list and the list the game makes of it with the
 * user's change, each member by name. A change without `replace` adds to Minecraft's list (and to
 * what other mods add); one with `replace: true` is the whole list, so what it leaves out of
 * Minecraft's (and of other mods') is gone (spike S5). Added members and members taken out are
 * marked. The user's side follows each edit.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { plainIdWords } from '../../../studios/plain-things';
import { NoChange, NoMinecraftFile, TwoSides, useChangeSides } from './data-sides';
import type { CompareEntry, CompareSubject } from './index';

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A tag value's id with `minecraft:` written out (as `copy-model.ts`'s `tagValueId`). */
function tagValueId(value: Json): string {
  const raw = isObject(value) && typeof value.id === 'string' ? value.id : String(value);
  const tag = raw.startsWith('#');
  const id = tag ? raw.slice(1) : raw;
  return `${tag ? '#' : ''}${id.includes(':') ? id : `minecraft:${id}`}`;
}

/** A tag file's entry ids, `minecraft:` written out, in order and once each. */
export function tagIds(data: Json | null | undefined): string[] {
  const values = isObject(data ?? undefined) ? (data as JsonObject).values : undefined;
  return Array.isArray(values) ? [...new Set(values.map(tagValueId))] : [];
}

/** The two lists: Minecraft's, and the game's with the change (S5), each id with its mark. */
export function tagSides(
  minecraft: Json | null,
  change: Json,
): {
  minecraft: { id: string; out: boolean }[];
  yours: { id: string; added: boolean }[];
  replaces: boolean;
} {
  const theirs = tagIds(minecraft);
  const ours = tagIds(change);
  const replaces = isObject(change) && change.replace === true;
  const game = replaces ? ours : [...theirs, ...ours.filter((id) => !theirs.includes(id))];
  return {
    minecraft: theirs.map((id) => ({ id, out: !game.includes(id) })),
    yours: game.map((id) => ({ id, added: !theirs.includes(id) })),
    replaces,
  };
}

/** The two lists' members side by side. */
export function TagCompare({ subject }: { subject: CompareSubject }) {
  const sides = useChangeSides(subject);
  if (sides === null) return <NoChange />;
  const lists = tagSides(sides.minecraft, sides.element.data);
  const words = (id: string) => plainIdWords(sides.project, id);
  return (
    <div className="flex flex-col gap-2">
      <TwoSides
        testId="compare-tag"
        minecraft={
          sides.minecraft === null ? (
            <NoMinecraftFile />
          ) : (
            <ul className="flex flex-col gap-0.5 text-sm" aria-label="Minecraft's list">
              {lists.minecraft.map((member) => (
                <li
                  key={member.id}
                  data-testid="compare-tag-minecraft-member"
                  data-out={member.out}
                >
                  {member.out ? <s>{words(member.id)}</s> : words(member.id)}
                  {member.out && <span className="text-muted text-xs"> (taken out)</span>}
                </li>
              ))}
            </ul>
          )
        }
        yours={
          <ul className="flex flex-col gap-0.5 text-sm" aria-label="The list with yours">
            {lists.yours.map((member) => (
              <li key={member.id} data-testid="compare-tag-yours-member" data-added={member.added}>
                {words(member.id)}
                {member.added && <span className="text-muted text-xs"> (added)</span>}
              </li>
            ))}
          </ul>
        }
      />
      <p className="text-muted text-xs" data-testid="compare-tag-line">
        {lists.replaces
          ? 'Your list takes the place of Minecraft’s, so what other mods add to it goes too.'
          : 'Your entries are added to Minecraft’s, and to what other mods add.'}
      </p>
    </div>
  );
}

export const compare: CompareEntry = {
  id: 'tag',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) => subject.kindId?.startsWith('minecraft:tag/') === true,
  component: TagCompare,
};
