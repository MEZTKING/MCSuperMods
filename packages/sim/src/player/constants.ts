/**
 * The movement numbers of the Try it player (ADR 0085 D5, plan limit L2). Every number here is an
 * approximation chosen to match what can be observed in the game (speeds in blocks per second,
 * a jump of about 1.25 blocks, a reach of 4.5 blocks); none is taken from game code. Distances are
 * in blocks, speeds in blocks per tick, and the simulation steps 20 ticks a second.
 */

/** Ticks a second; one call of `PlayerController.step` is one tick. */
export const TICKS_PER_SECOND = 20;

/** The player's box width along x and z (approximation). */
export const PLAYER_WIDTH = 0.6;
/** The player's box height (approximation). */
export const PLAYER_HEIGHT = 1.8;
/** The eye height above the feet when standing (approximation). */
export const EYE_HEIGHT = 1.62;
/** The eye height above the feet when sneaking; the box itself keeps its height (approximation). */
export const SNEAK_EYE_HEIGHT = 1.27;

/** Downward acceleration each tick while not flying (approximation). */
export const GRAVITY = 0.08;
/** The share of vertical speed kept each tick while falling or jumping (approximation). */
export const VERTICAL_DRAG = 0.98;
/** The upward speed a jump starts with; with the two numbers above it gives about 1.25 blocks (approximation). */
export const JUMP_VELOCITY = 0.42;

/** The highest ledge the player walks up without jumping, enough for a slab or a stair (approximation). */
export const STEP_HEIGHT = 0.6;

/** The share of horizontal speed kept each tick on the ground (approximation). */
export const GROUND_FRICTION = 0.546;
/** The share of horizontal speed kept each tick in the air and while flying (approximation). */
export const AIR_FRICTION = 0.91;

/** The walking speed the player settles at on the ground: about 4.3 blocks a second (approximation). */
export const WALK_SPEED = 0.216;
/** The horizontal speed the player settles at in the air without flying (approximation). */
export const AIR_SPEED = 0.2;
/** Sneaking walks at this share of the usual speed (approximation). */
export const SNEAK_FACTOR = 0.3;

/**
 * The friction of an ordinary block (the game's 0.6, B1161). On the ground the player keeps
 * `friction * AIR_FRICTION` of its speed each tick, and its push is scaled by
 * `(DEFAULT_FRICTION / friction) ** 3`, so ice (0.98) is slow to start and slides far
 * (approximation of the game's observable movement).
 */
export const DEFAULT_FRICTION = 0.6;

/** Sprinting pushes this much harder: about 5.6 blocks a second on the ground (approximation). */
export const SPRINT_FACTOR = 1.3;
/** A sprinting jump's push forward, in blocks per tick (approximation). */
export const SPRINT_JUMP_BOOST = 0.2;
/** A second press of forward within this many ticks of the first starts a sprint (approximation). */
export const SPRINT_TAP_TICKS = 7;
/** Sprinting while flying flies this much faster (approximation). */
export const FLY_SPRINT_FACTOR = 2;

/**
 * A sneaking player on the ground does not step off a ledge deeper than this; its move is cut
 * back by {@link SNEAK_EDGE_STEP} at a time until something holds it (approximation).
 */
export const SNEAK_EDGE_DEPTH = 0.6;
/** How much a sneaking player's move is cut back at a time near an edge (approximation). */
export const SNEAK_EDGE_STEP = 0.05;

/** How high a fluid fills its block, for being in it (approximation). */
export const FLUID_SURFACE = 8 / 9;
/** The push of walking keys in water, in blocks per tick (approximation). */
export const WATER_ACCEL = 0.02;
/** The share of speed kept each tick in water, on every axis (approximation). */
export const WATER_DRAG = 0.8;
/** How much faster the player sinks each tick in water (approximation). */
export const WATER_SINK = 0.005;
/** The push of walking keys in lava (approximation). */
export const LAVA_ACCEL = 0.02;
/** The share of speed kept each tick in lava (approximation). */
export const LAVA_DRAG = 0.5;
/** How much faster the player sinks each tick in lava (approximation). */
export const LAVA_SINK = 0.02;
/** The upward push each tick of holding jump in a fluid; sneaking pushes down as much (approximation). */
export const SWIM_UP = 0.04;
/** The lift when swimming against a ledge with jump held, to climb out (approximation). */
export const FLUID_EXIT_BOOST = 0.3;

/** The horizontal speed the player settles at while flying: about 10.9 blocks a second (approximation). */
export const FLY_SPEED = 0.546;
/** The vertical speed the player settles at while flying up or down: about 7.5 blocks a second (approximation). */
export const FLY_VERTICAL_SPEED = 0.375;
/** The share of vertical speed kept each tick while flying (approximation). */
export const FLY_VERTICAL_DRAG = 0.6;

/** How far the player can point at a block, measured from the eye (approximation). */
export const REACH = 4.5;

/**
 * How far above the area's top the invisible ceiling sits, so a flying player can look down on the
 * whole area but not leave it (a Try it choice, not a game number).
 */
export const CEILING_MARGIN = 8;

/** The pitch is held within this many degrees up or down. */
export const MAX_PITCH = 90;

/** A speed below this is treated as standing still, so the player does not creep forever. */
export const REST_SPEED = 0.003;

/**
 * The per-tick acceleration that settles at `speed` with the given friction. Each tick the player
 * moves by `v + a` and keeps `(v + a) * friction`, so the distance moved a tick settles at
 * `a / (1 - friction)`.
 */
export function accelerationFor(speed: number, friction: number): number {
  return speed * (1 - friction);
}
