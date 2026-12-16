package dev.mcsupermods.runtime;

import dev.mcsupermods.runtime.commands.MsmCommands;
import dev.mcsupermods.runtime.controls.KeyBinds;
import dev.mcsupermods.runtime.dev.DevMode;
import dev.mcsupermods.runtime.hud.HudServer;
import dev.mcsupermods.runtime.loader.DefinitionScanner;
import dev.mcsupermods.runtime.loader.LoadReport;
import dev.mcsupermods.runtime.net.MsmNetworking;
import dev.mcsupermods.runtime.platform.Lifecycle;
import dev.mcsupermods.runtime.platform.Registration;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import dev.mcsupermods.runtime.registry.BlockExtras;
import dev.mcsupermods.runtime.registry.MsmCreativeTabs;
import dev.mcsupermods.runtime.registry.MsmGameRules;
import dev.mcsupermods.runtime.registry.MsmRegistrar;
import dev.mcsupermods.runtime.registry.MsmStats;
import dev.mcsupermods.runtime.registry.VanillaPairs;
import dev.mcsupermods.runtime.registry.boat.MsmBoats;
import dev.mcsupermods.runtime.registry.fluid.FluidMixing;
import dev.mcsupermods.runtime.registry.fluid.MsmCauldrons;
import dev.mcsupermods.runtime.registry.mob.MobHabits;
import dev.mcsupermods.runtime.registry.mob.VillagerTypes;
import dev.mcsupermods.runtime.registry.portal.PortalIndexAttachment;
import dev.mcsupermods.runtime.registry.portal.PortalLighting;
import dev.mcsupermods.runtime.registry.screen.MsmScreens;
import dev.mcsupermods.runtime.registry.vehicle.MsmVehicles;
import dev.mcsupermods.runtime.registry.weathering.Lightning;
import dev.mcsupermods.runtime.scripting.MoreEvents;
import dev.mcsupermods.runtime.scripting.ScriptBridges;
import dev.mcsupermods.runtime.scripting.ScriptDataAttachment;
import dev.mcsupermods.runtime.scripting.ScriptServices;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * The runtime's start: scans {@code msm/} and the {@code sounds.json} files of every opted-in mod container and registers
 * what it finds (sound events first, ADR 0057 D1). The loader's entrypoint calls {@link #initialise} (the seam
 * {@code platform.Entrypoints}, ADR 0159 D2); every registry write runs in one pass when the loader's registries take
 * them (the seam {@code platform.Registration}: on Fabric at once), and the event subscriptions follow it.
 */
public final class MsmRuntime {
    public static final String MOD_ID = "msm_runtime";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    private static volatile LoadReport report = LoadReport.EMPTY;

    private MsmRuntime() {}

    /** The scan, the registration pass and the event subscriptions; called once by the loader's entrypoint. */
    public static void initialise() {
        // What scripts reach in the runtime (ADR 0142 D10, B1013): first, before any script class is used.
        ScriptServices.install(new RuntimeScriptServices());
        LoadReport scanned = DefinitionScanner.scanAllMods();
        Registration.pass(() -> registerAll(scanned));
        subscribe();
    }

    /**
     * Every registry write of the runtime in one pass (ADR 0159 D2 as found by B1400, S3), in the order they depend on
     * each other; the listeners a registration installs for its own content are installed with it.
     */
    private static void registerAll(LoadReport scanned) {
        // Project creative tabs first (ADR 0096 D2): block and item definitions name them in creative_tab.
        LoadReport tabbed = MsmCreativeTabs.register(scanned);
        report = MsmRegistrar.registerAll(tabbed);
        LOGGER.info("[{}] registered {} block(s) and {} item(s) from {} definition file(s); {} error(s), {} warning(s)",
                MOD_ID, report.blocks().size(), report.items().size(), report.filesRead(), report.errors().size(),
                report.warnings().size());
        LOGGER.info("[{}] registered {} entity type(s) and {} mob effect(s)", MOD_ID, report.entities().size(), report.effects().size());
        LOGGER.info("[{}] registered {} sound event(s)", MOD_ID, report.sounds().size());
        // The runtime's channel (ADR 0088 D1): payload types and receivers on both sides.
        MsmNetworking.init();
        // Vehicles (ADR 0090) before key binds and HUD elements, which may name a vehicle type.
        report = MsmVehicles.register(report);
        report = KeyBinds.init(report);
        report = HudServer.init(report);
        // Project commands (ADR 0096 D1) after the registry content they may name.
        report = MsmCommands.init(report);
        LOGGER.info("[{}] registered {} vehicle type(s)", MOD_ID, report.vehicles().size());
        LOGGER.info("[{}] registered {} key bind(s)", MOD_ID, report.keyBinds().size());
        LOGGER.info("[{}] registered {} HUD element(s)", MOD_ID, report.hudElements().size());
        LOGGER.info("[{}] registered {} command(s)", MOD_ID, report.commands().size());
        LOGGER.info("[{}] registered {} creative tab(s)", MOD_ID, report.creativeTabs().size());
        LOGGER.info("[{}] registered {} fluid(s)", MOD_ID, report.fluids().size());
        LOGGER.info("[{}] registered {} villager profession(s)", MOD_ID, report.professions().size());
        // Batch 2 of vanilla parity 3: villager types, cauldrons, boats, game rules and statistics (ADRs 0107-0111).
        report = VillagerTypes.register(report); // ADR 0107 D5
        report = MsmCauldrons.register(report); // ADR 0108 D2, D3
        report = MsmBoats.register(report); // ADR 0110 D1
        report = MsmGameRules.register(report); // ADR 0111 D5
        report = MsmStats.register(report); // ADR 0111 D6
        LOGGER.info("[{}] registered {} villager type(s)", MOD_ID, report.villagerTypes().size());
        LOGGER.info("[{}] registered {} boat type(s)", MOD_ID, report.boats().size());
        LOGGER.info("[{}] registered {} game rule(s)", MOD_ID, report.gameRules().size());
        LOGGER.info("[{}] registered {} statistic(s)", MOD_ID, report.stats().size());
        // Screens of a block's own (ADR 0142 D2, D3): the menu type msm_runtime:screen and the blocks' screen checks.
        report = MsmScreens.register(report);
        // Block displays (ADR 0142 D4): the payload msm_runtime:block_anim_v1 and the display checks.
        report = BlockDisplays.register(report);
        // Vanilla block pairs (ADR 0105 D4).
        report = VanillaPairs.register(report);
        // Saved script data (ADR 0062 D3): the persistent attachment msm_runtime:script_data.
        ScriptDataAttachment.register();
        // Portal links (ADR 0077 D5): the persistent level attachment msm_runtime:portals.
        PortalIndexAttachment.register();
    }

    /**
     * The runtime's own event subscriptions, after the pass. Each event calls its listeners in the order they were added,
     * which is the order of before the pass was a seam (ADR 0159 D2: nothing moves in time on Fabric).
     */
    private static void subscribe() {
        FluidMixing.init(); // ADR 0108 D1
        MobHabits.init(); // ADR 0109 D4
        MoreEvents.init(); // ADR 0111 D3
        // Creative tabs, items, block states, functions, biomes and entity types of other mods and data packs
        // exist only once the server runs.
        Lifecycle.serverStarted(server -> report = report.withWarnings(MsmRegistrar.checkAfterStart(server)));
        // msm:strippable (ADR 0067 D4): one block use listener for every strippable block.
        BlockExtras.register();
        // Lightning on weathering blocks (ADR 0104 D2).
        Lightning.init();
        // Dev mode (ADR 0084 D4): decided at SERVER_STARTING before the scripts load; never on a dedicated server.
        DevMode.register();
        // Scripts (ADR 0031): loaded per server on SERVER_STARTING, after the registries are frozen.
        ScriptBridges.register();
        // Portal lighting (ADR 0077 D3): one block use listener for every portal block's igniter.
        PortalLighting.register();
    }

    /** What the last scan registered, plus warnings from the start-up checks; used by GameTests and diagnostics. */
    public static LoadReport report() {
        return report;
    }
}
