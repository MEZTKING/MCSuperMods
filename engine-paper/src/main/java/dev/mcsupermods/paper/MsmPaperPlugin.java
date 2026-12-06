package dev.mcsupermods.paper;

import io.papermc.paper.plugin.configuration.PluginMeta;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * The Paper runtime's plugin class (ADR 0134). Every exported plugin jar names it as {@code main}; the
 * scaffold (B781) only logs one line when Paper enables it. Not {@code final}: MockBukkit subclasses
 * plugin classes in the unit tests (B780 P7).
 */
public class MsmPaperPlugin extends JavaPlugin {
    /** The prefix of every log line the runtime writes (docs/PLAN-paper.md section 3). */
    public static final String PREFIX = "[msm_paper]";

    @Override
    public void onEnable() {
        getComponentLogger().info(enabledLine(getPluginMeta()));
    }

    /** The enable log line: {@code [msm_paper] <plugin name> <version>: enabled}. */
    static String enabledLine(PluginMeta meta) {
        return PREFIX + " " + meta.getName() + " " + meta.getVersion() + ": enabled";
    }
}
