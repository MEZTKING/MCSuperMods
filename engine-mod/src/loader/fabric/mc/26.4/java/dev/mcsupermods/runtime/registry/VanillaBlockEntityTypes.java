package dev.mcsupermods.runtime.registry;

import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.entity.BlockEntityTypes;
import net.minecraft.world.level.block.entity.HangingSignBlockEntity;
import net.minecraft.world.level.block.entity.SignBlockEntity;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's block entity types the shared code names. 26.x: the constants are
 * on {@link BlockEntityTypes}. Add a constant here, on every version, when the shared code needs another.
 */
public final class VanillaBlockEntityTypes {
    private VanillaBlockEntityTypes() {}

    public static final BlockEntityType<SignBlockEntity> SIGN = BlockEntityTypes.SIGN;
    public static final BlockEntityType<HangingSignBlockEntity> HANGING_SIGN = BlockEntityTypes.HANGING_SIGN;

    /** Lets {@code type}'s block entity sit in {@code block} ({@code BlockEntityType.addValidBlock}). */
    public static void allow(BlockEntityType<?> type, Block block) {
        type.addValidBlock(block);
    }
}
