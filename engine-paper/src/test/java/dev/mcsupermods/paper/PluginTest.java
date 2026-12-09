package dev.mcsupermods.paper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import dev.mcsupermods.paper.bootstrap.LoadState;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.commands.CommandRunner;
import dev.mcsupermods.paper.commands.Permissions;
import dev.mcsupermods.paper.content.IndexReader;
import dev.mcsupermods.paper.content.IndexReaderTest;
import dev.mcsupermods.paper.content.PaperIndex;
import dev.mcsupermods.paper.scripts.ScriptHost;
import io.papermc.paper.event.server.ServerResourcesReloadedEvent;
import java.io.IOException;
import java.util.List;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;
import org.bukkit.event.HandlerList;
import org.bukkit.permissions.PermissionDefault;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.MockBukkit;
import org.mockbukkit.mockbukkit.ServerMock;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/**
 * The plugin class under MockBukkit (event logic only, B780 P7): the permission check, the script host it starts and
 * hands to the commands, the load report and a reload (B1096 PR13).
 */
class PluginTest {
    private ServerMock server;

    @BeforeEach
    void setUp() {
        server = MockBukkit.mock();
        LoadState.clear();
    }

    @AfterEach
    void tearDown() {
        MockBukkit.unmock();
        LoadState.clear();
        MsmPaperBootstrap.runner(null);
    }

    @Test
    void enablesWithoutItsBootstrapperAndRegistersNothing() {
        MsmPaperPlugin plugin = MockBukkit.load(MsmPaperPlugin.class);
        assertTrue(plugin.isEnabled());
        assertEquals("msm_paper_test", plugin.getPluginMeta().getName());
        assertEquals("[msm_paper] msm_paper_test: enabled without its bootstrapper; nothing is registered",
                MsmPaperPlugin.enabledLine("msm_paper_test", "enabled without its bootstrapper; nothing is registered"));
        assertTrue(MsmPaperBootstrap.bootstrapLine(plugin.getPluginMeta()).equals("[msm_paper] msm_paper_test 0.0.0-test: bootstrap"));
    }

    @Test
    void declaresAPermissionNodeForEachCommandAboveLevelZero() throws IOException {
        PaperIndex index = IndexReader.read(IndexReaderTest.fixture()).index().orElseThrow();
        MsmPaperPlugin.declarePermissions(server.getPluginManager(), index);
        assertNull(server.getPluginManager().getPermission("msm_sample_paper.command.greet"), "level 0 has no node");
        assertEquals(PermissionDefault.OP, server.getPluginManager().getPermission("msm_sample_paper.command.arena_reset").getDefault());
        assertNotNull(server.getPluginManager().getPermission("msm_sample_paper.command.msm_signal_msm_sample_paper"));
        MsmPaperPlugin.declarePermissions(server.getPluginManager(), index);
    }

    /** The plugin as a server enables it: the bootstrapper's state and command runner in place, over the shared index sample. */
    private MsmPaperPlugin enable() throws IOException {
        PaperIndex index = IndexReader.read(IndexReaderTest.fixture()).index().orElseThrow();
        MsmLog log = new MsmLog(ComponentLogger.logger("msm_paper_test"), index.mod());
        LoadState state = LoadState.running(log, index);
        state.packOn(true);
        state.registered(3, 1);
        MsmPaperBootstrap.runner(new CommandRunner(log));
        server.addSimpleWorld("world");
        return MockBukkit.load(MsmPaperPlugin.class);
    }

    private static JsonObject signal(String word) {
        JsonObject args = new JsonObject();
        args.addProperty("signal", word);
        return args;
    }

    @Test
    void startsTheScriptHostHandsItToTheCommandsAndReportsItsScripts() throws IOException {
        MsmPaperPlugin plugin = enable();
        ScriptHost host = plugin.scripts();
        assertNotNull(host, "the index names a rule script, which is on the test classpath as it is in an exported jar");
        assertEquals(List.of(), host.loadErrors());
        assertEquals(List.of("msm_sample_paper:rules/hello"), host.loaded());
        assertSame(host, MsmPaperBootstrap.runner().orElseThrow().scripts());
        LoadState state = LoadState.current().orElseThrow();
        assertEquals("[msm_paper] msm_sample_paper: pack on, 3 commands, 1 signal, 1 rule script", state.report());
        assertNotNull(server.getPluginManager().getPermission("msm_sample_paper.command.arena_reset"));
        // The event command of the index has no level, so no node; one above level 0 would have one, as the others.
        assertNull(server.getPluginManager().getPermission("msm_sample_paper.command.hello"));
        assertTrue(host.fireCommand("msm_sample_paper:msm_signal", null, null, signal("arena_start")));
        assertEquals(List.of("msm_sample_paper:rules/hello: signal arena_start"), host.scriptLogs());
    }

    @Test
    void aReloadStartsAFreshHostAndNoListenerIsDoubled() throws IOException {
        MsmPaperPlugin plugin = enable();
        ScriptHost first = plugin.scripts();
        int listeners = HandlerList.getRegisteredListeners(plugin).size();
        assertTrue(listeners > 1, "the host's listeners and the plugin's own");
        first.fireCommand("msm_sample_paper:msm_signal", null, null, signal("wait"));
        assertEquals(1, first.pendingSchedules());

        // /minecraft:reload (B1096 PR13): the fresh host comes on the next tick, outside any rule that asked for the reload.
        server.getPluginManager().callEvent(new ServerResourcesReloadedEvent(ServerResourcesReloadedEvent.Cause.COMMAND));
        assertSame(first, plugin.scripts());
        server.getScheduler().performOneTick();
        ScriptHost second = plugin.scripts();
        assertNotSame(first, second);
        assertTrue(first.stopping());
        assertEquals(0, first.pendingSchedules(), "a rule that was waiting is dropped, as on Fabric at a data pack reload");
        assertEquals(List.of("msm_sample_paper:rules/hello"), second.loaded());
        assertSame(second, MsmPaperBootstrap.runner().orElseThrow().scripts());
        assertEquals(listeners, HandlerList.getRegisteredListeners(plugin).size(), "the old host's listeners are off before the new one's are on");
        assertEquals("[msm_paper] msm_sample_paper: pack on, 3 commands, 1 signal, 1 rule script", LoadState.current().orElseThrow().report());

        // One signal is one rule run, by the new host.
        second.fireCommand("msm_sample_paper:msm_signal", null, null, signal("arena_start"));
        assertEquals(List.of("msm_sample_paper:rules/hello: signal arena_start"), second.scriptLogs());
        assertEquals(List.of("msm_sample_paper:rules/hello: signal wait"), first.scriptLogs());

        // And again: still one set.
        server.getPluginManager().callEvent(new ServerResourcesReloadedEvent(ServerResourcesReloadedEvent.Cause.COMMAND));
        server.getScheduler().performOneTick();
        assertNotSame(second, plugin.scripts());
        assertEquals(listeners, HandlerList.getRegisteredListeners(plugin).size());
    }

    @Test
    void disablingStopsTheHostAndTakesItFromTheCommands() throws IOException {
        MsmPaperPlugin plugin = enable();
        ScriptHost host = plugin.scripts();
        server.getPluginManager().disablePlugin(plugin);
        assertTrue(host.stopping());
        assertNull(plugin.scripts());
        assertNull(MsmPaperBootstrap.runner().orElseThrow().scripts());
        // A reload that was on its way when the plugin went off starts nothing.
        server.getScheduler().performOneTick();
        assertNull(plugin.scripts());
    }

    @Test
    void aPluginWithoutRuleScriptsStartsNoHost() {
        PaperIndex index = new PaperIndex(1, "msm_arena", "msm_pack", 273, List.of("msm_arena"), List.of(), List.of());
        MsmLog log = new MsmLog(ComponentLogger.logger("msm_paper_test"), index.mod());
        LoadState state = LoadState.running(log, index);
        MsmPaperBootstrap.runner(new CommandRunner(log));
        MsmPaperPlugin plugin = MockBukkit.load(MsmPaperPlugin.class);
        assertNull(plugin.scripts());
        assertNull(MsmPaperBootstrap.runner().orElseThrow().scripts());
        assertEquals("[msm_paper] msm_arena: pack off, 0 commands, 0 signals", state.report());
        server.getPluginManager().callEvent(new ServerResourcesReloadedEvent(ServerResourcesReloadedEvent.Cause.COMMAND));
        server.getScheduler().performOneTick();
        assertNull(plugin.scripts());
    }

    @Test
    void thePermissionCheckStandsInForTheLevel() throws IOException {
        MsmPaperPlugin.declarePermissions(server.getPluginManager(), IndexReader.read(IndexReaderTest.fixture()).index().orElseThrow());
        String node = Permissions.node("msm_sample_paper", "arena_reset");
        assertEquals("msm_sample_paper.command.arena_reset", node);
        PlayerMock ann = server.addPlayer("Ann");
        PlayerMock op = server.addPlayer("Op");
        op.setOp(true);
        assertTrue(Permissions.allows(ann, 0, node), "level 0: anyone");
        assertNull(Permissions.requirement(0, node), "level 0: no requires");
        assertFalse(Permissions.allows(ann, 2, node), "a player without the node");
        assertTrue(Permissions.allows(op, 2, node), "an operator");
        ann.addAttachment(MockBukkit.createMockPlugin(), node, true);
        assertTrue(Permissions.allows(ann, 2, node), "a player given the node");
        assertTrue(Permissions.allows(server.getConsoleSender(), 2, node), "the console");
        assertTrue(Permissions.allows(server.getConsoleSender(), 4, node), "the console at level 4");
    }
}
