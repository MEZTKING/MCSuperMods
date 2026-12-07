package dev.mcsupermods.runtime.client.blockentity;

import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderers;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * Version seam (ADR 0142 D4, B1000's "Seams"): registers a block entity renderer provider for a type. 26.3: vanilla's
 * private {@code BlockEntityRenderers.register(type, provider)}, made accessible by
 * fabric-transitive-access-wideners-v1. Nothing calls it yet (B1001); B1005 does from {@code BlockEntityClient}.
 */
public final class BlockEntityRendererRegistration {
    private BlockEntityRendererRegistration() {}

    public static <T extends BlockEntity, S extends BlockEntityRenderState> void register(
            BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider) {
        BlockEntityRenderers.register(type, provider);
    }
}
