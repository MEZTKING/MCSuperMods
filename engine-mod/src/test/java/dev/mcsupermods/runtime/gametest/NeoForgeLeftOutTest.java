package dev.mcsupermods.runtime.gametest;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * The GameTests left out on NeoForge (ADR 0159 D4; B1410: {@code src/loader/neoforge/gametest-left-out.properties} on every
 * version and {@code src/loader/neoforge/mc/<mc>/gametest-left-out.properties} on one) may only shrink: their number,
 * every list's entries together, is pinned here at its most, and every key a test is left out with has its reason in its
 * list. Bringing a test back lowers {@link #MOST}; leaving one more out fails this test until a plan says why.
 */
class NeoForgeLeftOutTest {
    private static final Path LIST = Path.of("src/loader/neoforge/gametest-left-out.properties");
    private static final Path VERSIONS = Path.of("src/loader/neoforge/mc");

    /**
     * The most entries the lists may hold: none (10 at B1410: the 6 screen tests and 26.3's 2 GeckoLib mob tests came back
     * on 2026-12-16, when the GameTest mod gave its mock players a NeoForge network; the 2 villager type tests on
     * 2026-12-17, FX13, once B1493 wrote NeoForge's villager types data map with the project's types).
     */
    private static final int MOST = 0;

    @Test
    void theListOnlyShrinksAndEveryKeyHasItsReason() throws IOException {
        List<Path> lists = new ArrayList<>(List.of(LIST));
        try (Stream<Path> versions = Files.list(VERSIONS)) {
            versions.map(dir -> dir.resolve("gametest-left-out.properties")).filter(Files::isRegularFile).sorted().forEach(lists::add);
        }
        int tests = 0;
        for (Path path : lists) {
            Properties list = new Properties();
            list.load(new StringReader(Files.readString(path, StandardCharsets.UTF_8)));
            for (String name : list.stringPropertyNames()) {
                if (name.startsWith("reason.")) {
                    continue;
                }
                assertTrue(!name.startsWith("class."), path + ": " + name + ": a whole class left out on NeoForge needs a plan's decision");
                tests++;
                String key = list.getProperty(name);
                assertTrue(!list.getProperty("reason." + key, "").isBlank(), path + ": " + name + " is left out with " + key
                        + ", which has no reason there");
            }
        }
        assertTrue(tests <= MOST, "the NeoForge left-out list grew to " + tests + " tests (at most " + MOST + ")");
    }
}
