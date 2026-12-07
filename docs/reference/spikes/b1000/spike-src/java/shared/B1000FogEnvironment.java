package dev.mcsupermods.runtime.gametest.b1000;

import net.minecraft.client.Camera;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.fog.FogData;
import net.minecraft.client.renderer.fog.environment.FogEnvironment;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.material.FogType;
import org.joml.Vector3f;
import org.joml.Vector3fc;

/**
 * B1000 spike (CS10, CS11): a fog environment of our own, applicable while the camera is in a chosen project fluid,
 * giving that fluid's own colour and distances. Put first in vanilla's environment list by reflection.
 */
public class B1000FogEnvironment extends FogEnvironment {
    /** The fluid whose fog this draws, or null for none. */
    public static volatile Identifier fluid;
    public static volatile float red = 1f;
    public static volatile float green = 0f;
    public static volatile float blue = 1f;
    public static volatile float start = 0f;
    public static volatile float end = 5f;
    /** The fog type vanilla handed to {@link #isApplicable} the last time the camera was in the fluid. */
    public static volatile String lastType = "none";
    public static volatile int applied;

    public static boolean cameraInFluid() {
        Identifier wanted = fluid;
        Minecraft mc = Minecraft.getInstance();
        if (wanted == null || mc.level == null) {
            return false;
        }
        Camera camera = mc.gameRenderer.mainCamera();
        Identifier id = BuiltInRegistries.FLUID.getKey(mc.level.getFluidState(camera.blockPosition()).getType());
        return id != null && (id.equals(wanted) || id.getPath().equals("flowing_" + wanted.getPath()));
    }

    @Override
    public boolean isApplicable(FogType type, Entity entity) {
        boolean in = cameraInFluid();
        if (in) {
            lastType = String.valueOf(type);
        }
        return in;
    }

    @Override
    public void setupFog(FogData data, Camera camera, ClientLevel level, float renderDistance, DeltaTracker delta) {
        applied++;
        data.environmentalStart = start;
        data.environmentalEnd = end;
        data.skyEnd = end;
        data.cloudEnd = end;
    }

    @Override
    public boolean providesColor() {
        return true;
    }

    @Override
    public Vector3fc getBaseColor(ClientLevel level, Camera camera, int renderDistance, float partialTick) {
        return new Vector3f(red, green, blue);
    }
}
