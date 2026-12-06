/**
 * **Choosing a kit** (ADR 0132 D12; the `kit_choice` mechanic of batch 3, B885, the B880 spike's
 * K38): players pick their kit from a menu, a dialog whose buttons run `/trigger`; the choice is
 * kept, the kit given when the round puts them in, and a player who picks nothing gets the
 * default kit. The kits offered (2 to 8, each with its button's words and the item shown beside
 * it), when the menu opens and the default kit are in the main area; how long players have to
 * choose and, on a Paper server, a chest menu in place of the dialog (B788) are in More options.
 *
 * Its live view is the menu itself, drawn as Minecraft draws the dialog (ADR 0120's dialog view,
 * the same dialog the lowering writes), and the kits practice players played with in a match on
 * the game's real lowered files ("Ann played with the Bow kit; Sam played with the Sword kit
 * (chose none)"); both follow every edit.
 *
 * @packageDocumentation
 */

import type { Element, Json, ResourceLocation } from '@msm/core';
import { kitMenuDialog, readKitChoice } from '@msm/plugin-games';
import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { useHub } from '../../../gamehub/tabs/shared/hub-context';
import DialogScreen from '../../../liveviews/data/dialog/DialogScreen';
import { NOT_SET_UP_VANILLA_DATA } from '../../../liveviews/vanilla-data';
import { DEFAULT_PREFS } from '../../../liveviews/view-prefs';
import { TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { type JsonObject, listOf, objectOf, textOf } from '../games-model';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  RemoveButton,
  TakeOut,
} from './fields';
import { KIT_KIND } from './game-model';
import { useSectionMatch } from './match-play';
import { ChestMenuSetting } from './PaperSettings';

/** Whether the Game Studio offers the mechanic: `true` since B885. */
export const LISTED = true;

const F = 'mechanics[kit_choice]';

/** The fewest and most kits a menu offers. */
const FEWEST = 2;
const MOST = 8;

/** The menu as a dialog element the dialog view draws (not saved: the lowering writes its own). */
export function kitMenuElement(game: Element, mechanic: JsonObject): Element {
  const settings = readKitChoice(mechanic);
  const at = game.id.indexOf(':');
  const namespace = at < 0 ? 'minecraft' : game.id.slice(0, at);
  const dialog = kitMenuDialog(settings, (n, name) => ({
    label: { text: name },
    action: { type: 'minecraft:run_command', command: `/trigger ${namespace}.msm_kit set ${n}` },
  }));
  return {
    formatVersion: 1,
    id: `${game.id}_kit_menu` as ResourceLocation,
    kind: 'minecraft:dialog',
    data: dialog as Json,
    meta: game.meta,
  };
}

/** When the menu opens, in words. */
const WHEN_LABELS = {
  each_round: 'Before each round',
  lobby: 'In the lobby, once',
};

/** The live view: the menu as players see it, and the kits played with in a practice match. */
function MenuView(props: MechanicProps) {
  const { studio } = props.parts;
  const element = useMemo(
    () => kitMenuElement(studio.element, props.mechanic.data),
    [studio.element, props.mechanic.data],
  );
  const played = useSectionMatch(studio.project, studio.element, studio.target);
  const match = played?.kind === 'played' ? played.match : undefined;
  const settings = readKitChoice(props.mechanic.data);
  return (
    <div className="flex flex-col gap-2" data-testid="game-kit-choice-live">
      <div data-testid="game-kit-choice-menu">
        <DialogScreen
          project={studio.project}
          element={element}
          vanilla={NOT_SET_UP_VANILLA_DATA}
          vanillaAssets={null}
          preferences={DEFAULT_PREFS}
          onPreferences={() => undefined}
          onSetup={() => undefined}
        />
      </div>
      <p className="text-xs" data-testid="game-kit-choice-words">
        {settings.when === 'each_round'
          ? 'The menu opens for everyone before each round'
          : 'The menu opens in the lobby, and before a round for anyone who has not chosen'}
        {`; the countdown lasts at least ${settings.chooseSeconds} seconds so they can choose.`}
        {settings.defaultKit === undefined
          ? ' Pick the kit of a player who chooses nothing.'
          : ` A player who chooses nothing gets the ${settings.defaultName} kit.`}
      </p>
      {match !== undefined && match.kits.size > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs" data-testid="game-kit-choice-played">
          {[...match.kits].map(([who, kit]) => (
            <li key={who} data-testid="game-kit-choice-player" data-player={who} data-kit={kit}>
              {who} played with the {kit} kit
              {match.defaulted.includes(who) ? ' (chose none)' : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** **Choosing a kit**. */
export function KitChoiceSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const hub = useHub();
  const offers = listOf(data.kits).map(objectOf);
  const seconds = typeof data.choose_seconds === 'number' ? data.choose_seconds : 15;
  return (
    <Section
      title="Choosing a kit"
      testId="game-kit-choice"
      why="Players pick their gear from a menu."
      more={
        <>
          <At field={`${F}.choose_seconds`} pointer={mechanicPointer(props, ['choose_seconds'])}>
            <NumberField
              label="Seconds to choose before a round"
              value={seconds}
              integer
              testId="game-kit-choice-seconds"
              onCommit={(value) =>
                value !== undefined &&
                set(['choose_seconds'], Math.min(120, Math.max(5, Math.trunc(value))), true)
              }
            />
          </At>
          <ChestMenuSetting
            parts={props.parts}
            value={data}
            path={['mechanics', props.mechanic.index]}
            field={`${F}.on_paper.chest_menu`}
            testId="game-kit-choice-paper-menu"
          />
          <TakeOut {...props} label="Take the kit menu out of this game" />
        </>
      }
    >
      <MenuView {...props} />
      <ol className="flex flex-col gap-2" data-testid="game-kit-choice-kits">
        {offers.map((offer, k) => (
          <li
            key={k}
            className="flex flex-wrap items-end gap-3 rounded border border-border p-2"
            data-pointer={mechanicPointer(props, ['kits', k])}
            data-testid="game-kit-choice-kit"
          >
            <At field={`${F}.kits[].kit`} pointer={mechanicPointer(props, ['kits', k, 'kit'])}>
              <OwnThingField
                parts={props.parts}
                kind={KIT_KIND}
                label={`Kit ${k + 1}`}
                value={offer.kit}
                emptyLabel="Pick a kit"
                testId={`game-kit-choice-kit-${k}`}
                onChange={(value) => set(['kits', k, 'kit'], value ?? '')}
              />
            </At>
            <At field={`${F}.kits[].name`} pointer={mechanicPointer(props, ['kits', k, 'name'])}>
              <TextField
                label="Its button says"
                value={offer.name}
                testId={`game-kit-choice-name-${k}`}
                onCommit={(value) =>
                  set(
                    ['kits', k, 'name'],
                    value === undefined || value === '' ? undefined : value,
                    true,
                  )
                }
              />
            </At>
            <At field={`${F}.kits[].icon`} pointer={mechanicPointer(props, ['kits', k, 'icon'])}>
              <ItemField
                parts={props.parts}
                label="The item shown beside it"
                value={offer.icon}
                testId={`game-kit-choice-icon-${k}`}
                onChange={(value) => set(['kits', k, 'icon'], value ?? 'minecraft:chest')}
              />
            </At>
            {offers.length > FEWEST && (
              <RemoveButton
                label="Take this kit off the menu"
                testId={`game-kit-choice-remove-${k}`}
                onClick={() =>
                  set(
                    ['kits'],
                    offers.filter((_one, at) => at !== k),
                  )
                }
              />
            )}
          </li>
        ))}
      </ol>
      {offers.length < MOST && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-kit-choice-add"
          onClick={() => set(['kits', offers.length], { kit: '', icon: 'minecraft:chest' })}
        >
          <Plus size={14} aria-hidden />
          Add a kit to the menu
        </button>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.when`} pointer={mechanicPointer(props, ['when'])}>
          <ChoiceField
            label="Players choose"
            value={textOf(data.when) === 'lobby' ? 'lobby' : 'each_round'}
            choices={['each_round', 'lobby']}
            labels={WHEN_LABELS}
            testId="game-kit-choice-when"
            onChange={(value) => set(['when'], value ?? 'each_round')}
          />
        </At>
        <At field={`${F}.default_kit`} pointer={mechanicPointer(props, ['default_kit'])}>
          <OwnThingField
            parts={props.parts}
            kind={KIT_KIND}
            label="A player who chooses nothing gets"
            value={data.default_kit}
            emptyLabel="Pick a kit"
            testId="game-kit-choice-default"
            onChange={(value) => set(['default_kit'], value ?? '')}
          />
        </At>
      </div>
      {hub.project !== null && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-kit-choice-make"
          onClick={() => hub.onMakeNew(KIT_KIND)}
        >
          <Plus size={14} aria-hidden />
          Make a kit
        </button>
      )}
      <p className="text-muted text-xs" data-testid="game-kit-choice-limit">
        Plays without mods. A player can change their mind until the round starts; one whose role
        has its own kit gets that one instead.
      </p>
    </Section>
  );
}
