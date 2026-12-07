package dev.mcsupermods.runtime.gametest.b1000;

import java.lang.reflect.Field;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.fog.FogRenderer;
import net.minecraft.client.renderer.fog.environment.FogEnvironment;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.util.RandomSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.projectile.Projectile;
import net.minecraft.world.phys.AABB;

/**
 * B1000 spike client side: the screen and the block entity renderer through the per-version {@link B1000ClientSeams},
 * a fog environment of our own put in front of vanilla's (CS10, CS11), client-tick emitters (CS20) and the portal
 * overlay experiments (CS18, CS19). Every switch is a static the client GameTest flips.
 */
public final class B1000Client implements ClientModInitializer {
    /** Particles to spawn each client tick over the tracked living entities and projectiles (0: none). */
    public static volatile int emitPerTick;
    public static final AtomicInteger emitted = new AtomicInteger();
    /** A portal effect intensity forced at the end of every client tick (negative: leave vanilla's). */
    public static volatile float forceIntensity = -1f;
    /** While true, vanilla's camera overlays are drawn with the portal intensity at 0 (the purple overlay held back). */
    public static volatile boolean holdBackVanillaPortal;
    /** While above 0, our own overlay picture is drawn with this alpha. */
    public static volatile float ownOverlay;
    /** PORTAL_TRIGGER sounds the client asked to play. */
    public static final AtomicInteger portalTriggers = new AtomicInteger();
    public static final AtomicInteger soundsHeard = new AtomicInteger();
    /** Frames drawn (the HUD layer runs once a frame). */
    public static final AtomicInteger frames = new AtomicInteger();
    /** What happened when the fog environment was put in front of vanilla's: "inserted", or the failure. */
    public static String fogInsert = "not tried";
    public static String fogListClass = "?";

    private static final RandomSource RANDOM = RandomSource.create(1000);

    @Override
    public void onInitializeClient() {
        B1000ClientSeams.registerScreen();
        B1000ClientSeams.registerBlockEntityRenderer();
        B1000ClientSeams.wrapCameraOverlays(
                () -> {
                    var p = Minecraft.getInstance().player;
                    if (holdBackVanillaPortal && p != null) {
                        saved = new float[] {p.portalEffectIntensity, p.oPortalEffectIntensity};
                        p.portalEffectIntensity = 0f;
                        p.oPortalEffectIntensity = 0f;
                    }
                },
                () -> {
                    var p = Minecraft.getInstance().player;
                    if (saved != null && p != null) {
                        p.portalEffectIntensity = saved[0];
                        p.oPortalEffectIntensity = saved[1];
                    }
                    saved = null;
                });
        B1000ClientSeams.addHudLayer(B1000Spike.id("own_overlay"), graphics -> {
            frames.incrementAndGet();
            if (ownOverlay > 0f) {
                B1000ClientSeams.overlay(graphics, B1000Spike.id("textures/gui/own_overlay.png"), ownOverlay);
            }
        });
        insertFog();
        ClientTickEvents.END_CLIENT_TICK.register(B1000Client::endTick);
        B1000Spike.record("client-init", "\"fogInsert\":" + B1000Spike.q(fogInsert) + ",\"fogList\":" + B1000Spike.q(fogListClass));
    }

    private static float[] saved;

    /** The fog vanilla's setupFog returned last (written by the client-only Mixin probe, CS12, CS22). */
    public static volatile String lastFogText = "none";
    public static volatile float[] lastFogColour = new float[4];
    public static volatile float lastFogEnvEnd = -1f;
    /** While true, the Mixin probe changes the fog setupFog returned when the camera is in the chosen fluid (CS11). */
    public static volatile boolean mixinOverride;
    public static volatile int mixinOverrides;

    public static void lastFog(net.minecraft.client.renderer.fog.FogData data) {
        if (data == null) {
            return;
        }
        lastFogColour = new float[] {data.color.x(), data.color.y(), data.color.z(), data.color.w()};
        lastFogEnvEnd = data.environmentalEnd;
        lastFogText = String.format(java.util.Locale.ROOT, "{\"colour\":[%.3f,%.3f,%.3f,%.3f],\"envStart\":%.2f,\"envEnd\":%.2f,"
                + "\"renderStart\":%.2f,\"renderEnd\":%.2f,\"skyEnd\":%.2f,\"cloudEnd\":%.2f}", data.color.x(), data.color.y(),
                data.color.z(), data.color.w(), data.environmentalStart, data.environmentalEnd, data.renderDistanceStart,
                data.renderDistanceEnd, data.skyEnd, data.cloudEnd);
    }

    @SuppressWarnings("unchecked")
    private static void insertFog() {
        try {
            Field field = FogRenderer.class.getDeclaredField("FOG_ENVIRONMENTS");
            field.setAccessible(true);
            List<FogEnvironment> list = (List<FogEnvironment>) field.get(null);
            fogListClass = list.getClass().getName() + " size " + list.size();
            list.add(0, new B1000FogEnvironment());
            fogInsert = "inserted";
        } catch (Throwable e) {
            fogInsert = e.toString();
        }
    }

    private static void endTick(Minecraft mc) {
        if (mc.player != null && forceIntensity >= 0f) {
            mc.player.oPortalEffectIntensity = mc.player.portalEffectIntensity;
            mc.player.portalEffectIntensity = forceIntensity;
        }
        ClientLevel level = mc.level;
        int n = emitPerTick;
        if (level == null || n <= 0 || mc.player == null) {
            return;
        }
        List<Entity> sources = new java.util.ArrayList<>();
        for (Entity e : level.entitiesForRendering()) {
            if ((e instanceof LivingEntity && e != mc.player) || e instanceof Projectile) {
                sources.add(e);
            }
        }
        if (sources.isEmpty()) {
            return;
        }
        for (int i = 0; i < n; i++) {
            Entity e = sources.get(i % sources.size());
            AABB box = e.getBoundingBox();
            double x = box.minX + RANDOM.nextDouble() * box.getXsize();
            double y = box.minY + RANDOM.nextDouble() * box.getYsize();
            double z = box.minZ + RANDOM.nextDouble() * box.getZsize();
            level.addParticle(ParticleTypes.END_ROD, x, y, z, 0, 0.02, 0);
            emitted.incrementAndGet();
        }
    }

    /** Counts sounds the client plays (CS19). */
    public static void listenToSounds(Minecraft mc) {
        mc.getSoundManager().addListener((sound, events, range) -> {
            soundsHeard.incrementAndGet();
            if (sound.getIdentifier().equals(SoundEvents.PORTAL_TRIGGER.location())) {
                portalTriggers.incrementAndGet();
            }
        });
    }
}
