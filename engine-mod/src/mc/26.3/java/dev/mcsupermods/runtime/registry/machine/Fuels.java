package dev.mcsupermods.runtime.registry.machine;

import net.minecraft.core.component.DataComponents;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemStackTemplate;
import net.minecraft.world.level.Level;

/**
 * Version seam (ADR 0038 D2, ADR 0075, ADR 0142 D3, ADR 0158 D8): which items are fuel, and what a burnt item leaves.
 * 26.x: a fuel is an item with the {@code minecraft:cooking_fuel} component, wherever it is ({@code level} is not
 * needed); the crafting remainder is an {@link ItemStackTemplate}.
 */
public final class Fuels {
    private Fuels() {}

    /** Whether {@code stack} burns as fuel; {@code level} may be null where none is at hand. */
    public static boolean isFuel(Level level, ItemStack stack) {
        return stack.has(DataComponents.COOKING_FUEL);
    }

    /** What one burnt {@code fuel} item leaves (a lava bucket's empty bucket), or an empty stack. */
    public static ItemStack remainder(ItemStack fuel) {
        ItemStackTemplate remainder = fuel.getItem().getCraftingRemainder();
        return remainder == null ? ItemStack.EMPTY : remainder.create();
    }
}
