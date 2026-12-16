package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.registry.container.SlotFactory;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.machine.Fuels;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.entity.BlockEntity;

/**
 * A block slot of a screen of our own (ADR 0142 D2), made through the {@code SlotFactory} seam: {@code storage} and
 * {@code input} take what the block entity's {@code canPlaceItem} takes; {@code fuel} only a fuel item or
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

    /**
     * Whether a {@code fuel} slot can hold {@code stack}: a fuel item ({@link Fuels}, in {@code level}, which may be null)
     * or an empty bucket.
     */
    public static boolean fuelLike(Level level, ItemStack stack) {
        return Fuels.isFuel(level, stack) || stack.is(Items.BUCKET);
    }

    @Override
    public boolean mayPlace(ItemStack stack) {
        return switch (role) {
            case OUTPUT -> false;
            case FUEL -> fuelLike(container instanceof BlockEntity entity ? entity.getLevel() : null, stack)
                    && container.canPlaceItem(getContainerSlot(), stack);
            default -> container.canPlaceItem(getContainerSlot(), stack);
        };
    }

    @Override
    public int getMaxStackSize(ItemStack stack) {
        return role == SlotRole.FUEL && stack.is(Items.BUCKET) ? 1 : super.getMaxStackSize(stack);
    }
}
