/**
 * The hearts mechanic's three sections (B732; plan section 12, the Lifesteal set-up): **Hearts**
 * (starting, most and per kill, with the help line), **When someone has no hearts left** (the
 * three endings and for how long) and **Heart items** (the recipe, the withdraw command and the
 * revive item), each with its labels and lines as the mock-up words them.
 *
 * A choice the data pack cannot give is shown with what it needs: a real `/withdraw` command
 * needs MSM's mod, and a ban that counts while the server is off is the Paper setting
 * `real_time_ban` under More options (B788, ADR 0134 D5).
 *
 * @packageDocumentation
 */

import { CheckField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { type JsonObject, objectOf, textOf } from '../games-model';
import {
  At,
  DurationField,
  GameItemFields,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  TakeOut,
  useAskedFor,
} from './fields';
import { atZeroLabels, heartsHelp, heartsWords, recipeWords } from './game-model';
import { HeartsPaperSetting } from './PaperSettings';

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** The Heart a new recipe makes: four diamond blocks, four netherite scraps and a totem. */
export const HEART_RECIPE: JsonObject = Object.freeze({
  pattern: ['DND', 'NTN', 'DND'],
  key: {
    D: 'minecraft:diamond_block',
    N: 'minecraft:netherite_scrap',
    T: 'minecraft:totem_of_undying',
  },
}) as JsonObject;

/** A new Heart item. */
const HEART_ITEM: JsonObject = { item: 'minecraft:red_dye', name: 'Heart' };

/** A new revive item. */
const REVIVE: JsonObject = {
  item: { item: 'minecraft:beacon', name: 'Revive beacon' },
  hearts: 3,
};

const F = 'mechanics[hearts]';

/** **Hearts**. */
export function HeartsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const start = num(data.start, 10);
  const otherDeaths = textOf(data.other_deaths) || 'lose_heart';
  return (
    <Section
      title="Hearts"
      testId="game-hearts"
      why={`Each player starts with ${heartsWords(start)}${start === 10 ? ', like normal Minecraft' : ''}.`}
      more={
        <>
          <At field={`${F}.other_deaths`}>
            <ChoiceField
              label="Falling, lava and other deaths"
              value={otherDeaths}
              choices={['lose_heart', 'keep']}
              labels={{ lose_heart: 'Take a heart away', keep: 'Change nothing' }}
              testId="game-hearts-other-deaths"
              onChange={(value) => set(['other_deaths'], value ?? 'lose_heart')}
            />
          </At>
          <TakeOut {...props} label="Take hearts out of this game" />
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.start`} pointer={mechanicPointer(props, ['start'])}>
          <NumberField
            label="Starting hearts"
            value={start}
            integer
            testId="game-hearts-start"
            onCommit={(value) => value !== undefined && set(['start'], Math.max(1, value), true)}
          />
        </At>
        <At field={`${F}.most`} pointer={mechanicPointer(props, ['most'])}>
          <NumberField
            label="Most hearts a player can have"
            value={num(data.most, 20)}
            integer
            testId="game-hearts-most"
            onCommit={(value) => value !== undefined && set(['most'], Math.max(1, value), true)}
          />
        </At>
        <At field={`${F}.per_kill`} pointer={mechanicPointer(props, ['per_kill'])}>
          <NumberField
            label="Hearts taken per kill"
            value={num(data.per_kill, 1)}
            integer
            testId="game-hearts-per-kill"
            onCommit={(value) => value !== undefined && set(['per_kill'], Math.max(1, value), true)}
          />
        </At>
      </div>
      <p className="text-muted text-xs" data-testid="game-hearts-help">
        {heartsHelp(otherDeaths)}
      </p>
    </Section>
  );
}

/** **When someone has no hearts left**. */
export function HeartsZeroSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const atZero = textOf(data.at_zero) || 'spectate';
  const seconds = num(data.kept_out_seconds, 3600);
  const again = num(data.start_again_hearts, 3);
  const againAsked = useAskedFor(mechanicPointer(props, ['start_again_hearts']));
  const againField = (
    <At field={`${F}.start_again_hearts`} pointer={mechanicPointer(props, ['start_again_hearts'])}>
      <NumberField
        label="Hearts they start again with"
        value={again}
        integer
        testId="game-hearts-again"
        onCommit={(value) =>
          value !== undefined && set(['start_again_hearts'], Math.max(1, value), true)
        }
      />
    </At>
  );
  const inMain = atZero === 'start_again' || againAsked;
  return (
    <Section
      title="When someone has no hearts left"
      testId="game-hearts-zero"
      why="What happens to a player at zero."
      more={
        <>
          {!inMain && againField}
          <p className="text-muted text-xs">
            Time kept out is counted while the server runs. On a Paper server, a ban can count it
            while the server is off too:
          </p>
          <HeartsPaperSetting {...props} />
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.at_zero`} pointer={mechanicPointer(props, ['at_zero'])}>
          <ChoiceField
            label="They"
            value={atZero}
            choices={['spectate', 'kept_out', 'start_again']}
            labels={atZeroLabels(again)}
            testId="game-hearts-at-zero"
            onChange={(value) => {
              const next = value ?? 'spectate';
              const mechanic: JsonObject = { ...data, at_zero: next };
              if (next === 'kept_out' && mechanic.kept_out_seconds === undefined) {
                mechanic.kept_out_seconds = 3600;
              }
              if (next === 'start_again' && mechanic.start_again_hearts === undefined) {
                mechanic.start_again_hearts = 3;
              }
              props.parts.set(['mechanics', props.mechanic.index], mechanic);
            }}
          />
        </At>
        <At field={`${F}.kept_out_seconds`} pointer={mechanicPointer(props, ['kept_out_seconds'])}>
          <DurationField
            label="For"
            seconds={seconds}
            testId="game-hearts-kept-out"
            onCommit={(value) => set(['kept_out_seconds'], value, true)}
          />
        </At>
        {inMain && againField}
      </div>
      {atZero !== 'kept_out' && (
        <p className="text-muted text-xs" data-testid="game-hearts-kept-out-note">
          How long only counts when they are kept out.
        </p>
      )}
    </Section>
  );
}

/** **Heart items**. */
export function HeartItemsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const heart = data.heart_item === undefined ? undefined : objectOf(data.heart_item);
  const heartName = textOf(heart?.name) || 'Heart';
  const recipe = heart?.recipe;
  const takes = recipeWords(recipe);
  const revive = data.revive === undefined ? undefined : objectOf(data.revive);
  const reviveItem = objectOf(revive?.item);
  const reviveName = textOf(reviveItem.name) || 'revive item';
  const reviveHearts = num(revive?.hearts, 3);
  const withdraw = data.withdraw === true;
  return (
    <Section
      title="Heart items"
      testId="game-heart-items"
      why="Let players craft or withdraw hearts as an item they can give away."
      more={
        <>
          {heart !== undefined && (
            <fieldset className="flex flex-col gap-2" data-testid="game-heart-item-more">
              <legend className="text-muted text-xs">The {heartName}</legend>
              <GameItemFields
                parts={props.parts}
                value={heart}
                path={['mechanics', props.mechanic.index, 'heart_item']}
                field={`${F}.heart_item`}
                testId="game-heart-item"
                where="main"
              />
              <GameItemFields
                parts={props.parts}
                value={heart}
                path={['mechanics', props.mechanic.index, 'heart_item']}
                field={`${F}.heart_item`}
                testId="game-heart-item"
                where="more"
              />
            </fieldset>
          )}
          {revive !== undefined && (
            <fieldset className="flex flex-col gap-2" data-testid="game-revive-more">
              <legend className="text-muted text-xs">The {reviveName}</legend>
              <GameItemFields
                parts={props.parts}
                value={reviveItem}
                path={['mechanics', props.mechanic.index, 'revive', 'item']}
                field={`${F}.revive.item`}
                testId="game-revive-item"
                where="main"
              />
              <GameItemFields
                parts={props.parts}
                value={reviveItem}
                path={['mechanics', props.mechanic.index, 'revive', 'item']}
                field={`${F}.revive.item`}
                testId="game-revive-item"
                where="more"
              />
            </fieldset>
          )}
        </>
      }
    >
      <At field={`${F}.heart_item`} pointer={mechanicPointer(props, ['heart_item'])}>
        <CheckField
          label="Recipe"
          checked={recipe !== undefined}
          testId="game-heart-recipe"
          onChange={(checked) =>
            set(
              ['heart_item'],
              checked
                ? { ...(heart ?? HEART_ITEM), recipe: HEART_RECIPE }
                : withdraw && heart !== undefined
                  ? withoutKey(heart, 'recipe')
                  : undefined,
            )
          }
        />
        <p className="pl-6 text-xs" data-testid="game-heart-recipe-words">
          {recipe === undefined
            ? `Nobody can craft a ${heartName}.`
            : `${capitalise(takes ?? 'Nothing')} make 1 ${heartName}; using it adds a heart.`}
        </p>
      </At>
      <At field={`${F}.withdraw`} pointer={mechanicPointer(props, ['withdraw'])}>
        <CheckField
          label="Command"
          checked={withdraw}
          testId="game-heart-withdraw"
          onChange={(checked) => {
            const mechanic: JsonObject = { ...data, withdraw: checked };
            if (checked && heart === undefined) mechanic.heart_item = { ...HEART_ITEM };
            props.parts.set(['mechanics', props.mechanic.index], mechanic);
          }}
        />
        <p className="pl-6 text-xs" data-testid="game-heart-withdraw-words">
          /withdraw turns one of your hearts into a {heartName} item (not below 1).
        </p>
        <p className="pl-6 text-muted text-xs" data-testid="game-heart-withdraw-needs">
          Without mods players type /trigger withdraw; a real /withdraw command needs MSM’s mod.
        </p>
      </At>
      <At field={`${F}.revive`} pointer={mechanicPointer(props, ['revive'])}>
        <CheckField
          label="Revive"
          checked={revive !== undefined}
          testId="game-heart-revive"
          onChange={(checked) => set(['revive'], checked ? REVIVE : undefined)}
        />
        <p className="pl-6 text-xs" data-testid="game-heart-revive-words">
          {revive === undefined
            ? 'Nobody can bring back a player who ran out.'
            : `${article(reviveName)} brings back a player who ran out, with ${heartsWords(reviveHearts)}.`}
        </p>
        {revive !== undefined && (
          <div className="pl-6">
            <At field={`${F}.revive.hearts`} pointer={mechanicPointer(props, ['revive', 'hearts'])}>
              <NumberField
                label="Hearts they come back with"
                value={reviveHearts}
                integer
                testId="game-heart-revive-hearts"
                onCommit={(value) =>
                  value !== undefined && set(['revive', 'hearts'], Math.max(1, value), true)
                }
              />
            </At>
          </div>
        )}
      </At>
    </Section>
  );
}

/** `object` without `key`. */
function withoutKey(object: JsonObject, key: string): JsonObject {
  const out = { ...object };
  delete out[key];
  return out;
}

const capitalise = (text: string): string =>
  text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);

/** "A Revive beacon", "An ember". */
const article = (name: string): string => `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name}`;
