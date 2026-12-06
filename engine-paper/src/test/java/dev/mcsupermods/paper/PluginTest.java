package dev.mcsupermods.paper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.mcsupermods.paper.bootstrap.LoadState;
import dev.mcsupermods.paper.commands.Permissions;
import dev.mcsupermods.paper.content.IndexReader;
import dev.mcsupermods.paper.content.IndexReaderTest;
import dev.mcsupermods.paper.content.PaperIndex;
import java.io.IOException;
import org.bukkit.permissions.PermissionDefault;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.MockBukkit;
import org.mockbukkit.mockbukkit.ServerMock;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/** The plugin class and the permission check under MockBukkit (event logic only, B780 P7). */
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
