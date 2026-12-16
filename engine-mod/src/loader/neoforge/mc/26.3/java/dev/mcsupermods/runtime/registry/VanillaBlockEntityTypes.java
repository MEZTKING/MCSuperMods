package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.platform.ModEvents;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.entity.BlockEntityTypes;
import net.minecraft.world.level.block.entity.HangingSignBlockEntity;
import net.minecraft.world.level.block.entity.SignBlockEntity;

/**
 * Vanilla's block entity types the shared code names, NeoForge (ADR 0159 D3; B1400 S2; B1408): the constants are on
 * {@link BlockEntityTypes}; a block joins a type's valid blocks through NeoForge's {@code BlockEntityTypeAddBlocksEvent},
 * which comes after the registration pass. Add a constant here, on every version and loader, when the shared code needs
 * another.
 */
public final class VanillaBlockEntityTypes {
    private VanillaBlockEntityTypes() {}

    public static final BlockEntityType<SignBlockEntity> SIGN = BlockEntityTypes.SIGN;
    public static final BlockEntityType<HangingSignBlockEntity> HANGING_SIGN = BlockEntityTypes.HANGING_SIGN;

    /** Lets {@code type}'s block entity stand on {@code block}. */
    public static void allow(BlockEntityType<?> type, Block block) {
        ModEvents.blockEntityBlocks().add(event -> event.modify(type, block));
    }
}
