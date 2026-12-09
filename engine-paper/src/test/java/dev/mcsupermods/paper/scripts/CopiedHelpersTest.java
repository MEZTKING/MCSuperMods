package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * The four helpers copied from the Fabric runtime's script host stay its copies: each has a first line naming its
 * source, and after that line the two files differ in the package line only. The helpers name no Minecraft, Fabric or
 * Paper class, so one text serves both runtimes; a change is made in {@code engine-mod} and copied here.
 */
class CopiedHelpersTest {
    private static final Path PAPER = Path.of("src/main/java/dev/mcsupermods/paper/scripts");
    private static final String FABRIC = "engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/";

    private static List<String> lines(Path file) throws IOException {
        return new ArrayList<>(Files.readString(file, StandardCharsets.UTF_8).lines().toList());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ScriptType", "ScriptJson", "ScriptTimeout", "LiveTarget"})
    void differsFromItsSourceInThePackageOnly(String name) throws IOException {
        List<String> copy = lines(PAPER.resolve(name + ".java"));
        List<String> source = lines(Path.of("..", FABRIC + name + ".java"));
        String header = copy.removeFirst();
        assertTrue(header.startsWith("// Copied from " + FABRIC + name + ".java;"), "the first line names the source: " + header);
        assertEquals("package dev.mcsupermods.paper.scripts;", copy.getFirst());
        assertEquals("package dev.mcsupermods.runtime.scripting;", source.getFirst());
        assertEquals(source.subList(1, source.size()), copy.subList(1, copy.size()), name + ".java drifted from engine-mod's");
        for (String line : copy) {
            assertFalse(line.contains("net.minecraft") || line.contains("net.fabricmc") || line.contains("org.bukkit")
                    || line.contains("io.papermc"), name + ".java names a game class: " + line);
        }
    }
}
