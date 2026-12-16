package dev.mcsupermods.runtime.platform;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.MsmRuntimeClient;
import dev.mcsupermods.runtime.registry.container.ContainerCapabilities;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.capabilities.RegisterCapabilitiesEvent;

/**
 * Loader seam Entrypoints (ADR 0159 D2, D3; B1408), NeoForge: the {@code @Mod} class {@code neoforge.mods.toml} names. Its
 * constructor starts the mod bus listeners ({@link ModEvents}) and the runtime's own start, {@link MsmRuntime#initialise}:
 * the scan and the event subscriptions here, the registry writes at the first {@code RegisterEvent} (the registry is
 * frozen in the constructor, B1400 S3). On the client, {@link MsmRuntimeClient#initialise} runs right after that pass, as
 * Fabric runs the client entrypoint after the main one; a dedicated server never loads the client classes. The item
 * capability of the runtime's containers ({@link ContainerCapabilities}, B1410) has no Fabric counterpart.
 */
@Mod(MsmRuntime.MOD_ID)
public final class Entrypoints {
    public Entrypoints(IEventBus modBus, Dist dist) {
        ModEvents.start(modBus);
        BiomeChanges.registerType();
        modBus.addListener(RegisterCapabilitiesEvent.class, ContainerCapabilities::register);
        if (dist.isClient()) {
            ClientStart.start(modBus);
        }
        MsmRuntime.initialise();
        if (dist.isClient()) {
            ModEvents.afterPass(ClientStart::initialise);
        }
    }

    /** The client's side, a class of its own so a dedicated server never resolves it. */
    private static final class ClientStart {
        private ClientStart() {}

        static void start(IEventBus modBus) {
            ClientEvents.start(modBus);
        }

        static void initialise() {
            MsmRuntimeClient.initialise();
        }
    }
}
