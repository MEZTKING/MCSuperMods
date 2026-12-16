package dev.mcsupermods.runtime.registry;

import net.fabricmc.fabric.api.object.builder.v1.block.entity.FabricBlockEntityType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.entity.HangingSignBlockEntity;
import net.minecraft.world.level.block.entity.SignBlockEntity;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's block entity types the shared code names. 1.21.11: the constants are
 * on {@link BlockEntityType} itself. Add a constant here, on every version, when the shared code needs another.
 */
public final class VanillaBlockEntityTypes {
    private VanillaBlockEntityTypes() {}

    public static final BlockEntityType<SignBlockEntity> SIGN = BlockEntityType.SIGN;
    public static final BlockEntityType<HangingSignBlockEntity> HANGING_SIGN = BlockEntityType.HANGING_SIGN;

    /** Lets {@code type}'s block entity sit in {@code block} (Fabric's {@code FabricBlockEntityType.addSupportedBlock}). */
    public static void allow(BlockEntityType<?> type, Block block) {
        ((FabricBlockEntityType) type).addSupportedBlock(block);
    }
}
