/**
 * **Roles** (B732; ADR 0132 D1): the parts players are dealt when a round starts, such as the
 * runner and the hunters: each role's name, how many get it (or everyone else), its team and its
 * kit; the role's id in More options. Each role is focused by the hub's Teams tab
 * (`/roles/<n>`, and `/roles` for **Add a role**).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { CheckField, TextField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { listOf, objectOf, TEAM_KIND, textOf } from '../games-model';
import { At, type GameParts, OwnThingField, pointerOf, RemoveButton } from './fields';
import { KIT_KIND, roleDefault } from './game-model';

/** Role ids: lower case letters, digits and `_`, 1 to 32. */
export const ROLE_ID = /^[a-z0-9_]{1,32}$/;

/** **Roles**. */
export function RolesSection(props: { parts: GameParts }) {
  const { parts } = props;
  const roles = listOf(parts.game.roles).map(objectOf);
  const set = (path: (string | number)[], value: Json | undefined, typing?: boolean) =>
    parts.set(['roles', ...path], value, typing);
  return (
    <Section
      title="Roles"
      testId="game-roles"
      why="The parts players are dealt when a round starts, such as a runner and hunters."
      more={
        <>
          {roles.map((role, r) => (
            <At key={r} field="roles[].id">
              <TextField
                label={`The short name your game uses for ${textOf(role.name) || `role ${r + 1}`} (letters, digits and _)`}
                value={role.id}
                testId={`game-role-${r}-id`}
                onCommit={(value) => {
                  if (value !== undefined && ROLE_ID.test(value)) set([r, 'id'], value, true);
                }}
              />
            </At>
          ))}
          {roles.length > 0 && (
            <button
              type="button"
              className={`${buttonClass} self-start`}
              data-testid="game-roles-remove-all"
              onClick={() => parts.set(['roles'], undefined)}
            >
              Take roles out of this game
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-2" data-pointer="/roles">
        <ol className="flex flex-col gap-2" data-testid="game-roles-list">
          {roles.map((role, r) => {
            const rest = role.count === 'rest';
            return (
              <li
                key={r}
                className="flex flex-col gap-2 rounded border border-border p-2"
                data-pointer={pointerOf(['roles', r])}
                data-testid="game-role-entry"
              >
                <div className="flex flex-wrap items-end gap-3">
                  <At field="roles[].name">
                    <TextField
                      label="Name"
                      value={role.name}
                      testId={`game-role-${r}-name`}
                      onCommit={(value) => set([r, 'name'], value ?? '', true)}
                    />
                  </At>
                  <At field="roles[].count">
                    <div className="flex flex-wrap items-end gap-2">
                      {!rest && (
                        <NumberField
                          label="How many players"
                          value={typeof role.count === 'number' ? role.count : 1}
                          integer
                          testId={`game-role-${r}-count`}
                          onCommit={(value) =>
                            value !== undefined &&
                            set([r, 'count'], Math.min(100, Math.max(1, value)), true)
                          }
                        />
                      )}
                      <CheckField
                        label="Everyone else"
                        checked={rest}
                        testId={`game-role-${r}-rest`}
                        onChange={(checked) => set([r, 'count'], checked ? 'rest' : 1)}
                      />
                    </div>
                  </At>
                  <At field="roles[].team">
                    <OwnThingField
                      parts={parts}
                      kind={TEAM_KIND}
                      label="Their team"
                      value={role.team}
                      emptyLabel="No team"
                      testId={`game-role-${r}-team`}
                      onChange={(value) => set([r, 'team'], value)}
                    />
                  </At>
                  <At field="roles[].kit">
                    <OwnThingField
                      parts={parts}
                      kind={KIT_KIND}
                      label="Their kit"
                      value={role.kit}
                      emptyLabel="The game’s kit"
                      testId={`game-role-${r}-kit`}
                      onChange={(value) => set([r, 'kit'], value)}
                    />
                  </At>
                </div>
                <RemoveButton
                  label="Remove this role"
                  testId={`game-role-${r}-remove`}
                  onClick={() =>
                    roles.length === 1 ? parts.set(['roles'], undefined) : set([r], undefined)
                  }
                />
              </li>
            );
          })}
        </ol>
        {roles.length < 16 && (
          <button
            type="button"
            className={`${buttonClass} self-start`}
            data-testid="game-role-add"
            onClick={() => set([roles.length], roleDefault(roles.map((role) => textOf(role.id))))}
          >
            <Plus size={14} aria-hidden />
            Add a role
          </button>
        )}
      </div>
    </Section>
  );
}
