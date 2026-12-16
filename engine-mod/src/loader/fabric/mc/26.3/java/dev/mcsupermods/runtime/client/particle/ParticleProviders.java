package dev.mcsupermods.runtime.client.particle;

import net.fabricmc.fabric.api.client.particle.v1.ParticleProviderRegistry;
import net.minecraft.core.particles.SimpleParticleType;
import net.minecraft.resources.Identifier;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): registers a project particle type's provider with Fabric API, which hands it
 * the type's sprites from the description {@code assets/<ns>/particles/<path>.json} (ADR 0080 D4). 26.x: Fabric's
 * {@code ParticleProviderRegistry} with a {@code FabricSpriteSet}.
 */
public final class ParticleProviders {
    private ParticleProviders() {}

    /** Registers an {@link MsmParticleProvider} of type {@code id} drawn with {@code spec} for {@code type}. */
    public static void register(SimpleParticleType type, Identifier id, ParticleLook.Spec spec) {
        ParticleProviderRegistry.getInstance().register(type,
                sprites -> new MsmParticleProvider(id, spec, sprites == null ? () -> null : sprites::getSprites));
    }
}
