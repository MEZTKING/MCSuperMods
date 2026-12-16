package dev.mcsupermods.runtime.registry;

import net.minecraft.resources.Identifier;
import net.minecraft.world.item.AxeItem;
import net.minecraft.world.item.HoeItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ShovelItem;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): whether a held item transforms blocks when used (an axe strips, a shovel
 * flattens, a hoe tills). 1.21.11: there is no {@code block_transformer} component or registry (checked with
 * {@code javap}, 2026-12-16); vanilla's axe, shovel and hoe classes do the transforming, so {@code minecraft:axe},
 * {@code minecraft:shovel} and {@code minecraft:hoe} are those classes and no other transformer exists.
 */
public final class ToolTransformers {
    private ToolTransformers() {}

    private static final Identifier AXE = Identifier.withDefaultNamespace("axe");
    private static final Identifier SHOVEL = Identifier.withDefaultNamespace("shovel");
    private static final Identifier HOE = Identifier.withDefaultNamespace("hoe");

    /** Whether {@code stack} transforms blocks at all. */
    public static boolean any(ItemStack stack) {
        Item item = stack.getItem();
        return item instanceof AxeItem || item instanceof ShovelItem || item instanceof HoeItem;
    }

    /** Whether {@code stack}'s transformer is {@code transformer}. */
    public static boolean is(ItemStack stack, Identifier transformer) {
        Item item = stack.getItem();
        return transformer.equals(AXE) && item instanceof AxeItem || transformer.equals(SHOVEL) && item instanceof ShovelItem
                || transformer.equals(HOE) && item instanceof HoeItem;
    }
}
