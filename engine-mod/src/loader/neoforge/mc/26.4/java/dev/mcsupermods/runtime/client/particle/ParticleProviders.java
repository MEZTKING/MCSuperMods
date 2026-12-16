package dev.mcsupermods.runtime.client.particle;

import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.particle.ParticleResources;
import net.minecraft.client.particle.SpriteSet;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;
import net.minecraft.core.particles.SimpleParticleType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;

/**
 * Registers a project particle type's provider, NeoForge 26.4 (ADR 0080 D4; ADR 0159 D3; B1408): an entry of the client
 * registry of particle providers, made by vanilla's sprite registration so the game hands the provider the type's
 * sprites from the description {@code assets/<ns>/particles/<path>.json}; the provider reads them as a list, in order.
 */
public final class ParticleProviders {
    private ParticleProviders() {}

    /** Draws particles of {@code type} as the definition's {@code spec} says. */
    public static void register(SimpleParticleType type, Identifier id, ParticleLook.Spec spec) {
        ClientEvents.particleProviders().register(BuiltInRegistries.PARTICLE_TYPE.wrapAsHolder(type),
                () -> ParticleResources.instantiateSpriteParticleRegistration(type,
                        sprites -> new MsmParticleProvider(id, spec, sprites == null ? () -> null : () -> list(sprites))));
    }

    /** The set's sprites in order (the first alone for a set of one). */
    private static List<TextureAtlasSprite> list(SpriteSet sprites) {
        int size = sprites.size();
        if (size <= 1) {
            return size == 0 ? List.of() : List.of(sprites.first());
        }
        List<TextureAtlasSprite> out = new ArrayList<>(size);
        for (int i = 0; i < size; i++) {
            out.add(sprites.get(i, size - 1));
        }
        return out;
    }
}
