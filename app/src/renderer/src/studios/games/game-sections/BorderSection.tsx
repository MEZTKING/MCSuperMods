/**
 * **World and border** (B732; plan section 12): where the game is played and the world border
 * round it. The world is read from the mod (a world setup means the game is played on one of
 * your own worlds); "A fresh world each season" is shown with what it needs, never hidden. The
 * border's size is in the main area; its centre (focused by the hub's Areas tab) and how it
 * shrinks are in More options.
 *
 * @packageDocumentation
 */

import { useId, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { useHub } from '../../../gamehub/tabs/shared/hub-context';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { elementsOf, listOf, objectOf, WORLD_SETUP_KIND } from '../games-model';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  TakeOut,
  useAskedFor,
} from './fields';
import { numberWords } from './game-model';

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const F = 'mechanics[border]';

/** The world choices, as the mock-up words them. */
export const WORLD_CHOICES = Object.freeze([
  { id: 'normal', label: 'A normal survival world' },
  { id: 'map', label: 'One of my maps' },
  { id: 'season', label: 'A fresh world each season' },
] as const);

type WorldChoice = (typeof WORLD_CHOICES)[number]['id'];

/** **World and border**. */
export function BorderSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const centre = listOf(data.centre).map((axis) => num(axis, 0));
  const shrink = data.shrink === undefined ? undefined : objectOf(data.shrink);
  const centrePointer = mechanicPointer(props, ['centre']);
  const centreAsked = useAskedFor(centrePointer);
  const centreFields = (
    <At field={`${F}.centre`} pointer={centrePointer}>
      <fieldset className="flex flex-col gap-1" data-testid="game-border-centre">
        <legend className="text-muted text-xs">The border’s centre</legend>
        <div className="flex flex-wrap items-end gap-2">
          {(['X', 'Z'] as const).map((axis, at) => (
            <NumberField
              key={axis}
              label={`The border’s centre: ${axis}`}
              value={centre[at] ?? 0}
              integer
              testId={`game-border-centre-${axis.toLowerCase()}`}
              onCommit={(value) => {
                if (value === undefined) return;
                const next = [centre[0] ?? 0, centre[1] ?? 0];
                next[at] = value;
                set(['centre'], next);
              }}
            />
          ))}
        </div>
      </fieldset>
    </At>
  );
  return (
    <Section
      title="World and border"
      testId="game-border"
      why="Where the game is played."
      more={
        <>
          {!centreAsked && centreFields}
          <At field={`${F}.shrink`}>
            <CheckField
              label="The border shrinks during a round"
              checked={shrink !== undefined}
              testId="game-border-shrinks"
              onChange={(checked) =>
                set(
                  ['shrink'],
                  checked
                    ? { to: Math.max(1, Math.round(num(data.size, 5000) / 10)), seconds: 600 }
                    : undefined,
                )
              }
            />
          </At>
          {shrink !== undefined && (
            <div className="flex flex-wrap items-end gap-2 pl-6">
              <At field={`${F}.shrink.to`}>
                <NumberField
                  label="Shrinks to (blocks across)"
                  value={num(shrink.to, 500)}
                  integer
                  testId="game-border-shrink-to"
                  onCommit={(value) =>
                    value !== undefined && set(['shrink', 'to'], Math.max(1, value), true)
                  }
                />
              </At>
              <At field={`${F}.shrink.seconds`}>
                <NumberField
                  label="Over (seconds)"
                  value={num(shrink.seconds, 600)}
                  integer
                  testId="game-border-shrink-seconds"
                  onCommit={(value) =>
                    value !== undefined && set(['shrink', 'seconds'], Math.max(1, value), true)
                  }
                />
              </At>
              <At field={`${F}.shrink.after_seconds`}>
                <NumberField
                  label="Starting after (seconds)"
                  value={num(shrink.after_seconds, 0)}
                  integer
                  testId="game-border-shrink-after"
                  onCommit={(value) =>
                    value !== undefined &&
                    set(['shrink', 'after_seconds'], Math.max(0, value), true)
                  }
                />
              </At>
            </div>
          )}
          <TakeOut {...props} label="Take the border out of this game" />
        </>
      }
    >
      <WorldChoiceField parts={props.parts} />
      <At field={`${F}.size`} pointer={mechanicPointer(props, ['size'])}>
        <div className="flex flex-wrap items-end gap-2">
          <NumberField
            label="Border"
            value={num(data.size, 5000)}
            integer
            testId="game-border-size"
            onCommit={(value) => value !== undefined && set(['size'], Math.max(1, value), true)}
          />
          <span className="pb-1 text-xs" data-testid="game-border-size-words">
            {numberWords(num(data.size, 5000))} blocks across
          </span>
        </div>
      </At>
      {centreAsked && centreFields}
    </Section>
  );
}

/** The World choice: read from the mod, with what each other choice needs. */
function WorldChoiceField(props: Pick<MechanicProps, 'parts'>) {
  const hub = useHub();
  const name = useId();
  const setup = elementsOf(props.parts.studio.project, WORLD_SETUP_KIND)[0];
  const current: WorldChoice = setup === undefined ? 'normal' : 'map';
  const [picked, setPicked] = useState<WorldChoice>(current);
  const shown = picked === current ? current : picked;
  return (
    <fieldset className="flex flex-col gap-1 text-sm" data-testid="game-world">
      <legend className="text-muted text-xs">World</legend>
      {WORLD_CHOICES.map((choice) => (
        <label key={choice.id} className="flex items-center gap-2">
          <input
            type="radio"
            name={name}
            value={choice.id}
            checked={shown === choice.id}
            data-testid={`game-world-${choice.id}`}
            onChange={() => setPicked(choice.id)}
          />
          {choice.label}
          {choice.id === 'season' && <span className="text-muted text-xs">(needs a server)</span>}
        </label>
      ))}
      {shown !== current && (
        <div className="flex flex-col gap-1 pl-6 text-xs" data-testid="game-world-needs">
          {shown === 'season' && (
            <p>
              A fresh world each season needs a server that makes a new world on a date, which a
              data pack cannot do; servers you run from the app are coming. Until then the game
              plays in the world you put it in.
            </p>
          )}
          {shown === 'map' && (
            <>
              <p>
                Make the world your game is played in: an empty sky, flat land or islands in a world
                setup, or bring a build from your test worlds. Export as a map then packs it with
                your game.
              </p>
              <div className="flex flex-wrap gap-2">
                {hub.project !== null && (
                  <button
                    type="button"
                    className={buttonClass}
                    data-testid="game-world-make"
                    onClick={() => hub.onMakeNew(WORLD_SETUP_KIND)}
                  >
                    Make a world setup
                  </button>
                )}
                {hub.actions.onBringBuilds !== undefined && (
                  <button
                    type="button"
                    className={buttonClass}
                    data-testid="game-world-builds"
                    onClick={hub.actions.onBringBuilds}
                  >
                    Bring builds from my test worlds
                  </button>
                )}
              </div>
            </>
          )}
          {shown === 'normal' && setup !== undefined && (
            <>
              <p>
                Your mod sets up its own world. To play in a normal survival world, take the world
                setup out of your mod.
              </p>
              {hub.project !== null && (
                <button
                  type="button"
                  className={`${buttonClass} self-start`}
                  data-testid="game-world-open"
                  onClick={() => hub.onOpen(setup.id, null)}
                >
                  Open the world setup
                </button>
              )}
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
