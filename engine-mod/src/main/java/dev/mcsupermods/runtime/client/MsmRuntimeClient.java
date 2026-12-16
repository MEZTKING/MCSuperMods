package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.blockentity.BlockEntityClient;
import dev.mcsupermods.runtime.client.boat.BoatRenderers;
import dev.mcsupermods.runtime.client.controls.ControlsClient;
import dev.mcsupermods.runtime.client.dev.DevClient;
import dev.mcsupermods.runtime.client.emitter.EmitterClient;
import dev.mcsupermods.runtime.client.fluid.FluidClient;
import dev.mcsupermods.runtime.client.hud.HudClient;
import dev.mcsupermods.runtime.client.mob.MobClient;
import dev.mcsupermods.runtime.client.particle.MsmParticleProvider;
import dev.mcsupermods.runtime.client.particle.ParticleProviders;
import dev.mcsupermods.runtime.client.portal.PortalClient;
import dev.mcsupermods.runtime.client.screen.ScreenClient;
import dev.mcsupermods.runtime.client.vanilla.MsmVanillaRenderer;
import dev.mcsupermods.runtime.client.vehicle.VehicleClient;
import dev.mcsupermods.runtime.platform.ModFiles;
import dev.mcsupermods.runtime.registry.MsmEntityRegistrar;
import dev.mcsupermods.runtime.registry.MsmParticles;
import dev.mcsupermods.runtime.registry.MsmThrownItem;
import dev.mcsupermods.runtime.registry.fluid.MsmCauldrons;
import dev.mcsupermods.runtime.registry.types.BlockTypes;
import java.util.List;
import java.util.Map;
import net.minecraft.client.renderer.entity.ThrownItemRenderer;
import net.minecraft.core.particles.SimpleParticleType;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;

/**
 * The client's start (called by the loader's client entrypoint, the seam {@code platform.Entrypoints}): renderers for runtime entities and block tints. The thrown item ({@code msm_runtime:thrown_item},
 * ADR 0056 D4) always gets vanilla's {@link ThrownItemRenderer}, which draws its item as a camera-facing sprite;
 * definition entities of geo bodies get a GeckoLib renderer (only when GeckoLib is loaded, {@link GeckolibRenderers}), every
 * other definition entity (plain bodies: {@code renderer: vanilla}, or {@code auto} without GeckoLib) the vanilla
 * renderer {@link MsmVanillaRenderer} (ADR 0072 D1, D4). Tinted leaves
 * (ADR 0068 D6) register their tint with the loader ({@link BlockTints}, the version seam): vanilla's foliage, grass or
 * dry foliage colour of the biome, or a constant colour. This is the runtime's first client block hook; it is an
 * in-game check (CI runs no client). Every project particle type (ADR 0080 D4) gets an {@link MsmParticleProvider}
 * through the loader ({@link ParticleProviders}, the version seam); this class is the only place that names the
 * particle providers (and through them {@code MsmParticle}), so a dedicated server never loads them.
 */
public final class MsmRuntimeClient {
    private MsmRuntimeClient() {}

    /** Registers the client's renderers, tints, providers and hooks; called once by the loader's client entrypoint. */
    public static void initialise() {
        EntityRendererRegistration.register(MsmThrownItem.type(), ThrownItemRenderer<MsmThrownItem>::new);
        if (ModFiles.isLoaded(MsmEntityRegistrar.GECKOLIB)) {
            GeckolibRenderers.registerAll();
        }
        registerVanillaRenderers();
        BlockTypes.tintedLeaves().forEach(BlockTints::register);
        // Project cauldrons in their fluid's colour (ADR 0148 D6): the content face's tint index 0.
        MsmCauldrons.tintedCauldrons().forEach(BlockTints::constant);
        registerParticleProviders();
        // Vehicles, project and runtime keys, HUD elements (ADRs 0088 to 0090).
        VehicleClient.init();
        ControlsClient.init();
        HudClient.init();
        DevClient.register();
        // Project fluids (ADR 0099 D2).
        FluidClient.init();
        // Project boats (ADR 0110 D2): vanilla boat renderers over their own model layers.
        BoatRenderers.init();
        // The client batch (ADR 0142): screens, block displays, emitters, portal overlays, mobs' hands and variants.
        ScreenClient.init();
        BlockEntityClient.init();
        EmitterClient.init();
        PortalClient.init();
        MobClient.init();
    }

    /**
     * One pending provider per project particle type (ADR 0080 D4): the loader hands it the type's sprites from the
     * description {@code assets/<ns>/particles/<path>.json}, and it draws with the definition's {@code ParticleLook.Spec}.
     */
    private static void registerParticleProviders() {
        for (Map.Entry<Identifier, SimpleParticleType> entry : MsmParticles.types().entrySet()) {
            ParticleProviders.register(entry.getValue(), entry.getKey(), MsmParticles.spec(entry.getKey()));
        }
        MsmRuntime.LOGGER.info("[{}] registered {} particle provider(s)", MsmRuntime.MOD_ID, MsmParticles.types().size());
    }

    /** Registers the vanilla renderer for every definition entity type that is not a geo body (ADR 0072 D4). */
    private static void registerVanillaRenderers() {
        List<EntityType<? extends Mob>> geo = MsmEntityRegistrar.geoTypes();
        int count = 0;
        for (Map.Entry<Identifier, EntityType<? extends Mob>> entry : MsmEntityRegistrar.types().entrySet()) {
            EntityType<? extends Mob> type = entry.getValue();
            if (geo.contains(type)) {
                continue;
            }
            var definition = MsmEntityRegistrar.definition(type);
            if (definition.isEmpty()) {
                continue;
            }
            EntityRendererRegistration.register(type, MsmVanillaRenderer.provider(entry.getKey(), definition.get()));
            count++;
        }
        MsmRuntime.LOGGER.info("[{}] registered {} vanilla entity renderer(s)", MsmRuntime.MOD_ID, count);
    }
}
