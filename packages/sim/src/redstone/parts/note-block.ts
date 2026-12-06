/**
 * Note blocks (the B900 spike's R13): a rising edge of its signal plays its note in the block
 * events phase (`timing.noteBlock`); using it steps `note` by one and plays. The instrument comes
 * from the block under it and a head on top as the game chooses them; the preview keeps the
 * `instrument` the block has, and what the player hears is the game's (RL12).
 *
 * @packageDocumentation
 */

import { num, on, type Part } from './part.js';

export const noteBlockPart: Part = {
  family: 'note_block',
  update(ctx, pos, state) {
    const powered = ctx.bestSignal(pos) > 0;
    if (powered === on(state, 'powered')) return;
    if (powered) ctx.event(pos, 'play');
    ctx.set(pos, ctx.with(state, { powered: String(powered) }));
  },
  event(ctx, _pos, state) {
    ctx.line(
      `The note block plays ${state.properties.instrument ?? 'harp'} note ${num(state, 'note')}.`,
    );
    ctx.say(
      'note_block.sound',
      "a note block's sound and its instrument from the block under it are heard in Minecraft",
    );
  },
  use(ctx, pos, state) {
    const notes = ctx.facts.facts.parts.note_block.properties.note ?? [];
    const at = notes.indexOf(state.properties.note ?? '0');
    const next = notes[(at + 1) % Math.max(1, notes.length)] ?? '0';
    ctx.set(pos, ctx.with(state, { note: next }));
    ctx.event(pos, 'play');
    return true;
  },
};
