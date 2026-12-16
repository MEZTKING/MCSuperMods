package dev.mcsupermods.runtime.client.blockentity;

import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderers;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * Version seam (ADR 0142 D4, B1000's "Seams"): registers a block entity renderer provider for a type. 26.3: vanilla's
 * private {@code BlockEntityRenderers.register(type, provider)}, made accessible by
 * fabric-transitive-access-wideners-v1. {@code BlockEntityClient} calls it for each display block (B1005).
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public final class BlockEntityRendererRegistration {
    private BlockEntityRendererRegistration() {}

    public static <T extends BlockEntity, S extends BlockEntityRenderState> void register(
            BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider) {
        BlockEntityRenderers.register(type, provider);
    }
}
