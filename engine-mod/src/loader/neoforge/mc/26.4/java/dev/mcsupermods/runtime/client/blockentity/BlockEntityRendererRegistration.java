package dev.mcsupermods.runtime.client.blockentity;

import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * Registers a block entity type's renderer, NeoForge 26.4 (ADR 0159 D3; B1400 S2; B1408): an entry of the client
 * registry of block entity renderers under the type's own id, through NeoForge's dependent client register.
 */
public final class BlockEntityRendererRegistration {
    private BlockEntityRendererRegistration() {}

    /** Draws block entities of {@code type} with the renderer {@code provider} makes. */
    public static <T extends BlockEntity, S extends BlockEntityRenderState> void register(
            BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider) {
        ClientEvents.blockEntityRenderers().register(BuiltInRegistries.BLOCK_ENTITY_TYPE.wrapAsHolder(type), () -> provider);
    }
}
