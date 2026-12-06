/**
 * **Secret roles** (ADR 0132 D2; the `secret_roles` mechanic of batch 2, B747): which of the
 * game's roles are secret, the title and line each role's players are shown when a round starts,
 * whether death and advancement messages are off for the round and what a player's items do when
 * they die. Its live view shows each role's title as only that role's players see it ("Only the
 * player sees this") beside what everyone sees in the chat, which never names a role.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { CheckField, TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { Section } from '../../worldgen/parts';
import { type JsonObject, listOf, objectOf, textOf } from '../games-model';
import { At, type MechanicProps, mechanicPointer, mechanicSetter, TakeOut } from './fields';

/** Whether the Game Studio offers the mechanic: `true` since B747. */
export const LISTED = true;

const F = 'mechanics[secret_roles]';

/** What a player's items do when they die, in words. */
const AT_DEATH_LABELS: Readonly<Record<string, string>> = Object.freeze({
  keep: 'Stay with them (nothing is dropped for others to see)',
  clear: 'Are cleared',
});

/**
 * The sentence for the roles that are not secret, which win together (`winningSide` of the
 * lowering, B753): "Detective and Innocent play on one side: …".
 */
export function sideWords(openNames: readonly string[]): string {
  const names =
    openNames.length < 2
      ? (openNames[0] ?? '')
      : `${openNames.slice(0, -1).join(', ')} and ${openNames.at(-1)}`;
  return `${names} play on one side: when one of them wins, they all win, even those already out of the round.`;
}

/** **Secret roles**. */
export function SecretRolesSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { roles } = props.parts;
  const secret = listOf(data.roles).map(textOf);
  const titles = listOf(data.titles).map(objectOf);
  const quiet = data.quiet !== false;
  const atDeath = textOf(data.at_death) || 'clear';
  const titleAt = (role: string) => titles.findIndex((one) => textOf(one.role) === role);
  const setTitle = (
    role: { id: string; name: string },
    key: 'title' | 'subtitle',
    value: string | undefined,
  ) => {
    const at = titleAt(role.id);
    const entry: JsonObject = at < 0 ? { role: role.id } : { ...(titles[at] as JsonObject) };
    if (value === undefined || value === '') delete entry[key];
    else entry[key] = value;
    // A line under a title of its own: the role's name is the title until one is typed.
    if (key === 'subtitle' && textOf(entry.title) === '' && textOf(entry.subtitle) !== '') {
      entry.title = role.name;
    }
    const index = at < 0 ? titles.length : at;
    // A title is needed: with none, the role's entry goes.
    set(['titles', index], textOf(entry.title) === '' ? undefined : (entry as Json), true);
  };
  const toggleSecret = (role: string, on: boolean) =>
    set(
      ['roles'],
      roles.map((one) => one.id).filter((id) => (id === role ? on : secret.includes(id))),
    );
  const secretNames = roles.filter((role) => secret.includes(role.id)).map((role) => role.name);
  // The lowering's `winningSide` (B753): the open roles are one side and win together.
  const openNames = roles.filter((role) => !secret.includes(role.id)).map((role) => role.name);
  return (
    <Section
      title="Secret roles"
      testId="game-secret-roles"
      why="Only each player knows their own role, and nothing on the screen gives it away."
      more={<TakeOut {...props} label="Take secret roles out of this game" />}
    >
      <At field={`${F}.roles`} pointer={mechanicPointer(props, ['roles'])}>
        <fieldset className="flex flex-wrap gap-3" data-testid="game-secret-roles-secret">
          <legend className="text-muted text-xs">Secret roles</legend>
          {roles.length === 0 && (
            <p className="text-muted text-xs">Add roles to the game first (Roles, above).</p>
          )}
          {roles.map((role) => (
            <CheckField
              key={role.id}
              label={role.name}
              checked={secret.includes(role.id)}
              testId={`game-secret-roles-secret-${role.id}`}
              onChange={(checked) => toggleSecret(role.id, checked)}
            />
          ))}
        </fieldset>
      </At>
      <ol className="flex flex-col gap-2" data-testid="game-secret-roles-titles">
        {roles.map((role) => {
          const entry = titles[titleAt(role.id)] ?? {};
          return (
            <li
              key={role.id}
              className="flex flex-wrap items-end gap-3"
              data-testid="game-secret-roles-title-row"
            >
              <At
                field={`${F}.titles[].role ${F}.titles[].title`}
                pointer={mechanicPointer(props, ['titles'])}
              >
                <TextField
                  label={`${role.name}: the title they see`}
                  value={entry.title}
                  testId={`game-secret-roles-title-${role.id}`}
                  onCommit={(value) => setTitle(role, 'title', value)}
                />
              </At>
              <At field={`${F}.titles[].subtitle`}>
                <TextField
                  label="The line under it"
                  value={entry.subtitle}
                  testId={`game-secret-roles-subtitle-${role.id}`}
                  onCommit={(value) => setTitle(role, 'subtitle', value)}
                />
              </At>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.quiet`} pointer={mechanicPointer(props, ['quiet'])}>
          <CheckField
            label="Turn off death and advancement messages while a round is played"
            checked={quiet}
            testId="game-secret-roles-quiet"
            onChange={(checked) => set(['quiet'], checked)}
          />
        </At>
        <At field={`${F}.at_death`} pointer={mechanicPointer(props, ['at_death'])}>
          <ChoiceField
            label="When a player dies, their items"
            value={atDeath}
            choices={['keep', 'clear']}
            labels={AT_DEATH_LABELS}
            testId="game-secret-roles-at-death"
            onChange={(value) => set(['at_death'], value ?? 'clear')}
          />
        </At>
      </div>
      <div className="flex flex-col gap-2" data-testid="game-secret-roles-live">
        <div className="flex flex-wrap gap-2">
          {roles.map((role) => {
            const entry = titles[titleAt(role.id)];
            return (
              <figure
                key={role.id}
                className="flex min-w-36 flex-col items-center gap-0.5 rounded bg-[#1d2733] px-3 py-2 text-white"
                data-testid="game-secret-roles-card"
                data-role={role.id}
              >
                <figcaption className="self-stretch text-[10px] text-white/70">
                  {role.name}: only the player sees this
                </figcaption>
                <span className="font-semibold text-lg" data-testid="game-secret-roles-card-title">
                  {textOf(entry?.title) || `You are ${role.name}.`}
                </span>
                {textOf(entry?.subtitle) !== '' && (
                  <span className="text-xs" data-testid="game-secret-roles-card-subtitle">
                    {textOf(entry?.subtitle)}
                  </span>
                )}
              </figure>
            );
          })}
        </div>
        <div
          className="rounded border border-border p-2 text-xs"
          data-testid="game-secret-roles-public"
        >
          <b>What everyone sees in the chat</b>
          <ul className="list-disc pl-4">
            <li>The round has started.</li>
            <li>
              {quiet
                ? 'A player is out of the round.'
                : 'A player was slain, and is out of the round.'}
            </li>
          </ul>
        </div>
        <p className="text-xs" data-testid="game-secret-roles-words">
          {secretNames.length === 0
            ? 'No role is secret yet: tick the roles only their own players should know.'
            : `${secretNames.length === 1 ? 'One secret role' : `${secretNames.length} secret roles`}: ${secretNames.join(', ')}. Each player is told their own role, and no line in the chat names one. `}
          {quiet
            ? 'While a round is played, death and advancement messages are off; they are back on after.'
            : 'Death and advancement messages stay on, and a death message can give a role away.'}
          {atDeath === 'keep' ? ' Nobody drops anything when they die.' : ''}
        </p>
        {secretNames.length > 0 && openNames.length >= 2 && (
          <p className="text-xs" data-testid="game-secret-roles-side">
            {sideWords(openNames)}
          </p>
        )}
      </div>
    </Section>
  );
}
