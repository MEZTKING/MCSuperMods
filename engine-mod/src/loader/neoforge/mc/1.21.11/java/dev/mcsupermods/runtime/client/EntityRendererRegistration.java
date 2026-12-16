package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;

/**
 * The entity renderer seam, NeoForge 26.3 (ADR 0159 D3; B1408): renderers through NeoForge's
 * {@code EntityRenderersEvent.RegisterRenderers} (26.4's NeoForge has a client registry of them).
 */
public final class EntityRendererRegistration {
    private EntityRendererRegistration() {}

    /** Draws entities of {@code type} with the renderer {@code provider} makes. */
    public static <T extends Entity> void register(EntityType<? extends T> type, EntityRendererProvider<T> provider) {
        ClientEvents.renderers().add(event -> event.registerEntityRenderer(type, provider));
    }
}
