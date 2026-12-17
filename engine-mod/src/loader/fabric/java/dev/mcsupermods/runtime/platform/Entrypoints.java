package dev.mcsupermods.runtime.platform;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.BlockLayers;
import dev.mcsupermods.runtime.client.MsmRuntimeClient;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.api.ModInitializer;

/**
 * Loader seam Entrypoints (ADR 0159 D2, D3), Fabric: the {@code main} and {@code client} entrypoint {@code fabric.mod.json}
 * names, which hand over to the runtime's own start, {@link MsmRuntime#initialise} on both sides and
 * {@link MsmRuntimeClient#initialise} on the client only (Fabric calls client entrypoints on the client alone, so a
 * dedicated server never loads the client classes), then the version seam {@link BlockLayers}.
 */
public final class Entrypoints implements ModInitializer, ClientModInitializer {
    @Override
    public void onInitialize() {
        MsmRuntime.initialise();
    }

    @Override
    public void onInitializeClient() {
        MsmRuntimeClient.initialise();
        // The project blocks' chunk layers (ADR 0163 D4): picked from their pictures on 1.21.11, the game's own on 26.x.
        BlockLayers.register();
    }
}
