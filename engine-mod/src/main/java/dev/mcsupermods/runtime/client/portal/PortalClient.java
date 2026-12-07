package dev.mcsupermods.runtime.client.portal;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.HudRegistration;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.registry.portal.PortalTravel;
import dev.mcsupermods.runtime.registry.types.MsmPortalBlock;
import java.util.Optional;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.phys.AABB;

/**
 * A project portal's own overlay and entry sound (ADR 0142 D9 as amended after the spike B1000, CS18 and CS19), with no
 * Mixin. A portal whose {@code travel.overlay} is an object returns {@code Portal.Transition.NONE}
 * ({@link PortalTravel#localTransition}), so vanilla raises no portal intensity, draws no purple, makes no wobble and
 * plays no whoosh for it; this class does all of it itself:
 *
 * <ul>
 *   <li>each client tick, whether the local player's box touches such a portal; the strength follows
 *       {@link PortalCurve} (up while inside, down after);
 *   <li>on entering, the overlay's {@code sound} through the sound manager (nothing without one);
 *   <li>for {@code wobble: true}, the strength written to the public {@code LocalPlayer.portalEffectIntensity} (and its
 *       previous value), which makes vanilla's wobble; vanilla's purple, which reads the same value, is held back by
 *       zeroing it around vanilla's camera overlays and putting it back after ({@link HudRegistration#wrapCameraOverlays});
 *   <li>the picture (tinted) or the tint alone drawn over the whole screen right after vanilla's camera overlays, as
 *       opaque as {@link PortalCurve#alpha}.
 * </ul>
 *
 * <p>Named only from {@code MsmRuntimeClient}, so a dedicated server never loads it. Nothing is wrapped or ticked when
 * no project portal has an overlay object.
 */
public final class PortalClient {
    /** The entry sound's volume, as the runtime's travel sound ({@link PortalTravel#TRAVEL_VOLUME}). */
    public static final float SOUND_VOLUME = PortalTravel.TRAVEL_VOLUME;

    private static float intensity;
    private static float previous;
    private static boolean inside;
    /** The overlay drawn: the last one the player stood in, kept while the strength falls. */
    private static ClientComponents.PortalOverlay overlay;
    /** This client wrote the player's portal intensity this tick (a wobble), so vanilla's purple is held back. */
    private static boolean wobbling;
    private static float[] saved;
    private static int soundsPlayed;
    private static int framesDrawn;

    private PortalClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}, after the registrar ran. */
    public static void init() {
        long portals = BuiltInRegistries.BLOCK.stream()
                .filter(b -> b instanceof MsmPortalBlock p && p.portal().travel().ownOverlay().isPresent()).count();
        if (portals == 0) {
            return;
        }
        ClientTickEvents.END_CLIENT_TICK.register(PortalClient::tick);
        HudRegistration.wrapCameraOverlays(PortalClient::holdBack, PortalClient::putBack, PortalClient::draw);
        MsmRuntime.LOGGER.info("[{}] {} portal(s) with their own overlay", MsmRuntime.MOD_ID, portals);
    }

    /** The strength this tick, 0 to {@link PortalCurve#MAX} (client GameTests). */
    public static float intensity() {
        return intensity;
    }

    /** Whether the local player stands in a portal with an overlay object (client GameTests). */
    public static boolean inside() {
        return inside;
    }

    /** Entry sounds played since start (client GameTests: no sound is heard on a headless client). */
    public static int soundsPlayed() {
        return soundsPlayed;
    }

    /** Frames that drew an overlay since start (client GameTests). */
    public static int framesDrawn() {
        return framesDrawn;
    }

    static void tick(Minecraft mc) {
        LocalPlayer player = mc.player;
        ClientLevel level = mc.level;
        if (player == null || level == null) {
            intensity = 0f;
            previous = 0f;
            inside = false;
            wobbling = false;
            return;
        }
        Optional<ClientComponents.PortalOverlay> here = touching(level, player.getBoundingBox());
        boolean entered = here.isPresent() && !inside;
        here.ifPresent(o -> overlay = o);
        inside = here.isPresent();
        previous = intensity;
        intensity = PortalCurve.next(intensity, inside);
        if (entered) {
            overlay.sound().ifPresent(PortalClient::play);
        }
        boolean wobble = overlay != null && overlay.wobble() && (intensity > 0f || previous > 0f);
        if (wobble) {
            player.oPortalEffectIntensity = previous;
            player.portalEffectIntensity = intensity;
        }
        wobbling = wobble;
    }

    /** The overlay of the first project portal with an overlay object inside {@code box}. */
    static Optional<ClientComponents.PortalOverlay> touching(ClientLevel level, AABB box) {
        AABB in = box.deflate(1.0E-7);
        for (BlockPos pos : BlockPos.betweenClosed(BlockPos.containing(in.minX, in.minY, in.minZ),
                BlockPos.containing(in.maxX, in.maxY, in.maxZ))) {
            Optional<ClientComponents.PortalOverlay> own = PortalTravel.ownOverlay(level.getBlockState(pos));
            if (own.isPresent()) {
                return own;
            }
        }
        return Optional.empty();
    }

    private static void play(Identifier sound) {
        Minecraft.getInstance().getSoundManager()
                .play(SimpleSoundInstance.forLocalAmbience(SoundEvent.createVariableRangeEvent(sound), 1.0f, SOUND_VOLUME));
        soundsPlayed++;
    }

    /** Before vanilla's camera overlays: the intensity this client wrote is hidden from vanilla's purple. */
    private static void holdBack() {
        LocalPlayer player = Minecraft.getInstance().player;
        if (wobbling && player != null) {
            saved = new float[] {player.portalEffectIntensity, player.oPortalEffectIntensity};
            player.portalEffectIntensity = 0f;
            player.oPortalEffectIntensity = 0f;
        }
    }

    /** After vanilla's camera overlays: the intensity is put back for the wobble. */
    private static void putBack() {
        LocalPlayer player = Minecraft.getInstance().player;
        if (saved != null && player != null) {
            player.portalEffectIntensity = saved[0];
            player.oPortalEffectIntensity = saved[1];
        }
        saved = null;
    }

    /** The picture or the tint over the whole screen. */
    private static void draw(GuiGraphicsExtractor graphics) {
        ClientComponents.PortalOverlay drawn = overlay;
        if (drawn == null || intensity <= 0f || (drawn.picture().isEmpty() && drawn.tint().isEmpty())) {
            return;
        }
        int alpha = Math.round(PortalCurve.alpha(intensity) * 255f);
        if (alpha <= 0) {
            return;
        }
        int argb = (alpha << 24) | (drawn.tint().orElse(0xFFFFFF) & 0xFFFFFF);
        int width = graphics.guiWidth();
        int height = graphics.guiHeight();
        if (drawn.picture().isPresent()) {
            Identifier texture = drawn.picture().get().withPath(p -> "textures/" + p + ".png");
            HudRegistration.texture(graphics, texture, 0, 0, width, height, argb);
        } else {
            graphics.fill(0, 0, width, height, argb);
        }
        framesDrawn++;
    }
}
