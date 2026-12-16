package dev.mcsupermods.runtime.client.fluid;

import java.util.Optional;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.material.FluidState;

/**
 * Version seam (ADR 0142 D5, B1000's "Seams"): the fluid the camera is in, for a project fluid's own fog. 26.3 names
 * vanilla's own camera fluid {@code Camera.getFluidInCamera()}, a closed {@code FogType} that cannot name a project
 * fluid, so this reads the fluid state at the camera's block, as the spike did, and counts the camera as inside only
 * below the fluid's surface in that block (a pool's top block is not full). Called by the fog Mixin
 * {@code client.fog.FogRendererMixin} (B1007).
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public final class FluidFog {
    private FluidFog() {}

    /** The fluid {@code camera} is in; empty without a level, in no fluid or above the fluid's surface. */
    public static Optional<Fluid> cameraFluid(Camera camera) {
        ClientLevel level = Minecraft.getInstance().level;
        if (level == null) {
            return Optional.empty();
        }
        BlockPos pos = camera.blockPosition();
        FluidState state = level.getFluidState(pos);
        if (state.isEmpty() || camera.position().y >= pos.getY() + state.getHeight(level, pos)) {
            return Optional.empty();
        }
        return Optional.of(state.getType());
    }
}
