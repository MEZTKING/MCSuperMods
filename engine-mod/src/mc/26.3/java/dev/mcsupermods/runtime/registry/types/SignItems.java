package dev.mcsupermods.runtime.registry.types;

import net.minecraft.core.Direction;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.StandingAndWallBlockItem;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0038 D2, ADR 0094 D6, ADR 0158 D8): the item of a project standing sign and its wall form. 26.x:
 * vanilla's {@link StandingAndWallBlockItem}; the sign block opens the editor for the placer itself
 * ({@code SignBlock.setPlacedBy}).
 */
public final class SignItems {
    private SignItems() {}

    /** The item that places {@code sign}, or {@code wall} against a wall. */
    public static BlockItem standing(Block sign, Block wall, Item.Properties props) {
        return new StandingAndWallBlockItem(sign, wall, Direction.DOWN, props);
    }
}
