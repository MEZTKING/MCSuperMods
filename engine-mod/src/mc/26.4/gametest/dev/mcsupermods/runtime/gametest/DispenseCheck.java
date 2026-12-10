package dev.mcsupermods.runtime.gametest;

import java.util.List;
import java.util.Objects;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.dispenser.DispenseBehavior;
import net.minecraft.core.dispenser.DispenseBehaviorIds;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2; B1211): what a dispenser does with an item. 26.4 (the release):
 * the behaviour an item's {@code dispense_behavior} component names (a registered behaviour or one written in place);
 * none, or vanilla's {@code minecraft:default}, drops it.
 */
final class DispenseCheck {
    private DispenseCheck() {}

    private static Holder<List<DispenseBehavior>> of(Item item) {
        return new ItemStack(item).get(DataComponents.DISPENSE_BEHAVIOR);
    }

    /** Whether {@code item} has a dispenser behaviour of its own (else a dispenser drops it). */
    static boolean hasBehaviour(Item item) {
        Holder<List<DispenseBehavior>> behaviour = of(item);
        return behaviour != null && !behaviour.is(DispenseBehaviorIds.DEFAULT);
    }

    /** Whether a dispenser uses {@code item} as it uses {@code like}: the same registered behaviour. */
    static boolean sameAs(Item item, Item like) {
        Holder<List<DispenseBehavior>> a = of(item);
        Holder<List<DispenseBehavior>> b = of(like);
        return a != null && b != null && a.unwrapKey().isPresent() && Objects.equals(a.unwrapKey(), b.unwrapKey());
    }

    /** Whether a dispenser places {@code item} as a boat: vanilla's {@code minecraft:boat} behaviour. */
    static boolean placesBoat(Item item) {
        Holder<List<DispenseBehavior>> behaviour = of(item);
        return behaviour != null && behaviour.is(DispenseBehaviorIds.BOAT);
    }
}
