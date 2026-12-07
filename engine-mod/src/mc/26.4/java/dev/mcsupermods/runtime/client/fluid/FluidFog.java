package dev.mcsupermods.runtime.client.fluid;

import java.util.Optional;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.material.FluidState;

/**
 * Version seam (ADR 0142 D8, B1000's "Seams"): the fluid the camera is in, for a project fluid's own fog. 26.4 renamed
 * vanilla's camera fluid to {@code Camera.getFogType()}, still a closed {@code FogType} that cannot name a project
 * fluid, so this reads the fluid state at the camera's block, as the spike did. Nothing calls it yet (B1001); B1007's
 * fog Mixin does.
 */
public final class FluidFog {
    private FluidFog() {}

    /** The fluid at {@code camera}'s block; empty without a level or in no fluid. */
    public static Optional<Fluid> cameraFluid(Camera camera) {
        ClientLevel level = Minecraft.getInstance().level;
        if (level == null) {
            return Optional.empty();
        }
        FluidState state = level.getFluidState(camera.blockPosition());
        return state.isEmpty() ? Optional.empty() : Optional.of(state.getType());
    }
}
