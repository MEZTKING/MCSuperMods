package dev.mcsupermods.runtime.gametest;

import net.minecraft.core.dispenser.BoatDispenseItemBehavior;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.DispenserBlock;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2; B1211): what a dispenser does with an item. 1.21.11, as 26.3
 * (checked with {@code javap}, 2026-12-16): the behaviours registered per item in {@code DispenserBlock}'s map.
 */
final class DispenseCheck {
    private DispenseCheck() {}

    /** Whether {@code item} has a dispenser behaviour of its own (else a dispenser drops it). */
    static boolean hasBehaviour(Item item) {
        return DispenserBlock.DISPENSER_REGISTRY.containsKey(item);
    }

    /** Whether a dispenser uses {@code item} as it uses {@code like}. */
    static boolean sameAs(Item item, Item like) {
        return DispenserBlock.DISPENSER_REGISTRY.get(item) == DispenserBlock.DISPENSER_REGISTRY.get(like);
    }

    /** Whether a dispenser places {@code item} as a boat. */
    static boolean placesBoat(Item item) {
        return DispenserBlock.DISPENSER_REGISTRY.get(item) instanceof BoatDispenseItemBehavior;
    }
}
