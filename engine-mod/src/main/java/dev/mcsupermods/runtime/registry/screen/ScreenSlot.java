package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.registry.container.SlotFactory;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import net.minecraft.core.component.DataComponents;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

/**
 * A block slot of a screen of our own (ADR 0142 D2), made through the {@code SlotFactory} seam: {@code storage} and
 * {@code input} take what the block entity's {@code canPlaceItem} takes; {@code fuel} only a {@code cooking_fuel} item or
 * an empty bucket (one at a time), and only when the block entity takes it; {@code output} takes nothing
 * ({@link ScreenResultSlot}).
 */
public class ScreenSlot extends SlotFactory.VersionedSlot {
    private final SlotRole role;

    public ScreenSlot(Container container, int index, int x, int y, SlotRole role) {
        super(container, index, x, y, role);
        this.role = role;
    }

    /** What the slot is for. */
    public SlotRole role() {
        return role;
    }

    /** Whether a {@code fuel} slot can hold {@code stack}: a {@code cooking_fuel} item or an empty bucket. */
    public static boolean fuelLike(ItemStack stack) {
        return stack.has(DataComponents.COOKING_FUEL) || stack.is(Items.BUCKET);
    }

    @Override
    public boolean mayPlace(ItemStack stack) {
        return switch (role) {
            case OUTPUT -> false;
            case FUEL -> fuelLike(stack) && container.canPlaceItem(getContainerSlot(), stack);
            default -> container.canPlaceItem(getContainerSlot(), stack);
        };
    }

    @Override
    public int getMaxStackSize(ItemStack stack) {
        return role == SlotRole.FUEL && stack.is(Items.BUCKET) ? 1 : super.getMaxStackSize(stack);
    }
}
