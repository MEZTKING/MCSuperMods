package dev.mcsupermods.runtime.registry.container;

/**
 * What a menu slot is for (ADR 0142, as amended after the spike B1000): the shared name the {@code SlotFactory} seam
 * turns into a slot. 26.3's slots carry no role; 26.4's carry vanilla's {@code Slot.Section}, which drives its
 * quick-move and hover rules: {@link #STORAGE} is {@code CONTAINER}, {@link #INPUT} is {@code INPUT} (every input
 * slot), {@link #FUEL} is {@code FUEL}, {@link #OUTPUT} is {@code RESULT}, {@link #PLAYER_INVENTORY} is
 * {@code INVENTORY} and {@link #PLAYER_HOTBAR} is {@code HOTBAR}. The first four are a screen's slot roles
 * ({@code ScreenDefinition.SlotRole}); the last two are the player's own slots under it.
 */
public enum SlotRole {
    /** A container's slot. */
    STORAGE,
    /** A machine's input slot. */
    INPUT,
    /** A machine's fuel slot. */
    FUEL,
    /** A machine's output slot. */
    OUTPUT,
    /** One of the player's 27 inventory slots. */
    PLAYER_INVENTORY,
    /** One of the player's 9 hotbar slots. */
    PLAYER_HOTBAR
}
