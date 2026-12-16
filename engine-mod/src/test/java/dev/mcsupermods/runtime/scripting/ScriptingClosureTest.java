package dev.mcsupermods.runtime.scripting;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * The closure of {@code scripting/} (ADR 0142 D10 as amended, B1013): its sources name no class of the runtime outside
 * {@code scripting/} (they reach the runtime only through {@link ScriptServices}), and the seven Mixins that feed script
 * events name nothing of the runtime but {@code scripting/}. So both copy into an ejected Java project with only their
 * package lines rewritten (the app's {@code runtime-sources.generated.ts}, made by {@code tools/sync-runtime-sources}),
 * and the copy compiles against Minecraft, Fabric API and Rhino alone. The package's Fabric seams in
 * {@code src/loader/fabric/java} (ADR 0159 D2) are copied with it and held to the same rule.
 */
class ScriptingClosureTest {
    private static final Path SCRIPTING = Path.of("src/main/java/dev/mcsupermods/runtime/scripting");
    /** The same package's Fabric seams (ADR 0159 D2, B1404), copied into the eject with it. */
    private static final Path FABRIC_SCRIPTING = Path.of("src/loader/fabric/java/dev/mcsupermods/runtime/scripting");
    private static final Path MIXIN = Path.of("src/main/java/dev/mcsupermods/runtime/mixin");
    /** The Mixins that call into {@code scripting/}, copied into the eject with it. */
    static final List<String> SCRIPT_MIXINS = List.of("AdvancementMixin", "AdvancementRewardsMixin", "BlockItemPlaceMixin",
            "ConsumeMixin", "CraftedMixin", "ItemPickupMixin", "ServerExplosionMixin");
    /** Any name in the runtime's packages, in code or comments. */
    private static final Pattern RUNTIME_NAME = Pattern.compile("dev\\.mcsupermods\\.runtime(\\.[A-Za-z_][A-Za-z0-9_]*)*");

    private static List<Path> scriptingSources() throws IOException {
        List<Path> sources = new ArrayList<>();
        for (Path dir : List.of(SCRIPTING, FABRIC_SCRIPTING)) {
            try (Stream<Path> files = Files.list(dir)) {
                files.filter(p -> p.getFileName().toString().endsWith(".java")).sorted().forEach(sources::add);
            }
        }
        return sources;
    }

    /** Every runtime name in {@code text} that does not start with one of {@code allowed}. */
    private static List<String> outside(String text, List<String> allowed) {
        List<String> out = new ArrayList<>();
        Matcher m = RUNTIME_NAME.matcher(text);
        while (m.find()) {
            String name = m.group();
            if (allowed.stream().noneMatch(a -> name.equals(a) || name.startsWith(a + "."))) {
                out.add(name);
            }
        }
        return out;
    }

    @Test
    void scriptingNamesNothingOfTheRuntimeOutsideItself() throws IOException {
        List<Path> sources = scriptingSources();
        assertTrue(sources.size() > 30, "the scripting sources are found: " + sources.size());
        List<String> found = new ArrayList<>();
        for (Path source : sources) {
            String text = Files.readString(source, StandardCharsets.UTF_8).replace("\r\n", "\n"); // a Windows checkout has CRLF
            assertTrue(text.startsWith("package dev.mcsupermods.runtime.scripting;\n"), source + " starts with its package line");
            for (String name : outside(text, List.of("dev.mcsupermods.runtime.scripting"))) {
                found.add(source.getFileName() + ": " + name);
            }
        }
        assertEquals(List.of(), found, "names outside scripting/ (reach them through ScriptServices)");
    }

    @Test
    void theScriptMixinsNameOnlyScripting() throws IOException {
        List<String> found = new ArrayList<>();
        for (String mixin : SCRIPT_MIXINS) {
            Path source = MIXIN.resolve(mixin + ".java");
            String text = Files.readString(source, StandardCharsets.UTF_8).replace("\r\n", "\n"); // a Windows checkout has CRLF
            assertTrue(text.startsWith("package dev.mcsupermods.runtime.mixin;\n"), source + " starts with its package line");
            for (String name : outside(text, List.of("dev.mcsupermods.runtime.scripting", "dev.mcsupermods.runtime.mixin"))) {
                found.add(mixin + ": " + name);
            }
        }
        assertEquals(List.of(), found, "names outside scripting/ in the script Mixins");
    }

    @Test
    void theScriptMixinsAreTheRuntimeConfigsLeadingMixins() throws IOException {
        String config = Files.readString(Path.of("src/main/resources/msm_runtime.mixins.json"), StandardCharsets.UTF_8)
                .replace("\r\n", "\n");
        for (String mixin : SCRIPT_MIXINS) {
            assertTrue(config.contains("\"" + mixin + "\""), mixin + " is in msm_runtime.mixins.json");
        }
    }
}
