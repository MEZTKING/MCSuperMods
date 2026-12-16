package dev.mcsupermods.runtime.registry.machine;

import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;

/**
 * Version seam (ADR 0038 D2, ADR 0075, ADR 0142 D3, ADR 0158 D8): which items are fuel, and what a burnt item leaves.
 * 1.21.11: fuel is the world's fuel table ({@code Level.fuelValues()}); with no world at hand (a client's screen slot)
 * any item may go in and the block entity's own check on the server decides; the crafting remainder is an
 * {@link ItemStack} (checked with {@code javap}, 2026-12-16).
 */
public final class Fuels {
    private Fuels() {}

    /** Whether {@code stack} burns as fuel; {@code level} may be null where none is at hand. */
    public static boolean isFuel(Level level, ItemStack stack) {
        return level == null ? !stack.isEmpty() : level.fuelValues().isFuel(stack);
    }

    /** What one burnt {@code fuel} item leaves (a lava bucket's empty bucket), or an empty stack. */
    public static ItemStack remainder(ItemStack fuel) {
        return fuel.getItem().getCraftingRemainder().copy();
    }
}
