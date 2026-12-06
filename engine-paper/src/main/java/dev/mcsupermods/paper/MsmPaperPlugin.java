package dev.mcsupermods.paper;

import dev.mcsupermods.paper.bootstrap.LoadState;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.commands.Permissions;
import dev.mcsupermods.paper.content.PaperIndex;
import dev.mcsupermods.paper.games.Games;
import org.bukkit.permissions.Permission;
import org.bukkit.permissions.PermissionDefault;
import org.bukkit.plugin.PluginManager;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * The Paper runtime's plugin class (ADR 0134). Every exported plugin jar names it as {@code main}. The pack and the
 * commands are registered by {@link MsmPaperBootstrap}, never here (B780 P9); when Paper enables the plugin it declares
 * the commands' permission nodes (operators have them), writes the load report and starts the games extras
 * ({@link Games}). Not {@code final}: MockBukkit
 * subclasses plugin classes in the unit tests (B780 P7).
 */
public class MsmPaperPlugin extends JavaPlugin {
    /** The prefix of every log line the runtime writes (docs/PLAN-paper.md section 3). */
    public static final String PREFIX = MsmLog.PREFIX;

    private Games games;

    @Override
    public void onEnable() {
        LoadState state = LoadState.current().orElse(null);
        if (state == null) {
            // Under MockBukkit, or a server that skipped the bootstrapper: nothing was registered.
            getComponentLogger().info(enabledLine(getPluginMeta().getName(), "enabled without its bootstrapper; nothing is registered"));
            return;
        }
        if (state.refusal().isPresent() || state.index().isEmpty()) {
            return;
        }
        PaperIndex index = state.index().get();
        declarePermissions(getServer().getPluginManager(), index);
        state.log().infoRaw(state.report());
        // The games extras (B784): each game file the index names, acted on through the API.
        games = Games.start(this, getFile(), index, state.log());
    }

    @Override
    public void onDisable() {
        if (games != null) {
            games.stop();
            games = null;
        }
    }

    /** Declares {@code <mod id>.command.<label>} for each command above level 0, operators' by default. */
    static void declarePermissions(PluginManager manager, PaperIndex index) {
        for (PaperIndex.Command command : index.commands()) {
            if (command.permission() <= 0) {
                continue;
            }
            String node = Permissions.node(index.mod(), command.label());
            if (manager.getPermission(node) == null) {
                manager.addPermission(new Permission(node, "Run /" + command.label() + " of " + index.mod(), PermissionDefault.OP));
            }
        }
    }

    /** {@code [msm_paper] <plugin name>: <words>}. */
    static String enabledLine(String plugin, String words) {
        return PREFIX + " " + plugin + ": " + words;
    }
}
