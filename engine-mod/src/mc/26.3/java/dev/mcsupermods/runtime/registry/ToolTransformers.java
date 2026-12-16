package dev.mcsupermods.runtime.registry;

import net.minecraft.core.Holder;
import net.minecraft.core.component.BlockTransformer;
import net.minecraft.core.component.DataComponents;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.ItemStack;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): whether a held item transforms blocks when used (an axe strips, a shovel
 * flattens, a hoe tills). 26.x: the item component {@code block_transformer}, an entry of the registry of that name
 * ({@code minecraft:axe}, {@code minecraft:shovel}, {@code minecraft:hoe} or a data pack's own).
 */
public final class ToolTransformers {
    private ToolTransformers() {}

    /** Whether {@code stack} transforms blocks at all. */
    public static boolean any(ItemStack stack) {
        return stack.get(DataComponents.BLOCK_TRANSFORMER) != null;
    }

    /** Whether {@code stack}'s transformer is {@code transformer}. */
    public static boolean is(ItemStack stack, Identifier transformer) {
        Holder<BlockTransformer> held = stack.get(DataComponents.BLOCK_TRANSFORMER);
        return held != null && held.is(transformer);
    }
}
