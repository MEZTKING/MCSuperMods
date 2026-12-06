package dev.mcsupermods.paper.games;

import org.bukkit.event.Listener;

/**
 * One games extra (ADR 0134 D5): a listener for the events it acts on, told of each tick and of each change of the round's
 * state. Every extra leaves the round engine to the data pack and calls the game's own functions, hook tags and scores for
 * the rest, so with the plugin taken away the game still plays as a data pack.
 */
public interface Extra extends Listener {
    /** The setting's name, as the file names it. */
    String setting();

    /** Once a tick, after the round's state was read. */
    default void tick(long tick) {}

    /** The round's state changed from {@code from} to {@code to}. */
    default void stateChanged(int from, int to) {}

    /** The plugin is being disabled. */
    default void disable() {}
}
