// Made by Rules from demo:rules; edit the rules, not this file.
import { msm } from "msm:runtime";

const BOOK = "demo:rules";

/** Runs one rule; an error stops only that rule and is logged with its key. */
const rule = (key: string, body: () => void): void => {
  try {
    body();
  } catch (error) {
    msm.log.error("Rules " + BOOK + ", rule " + key + ": " + String(error));
  }
};

// Painted Guard: a player uses the mob.
msm.actions.define("demo:rules/rules/painted/mob_used", (e) => {
  const world = e.world;
  const here = e.block !== undefined ? e.block.pos.offset(0.5, 0.5, 0.5) : e.pos;
  const player: Player | undefined = e.player;
  const mob: Entity | undefined = e.entity;
  // When a player uses Painted Guard, if the mob looks like the variant "rusty", change how the mob looks to a random variant.
  rule("sample", () => { // rule:sample
    if (!(mob !== undefined && mob.variant === "rusty")) return; // rule:sample
    if (mob !== undefined) mob.setVariant(); // rule:sample
  }); // rule:sample
});
