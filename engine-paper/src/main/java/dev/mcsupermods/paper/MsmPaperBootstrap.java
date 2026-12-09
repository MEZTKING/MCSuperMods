package dev.mcsupermods.paper;

import dev.mcsupermods.paper.bootstrap.LoadState;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.bootstrap.ServerCheck;
import dev.mcsupermods.paper.commands.CommandRegistrar;
import dev.mcsupermods.paper.commands.CommandRunner;
import dev.mcsupermods.paper.content.IndexReader;
import dev.mcsupermods.paper.content.PaperIndex;
import io.papermc.paper.ServerBuildInfo;
import io.papermc.paper.datapack.DiscoveredDatapack;
import io.papermc.paper.plugin.bootstrap.BootstrapContext;
import io.papermc.paper.plugin.bootstrap.PluginBootstrap;
import io.papermc.paper.plugin.configuration.PluginMeta;
import io.papermc.paper.plugin.lifecycle.event.LifecycleEventManager;
import io.papermc.paper.plugin.lifecycle.event.types.LifecycleEvents;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

/**
 * The Paper runtime's bootstrapper (ADR 0134 D5). Paper runs it before the server loads its data packs and parses their
 * functions, which is the only place a plugin can register a data pack from its own jar and the commands a function names
 * (B780 P5, P9). It reads the jar's {@code msm/paper/index.json}, checks the server (Paper, not Folia, at the index's
 * {@code minBuild} or newer), and then registers, in the lifecycle handlers that also run at every
 * {@code /minecraft:reload}:
 *
 * <ul>
 *   <li>{@code DATAPACK_DISCOVERY}: the index's pack folder, which becomes the pack {@code <plugin name>/<folder>};</li>
 *   <li>{@code COMMANDS}: each command of the index ({@link CommandRegistrar}), the signal command and the commands
 *       that run their own event among them.</li>
 * </ul>
 *
 * The commands run through one {@link CommandRunner}, which the plugin class hands the script host once it has started
 * it ({@link MsmPaperPlugin}): a command registered here can name the host only then.
 *
 * A jar without an index, an index that cannot be read, or a server that cannot run it gets one plain line and nothing is
 * registered.
 */
public final class MsmPaperBootstrap implements PluginBootstrap {
    /** One per plugin: each exported jar has its own class loader, so its own copy of this class (B780 P6). */
    private static volatile CommandRunner runner;

    @Override
    public void bootstrap(BootstrapContext context) {
        PluginMeta meta = context.getConfiguration();
        MsmLog log = new MsmLog(context.getLogger(), meta.getName());
        log.infoRaw(bootstrapLine(meta));
        Optional<PaperIndex> read = readIndex(log);
        if (read.isEmpty()) {
            return;
        }
        PaperIndex index = read.get();
        ServerBuildInfo build = ServerBuildInfo.buildInfo();
        Optional<String> refusal = ServerCheck.refusal(index.mod(), build.brandId().asString(), build.brandName(),
                build.isBrandCompatible(ServerBuildInfo.BRAND_PAPER_ID), build.buildNumber(), index.minBuild());
        if (refusal.isPresent()) {
            log.errorRaw(refusal.get());
            LoadState.refused(log, refusal.get());
            return;
        }
        if (!index.mod().equals(meta.getName())) {
            log.warn("the index names the mod " + index.mod() + ", but the plugin is called " + meta.getName()
                    + "; its pack and commands are registered under " + meta.getName());
        }
        for (String game : index.games()) {
            if (MsmPaperBootstrap.class.getResource("/" + game) == null) {
                log.warn("the index names " + game + ", which is not in this jar");
            }
        }
        LoadState state = LoadState.running(log, index);
        CommandRunner runner = new CommandRunner(log);
        MsmPaperBootstrap.runner = runner;
        LifecycleEventManager<BootstrapContext> manager = context.getLifecycleManager();
        manager.registerEventHandler(LifecycleEvents.DATAPACK_DISCOVERY, event -> {
            URL url = MsmPaperBootstrap.class.getResource("/" + index.pack() + "/pack.mcmeta");
            if (url == null) {
                log.error("this jar has no data pack folder " + index.pack() + "/ with a pack.mcmeta, so the mod's data pack is off");
                state.packOn(false);
                return;
            }
            try {
                // From pack.mcmeta's address: an exported jar has no directory entries (B786), so the folder itself is
                // not a resource the class loader finds.
                String mcmeta = url.toURI().toString();
                URI folder = URI.create(mcmeta.substring(0, mcmeta.length() - "/pack.mcmeta".length()));
                DiscoveredDatapack pack = event.registrar().discoverPack(folder, index.pack());
                state.packOn(pack != null);
                if (pack == null) {
                    log.error("Paper did not take the data pack " + index.pack() + "/, so the mod's data pack is off");
                }
            } catch (IOException | java.net.URISyntaxException | RuntimeException e) {
                state.packOn(false);
                log.error("the data pack " + index.pack() + "/ could not be registered: " + MsmLog.words(e));
            }
        });
        manager.registerEventHandler(LifecycleEvents.COMMANDS, event -> {
            // Again at every /minecraft:reload (B1096 PR13): the commands are registered afresh; the plugin class writes
            // the load report once the reload is over (MsmPaperPlugin.Reloads).
            CommandRegistrar.Counts counts = CommandRegistrar.register(event.registrar(), index, runner, log);
            state.registered(counts.commands(), counts.signals());
        });
    }

    /**
     * The command runner this plugin's bootstrapper made, for the plugin class to hand its script host to; empty when
     * the bootstrapper did not run or registered nothing.
     */
    static Optional<CommandRunner> runner() {
        return Optional.ofNullable(runner);
    }

    /** Sets or forgets the runner (tests; a server only sets it in {@link #bootstrap}). */
    static void runner(CommandRunner runner) {
        MsmPaperBootstrap.runner = runner;
    }

    /** The index, or empty with the reason logged. */
    private static Optional<PaperIndex> readIndex(MsmLog log) {
        String text;
        try (InputStream in = MsmPaperBootstrap.class.getResourceAsStream("/" + PaperIndex.PATH)) {
            if (in == null) {
                String line = log.line("this jar has no " + PaperIndex.PATH + ", so nothing is registered. Export the plugin again "
                        + "from MCSuperMods.");
                log.errorRaw(line);
                LoadState.refused(log, line);
                return Optional.empty();
            }
            text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            String line = log.line(PaperIndex.PATH + " could not be read (" + MsmLog.words(e) + "), so nothing is registered.");
            log.errorRaw(line);
            LoadState.refused(log, line);
            return Optional.empty();
        }
        IndexReader.Result result = IndexReader.read(text);
        result.warnings().forEach(w -> log.warn(PaperIndex.PATH + ": " + w));
        result.errors().forEach(e -> log.error(PaperIndex.PATH + ": " + e));
        if (result.index().isEmpty()) {
            String line = log.line(PaperIndex.PATH + " cannot be used, so nothing is registered. Export the plugin again from "
                    + "MCSuperMods.");
            log.errorRaw(line);
            LoadState.refused(log, line);
        }
        return result.index();
    }

    /** The bootstrap log line: {@code [msm_paper] <plugin name> <version>: bootstrap}. */
    static String bootstrapLine(PluginMeta meta) {
        return MsmLog.PREFIX + " " + meta.getName() + " " + meta.getVersion() + ": bootstrap";
    }
}
