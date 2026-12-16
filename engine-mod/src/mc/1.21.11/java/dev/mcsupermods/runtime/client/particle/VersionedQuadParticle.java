package dev.mcsupermods.runtime.client.particle;

import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.particle.SingleQuadParticle;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's {@code SingleQuadParticle} with its light, whose method and
 * constant were renamed between versions, answered from {@link #glows()}, so the shared {@link MsmParticle} names
 * neither. 1.21.11 (checked with {@code javap}, 2026-12-16): {@code getLightColor} and
 * {@code LightTexture.FULL_BRIGHT}.
 */
public abstract class VersionedQuadParticle extends SingleQuadParticle {
    protected VersionedQuadParticle(ClientLevel level, double x, double y, double z, TextureAtlasSprite sprite) {
        super(level, x, y, z, sprite);
    }

    /** Whether the particle is drawn at full brightness, whatever the light where it is. */
    protected abstract boolean glows();

    @Override
    protected int getLightColor(float partial) {
        return glows() ? LightTexture.FULL_BRIGHT : super.getLightColor(partial);
    }
}
