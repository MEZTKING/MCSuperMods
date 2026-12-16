package dev.mcsupermods.runtime.registry.types;

import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.SignItem;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0038 D2, ADR 0094 D6, ADR 0158 D8): the item of a project standing sign and its wall form. 1.21.11:
 * vanilla's {@link SignItem}, which opens the editor for the placer ({@code updateCustomBlockEntityTag}); the sign block
 * does not (checked with {@code javap}, 2026-12-16).
 */
public final class SignItems {
    private SignItems() {}

    /** The item that places {@code sign}, or {@code wall} against a wall. */
    public static BlockItem standing(Block sign, Block wall, Item.Properties props) {
        return new SignItem(sign, wall, props);
    }
}
