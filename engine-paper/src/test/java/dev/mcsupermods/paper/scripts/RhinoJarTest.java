package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Properties;
import java.util.jar.JarFile;
import java.util.zip.ZipEntry;
import org.junit.jupiter.api.Test;

/**
 * Rhino for the Paper runtime (ADR 0144 D7 and A7): the same version as the Fabric runtime's, never inside the runtime
 * jar, and staged beside it as {@code build/libs/rhino-<version>.jar}: Rhino's own entries without its manifest and
 * module descriptor, plus the licence text Rhino's jar lacks. Gradle hands the two jars over as system properties.
 */
class RhinoJarTest {
    /** The SHA-256 of the MPL-2.0 text as Mozilla publishes it (16,726 bytes, LF line ends), read 2026-12-09. */
    private static final String MPL_2_0_SHA256 = "3f3d9e0024b1921b067d6f7f88deb4a60cbe7a78e76c64e3f1d7fc3b779b9d04";
    private static final String LICENCE_ENTRY = "META-INF/licenses/rhino-LICENSE.txt";

    private static Properties properties(Path file) throws IOException {
        Properties p = new Properties();
        p.load(new StringReader(Files.readString(file, StandardCharsets.UTF_8)));
        return p;
    }

    private static String sha256(byte[] bytes) throws NoSuchAlgorithmException {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    private static Path jar(String property) {
        String path = System.getProperty(property);
        assertNotNull(path, "Gradle sets " + property + " for the tests");
        assertTrue(Files.isRegularFile(Path.of(path)), path + " is built before the tests run");
        return Path.of(path);
    }

    @Test
    void theVersionIsTheFabricRuntimes() throws IOException {
        String ours = properties(Path.of("gradle.properties")).getProperty("rhino_version");
        String theirs = properties(Path.of("..", "engine-mod", "gradle.properties")).getProperty("rhino_version");
        assertNotNull(ours, "engine-paper/gradle.properties has rhino_version");
        assertEquals(theirs, ours, "engine-paper's rhino_version equals engine-mod's");
        assertEquals(ours, System.getProperty("msm.rhino.version"), "the build uses gradle.properties' rhino_version");
        assertEquals("rhino-" + ours + ".jar", jar("msm.rhino.jar").getFileName().toString());
    }

    @Test
    void theVendoredLicenceIsTheTextMozillaPublishes() throws IOException, NoSuchAlgorithmException {
        byte[] vendored = Files.readAllBytes(Path.of("licenses", "rhino-LICENSE.txt"));
        // Line endings as published (LF), whatever the checkout's are.
        byte[] published = new String(vendored, StandardCharsets.UTF_8).replace("\r\n", "\n").getBytes(StandardCharsets.UTF_8);
        assertEquals(MPL_2_0_SHA256, sha256(published), "engine-paper/licenses/rhino-LICENSE.txt is the MPL-2.0 text, unchanged");
        assertTrue(new String(published, StandardCharsets.UTF_8).startsWith("Mozilla Public License Version 2.0"));
    }

    @Test
    void theStagedJarIsRhinoWithoutItsManifestAndModuleDescriptorPlusTheLicence() throws IOException, NoSuchAlgorithmException {
        try (JarFile jar = new JarFile(jar("msm.rhino.jar").toFile(), false)) {
            assertNull(jar.getEntry("META-INF/MANIFEST.MF"), "no manifest: the exported plugin jar has its own");
            assertNull(jar.getEntry("module-info.class"), "no module descriptor: a plugin jar is no module");
            assertNotNull(jar.getEntry("org/mozilla/javascript/Context.class"), "Rhino's classes");
            assertNotNull(jar.getEntry("org/mozilla/javascript/regexp/RegExpImpl.class"), "the regular expression engine");
            ZipEntry licence = jar.getEntry(LICENCE_ENTRY);
            assertNotNull(licence, LICENCE_ENTRY);
            try (InputStream in = jar.getInputStream(licence)) {
                byte[] text = new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n").getBytes(StandardCharsets.UTF_8);
                assertEquals(MPL_2_0_SHA256, sha256(text), "the licence in the staged jar");
            }
            List<String> outside = jar.stream().map(ZipEntry::getName).filter(n -> !n.endsWith("/"))
                    .filter(n -> !n.startsWith("org/mozilla/") && !n.startsWith("META-INF/")).toList();
            assertEquals(List.of(), outside, "only Rhino's packages and META-INF");
            assertFalse(jar.stream().anyMatch(e -> e.getName().startsWith("dev/mcsupermods/")), "none of the runtime's classes");
        }
    }

    @Test
    void theRuntimeJarHoldsNoRhino() throws IOException {
        try (JarFile jar = new JarFile(jar("msm.runtime.jar").toFile(), false)) {
            assertNotNull(jar.getEntry("dev/mcsupermods/paper/scripts/ScriptHost.class"), "the script host is in the runtime jar");
            List<String> rhino = jar.stream().map(ZipEntry::getName)
                    .filter(n -> n.startsWith("org/mozilla/") || n.equals(LICENCE_ENTRY)).toList();
            assertEquals(List.of(), rhino, "Rhino stays out of msm_paper-<version>.jar (ADR 0144 D7)");
        }
    }
}
