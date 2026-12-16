package dev.mcsupermods.runtime.client.particle;

import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.particle.SpriteSet;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;
import net.minecraft.core.particles.SimpleParticleType;
import net.minecraft.resources.Identifier;

/**
 * The particle provider seam, NeoForge 26.3 (ADR 0080; ADR 0159 D3; B1408): providers through NeoForge's
 * {@code RegisterParticleProvidersEvent} with the type's sprite set. 26.3's {@code SpriteSet} has no size, so the frames
 * are read in order through {@code get(age, lifetime)} (frame {@code age * (size - 1) / lifetime}) over 256 steps, again
 * whenever a reload gives the set new sprites; a frame repeated straight after itself counts once.
 */
public final class ParticleProviders {
    private ParticleProviders() {}

    /** The most frames read from a set. */
    private static final int STEPS = 256;

    /** Draws particles of {@code type} as the definition's {@code spec} says. */
    public static void register(SimpleParticleType type, Identifier id, ParticleLook.Spec spec) {
        ClientEvents.particleProviders().add(event -> event.registerSpriteSet(type, sprites -> {
            Frames frames = new Frames(sprites);
            return new MsmParticleProvider(id, spec, sprites == null ? () -> null : frames::list);
        }));
    }

    /** A set's frames, read again when its first sprite changes (a resource reload). */
    private static final class Frames {
        private final SpriteSet sprites;
        private TextureAtlasSprite first;
        private List<TextureAtlasSprite> list = List.of();

        Frames(SpriteSet sprites) {
            this.sprites = sprites;
        }

        synchronized List<TextureAtlasSprite> list() {
            TextureAtlasSprite now = sprites.first();
            if (now != first) {
                first = now;
                List<TextureAtlasSprite> out = new ArrayList<>();
                for (int age = 0; age <= STEPS; age++) {
                    TextureAtlasSprite sprite = sprites.get(age, STEPS);
                    if (out.isEmpty() || out.getLast() != sprite) {
                        out.add(sprite);
                    }
                }
                list = now == null ? List.of() : List.copyOf(out);
            }
            return list;
        }
    }
}
