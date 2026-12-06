package dev.mcsupermods.paper;

import io.papermc.paper.plugin.bootstrap.BootstrapContext;
import io.papermc.paper.plugin.bootstrap.PluginBootstrap;
import io.papermc.paper.plugin.configuration.PluginMeta;

/**
 * The Paper runtime's bootstrapper (ADR 0134). Paper runs it before the server loads its data packs and
 * parses their functions, which is the only place a plugin can register a data pack from its own jar and
 * the commands a function names (B780 P5, P9). The scaffold (B781) only logs one line; the pack and the
 * commands come with B783.
 */
public final class MsmPaperBootstrap implements PluginBootstrap {
    @Override
    public void bootstrap(BootstrapContext context) {
        context.getLogger().info(bootstrapLine(context.getConfiguration()));
    }

    /** The bootstrap log line: {@code [msm_paper] <plugin name> <version>: bootstrap}. */
    static String bootstrapLine(PluginMeta meta) {
        return MsmPaperPlugin.PREFIX + " " + meta.getName() + " " + meta.getVersion() + ": bootstrap";
    }
}
