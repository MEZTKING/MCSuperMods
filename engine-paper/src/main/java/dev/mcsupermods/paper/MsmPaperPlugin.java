package dev.mcsupermods.paper;

import dev.mcsupermods.paper.bootstrap.LoadState;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.commands.Permissions;
import dev.mcsupermods.paper.content.PaperIndex;
import dev.mcsupermods.paper.games.Games;
import dev.mcsupermods.paper.scripts.ScriptHost;
import io.papermc.paper.event.server.ServerResourcesReloadedEvent;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.permissions.Permission;
import org.bukkit.permissions.PermissionDefault;
import org.bukkit.plugin.PluginManager;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * The Paper runtime's plugin class (ADR 0134, ADR 0144). Every exported plugin jar names it as {@code main}. The pack
 * and the commands are registered by {@link MsmPaperBootstrap}, never here (B780 P9); when Paper enables the plugin, the
 * pack already on, it declares the commands' permission nodes (operators have them), starts the script host over
 * the rule scripts the index names and hands it to the commands, writes the load report and starts the games extras
 * ({@link Games}).
 *
 * <p>After every {@code /minecraft:reload} the script host is started afresh, as the Fabric runtime's is at a data pack
 * reload: the old host's listeners are taken off before the new one's are put on, so none is doubled (B1096 PR13), a
 * rule that was waiting is dropped, and the load report is written again. Paper refuses to reload a plugin, so there
 * is nothing to do for that.
 *
 * <p>Not {@code final}: MockBukkit subclasses plugin classes in the unit tests (B780 P7).
 */
public class MsmPaperPlugin extends JavaPlugin {
    /** The prefix of every log line the runtime writes (ADR 0134's rules). */
    public static final String PREFIX = MsmLog.PREFIX;

    private Games games;
    private ScriptHost scripts;
    private LoadState state;

    @Override
    public void onEnable() {
        LoadState found = LoadState.current().orElse(null);
        if (found == null) {
            // Under MockBukkit, or a server that skipped the bootstrapper: nothing was registered.
            getComponentLogger().info(enabledLine(getPluginMeta().getName(), "enabled without its bootstrapper; nothing is registered"));
            return;
        }
        if (found.refusal().isPresent() || found.index().isEmpty()) {
            return;
        }
        state = found;
        PaperIndex index = state.index().get();
        declarePermissions(getServer().getPluginManager(), index);
        startScripts();
        state.log().infoRaw(state.report());
        getServer().getPluginManager().registerEvents(new Reloads(), this);
        // The games extras (B784): each game file the index names, acted on through the API.
        games = Games.start(this, getFile(), index, state.log());
    }

    @Override
    public void onDisable() {
        if (games != null) {
            games.stop();
            games = null;
        }
        stopScripts();
        state = null;
    }

    /** The script host that runs now, or null: the index names no rule script, or the plugin is off. */
    ScriptHost scripts() {
        return scripts;
    }

    /** Starts a script host over the index's rule scripts, if it names any, and hands it to the commands. */
    private void startScripts() {
        PaperIndex index = state.index().orElseThrow();
        if (index.scripts().isEmpty()) {
            return;
        }
        scripts = ScriptHost.start(this, index, state.log());
        state.ruleScripts(scripts.loadedCount());
        MsmPaperBootstrap.runner().ifPresent(runner -> runner.scripts(scripts));
    }

    private void stopScripts() {
        if (scripts != null) {
            MsmPaperBootstrap.runner().ifPresent(runner -> runner.scripts(null));
            scripts.stop();
            scripts = null;
        }
    }

    /**
     * The data packs were loaded again ({@code /minecraft:reload}): a fresh script host and the load report, on the next
     * tick, so never from inside a rule that asked for the reload.
     */
    private final class Reloads implements Listener {
        @EventHandler
        public void onReloaded(ServerResourcesReloadedEvent event) {
            getServer().getScheduler().runTask(MsmPaperPlugin.this, () -> {
                if (state == null) {
                    return;
                }
                stopScripts();
                startScripts();
                state.log().infoRaw(state.report() + " (after a reload)");
            });
        }
    }

    /** Declares {@code <mod id>.command.<label>} for each command above level 0, operators' by default. */
    static void declarePermissions(PluginManager manager, PaperIndex index) {
        for (PaperIndex.Entry command : index.entries()) {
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
