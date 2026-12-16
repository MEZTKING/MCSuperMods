/**
 * Plain-language problems for Very easy mode (ADR 0083 D5): one sentence per problem code that a
 * beginner can meet through the Creator flows, Rules and the Very easy Studios, naming the thing
 * by its display name (never an id or a pointer), and the one-step fix when there is one. Codes
 * without an entry read "Something in <thing> needs fixing" with the original message behind
 * "Show details". The same words appear on Rule cards (`PlainProblemWordsContext`). Pure: no DOM,
 * no session, so it runs in Node tests.
 *
 * @packageDocumentation
 */

import {
  type Element,
  findElement,
  type Json,
  type Problem,
  type Project,
  type ResourceLocation,
} from '@msm/core';

/** A fix "Things to fix" offers as one click. */
export type PlainFix =
  /** Removes the rule step the problem points at (a rule book's `do` or `else` entry). */
  | 'remove-step'
  /** Opens the picture painter on the missing picture, which Save then adds to the project. */
  | 'paint-picture';

/** The button labels of the fixes. */
export const PLAIN_FIX_LABELS: Readonly<Record<PlainFix, string>> = {
  'remove-step': 'Remove this step',
  'paint-picture': 'Paint the picture',
};

/** One entry of the table: the words, given the thing's display name, and the fix. */
export interface PlainProblemEntry {
  readonly words: (thing: string) => string;
  readonly fix?: PlainFix;
  /**
   * The problem's own message is already a plain sentence and carries what the table cannot (a
   * rule's sentence, counts): {@link plainProblem} shows it; `words` is the line without them.
   */
  readonly own?: true;
}

export const entry = (words: (thing: string) => string, fix?: PlainFix): PlainProblemEntry =>
  fix === undefined ? { words } : { words, fix };

const step = (words: (thing: string) => string): PlainProblemEntry => entry(words, 'remove-step');

/** An entry whose problem says it best itself ({@link PlainProblemEntry.own}). */
const own = (words: (thing: string) => string): PlainProblemEntry => ({ words, own: true });

/** A missing part of the Paper export: the Paper runtime, or the script engine beside it. */
const paperPart = entry(
  () =>
    'MCSuperMods is missing the part it needs to make Paper server plugins. Reinstall MCSuperMods.',
);

/** A problem whose own message is plain (it names the version from the facts, no path). */
const asSaid = own((t) => `Something in ${t} needs changing for this version of Minecraft.`);

/** The problem codes of what some versions do not have yet (ADR 0149 D5; `version-words.ts`). */
export const NOT_YET_CODES = {
  paper: 'export.no-paper-target',
  'java-project': 'export.no-java-project-target',
} as const;

/** The table, keyed by problem code. */
export const PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  // Rules (ADR 0082) ---------------------------------------------------------------------
  'rules.unknown-trigger': entry(
    (t) => `A rule in ${t} starts with a "When" this version of MCSuperMods does not know.`,
  ),
  'rules.unknown-step': step(
    (t) => `A step in ${t} is one this version of MCSuperMods does not know.`,
  ),
  'rules.unknown-condition': entry(
    (t) => `A rule in ${t} checks something this version of MCSuperMods does not know.`,
  ),
  'rules.unknown-value': step(
    (t) => `A step in ${t} uses a number this version of MCSuperMods does not know.`,
  ),
  'rules.unknown-place': step(
    (t) => `A step in ${t} names a place or a someone this version of MCSuperMods does not know.`,
  ),
  'rules.unknown-subject': entry(
    (t) => `A rule in ${t} is about a thing that is not in your mod any more. Pick another one.`,
  ),
  'rules.wrong-trigger': entry(
    (t) =>
      `A rule in ${t} waits for something that cannot happen to that thing. Pick another "When".`,
  ),
  'rules.needs-component': entry(
    (t) =>
      `A rule in ${t} needs its thing to be able to do this first (for example, to be thrown or to hold things).`,
  ),
  'rules.no-such-actor': step(
    (t) => `A step in ${t} names someone who is not there when the rule happens.`,
  ),
  'rules.needs-one-actor': step(
    (t) =>
      `A check in ${t} asks about one someone, but it is set to every player nearby. Pick the player, the mob or the other one.`,
  ),
  'rules.no-such-place': step(
    (t) => `A step in ${t} says "here", but this rule does not happen in one place.`,
  ),
  'rules.cannot-stop': step(
    (t) => `A rule in ${t} tries to stop something that cannot be stopped.`,
  ),
  'rules.not-for-trigger': step(
    (t) =>
      `A rule in ${t} uses a step or a check that only works with another "When" (such as "Stop the placing" when a player places a block).`,
  ),
  'rules.not-a-number': step(
    (t) => `A step in ${t} uses "the way it faces" where a number is needed. Use it in a message.`,
  ),
  'rules.no-command-form': step(
    (t) =>
      `A step in ${t} needs a command this Minecraft version does not have in MSM. Pick another step.`,
  ),
  'rules.no-such-phase': entry(
    (t) => `A rule in ${t} names a phase the one block does not have. Pick one of its phases.`,
  ),
  'rules.unknown-variant': step(
    (t) => `A step or check in ${t} names a look the mob does not have. Pick one of its variants.`,
  ),
  'rules.no-display-model': step(
    (t) =>
      `A step in ${t} plays an animation on a block that shows no animated model. Give the block a model first.`,
  ),
  'rules.needs-plain': step(
    (t) => `"Light a portal" in ${t} only works in a rule without "if", "repeat" or counters.`,
  ),
  'rules.event-id-clash': entry(
    (t) => `A rule in ${t} clashes with something the thing already does. Rename the rule.`,
  ),
  'rules.too-deep': step(
    (t) => `A rule in ${t} has steps inside steps more than three times. Make it simpler.`,
  ),
  'rules.too-many-steps': entry((t) => `A rule in ${t} has more than 50 steps. Split it in two.`),
  'rules.bad-key': entry(
    (t) => `A rule in ${t} has a broken name inside. Duplicate it and delete the old one.`,
  ),
  'rules.no-scripts': entry(
    (t) => `Rules with "if", "repeat" or counters in ${t} need the Fabric version of Minecraft.`,
  ),
  'rules.duplicate-key': entry(
    (t) => `Two rules in ${t} share a name inside. Duplicate one of them and delete the original.`,
  ),
  'rules.bad-counter-name': entry((t) => `A counter in ${t} has a name that is too long or empty.`),
  'rules.duplicate-counter': entry((t) => `Two counters in ${t} have the same name.`),
  'rules.undeclared-counter': entry(
    (t) => `A rule in ${t} uses a counter that has not been made yet. Pick it again from the list.`,
  ),
  'rules.script-path-clash': entry(
    (t) => `${t} clashes with another rule book's hidden file. Rename one of the books.`,
  ),
  'rules.unknown-hud': step(
    (t) =>
      `A step in ${t} shows something on screen that is not in your mod any more. Pick another one.`,
  ),
  'rules.needs-jar': own(() => 'Some rules need MSM’s Fabric mod.'),
  'rules.not-in-eject': entry(
    (t) => `A rule in ${t} needs code, so it does nothing in the Java project.`,
  ),

  // Blocks and items -----------------------------------------------------------------------
  'blocks-items.missing-model': entry(
    (t) => `${t} has no shape picture (model) to show. Pick a picture for it.`,
  ),
  'blocks-items.unknown-event': entry(
    (t) => `${t} runs something that is not in your mod any more.`,
  ),
  'blocks-items.event-cycle': entry(
    (t) => `${t} has actions that start each other forever. Remove one of them.`,
  ),
  'blocks-items.bad-mod-id': entry(
    () => 'Your mod has a name Minecraft cannot use. Use small letters, numbers and _ only.',
  ),
  'blocks-items.reserved-mod-id': entry(
    () => 'Your mod has a name another mod already uses. Pick another name.',
  ),
  'blocks-items.unknown-tool-tier': entry((t) => `${t} uses a tool strength that does not exist.`),
  'blocks-items.item-collision': entry(
    (t) => `${t} has the same name inside as a block's item. Rename one of them.`,
  ),
  'blocks-items.unknown-armor-material': entry(
    (t) => `${t} is made of an armour material that does not exist.`,
  ),
  'blocks-items.unknown-equipment-asset': entry(
    (t) => `${t} has no picture for how it looks when worn.`,
  ),
  'blocks-items.component-conflict': entry(
    (t) => `${t} is set to do two things when used that cannot go together. Turn one off.`,
  ),
  'blocks-items.missing-pull-model': entry((t) => `${t} has no picture for being pulled back.`),
  'blocks-items.passthrough-needs-data-pack': entry(
    (t) => `Part of ${t} only works once the world has loaded, so the game leaves it out.`,
  ),
  'blocks-items.model-not-cube': entry(
    (t) => `${t} does not look like a full block, but it acts like one. Pick a shape for it.`,
  ),
  'blocks-items.transparent-texture-on-solid-block': entry(
    (t) =>
      `The picture of ${t} has see-through parts, but the block is solid. Turn on "See-through".`,
  ),
  'blocks-items.while-worn-without-armor': entry(
    (t) => `${t} does something while worn, but it cannot be worn.`,
  ),
  'blocks-items.entity-inside-solid-block': entry(
    (t) => `Nothing can be inside ${t}, because it is a full solid block. Change its shape.`,
  ),
  'blocks-items.fast-tick-trigger': entry(
    (t) => `${t} does something big very often, which can slow the game down.`,
  ),
  'blocks-items.spawn-group-size': entry(
    (t) => `${t} has a biggest group smaller than its smallest group.`,
  ),
  'blocks-items.duplicate-biome-feature': entry(
    (t) => `${t} adds something to a place in your mod that already has it.`,
  ),
  'blocks-items.addition-vanilla-feature': entry(
    (t) =>
      `${t} adds one of the game's own world features, which can stop worlds from loading. Make your own copy of it.`,
  ),
  'blocks-items.bad-loot-pool': entry((t) => `The extra drops of ${t} are set up wrong.`),
  'blocks-items.unknown-loot-item': entry((t) => `${t} drops something that does not exist.`),
  'blocks-items.potion-effect-missing': entry(
    (t) => `${t} gives an effect that is not in your mod any more.`,
  ),
  'blocks-items.potion-duplicate-brewing': entry(
    (t) => `${t} is brewed the same way as another potion. Change what goes in.`,
  ),
  'blocks-items.potion-id-collision': entry(
    (t) => `${t} has the same name inside as another potion. Rename it.`,
  ),
  'blocks-items.potion-needs-jar': entry(
    () => 'Potions only work in the Fabric mod jar. Share my mod makes one.',
  ),
  'blocks-items.component-not-for-type': entry(
    (t) => `${t} has a setting its kind of block cannot use.`,
  ),
  'blocks-items.type-needs-appearance': entry((t) => `${t} needs pictures to show.`),
  'blocks-items.generated-model-clash': entry(
    (t) => `${t} makes a shape picture whose name another one already has.`,
  ),
  'blocks-items.unknown-model-slot': entry(
    (t) => `${t} has a picture for a side its kind of block does not have.`,
  ),
  'blocks-items.missing-model-slot': entry(
    (t) => `${t} is missing a picture for one of its sides.`,
  ),
  'blocks-items.unknown-set-type': entry(
    (t) => `${t} uses a kind of door and button sound this Minecraft does not have.`,
  ),
  'blocks-items.unknown-wood-type': entry(
    (t) => `${t} uses a kind of wood this Minecraft does not have.`,
  ),
  'blocks-items.stairs-base-unknown': entry(
    (t) => `${t} is made from a block that does not exist.`,
  ),
  'blocks-items.stairs-base-cycle': entry(
    (t) => `${t} is made from itself. Pick another block to make it from.`,
  ),
  'blocks-items.strippable-target-unknown': entry(
    (t) => `${t} turns into a block that does not exist when an axe is used on it.`,
  ),
  'blocks-items.crop-stage-heights-length': entry(
    (t) => `${t} has a different number of heights than growing steps.`,
  ),
  'blocks-items.crop-bonemeal-range': entry(
    (t) => `${t} grows more with bone meal than it has growing steps.`,
  ),
  'blocks-items.crop-without-produce': entry((t) => `${t} gives nothing when it is fully grown.`),
  'blocks-items.sapling-tree-unknown': entry(
    (t) => `${t} grows into a tree that is not in your mod any more.`,
  ),
  'blocks-items.sapling-tree-not-tree': entry(
    (t) => `${t} grows into something that is not a tree.`,
  ),
  'blocks-items.leaves-will-decay': entry(
    (t) => `${t} will disappear on its own, because no log of its tree is near it.`,
  ),
  'blocks-items.block-item-id-clash': entry(
    (t) => `${t} has an item whose name another thing already has. Rename one of them.`,
  ),
  'blocks-items.particle-on-tinted-leaves': entry(
    (t) => `The falling leaves of ${t} do not take the colour of the trees around them.`,
  ),
  'blocks-items.portal-destination-unknown': entry(
    (t) => `${t} leads to a world that does not exist.`,
  ),
  'blocks-items.portal-same-dimension': entry((t) => `${t} leads back to the world it is in.`),
  'blocks-items.portal-frame-unknown': entry(
    (t) => `The frame of ${t} is made of a block that does not exist.`,
  ),
  'blocks-items.portal-frame-block-needed': entry(
    (t) => `${t} needs a block to build its frame from.`,
  ),
  'blocks-items.portal-igniter-unknown': entry(
    (t) => `${t} is lit with an item that does not exist.`,
  ),
  'blocks-items.portal-particle-options': entry(
    (t) => `The sparkles of ${t} need a colour or a block picked.`,
  ),
  'blocks-items.portal-sound-unknown': entry((t) => `${t} plays a sound that does not exist.`),
  'blocks-items.portal-event-unknown': entry(
    (t) => `${t} runs something that is not in your mod any more when someone travels.`,
  ),
  'blocks-items.portal-frame-clash': entry(
    (t) => `${t} uses the same frame as another portal. Pick another frame block.`,
  ),
  'blocks-items.light-portal-not-portal': step(
    (t) => `A step in ${t} lights a block that is not a portal.`,
  ),
  'blocks-items.particle-lifetime-range': entry(
    (t) => `${t} lives for a shortest time longer than its longest time.`,
  ),
  'blocks-items.particle-frame-ticks-unused': entry(
    (t) => `${t} has a picture speed, but only one picture.`,
  ),
  'blocks-items.particle-description-clash': entry(
    (t) => `${t} has the same name as one of your particles. Rename it.`,
  ),
  'blocks-items.particle-needs-options': entry(
    (t) => `The particles of ${t} need a colour or a block picked.`,
  ),
  'blocks-items.particle-options-unknown-type': entry(
    (t) => `${t} uses particles that do not exist.`,
  ),
  'blocks-items.particle-options-invalid': entry(
    (t) => `The particle settings of ${t} are not right. Pick the colour or block again.`,
  ),
  'blocks-items.particle-texture-missing': entry(
    (t) => `${t} is missing one of its pictures.`,
    'paint-picture',
  ),
  'blocks-items.container-layout-fields': entry(
    (t) => `${t} has a setting that does not fit its kind of inventory.`,
  ),
  'blocks-items.keep-contents-layout': entry(
    (t) => `${t} can only keep its contents when broken if it holds 3 rows.`,
  ),
  'blocks-items.container-sound-unknown': entry(
    (t) => `${t} plays a sound that does not exist when opened or closed.`,
  ),
  'blocks-items.container-event-unknown': entry(
    (t) => `${t} runs something that is not in your mod any more when opened or closed.`,
  ),
  'blocks-items.machine-and-container': entry(
    (t) => `${t} is both a machine and a storage block. Pick one.`,
  ),
  'blocks-items.machine-recipe-type-unknown': entry(
    (t) => `${t} uses a kind of recipe that does not exist.`,
  ),
  'blocks-items.machine-recipe-item-unknown': entry(
    (t) => `A recipe of ${t} uses an item that does not exist.`,
  ),
  'blocks-items.machine-without-recipes': entry((t) => `${t} has no recipes, so it makes nothing.`),
  'blocks-items.machine-fuel-unused': entry(
    (t) => `${t} does not burn fuel, so its fuel slot stays empty.`,
  ),
  'blocks-items.machine-time-range': entry((t) => `${t} takes too long to make something.`),
  'blocks-items.machine-event-unknown': entry(
    (t) => `${t} runs something that is not in your mod any more when it works.`,
  ),
  'blocks-items.machine-recipes-without-machine': entry(
    (t) => `${t} has machine recipes but no machine to use them.`,
  ),
  'blocks-items.weathering-next-unknown': entry(
    (t) => `${t} ages into a block that is not in your mod any more. Pick another one.`,
  ),
  'blocks-items.weathering-cycle': entry(
    (t) => `${t} ages in a circle and would never stop. Let the last stage stop ageing.`,
  ),
  'blocks-items.weathering-stage-order': entry(
    (t) => `${t} skips or repeats a stage when it ages, so it ages unevenly.`,
  ),
  'blocks-items.waxable-not-weathering': entry(
    (t) => `${t} can be waxed, but it does not age. Make it age or turn waxing off.`,
  ),
  'blocks-items.waxable-target-unknown': entry(
    (t) => `${t} turns into a waxed block that is not in your mod any more. Pick another one.`,
  ),
  'blocks-items.waxed-block-invalid': entry(
    (t) =>
      `The waxed block of ${t} still ages, or is shared with another block. Give it its own waxed block that does not age.`,
  ),
  'blocks-items.max-stack-size': entry(
    (t) => `${t} holds things inside, so it can only stack to 1. Set its stack size to 1.`,
  ),
  'blocks-items.berry-unknown': entry(
    (t) => `${t} gives a berry that is not an item in your mod or in Minecraft. Pick another item.`,
  ),
  'blocks-items.potted-plant-unknown': entry(
    (t) => `${t} holds a plant that is not in your mod or in Minecraft. Pick another plant.`,
  ),
  'blocks-items.potted-plant-not-plant': entry(
    (t) =>
      `${t} holds something that cannot go in a pot, or a plant Minecraft already has a pot for. Pick a small plant of your own.`,
  ),
  'blocks-items.light-fixed-by-state': entry(
    (t) =>
      `${t} sets its own light from how many there are or whether it is lit, so its light setting is not used.`,
  ),
  'blocks-items.generated-block-clash': entry(
    (t) =>
      `${t} makes a second block (its wall or attached part) whose name is already taken. Rename one of them.`,
  ),
  'blocks-items.stem-fruit-unknown': entry(
    (t) =>
      `${t} grows a fruit that is not a block in your mod or in Minecraft. Pick another block.`,
  ),
  'blocks-items.sign-gui-picture-missing': entry(
    (t) =>
      `${t} has no picture for the screen you write on. Pick the sign's picture again in its Textures.`,
  ),
  'blocks-items.torch-particle-not-simple': entry(
    (t) =>
      `${t} uses a particle that needs extra settings, which a torch cannot give. Pick a simple particle.`,
  ),

  // Mobs -----------------------------------------------------------------------------------
  'entities.unknown-event': entry((t) => `${t} runs something that is not in your mod any more.`),
  'entities.event-cycle': entry(
    (t) => `${t} has actions that start each other forever. Remove one of them.`,
  ),
  'entities.unknown-model': entry((t) => `${t} has no body shape. Pick one for it.`),
  'entities.unknown-animations': entry((t) => `${t} uses moves that do not exist.`),
  'entities.unknown-animation-name': entry((t) => `${t} plays a move it does not have.`),
  'entities.missing-texture': entry((t) => `${t} is missing its picture.`, 'paint-picture'),
  'entities.egg-texture-missing': entry(
    (t) => `The spawn egg of ${t} is missing its picture.`,
    'paint-picture',
  ),
  'entities.group-range': entry((t) => `${t} has a biggest group smaller than its smallest group.`),
  'entities.goal-needs-targets': entry((t) => `${t} is set to hunt, but has nothing to hunt.`),
  'entities.melee-without-attack': entry(
    (t) => `${t} is set to fight up close, but has no attack strength.`,
  ),
  'entities.component-needs-base': entry(
    (t) => `${t} needs to be an animal to do this. Change its kind of mob to an animal.`,
  ),
  'entities.ranged-goal-without-component': entry(
    (t) => `${t} is set to shoot, but has nothing to shoot.`,
  ),
  'entities.ranged-without-goal': entry((t) => `${t} has something to shoot, but never shoots.`),
  'entities.unknown-projectile': entry((t) => `${t} shoots something that does not exist.`),
  'entities.controlled-by-owner-needs-tameable': entry(
    (t) => `${t} can only be steered by its owner if it can be tamed.`,
  ),
  'entities.variant-texture-missing': entry(
    (t) => `One of the looks of ${t} is missing its picture.`,
    'paint-picture',
  ),
  'entities.duplicate-variant-id': entry((t) => `Two looks of ${t} have the same name.`),
  'entities.variants-without-biomes': entry(
    (t) => `One of the looks of ${t} never shows, because no place is picked for it.`,
  ),
  'entities.saddle-bone-unknown': entry((t) => `${t} has no part to put the saddle on.`),
  'entities.vanilla-renderer-subset': entry(
    (t) => `Some moves of ${t} are not shown without GeckoLib.`,
  ),
  'entities.geckolib-renderer-target': entry(
    (t) => `${t} needs GeckoLib, which this Minecraft does not have.`,
  ),
  'entities.mode-category': entry((t) => `${t} swims, but spawns like a land mob.`),
  'entities.monster-base-creature': entry(
    (t) => `${t} is a monster but spawns like a friendly animal.`,
  ),

  // Traders, jobs, storage and shoulder pets (ADR 0098, B476) ---------------------------------
  'entities.work-site-unknown': entry(
    (t) => `${t} restocks at a block that does not exist. Pick a block for its work site.`,
  ),
  'entities.work-site-without-restock': entry(
    (t) => `${t} has a work site but never restocks, so it never goes there. Let it restock.`,
  ),
  'entities.gift-without-item': entry(
    (t) => `${t} likes gifts but no gift is chosen. Pick the item players give it.`,
  ),
  'entities.villager-type-taken': entry(
    (t) =>
      `${t} uses the name of one of Minecraft's own villager looks. Give it a name of its own.`,
  ),
  'entities.villager-type-biome-shared': entry(
    (t) =>
      `${t} shares a biome with another villager look, so only one of them shows there. Give each its own biomes.`,
  ),
  'entities.villager-type-texture-missing': entry(
    (t) => `${t} has no picture yet, so its villagers look unfinished. Draw or add its picture.`,
  ),
  'entities.trade-set-unknown': entry(
    (t) => `${t} trades from a list of trades that does not exist. Pick other trades for it.`,
  ),
  'entities.trade-set-villager-only': entry(
    (t) =>
      `${t} borrows trades that only some villagers may offer, so it offers fewer of them or none. Give it trades of its own.`,
  ),
  'entities.trader-monster': entry(
    (t) => `${t} is a monster, so it does not trade at night. That is allowed.`,
  ),
  'entities.job-site-taken': entry(
    (t) =>
      `${t} uses a block that already belongs to Minecraft or to another job as its work block. Pick a block of your own.`,
  ),
  'entities.job-site-unknown': entry(
    (t) => `${t} needs a work block of your own. Make a block and pick it.`,
  ),
  'entities.shoulder-too-wide': entry(
    (t) => `${t} is too wide to sit on a shoulder. Make it narrower, or let it stay on the ground.`,
  ),
  'entities.shoulder-needs-tameable': entry(
    (t) => `${t} can only sit on a shoulder if it is an animal that can be tamed.`,
  ),
  'entities.storage-rows': entry(
    (t) => `${t} holds more than the one chest put on it. That is allowed.`,
  ),

  // Liquids (ADR 0099, B477) -------------------------------------------------------------------
  'blocks-items.generated-item-clash': entry(
    (t) => `The bucket of ${t} has the same name as another thing in your mod. Rename one of them.`,
  ),
  'blocks-items.fluid-flow-range': entry(
    (t) =>
      `${t} looks further for a way down than it can spread. Make it look less far, or spread further.`,
  ),
  'blocks-items.fluid-texture-missing': entry(
    (t) => `${t} is missing one of its pictures, so it looks like plain water or lava there.`,
  ),
  'blocks-items.fluid-no-fog': entry(
    (t) =>
      `${t} behaves like nothing, so players see through it as through air. Make it behave like water or lava.`,
  ),
  'blocks-items.fluid-unknown-event': entry(
    (t) =>
      `${t} runs something when you are in it that is not there any more. Pick what happens again.`,
  ),

  // Fields filled in by hand ---------------------------------------------------------------
  'schema.missing-field': entry((t) => `${t} is missing something it needs. Fill it in.`),
  'schema.unknown-field': entry((t) => `${t} has a setting Minecraft does not know.`),
  'schema.type-mismatch': entry((t) => `${t} has a setting with the wrong kind of value.`),
  'schema.out-of-range': entry((t) => `A number in ${t} is too big or too small.`),
  'schema.not-integer': entry((t) => `A number in ${t} must be a whole number.`),
  'schema.invalid-enum': entry((t) => `${t} has a choice Minecraft does not know.`),
  'schema.invalid-literal': entry((t) => `${t} has a choice Minecraft does not know.`),
  'schema.invalid-length': entry((t) => `${t} has a list or a text that is too long or too short.`),
  'schema.unknown-id': entry((t) => `${t} names something that does not exist.`),
  'schema.no-union-match': entry((t) => `${t} has a setting that is not filled in right.`),
  'schema.missing-discriminator': entry((t) => `${t} is missing what kind of thing it is.`),
  'schema.unknown-dispatch-key': entry((t) => `${t} is a kind of thing Minecraft does not know.`),

  // Things only the Fabric mod jar or the Java project can carry.
  'export.needs-jar': entry(
    (t) => `${t} only works in the Fabric mod jar. Share my mod makes one.`,
  ),
  'export.not-in-eject': entry(
    (t) => `${t} is left out of the Java project, which has no part to run it.`,
  ),

  // Commands and creative tabs (ADR 0096) ----------------------------------------------------
  'commands.bad-name': entry(
    (t) => `${t} has a name with letters it cannot use. Use small letters, digits and _ only.`,
  ),
  'commands.name-clash': entry(
    (t) => `${t} has a name that Minecraft or another of your commands already uses. Pick another.`,
  ),
  'commands.optional-not-last': entry(
    (t) => `${t} has a word you must type after one you may leave out. Put the optional ones last.`,
  ),
  'commands.text-not-last': entry(
    (t) => `${t} has a "rest of the line" text that is not last. Move it to the end.`,
  ),
  'commands.unknown-argument-type': entry(
    (t) => `${t} asks for a kind of value this Minecraft version does not have. Pick another kind.`,
  ),
  'commands.range-not-number': entry(
    (t) => `${t} has a lowest or highest value on something that is not a number.`,
  ),
  'commands.min-above-max': entry((t) => `${t} has a lowest value above its highest value.`),
  'commands.function-and-event': entry(
    (t) => `${t} runs both a function and an event. Keep one of them.`,
  ),
  'commands.unknown-event': entry((t) => `${t} runs an event that is not there any more.`),
  'commands.nothing-to-run': entry((t) => `${t} does nothing yet. Give it something to do.`),
  'commands.runs-as-player': entry(
    (t) => `Every player can use ${t}, and what it runs has operator rights.`,
  ),
  'commands.raw-text': entry(
    (t) => `${t} passes typed text on as it is, so a " typed by a player can break it.`,
  ),
  'blocks-items.creative-tab-unknown': entry(
    (t) => `${t} goes in a creative tab that is not in your mod. Make the tab or pick another.`,
  ),
  'blocks-items.creative-tab-icon-unknown': entry(
    (t) => `The creative tab ${t} shows a picture of something that does not exist. Pick another.`,
  ),
  // The tab's own order (ADR 0111 D7).
  'blocks-items.creative-tab-items-unused': entry(
    (t) =>
      `The creative tab ${t} has a list of things but is not in your own order, so the list is not used.`,
  ),
  'blocks-items.creative-tab-items-missing': entry(
    (t) =>
      `The creative tab ${t} is in your own order but lists nothing yet. Add the things in the order you want.`,
  ),
  'blocks-items.creative-tab-item-unknown': entry(
    (t) => `The creative tab ${t} lists something that does not exist, so it is left out.`,
  ),
  'blocks-items.creative-tab-item-repeated': entry(
    (t) => `The creative tab ${t} lists the same thing twice; it shows it once.`,
  ),

  // Game rules and statistics (ADR 0111 D5, D6) ---------------------------------------------
  'game-rules.min-above-max': entry((t) => `${t} has a lowest value above its highest value.`),
  'game-rules.default-out-of-range': entry(
    (t) => `${t} starts at a number outside its lowest and highest values. Change one of them.`,
  ),
  'game-rules.range-on-boolean': entry(
    (t) => `${t} is on or off, so it cannot have lowest and highest values. Remove them.`,
  ),
  'game-rules.vanilla-clash': entry(
    (t) => `Minecraft already has a setting or count called ${t}. Give yours another name.`,
  ),
  'game-rules.vanilla-name': entry(
    (t) => `Minecraft has a setting or count with the same name as ${t}; players may mix them up.`,
  ),
  'game-rules.no-name': entry((t) => `${t} has no name to show in the game. Give it a name.`),

  // Fish buckets, flight and habits (ADR 0109, B530) ----------------------------------------
  'entities.bucketable-needs-swim': entry(
    (t) => `${t} can be caught in a bucket, but only a mob that swims can. Make it swim.`,
  ),
  'entities.bucket-fields-unused': entry(
    (t) =>
      `${t} has a bucket name or picture but cannot be caught in a bucket, so they are not used.`,
  ),
  'entities.dash-needs-walk': entry(
    (t) => `${t} dashes when ridden, but only a mob that walks can dash. Make it walk.`,
  ),
  'entities.swoop-needs-flight': entry(
    (t) => `${t} swoops, but only a mob that flies or hovers can. Make it fly.`,
  ),
  'entities.hover-height-unused': entry(
    (t) => `${t} has a hover height but does not hover, so the height is not used.`,
  ),
  'entities.habit-loot-table-unknown': entry(
    (t) => `${t} drops things from a list that does not exist, so it drops nothing. Pick another.`,
  ),
  'entities.dig-block-unknown': entry(
    (t) => `${t} digs on a block that does not exist, so it never digs there. Pick another block.`,
  ),
  'entities.collect-without-owner': entry(
    (t) =>
      `${t} collects items but has no owner and no note block to bring them to. Let it be tamed.`,
  ),

  // Boats and cauldrons (ADR 0110, ADR 0108 D2, B531) ---------------------------------------
  'blocks-items.boat-chest-clash': entry(
    (t) =>
      `The chest boat of ${t} has the same name as another thing in your mod. Rename one of them.`,
  ),
  'blocks-items.boat-planks-missing': entry(
    (t) => `${t} is made from planks your mod does not have, so it cannot be crafted. Add them.`,
  ),
  'blocks-items.boat-texture-missing': entry(
    (t) => `${t} has no boat picture yet, so it looks unfinished. Draw or add its picture.`,
  ),
  'blocks-items.boat-fields-unused': entry(
    (t) => `${t} has boat pictures or a chest boat name it does not use.`,
  ),
  'blocks-items.cauldron-id-clash': entry(
    (t) => `The cauldron of ${t} has the same name as another cauldron. Rename the liquid.`,
  ),
  'blocks-items.cauldron-levels-ignored': entry(
    (t) => `${t} is like lava, so its cauldron is always full and does not fill in levels.`,
  ),

  // Mixing liquids (ADR 0108 D1, B531) --------------------------------------------------------
  'blocks-items.fluid-mixing-empty': entry(
    (t) => `A mixing rule of ${t} does not say what it becomes. Pick a block for it.`,
  ),
  'blocks-items.fluid-mixing-self': entry(
    (t) => `A mixing rule of ${t} mixes it with itself, which never happens. Pick another liquid.`,
  ),
  'blocks-items.fluid-mixing-duplicate': entry(
    (t) => `${t} mixes with the same liquid twice; only the first rule is used.`,
  ),
  'blocks-items.fluid-mixing-liquid-result': entry(
    (t) => `${t} becomes a liquid when it mixes, so the two may keep on mixing. Pick a block.`,
  ),

  // Command blocks in buildings (B743, B749) ----------------------------------------------
  'structures.command-block-unreadable': entry(
    (t) =>
      `A command block in ${t} has settings the game cannot read. Open its Command blocks section and set its command again.`,
  ),
  'structures.command-block-empty': entry(
    (t) => `A command block in ${t} has no command, so it does nothing. Give it a command.`,
  ),
  'structures.command-block-unknown-command': entry(
    (t) =>
      `A command block in ${t} starts with a word that is not a command of this Minecraft or of your mod. Build the command again.`,
  ),
  'structures.command-block-alone': entry(
    (t) =>
      `A command block in ${t} runs only if the block behind it succeeded, but no command block is behind it, so it never runs.`,
  ),
  'structures.command-block-never-starts': entry(
    (t) =>
      `Some chain blocks in ${t} have no first block that starts them, so they never run. Put a start block or an always-running block in front.`,
  ),

  // Data pack forms the game refuses (B600 findings) -------------------------------------
  'datapack.predicate-not-object': entry(
    (t) =>
      `${t} is a list or a single name, but a predicate must be one object. The game would not start with it.`,
  ),
  'datapack.item-modifier-not-object': entry(
    (t) =>
      `${t} is a list or a single name, but an item modifier must be one object. The game would not start with it.`,
  ),
  'datapack.time-check-no-clock': entry(
    (t) => `A time check in ${t} does not say which clock it reads. Pick a clock.`,
  ),
  'datapack.damage-tag-no-hash': entry(
    (t) => `A damage group in ${t} is missing the # in front of its name.`,
  ),
  'datapack.block-transformer-state': entry(
    (t) => `A block in ${t} is written in an old form that the game refuses. Pick the block again.`,
  ),

  // Games, batch 3: several games, the last six types (ADR 0132 D10 to D12; B881 to B891) ------
  'games.not-ready': entry(
    (t) => `A part of ${t} is not ready yet, so it does nothing in this version.`,
  ),
  'games.too-many-games': entry(
    (t) =>
      `${t} is a second game, but no main lobby lists it, so players cannot choose it. Add a main lobby, or list the game on yours.`,
  ),
  'games.checkpoints.no-winner': entry(
    (t) => `${t} goes on for ever with no win, so nobody wins: each runner plays for a best time.`,
  ),
  // The main lobby.
  'games.main-lobby.two-lobbies': entry(
    (t) => `${t} is a second main lobby, but a mod has one. List every game on the first one.`,
  ),
  'games.main-lobby.too-few-games': entry(
    (t) => `${t} lists fewer than two games, so there is nothing to choose. List two or more.`,
  ),
  'games.main-lobby.unknown-game': entry(
    (t) => `${t} lists a game this mod does not have. Pick one of your games.`,
  ),
  'games.main-lobby.game-twice': entry(
    (t) => `${t} lists the same game more than once. List each game once.`,
  ),
  'games.main-lobby.pad-not-area': entry(
    (t) => `A pad of ${t} is not one of your areas. Make an area for it and pick it.`,
  ),
  'games.main-lobby.pads-overlap': entry(
    (t) => `Two pads of ${t} overlap, so a player could stand on both. Move one of them.`,
  ),
  'games.main-lobby.pad-missing': entry(
    (t) =>
      `Players choose in ${t} by walking onto a pad, but a game has none, so it can never be chosen. Give it a pad.`,
  ),
  'games.main-lobby.endless-game': entry(
    (t) =>
      `${t} lists a game that never ends, so once it is chosen nobody comes back to choose another.`,
  ),
  'games.main-lobby.unknown-area': entry(
    (t) => `The area of ${t} is not one of your areas. Pick one, or make it first.`,
  ),
  'games.main-lobby.reserved-name': entry(
    (t) => `${t} uses a name kept for the main lobby's board. Rename it.`,
  ),
  // Flags (Capture the flag).
  'games.flag.unknown-team': entry(
    (t) =>
      `A flag of ${t} belongs to a team your mod does not have. Pick a team, or make it first.`,
  ),
  'games.flag.duplicate-team': entry(
    (t) => `A team in ${t} has two flags; only the first counts. Give each team one flag.`,
  ),
  'games.flag.unknown-area': entry(
    (t) => `A flag of ${t} has a base that is not one of your areas. Pick the team's base.`,
  ),
  'games.flag.unknown-objective': entry(
    (t) => `${t} counts captures on a score your mod does not have. Pick one, or make it first.`,
  ),
  'games.flag.not-played': entry(
    (t) =>
      `Nobody is ever put on the team of a flag in ${t}, so nobody plays for it. Give the game its teams.`,
  ),
  'games.flag.outside-base': entry(
    (t) => `A flag of ${t} stands outside its own base. Put it inside the base.`,
  ),
  'games.flag.shared-base': entry(
    (t) =>
      `Two flags of ${t} share a base, so walking in takes both. Give each team a base of its own.`,
  ),
  'games.flag.colour': entry(
    (t) =>
      `A flag of ${t} is not the colour of its team. Name the team after its colour so its flag matches.`,
  ),
  // Hills (King of the hill).
  'games.hill.unknown-area': entry(
    (t) => `A hill of ${t} is not one of your areas. Pick the hill's area, or make it first.`,
  ),
  'games.hill.duplicate-area': entry(
    (t) => `${t} names the same hill twice; it counts as one. Take one out.`,
  ),
  'games.hill.unknown-objective': entry(
    (t) => `${t} counts hill points on a score your mod does not have. Pick one, or make it first.`,
  ),
  'games.hill.no-teams': entry(
    (t) => `Teams hold the hill in ${t}, but nobody is put on a team. Give the game its teams.`,
  ),
  'games.hill.moves-nowhere': entry(
    (t) => `The hill of ${t} moves, but there is only one hill, so it stays where it is.`,
  ),
  'games.hill.no-win': entry(
    (t) => `Nothing in ${t} wins by hill points, so holding the hill wins nothing. Pick a win.`,
  ),
  // A game a main lobby lists whose rounds never end (B903).
  'games.round.never-back': entry(
    (t) =>
      `A main lobby lists ${t}, but each round starts the next at once, so its players never come back. Send everyone back to the lobby when a round ends, or make it a match.`,
  ),
  // A match of several rounds (Duels).
  'games.series.needs-rounds': entry(
    (t) => `${t} goes on for ever, but a match needs rounds. Make it a game in rounds.`,
  ),
  'games.series.needs-next-round': entry(
    (t) =>
      `${t} does not start the next round when one ends, so its match never gets past the first. Set it to go on to the next round.`,
  ),
  'games.series.even': entry(
    (t) =>
      `The match of ${t} has an even number of rounds and can end level. Make it best of 3, 5 or 7.`,
  ),
  'games.series.no-teams': entry(
    (t) => `${t} counts rounds by teams, but nobody is put on a team. Count them by players.`,
  ),
  'games.series.stays-teams': entry(
    (t) =>
      `In ${t} the winner stays on only when rounds are counted by players; with teams everyone plays every match.`,
  ),
  'games.series.no-pause': entry(
    (t) => `${t} has no countdown, so the next round of a match starts at once with no pause.`,
  ),
  // Choosing a kit.
  'games.kit-choice.unknown-kit': entry(
    (t) => `${t} offers a kit your mod does not have. Pick one, or make it first.`,
  ),
  'games.kit-choice.repeated': entry((t) => `${t} offers the same kit twice. Offer each kit once.`),
  'games.kit-choice.two-kits': entry(
    (t) => `${t} also gives a kit when a round starts, so players get both. Keep one of the two.`,
  ),
  'games.kit-choice.no-countdown': entry(
    (t) =>
      `${t} has no countdown, so a kit chosen as the round starts counts from the next one. Give the round a countdown.`,
  ),
  'games.kit-choice.roles-have-kits': entry(
    (t) => `Every role in ${t} has its own kit, so the kit players choose is given as well.`,
  ),
  // Mines (Prison).
  'games.mines.unknown-area': entry(
    (t) => `A mine of ${t} is not one of your areas. Pick the mine's area, or make it first.`,
  ),
  'games.mines.too-big': entry(
    (t) =>
      `A mine of ${t} is bigger than 32 by 32 by 32 blocks, too big to fill up again in one go. Make it smaller.`,
  ),
  'games.mines.unknown-rank': entry(
    (t) => `A mine of ${t} is for a rank the game does not have. Pick a rank, or let anyone mine.`,
  ),
  'games.mines.other-dimension': entry(
    (t) => `A mine of ${t} is in another dimension than the game, so players will not find it.`,
  ),
  'games.mines.exit-inside': entry(
    (t) =>
      `The exit of a mine of ${t} is inside the mine, so players moved there are buried. Put it just outside.`,
  ),
  'games.mines.overlap': entry(
    (t) => `Two mines of ${t} share blocks, so each fills over the other. Move them apart.`,
  ),
  // Selling (Prison).
  'games.selling.unknown-money': entry(
    (t) => `${t} keeps money on a score your mod does not have. Pick one, or make it first.`,
  ),
  'games.selling.no-area': entry(
    (t) => `Players sell in ${t} by standing in an area, but it has none. Pick the sell area.`,
  ),
  'games.selling.no-person': entry(
    (t) => `Players sell in ${t} to a trader, but it does not say where the trader stands.`,
  ),
  'games.selling.twice': entry(
    (t) => `An item has two prices in ${t}; only the first counts. Keep one price an item.`,
  ),
  'games.selling.area-cost': entry(
    (t) => `The sell area of ${t} is checked once a second, so a sale can wait up to a second.`,
  ),
  // Ranks (Prison).
  'games.ranks.no-selling': entry(
    (t) => `Ranks in ${t} are bought with money, but players cannot sell anything. Add Selling.`,
  ),
  'games.ranks.none': entry(
    (t) => `${t} has fewer than two ranks, so there is nothing to rank up to. Add ranks.`,
  ),
  'games.ranks.bad-id': entry(
    (t) =>
      `A rank of ${t} has an id that is empty, used twice or not small letters and digits. Give it its own id.`,
  ),
  'games.ranks.unknown-kit': entry(
    (t) => `A rank of ${t} gives a kit your mod does not have. Pick one, or make it first.`,
  ),
  'games.ranks.no-free-place': entry(
    (t) => `The last rank of ${t} sets players free but does not say where they go. Pick a place.`,
  ),
  'games.ranks.cheaper': entry(
    (t) => `A rank of ${t} costs less than the one before it. Players usually pay more each time.`,
  ),
  'games.ranks.under-names': entry(
    (t) => `${t} shows money under names, so the rank cannot be shown there as well.`,
  ),
  // An island each (Skyblock).
  'games.own-islands.missing': entry(
    (t) => `The island of ${t} is not one of your buildings. Make it in the Structure Studio.`,
  ),
  'games.own-islands.spawn-in-block': entry(
    (t) =>
      `Players of ${t} start inside a block of their island and would come back at the world spawn. Put the spawn one block above the island.`,
  ),
  'games.own-islands.spawn-outside': entry(
    (t) => `Players of ${t} start off their island. Put the spawn on it.`,
  ),
  'games.own-islands.too-wide': entry(
    (t) =>
      `The island of ${t} is wider than 48 blocks, so only part of it is placed. Make it smaller.`,
  ),
  'games.own-islands.overlap': entry(
    (t) =>
      `The islands of ${t} are closer than their own size, so they overlap. Put them further apart.`,
  ),
  'games.own-islands.shared-start': entry(
    (t) =>
      `${t} gives everyone an island, but the world still places a shared start island too. Take the start out of the world setup.`,
  ),
  'games.own-islands.no-teams': entry(
    (t) => `${t} gives each team an island, but nobody is put on a team. Give one to each player.`,
  ),
  'games.own-islands.one-block-shared': entry(
    (t) => `The magic block of ${t} stays one block that everyone shares, not one on each island.`,
  ),
  // Paper settings (ADR 0134 D10; B785).
  'games.paper.fresh-world': entry(
    (t) =>
      `${t} asks for a fresh world each round, but its world has to stay: players own islands in it, a round keeps some changes, or a main lobby shares it. Turn the fresh world off.`,
  ),
  'games.paper.real-time-ban': entry(
    (t) =>
      `${t} bans players for a real time, but nobody is kept out when their hearts run out. Keep them out for a time, or turn the ban off.`,
  ),
  'games.paper.chest-menu-trader': entry(
    (t) =>
      `A shop of ${t} is a trader, which has its own trading screen, so it cannot be a chest menu. Show it as a menu, or turn the chest menu off.`,
  ),

  // Play and Share my mod ------------------------------------------------------------------
  'export.no-fabric-target': entry(
    () => 'This mod is for a Minecraft without Fabric, so it cannot be played or shared as a mod.',
  ),
  'export.runtime-missing': entry(
    () => 'MCSuperMods is missing a part it needs to build mods. Reinstall MCSuperMods.',
  ),
  'export.paper.runtime-missing': paperPart,
  // Export as a Paper plugin (B786's codes, worded by B788).
  // Said for the open version by `version-words.ts` (ADR 0149 D5), which the session runs on
  // every export's problems.
  [NOT_YET_CODES.paper]: asSaid,
  [NOT_YET_CODES['java-project']]: asSaid,
  // Dispense behaviours and repair tags (B1212): the validators' messages are plain and name the
  // version from the facts, so they are shown as they are.
  'datapack.not-in-this-version': asSaid,
  'blocks-items.dispense-not-in-version': asSaid,
  'blocks-items.dispense-behavior-unknown': asSaid,
  'blocks-items.repair-tag-unknown': asSaid,
  // An older version's conversion of the lowered files (ADR 0158 A5, B1377): each problem names
  // what was left out and the version in one plain sentence (`FORMAT_PROBLEM_CODES` of the older
  // target; B1377b).
  'older-target.dropped': asSaid,
  'older-target.refused': asSaid,
  // Moving to another version before the change set was read (ADR 0158 A6, B1396): the session
  // reads it before every move, so this is seen only when that read failed.
  'target.changes-not-loaded': own(
    () =>
      'MCSuperMods has not yet read what changed between these versions of Minecraft. Try again.',
  ),
  // A potion's brewing on an older version (B1382): plain, naming the version from the facts.
  'blocks-items.potion-brewing-older': asSaid,
  'export.paper.fabric-only': entry(
    (t) => `${t} needs MSM’s Fabric mod, so it cannot go into a Paper plugin.`,
  ),
  // Rules on Paper (ADR 0144 A5; B1102's codes, worded by B1104). The script engine is a part
  // of the Paper runtime's build, so its absence reads as the runtime's.
  'export.paper.rule-needs-mod': own((t) => `A rule in ${t} is left out on your server.`),
  'export.paper.rules-run': own(() => 'Your rules run on your server.'),
  'export.paper.rhino-missing': paperPart,
  'export.paper.resource-pack-apart': entry(
    () =>
      'A plugin cannot carry pictures, sounds or words, so they were left out. Export the resource pack too and set it as your server’s resource pack.',
  ),
  'export.paper.plain-argument': entry(
    (t) =>
      `Players typing a command of ${t} see some of its parts as plain text: the server checks them only when the command runs.`,
  ),
  'export.geckolib-missing': entry(
    () =>
      'Your mobs need GeckoLib, which could not be downloaded. Check your internet and try again.',
  ),
  'export.no-geckolib-target': entry(
    (t) => `${t} needs GeckoLib, which this Minecraft does not have.`,
  ),
};

/**
 * The client side's words (vehicles, key binds, the HUD and the client batch of ADR 0142; B1016):
 * a chunk of their own, `plain-problems-client.ts`, loaded once this module is, so they stay out
 * of the first paint (ADR 0126 D4). Until it has loaded (a moment after start-up, before any
 * project is open) those codes read as the fallback.
 */
export const clientPlainProblemsLoaded: Promise<void> = import('./plain-problems-client').then(
  (words) => {
    Object.assign(PLAIN_PROBLEMS as Record<string, PlainProblemEntry>, words.CLIENT_PLAIN_PROBLEMS);
  },
);

/**
 * The words of the checks on changes to Minecraft's own files (ADR 0150 D8, B1225): a chunk of
 * their own, `plain-problems-minecraft.ts`, merged the same way as the client side's.
 */
export const minecraftPlainProblemsLoaded: Promise<void> = import(
  './plain-problems-minecraft'
).then((words) => {
  Object.assign(
    PLAIN_PROBLEMS as Record<string, PlainProblemEntry>,
    words.MINECRAFT_PLAIN_PROBLEMS,
  );
});

/** The words of Will it slow the game?'s warnings (ADR 0154 D9, B1292), merged the same way. */
export const perfPlainProblemsLoaded: Promise<void> = import('./plain-problems-perf').then(
  (words) => {
    Object.assign(PLAIN_PROBLEMS as Record<string, PlainProblemEntry>, words.PERF_PLAIN_PROBLEMS);
  },
);

/** The words of Bring in a pack or mod's licence warning (ADR 0151 D13, B1253), merged the same way. */
export const importPlainProblemsLoaded: Promise<void> = import('./plain-problems-import').then(
  (words) => {
    Object.assign(PLAIN_PROBLEMS as Record<string, PlainProblemEntry>, words.IMPORT_PLAIN_PROBLEMS);
  },
);

/** The words of Export for Bedrock…'s problems (ADR 0155 D10, B1317), merged the same way. */
export const bedrockPlainProblemsLoaded: Promise<void> = import('./plain-problems-bedrock').then(
  (words) => {
    Object.assign(
      PLAIN_PROBLEMS as Record<string, PlainProblemEntry>,
      words.BEDROCK_PLAIN_PROBLEMS,
    );
  },
);

/** What "Things to fix" and the Rule cards show for one problem. */
export interface PlainProblem {
  /** The sentence to show. */
  readonly text: string;
  /** Whether the table had words for the code (else the text is the fallback). */
  readonly known: boolean;
  /** The one-step fix, when there is one. */
  readonly fix?: PlainFix;
}

type JsonObject = { [key: string]: Json };

const asObject = (value: Json | undefined): JsonObject | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined;

const capitalise = (text: string): string =>
  text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);

/** Words made from an id's last path part ("ruby_lamp" reads "Ruby lamp"). */
export function wordsOfId(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const last =
    path
      .split('/')
      .filter((part) => part.length > 0)
      .pop() ?? path;
  return capitalise(last.replace(/_/g, ' ').trim()) || id;
}

/** An element's display name: its `display_name` (or `name`), else words made from its id. */
export function displayNameOf(element: Element): string {
  const data = asObject(element.data);
  for (const key of ['display_name', 'name']) {
    const value = data?.[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
    const object = asObject(value);
    const text = object?.text ?? object?.translate;
    if (typeof text === 'string' && text.trim() !== '') return text.trim();
  }
  return wordsOfId(element.id);
}

/**
 * The element of `project` with `id`, if any: with `kind`, that kind's (two things may share a
 * name, ADR 0156); without one, the one with the id, or the first by kind order.
 */
export function findProjectElement(
  project: Project | null,
  id: string,
  kind?: string,
): Element | undefined {
  return project === null ? undefined : findElement(project, id as ResourceLocation, kind);
}

/** The display name of the thing a problem is on; "your mod" when it is on none. */
export function problemThingName(project: Project | null, problem: Problem): string {
  if (problem.elementId === undefined) return 'your mod';
  const element = findProjectElement(project, problem.elementId, problem.elementKind);
  return element === undefined ? wordsOfId(problem.elementId) : displayNameOf(element);
}

/** The plain words and fix of `problem`, with the fallback for codes the table lacks. */
export function plainProblem(problem: Problem, thing: string): PlainProblem {
  const known = PLAIN_PROBLEMS[problem.code];
  if (known === undefined) {
    return { text: `Something in ${thing} needs fixing.`, known: false };
  }
  const text = known.own === true ? problem.message : known.words(thing);
  return known.fix === undefined ? { text, known: true } : { text, known: true, fix: known.fix };
}

/**
 * The Rule cards' lookup (`PlainProblemWordsContext`): the table's words for a known code,
 * naming the thing from `project`; `undefined` for unknown codes, so the card keeps the message.
 */
export function plainProblemWords(
  project: Project | null,
): (problem: Problem) => string | undefined {
  return (problem) =>
    PLAIN_PROBLEMS[problem.code] === undefined
      ? undefined
      : plainProblem(problem, problemThingName(project, problem)).text;
}

/** The pointer of the rule step a problem's path is in (`/rules/0/do/2/else/1`), if any. */
export function stepPointerOf(path: string | undefined): string | null {
  if (path === undefined) return null;
  const match = /^\/rules\/\d+(?:\/(?:do|else)\/\d+)+/.exec(path);
  return match === null ? null : match[0];
}

/** `data` with the list entry at `pointer` removed; `null` when the pointer is not a list entry. */
export function removeAtPointer(data: Json, pointer: string): Json | null {
  const parts = pointer
    .split('/')
    .slice(1)
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  const index = Number(parts.pop());
  if (!Number.isInteger(index) || index < 0) return null;
  const clone = structuredClone(data) as Json;
  let at: Json | undefined = clone;
  for (const part of parts) {
    if (Array.isArray(at)) at = at[Number(part)];
    else at = asObject(at)?.[part];
    if (at === undefined) return null;
  }
  if (!Array.isArray(at) || index >= at.length) return null;
  at.splice(index, 1);
  return clone;
}

/** The value at `pointer` in `data`. */
function valueAt(data: Json, pointer: string): Json | undefined {
  let at: Json | undefined = data;
  for (const raw of pointer.split('/').slice(1)) {
    const part = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    if (Array.isArray(at)) at = at[Number(part)];
    else at = asObject(at)?.[part];
    if (at === undefined) return undefined;
  }
  return at;
}

/**
 * The project picture a "Paint the picture" fix paints: the texture id at the problem's path
 * (or its `texture` field), as a namespace and an asset path under `assets/<namespace>/`.
 * `null` when the problem names no texture id.
 */
export function missingPictureOf(
  project: Project | null,
  problem: Problem,
  texturesFolder = 'textures',
): { namespace: string; path: string } | null {
  if (problem.elementId === undefined) return null;
  const element = findProjectElement(project, problem.elementId, problem.elementKind);
  if (element === undefined) return null;
  const at = valueAt(element.data, problem.path ?? '');
  const id = typeof at === 'string' ? at : asObject(at)?.texture;
  if (typeof id !== 'string' || id.trim() === '') return null;
  const namespace = id.includes(':') ? id.slice(0, id.indexOf(':')) : 'minecraft';
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  if (namespace === 'minecraft' || path === '') return null;
  const relative = path.endsWith('.png') ? path : `${path}.png`;
  return {
    namespace,
    path: relative.startsWith(`${texturesFolder}/`) ? relative : `${texturesFolder}/${relative}`,
  };
}
