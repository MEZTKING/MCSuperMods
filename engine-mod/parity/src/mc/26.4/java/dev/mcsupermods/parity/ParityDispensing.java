package dev.mcsupermods.parity;

import java.util.List;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.dispenser.DispenseBehavior;
import net.minecraft.core.dispenser.DispenseBehaviorIds;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

/**
 * Version seam for the parity GameTests (ADR 0038 D2; B1211): whether a dispenser does something of its own with an
 * item (else it drops it). 26.4 (the release): the item's {@code dispense_behavior} component names a behaviour other
 * than vanilla's {@code minecraft:default}.
 */
final class ParityDispensing {
    private ParityDispensing() {}

    static boolean hasBehaviour(Item item) {
        Holder<List<DispenseBehavior>> behaviour = new ItemStack(item).get(DataComponents.DISPENSE_BEHAVIOR);
        return behaviour != null && !behaviour.is(DispenseBehaviorIds.DEFAULT);
    }
}
