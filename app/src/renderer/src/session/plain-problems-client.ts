/**
 * The plain words of the client side's problem codes: vehicles, key binds and the HUD (ADRs 0088
 * to 0091; moved here from `plain-problems.ts` by B1016) and the client batch (ADR 0142; codes of
 * B1009, worded by B1016). `clientPlainProblemsLoaded` merges them into `PLAIN_PROBLEMS` from
 * this chunk of their own, so they stay out of the first paint (ADR 0126 D4).
 *
 * @packageDocumentation
 */

import { entry, type PlainProblemEntry } from './plain-problems';

/** The client side's entries, keyed by problem code. */
export const CLIENT_PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  // Vehicles ---------------------------------------------------------------------------------
  'vehicles.unknown-mode': entry((t) => `${t} moves in a way this Minecraft does not have.`),
  'vehicles.too-fast': entry(
    (t) => `${t} is too fast for the game, which would pull it back. Lower its top speed.`,
  ),
  'vehicles.takeoff-too-fast': entry(
    (t) => `${t} needs more speed to take off than it can reach, so it never leaves the ground.`,
  ),
  'vehicles.unknown-geometry': entry((t) => `${t} uses a shape (model) that is not in your mod.`),
  'vehicles.unknown-bone': entry((t) => `${t} names a part of its shape that does not exist.`),
  'vehicles.unknown-animations': entry(
    (t) => `${t} uses a set of movements that is not in your mod.`,
  ),
  'vehicles.vanilla-renderer-subset': entry(
    (t) => `${t} uses animation tricks that the plain drawing of vehicles cannot play.`,
  ),
  'vehicles.unknown-projectile': entry((t) => `${t} fires something that does not exist.`),
  'vehicles.duplicate-weapon-id': entry((t) => `Two weapons of ${t} have the same name.`),
  'vehicles.unknown-seat-weapon': entry(
    (t) => `A seat of ${t} fires a weapon the vehicle does not have.`,
  ),
  'vehicles.turret-seat-missing': entry(
    (t) => `The turret of ${t} is aimed from a seat that is not there, so nobody aims it.`,
  ),
  'vehicles.duplicate-paint-id': entry((t) => `Two paints of ${t} have the same name.`),
  'vehicles.item-used-twice': entry((t) => `${t} uses one item for two different jobs.`),
  'vehicles.item-picture-missing': entry((t) => `The item of ${t} has no picture to show.`),
  'vehicles.unknown-event': entry((t) => `${t} runs something that is not in your mod any more.`),
  'vehicles.needs-jar': entry(
    () => 'Vehicles only work in the Fabric mod jar. Share my mod makes one.',
  ),
  // Key binds and HUD ------------------------------------------------------------------------
  'controls.unknown-key': entry((t) => `${t} uses a key that Minecraft does not know.`),
  'controls.vanilla-key-clash': entry(
    (t) => `${t} uses a key that already does something in Minecraft.`,
  ),
  'controls.runtime-key-clash': entry((t) => `${t} uses a key that your vehicles already use.`),
  'controls.duplicate-key': entry((t) => `${t} uses the same key as another key bind.`),
  'controls.bad-category': entry(
    (t) => `${t} has a group name Minecraft cannot use. Use small letters, numbers and _ only.`,
  ),
  'controls.name-conflict': entry(
    (t) => `${t} shares a name with another key bind but shows different words.`,
  ),
  'controls.unknown-event': entry((t) => `${t} runs something that is not in your mod any more.`),
  'controls.key-runs-function': entry(
    (t) => `${t} runs a function, which needs permission to work in a server.`,
  ),
  'controls.vehicle-without-when': entry(
    (t) => `${t} names a vehicle but is not set to work only in it.`,
  ),
  'controls.vehicle-without-show': entry(
    (t) => `${t} names a vehicle but is not set to show only in it.`,
  ),
  'controls.unknown-vehicle': entry((t) => `${t} names a vehicle that is not in your mod.`),
  'controls.icons-need-icon': entry((t) => `${t} shows a row of icons but has no icon picked.`),
  'controls.bad-color': entry((t) => `${t} has a colour Minecraft cannot read.`),
  'controls.field-not-for-type': entry((t) => `${t} has a setting its kind of display ignores.`),
  'controls.unknown-objective': entry(
    (t) => `${t} shows a score that nothing in your mod creates yet.`,
  ),
  'controls.hud-picture-missing': entry(
    (t) =>
      `${t} uses a picture your mod does not have, so nothing is drawn. Add that picture or pick another.`,
  ),
  'controls.unknown-hud': entry((t) => `${t} changes a display that is not in your mod.`),
  'controls.needs-jar': entry(
    () =>
      'Key binds and the screen display only work in the Fabric mod jar. Share my mod makes one.',
  ),

  // The client batch (ADR 0142; codes of B1009, worded by B1016) ------------------------------
  // Screens of our own and machines with more slots (D2, D3).
  'blocks-items.screen-unknown': entry(
    (t) => `${t} opens a screen that is not in your mod. Pick one of your screens in Opens.`,
  ),
  'blocks-items.screen-on-holder': entry(
    (t) => `${t} holds no items, so it has no screen to open. Take the screen off.`,
  ),
  'blocks-items.machine-slots-need-screen': entry(
    (t) =>
      `${t} has more than one input or result, but the furnace screen has room for one of each. Give it its own screen.`,
  ),
  'blocks-items.screen-outside': entry(
    (t) => `Something on ${t} sits outside its picture, so players cannot see it.`,
  ),
  'blocks-items.screen-slot-duplicate': entry(
    (t) => `Two slots of ${t} hold the same item place. Give each slot its own number.`,
  ),
  'blocks-items.screen-slot-past-block': entry(
    (t) => `A slot of ${t} has a number past the slots of a block that opens it.`,
  ),
  'blocks-items.screen-fuel-without-fuel': entry(
    (t) => `${t} has a fuel slot or fuel bar, but a block that opens it burns no fuel.`,
  ),
  'blocks-items.screen-output-on-container': entry(
    (t) => `${t} has a result slot, but a box that opens it makes nothing. Make it a storage slot.`,
  ),
  'blocks-items.screen-slot-role-mismatch': entry(
    (t) =>
      `A slot of ${t} is not the same job as the machine's slot with that number (inputs come first, then fuel, then results).`,
  ),
  'blocks-items.screen-bar-on-container': entry(
    (t) => `${t} has a bar, but a box that opens it has no progress or fuel to show.`,
  ),
  'blocks-items.screen-unused': entry((t) => `No block opens ${t} yet.`),
  'blocks-items.machine-recipe-too-many-inputs': entry(
    (t) => `A recipe of ${t} needs more things than the machine has inputs, so it is never made.`,
  ),
  'blocks-items.machine-recipe-more-results-than-outputs': entry(
    (t) =>
      `A recipe of ${t} makes more things than the machine has result slots; what does not fit is lost.`,
  ),
  'blocks-items.screen-needs-jar': entry(
    (t) =>
      `${t} only works in the Fabric mod jar. In the vanilla packs its blocks open their usual screen.`,
  ),
  // What a block shows (D4).
  'blocks-items.display-not-for-type': entry(
    (t) => `${t} is a kind of block that cannot show things on itself.`,
  ),
  'blocks-items.display-empty': entry(
    (t) => `${t} is set to show something on itself but shows no items and no model.`,
  ),
  'blocks-items.display-items-need-slots': entry(
    (t) => `${t} shows items, but it holds none. Give it an inventory first.`,
  ),
  'blocks-items.display-slot-past-block': entry(
    (t) => `${t} shows an item from a slot it does not have.`,
  ),
  'blocks-items.display-too-many-items': entry((t) => `${t} shows more items than one block can.`),
  'blocks-items.display-unknown-model': entry((t) => `${t} shows a model that is not in your mod.`),
  'blocks-items.display-unknown-animations': entry(
    (t) => `${t} uses animations that are not in your mod.`,
  ),
  'blocks-items.display-unknown-animation-name': entry(
    (t) => `${t} plays an animation its model does not have, so nothing moves.`,
  ),
  'blocks-items.display-state-unused': entry(
    (t) => `${t} has an animation for something that never happens to it, so it never plays.`,
  ),
  'blocks-items.display-needs-jar': entry(
    (t) => `What ${t} shows on itself is only drawn by the Fabric mod jar.`,
  ),
  // A fluid's own fog, emitters and a portal's own overlay (D5, D8, D9).
  'blocks-items.fluid-fog-range': entry(
    (t) => `The fog of ${t} ends before it starts. Make where it ends further away.`,
  ),
  'blocks-items.emitter-when-ignored': entry(
    (t) => `The particles of ${t} have a "when" that only mobs use, so it is ignored here.`,
  ),
  'blocks-items.portal-overlay-empty': entry(
    (t) => `${t} has its own overlay with nothing in it. Add a picture, a colour or a sound.`,
  ),
  // Mobs: held items, variants' models and particles (D6 to D8).
  'entities.hand-bone-unknown': entry(
    (t) => `${t} holds items at a hand its model does not have, so nothing is drawn there.`,
  ),
  'entities.held-items-without-hands': entry(
    (t) => `${t} holds items but has no hands picked in its model, so nobody sees them.`,
  ),
  'entities.variant-unknown-model': entry(
    (t) => `A look of ${t} uses a model that is not in your mod.`,
  ),
  'entities.variant-unknown-animations': entry(
    (t) => `A look of ${t} uses animations that are not in your mod.`,
  ),
  'entities.variant-animation-missing': entry(
    (t) => `A look of ${t} lacks an animation the mob uses, so that one does not play.`,
  ),
  'entities.variant-bone-missing': entry(
    (t) => `A look of ${t} lacks parts its animations move; those parts stay still.`,
  ),
  'entities.particles-bone-unknown': entry(
    (t) =>
      `The particles of ${t} come from a part its model does not have, so they come from the middle.`,
  ),
  'entities.emitter-needs-options': entry(
    (t) =>
      `The particles of ${t} need more settings (such as a colour) before the game takes them.`,
  ),
  'entities.emitter-unknown-particle': entry(
    (t) => `The particles of ${t} are a kind that does not exist.`,
  ),
  'entities.client-needs-jar': entry(
    (t) =>
      `What ${t} holds, its particles and its looks with their own model are only drawn by the Fabric mod jar.`,
  ),
};
