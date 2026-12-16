package dev.mcsupermods.runtime.client.blockentity;

import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * The block entity renderer seam, NeoForge 26.3 (ADR 0159 D3; B1408): renderers through NeoForge's
 * {@code EntityRenderersEvent.RegisterRenderers} (26.4's NeoForge has a client registry of them).
 */
public final class BlockEntityRendererRegistration {
    private BlockEntityRendererRegistration() {}

    /** Draws block entities of {@code type} with the renderer {@code provider} makes. */
    public static <T extends BlockEntity, S extends BlockEntityRenderState> void register(
            BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider) {
        ClientEvents.renderers().add(event -> event.registerBlockEntityRenderer(type, provider));
    }
}
