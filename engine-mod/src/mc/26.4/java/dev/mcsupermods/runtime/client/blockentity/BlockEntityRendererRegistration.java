package dev.mcsupermods.runtime.client.blockentity;

import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderers;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * Version seam (ADR 0142 D4, B1000's "Seams"): registers a block entity renderer provider for a type. 26.4: providers
 * are the built-in client registry {@code BuiltInClientRegistries.BLOCK_ENTITY_RENDERER}, which
 * {@code BlockEntityRenderers.register} takes first (it returns the provider, unused here); still private in vanilla,
 * made accessible by fabric-transitive-access-wideners-v1. Nothing calls it yet (B1001); B1005 does from
 * {@code BlockEntityClient}.
 */
public final class BlockEntityRendererRegistration {
    private BlockEntityRendererRegistration() {}

    public static <T extends BlockEntity, S extends BlockEntityRenderState> void register(
            BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider) {
        BlockEntityRenderers.register(BuiltInClientRegistries.BLOCK_ENTITY_RENDERER, type, provider);
    }
}
