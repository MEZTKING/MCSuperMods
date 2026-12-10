package dev.mcsupermods.parity;

import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.DispenserBlock;

/**
 * Version seam for the parity GameTests (ADR 0038 D2; B1211): whether a dispenser does something of its own with an
 * item (else it drops it). 26.3: the item has an entry in {@code DispenserBlock}'s behaviour map.
 */
final class ParityDispensing {
    private ParityDispensing() {}

    static boolean hasBehaviour(Item item) {
        return DispenserBlock.DISPENSER_REGISTRY.containsKey(item);
    }
}
