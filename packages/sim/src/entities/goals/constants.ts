/**
 * The numbers of the mobs' goals in Try it (B1168, ADR 0147 D5, limit TL4). Goals are about
 * right: every number here is a Try it choice or an approximation of what can be seen in the
 * game, never a value taken from game code. The defaults of a goal's own fields are the format's
 * (`definition.mcdoc`, the runtime's `Goal`). Distances in blocks, speeds in blocks per tick,
 * times in ticks (20 a second).
 */

/** How far a mob notices the player it attacks, shoots at or follows (about a mob's follow range). */
export const TARGET_RANGE = 16;
/** Ticks between two melee blows (approximation of a mob's attack rhythm). */
export const MELEE_INTERVAL_TICKS = 20;
/** How far beyond touching a melee blow reaches (approximation). */
export const MELEE_REACH = 0.8;
/** The leap's horizontal push towards the target (approximation of a spider's leap). */
export const LEAP_PUSH = 0.4;
/** The leap happens between these distances from the target (approximation). */
export const LEAP_MIN_DISTANCE = 2;
export const LEAP_MAX_DISTANCE = 4;
/** The chance a tick that a mob in leaping distance leaps (approximation). */
export const LEAP_CHANCE = 0.2;
/** A ranged mob closer than this share of its range backs away (keeps its distance; Try it choice). */
export const RANGED_KEEP_SHARE = 0.4;
/** A ranged mob farther than this share of its range walks nearer (Try it choice). */
export const RANGED_APPROACH_SHARE = 0.8;
/** Ticks a strafing ranged mob circles one way before it turns the other (approximation). */
export const STRAFE_TICKS = 20;
/** Arrows: the format's damage and speed defaults (`msm:ranged_attack`). */
export const ARROW_DAMAGE = 2;
export const ARROW_SPEED = 1.6;
/** The other `msm:ranged_attack` defaults (the format's). */
export const RANGED_INTERVAL_TICKS = 40;
export const RANGED_CHARGE_TICKS = 20;
export const RANGED_RANGE = 15;
/** The most particles one shot's trail draws (Try it choice). */
export const TRAIL_PARTICLES = 16;
/** How far a tempting item is noticed (approximation). */
export const TEMPT_RANGE = 10;
/** How close a tempted mob comes (approximation). */
export const TEMPT_STOP = 2.5;
/** Ticks a tempted mob waits before it can be tempted again (approximation). */
export const TEMPT_CALM_TICKS = 100;
/** A `scared` tempted mob is scared off by a player moving faster than this (approximation). */
export const TEMPT_SCARE_SPEED = 0.15;
/** Ticks a hurt mob with `panic` keeps running about (approximation). */
export const PANIC_TICKS = 100;
/** How far a panicking mob runs to before it picks another spot (approximation). */
export const PANIC_DISTANCE = 5;
/** How far a fleeing mob runs from its threat (approximation). */
export const FLEE_RUN_DISTANCE = 10;
/** A fleeing mob nearer than this to its threat runs at its `sprint_speed` (approximation). */
export const FLEE_SPRINT_DISTANCE = 7;
/** The chance a tick that a look goal starts (approximation). */
export const LOOK_CHANCE = 0.02;
/** Ticks `look_at_player` looks for, at least and at most (approximation). */
export const LOOK_AT_TICKS_MIN = 40;
export const LOOK_AT_TICKS_MAX = 80;
/** Ticks `look_around` looks one way for, at least and at most (approximation). */
export const LOOK_AROUND_TICKS_MIN = 20;
export const LOOK_AROUND_TICKS_MAX = 40;
/** The fastest any goal moves a mob, whatever its attribute and goal speed (Try it choice). */
export const MAX_GOAL_SPEED = 0.6;
/** Ticks between two path searches of one mob, at least (the brief: once a second). */
export const REPLAN_TICKS = 20;
/** A target that moved farther than this from a path's end needs a new path. */
export const REPLAN_DISTANCE = 1.5;
/** Nodes the path searches of every mob together may look at in one tick (Try it choice). */
export const NODE_BUDGET_PER_TICK = 1024;
/** A path node counts as reached within this distance along the ground (at least half the width). */
export const NODE_REACHED = 0.4;
/** A mob this close to a higher node, along the ground, jumps up to it. */
export const JUMP_REACH = 1.2;
/** The push along the ground a jumping mob gets each tick in the air (approximation of air control). */
export const AIR_CONTROL = 0.02;
/** Ticks with no progress to the next node before the path is dropped. */
export const STUCK_TICKS = 30;
/** A flyer flies this far above its target's feet when it chases (Try it choice). */
export const FLY_ABOVE_TARGET = 0.5;
