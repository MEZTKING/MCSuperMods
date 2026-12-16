package dev.mcsupermods.runtime.client.blockentity;

import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.core.WritableRegistry;
import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderers;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * Version seam (ADR 0142 D4, B1000's "Seams"): registers a block entity renderer provider for a type. 26.4: providers
 * are the built-in client registry {@code BuiltInClientRegistries.BLOCK_ENTITY_RENDERER}, which
 * {@code BlockEntityRenderers.register} takes first (on the release as a {@code WritableRegistry}, which the built-in
 * registry is: the field is typed {@code Registry}, so it is cast; B1211; it returns the provider, unused here); still private in vanilla,
 * made accessible by fabric-transitive-access-wideners-v1. {@code BlockEntityClient} calls it for each display
 * block (B1005).
 */
public final class BlockEntityRendererRegistration {
    private BlockEntityRendererRegistration() {}

    @SuppressWarnings("unchecked")
    public static <T extends BlockEntity, S extends BlockEntityRenderState> void register(
            BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider) {
        BlockEntityRenderers.register((WritableRegistry<BlockEntityRendererProvider<?, ?>>) BuiltInClientRegistries.BLOCK_ENTITY_RENDERER, type, provider);
    }
}
