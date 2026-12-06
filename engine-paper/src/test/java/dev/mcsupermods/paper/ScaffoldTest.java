package dev.mcsupermods.paper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.MockBukkit;
import org.mockbukkit.mockbukkit.ServerMock;

/** B781: the scaffold loads, enables and names itself as the plan says (docs/PLAN-paper.md section 3). */
class ScaffoldTest {
    private ServerMock server;

    @BeforeEach
    void setUp() {
        server = MockBukkit.mock();
    }

    @AfterEach
    void tearDown() {
        MockBukkit.unmock();
    }

    @Test
    void enablesUnderMockBukkitAndLogsOneLine() {
        MsmPaperPlugin plugin = MockBukkit.load(MsmPaperPlugin.class);
        assertTrue(plugin.isEnabled());
        assertEquals("msm_paper_scaffold", plugin.getPluginMeta().getName());
        String line = MsmPaperPlugin.enabledLine(plugin.getPluginMeta());
        assertTrue(line.startsWith("[msm_paper] msm_paper_scaffold "), line);
        assertTrue(line.endsWith(": enabled"), line);
        assertTrue(MsmPaperBootstrap.bootstrapLine(plugin.getPluginMeta()).endsWith(": bootstrap"));
        assertNotNull(server.getPluginManager().getPlugin("msm_paper_scaffold"));
    }

    @Test
    void writesTheVersionAndApiVersionIntoItsOwnPluginFile() throws IOException {
        String yml;
        try (InputStream in = ScaffoldTest.class.getResourceAsStream("/paper-plugin.yml")) {
            assertNotNull(in, "paper-plugin.yml is on the classpath");
            yml = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        assertFalse(yml.contains("${"), "every placeholder is expanded: " + yml);
        assertTrue(yml.contains("main: dev.mcsupermods.paper.MsmPaperPlugin"), yml);
        assertTrue(yml.contains("bootstrapper: dev.mcsupermods.paper.MsmPaperBootstrap"), yml);
        assertTrue(yml.matches("(?s).*\nversion: \"[0-9][^\"]*\\+mc[0-9][^\"]*\".*"), yml);
        assertTrue(yml.matches("(?s).*\napi-version: \"[0-9][^\"]*\".*"), yml);
    }
}
