package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;

/**
 * Registers an entity type's renderer, NeoForge 26.4 (ADR 0159 D3; B1400 S2; B1408): an entry of the client registry of
 * entity renderers under the type's own id, through NeoForge's dependent client register, which writes it once the
 * common registries are done (26.3's NeoForge has an event for it instead).
 */
public final class EntityRendererRegistration {
    private EntityRendererRegistration() {}

    /** Draws entities of {@code type} with the renderer {@code provider} makes. */
    public static <T extends Entity> void register(EntityType<? extends T> type, EntityRendererProvider<T> provider) {
        ClientEvents.entityRenderers().register(BuiltInRegistries.ENTITY_TYPE.wrapAsHolder(type), () -> provider);
    }
}
