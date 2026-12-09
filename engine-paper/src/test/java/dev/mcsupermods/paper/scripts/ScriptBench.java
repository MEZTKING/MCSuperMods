package dev.mcsupermods.paper.scripts;

import dev.mcsupermods.paper.bootstrap.MsmLog;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;
import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.plugin.Plugin;
import org.mockbukkit.mockbukkit.MockBukkit;
import org.mockbukkit.mockbukkit.ServerMock;
import org.mockbukkit.mockbukkit.world.WorldMock;

/**
 * What the script host's tests share: a MockBukkit server with one world ({@code arena}, a flat world of grass at y 4),
 * a plugin, a log, and a stand-in for the game's {@code execute} command that keeps each line the host hands the server.
 * A test's script reports through {@code say(...)}, which is {@code msm.log.error}; {@link #said()} is what it said.
 */
final class ScriptBench {
    /** {@code say(a, b)} writes {@code a b} through {@code msm.log.error}; one line, so a script's own lines start at 2. */
    static final String PRELUDE = "var say = function () { msm.log.error(Array.prototype.slice.call(arguments).map(String).join(' ')); };\n";

    final ServerMock server;
    final WorldMock world;
    final Plugin plugin;
    final MsmLog log;
    /** Every {@code execute ...} line dispatched to the server, in order. */
    final List<String> dispatched = new ArrayList<>();
    /** What the stand-in stores for {@code execute ... store result score <holder> <objective> run ...}; null: nothing, as a failed command. */
    Integer storedResult;
    ScriptHost host;

    ScriptBench() {
        server = MockBukkit.mock();
        world = server.addSimpleWorld("arena");
        plugin = MockBukkit.createMockPlugin();
        log = new MsmLog(ComponentLogger.logger("msm_paper_test"), "msm_demo");
        server.getCommandMap().register("minecraft", new Command("execute") {
            @Override
            public boolean execute(CommandSender sender, String label, String[] args) {
                dispatched.add("execute " + String.join(" ", args));
                int store = List.of(args).indexOf("store");
                if (storedResult != null && store >= 0) {
                    Bukkit.getScoreboardManager().getMainScoreboard().getObjective(args[store + 4]).getScore(args[store + 3]).setScore(storedResult);
                }
                return true;
            }
        });
    }

    /** The rule book {@code demo:rules/<name>} with {@link #PRELUDE} before {@code body}. */
    static ScriptHost.Source book(String name, String body) {
        return new ScriptHost.Source("demo", "rules/" + name, "msm/demo/script/rules/" + name + ".js", PRELUDE + body);
    }

    /** A host over one book, {@code demo:rules/book}; no listeners registered. */
    ScriptHost load(String body) {
        return load(book("book", body));
    }

    ScriptHost load(ScriptHost.Source... books) {
        host = ScriptHost.load(plugin, "msm_demo", Arrays.asList(books), log);
        return host;
    }

    /** What the scripts said, without the book's id in front. */
    List<String> said() {
        return host.scriptLogs().stream().map(line -> line.substring(line.indexOf(": ") + 2)).toList();
    }

    /** Runs {@code ticks} tick ends, numbered from {@code first}. */
    void tick(int first, int ticks) {
        for (int i = 0; i < ticks; i++) {
            host.tick(first + i);
        }
    }

    void close() {
        MockBukkit.unmock();
    }
}
