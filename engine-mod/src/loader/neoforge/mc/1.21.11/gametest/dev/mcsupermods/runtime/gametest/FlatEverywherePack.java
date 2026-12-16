package dev.mcsupermods.runtime.gametest;

import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.repository.Pack;
import net.minecraft.server.packs.repository.PackSource;
import net.neoforged.fml.ModList;
import net.neoforged.neoforge.event.AddPackFindersEvent;

/**
 * 1.21.11 only, NeoForge (B1395b; B1417): the GameTest world flat in every dimension, as Fabric's seam of the same name.
 * 1.21.11's {@code GameTestServer.create} builds its world from {@code WorldPresets.FLAT}, whose Nether and End are the
 * noise ones, so the portal travel tests' flat ground was missing there. The GameTest mod's built-in pack
 * {@code resourcepacks/flat_everywhere/} gives {@code minecraft:flat} a flat Nether (basalt deltas) and End as 26.x's
 * preset does; NeoForge's {@code AddPackFindersEvent} offers it as a data pack that is not always on, which the GameTest
 * server enables (it turns on every available pack).
 */
final class FlatEverywherePack {
    private FlatEverywherePack() {}

    static void register() {
        ModList.get().getModContainerById(GameTestRegistrar.MOD_ID).orElseThrow().getEventBus().addListener(AddPackFindersEvent.class,
                event -> event.addPackFinders(Identifier.fromNamespaceAndPath(GameTestRegistrar.MOD_ID, "resourcepacks/flat_everywhere"),
                        PackType.SERVER_DATA, Component.literal("flat_everywhere"), PackSource.BUILT_IN, false, Pack.Position.TOP));
    }
}
