import java.io.IOException;
import java.io.InputStream;
import java.nio.file.FileSystem;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.CodeSigner;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.TreeSet;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipInputStream;

/**
 * The B1341 spike's view of a jar through Java's own readers (CJ8, CJ9), run by {@code fixtures/changed-jar-probe/probe.ts}
 * with the JDK's source launcher: {@code java JarCheck.java <jar>}. Prints one JSON object: how {@link ZipFile} (the
 * central directory), {@link ZipInputStream} (the local headers in order, with CRC-32 and data descriptors checked),
 * the zip file system (what Fabric Loader and the game read mods' files through) and {@link JarFile} with verification
 * (signatures) each read every entry. MSM's own code; reads only the probe's jars.
 */
public final class JarCheck {
    public static void main(String[] args) throws IOException {
        Path jar = Path.of(args[0]);
        List<String> fields = new ArrayList<>();
        fields.add(field("zipFile", zipFile(jar)));
        fields.add(field("zipInputStream", zipInputStream(jar)));
        fields.add(field("zipFileSystem", zipFileSystem(jar)));
        fields.add(jarVerify(jar));
        System.out.println("{" + String.join(", ", fields) + "}");
    }

    private static String zipFile(Path jar) {
        int count = 0;
        try (ZipFile zip = new ZipFile(jar.toFile())) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                try (InputStream in = zip.getInputStream(entry)) {
                    in.readAllBytes();
                }
                count++;
            }
            return "read " + count + " entries";
        } catch (IOException | RuntimeException e) {
            return "failed after " + count + ": " + e;
        }
    }

    private static String zipInputStream(Path jar) {
        int count = 0;
        try (ZipInputStream zip = new ZipInputStream(Files.newInputStream(jar))) {
            while (zip.getNextEntry() != null) {
                zip.readAllBytes();
                count++;
            }
            return "read " + count + " entries";
        } catch (IOException | RuntimeException e) {
            return "failed after " + count + ": " + e;
        }
    }

    private static String zipFileSystem(Path jar) {
        int[] count = {0};
        try (FileSystem fs = FileSystems.newFileSystem(jar); Stream<Path> paths = Files.walk(fs.getPath("/"))) {
            for (Path path : paths.filter(Files::isRegularFile).toList()) {
                Files.readAllBytes(path);
                count[0]++;
            }
            return "read " + count[0] + " files";
        } catch (IOException | RuntimeException e) {
            return "failed after " + count[0] + ": " + e;
        }
    }

    /** {@code jarVerify}: entries read, entries with signers, and each entry whose read threw (by its message). */
    private static String jarVerify(Path jar) {
        int read = 0;
        int signed = 0;
        TreeSet<String> errors = new TreeSet<>();
        try (JarFile file = new JarFile(jar.toFile(), true)) {
            Enumeration<JarEntry> entries = file.entries();
            while (entries.hasMoreElements()) {
                JarEntry entry = entries.nextElement();
                try (InputStream in = file.getInputStream(entry)) {
                    in.readAllBytes();
                    read++;
                    CodeSigner[] signers = entry.getCodeSigners();
                    if (signers != null && signers.length > 0) {
                        signed++;
                    }
                } catch (IOException | RuntimeException e) {
                    errors.add(entry.getName() + ": " + e.getClass().getSimpleName() + ": " + e.getMessage());
                }
            }
        } catch (IOException | RuntimeException e) {
            errors.add("open: " + e);
        }
        List<String> quoted = new ArrayList<>();
        for (String error : errors) {
            quoted.add(quote(error));
        }
        return "\"jarVerify\": {\"read\": " + read + ", \"signedEntries\": " + signed + ", \"errors\": [" + String.join(", ", quoted) + "]}";
    }

    private static String field(String name, String value) {
        return quote(name) + ": " + quote(value);
    }

    private static String quote(String text) {
        StringBuilder out = new StringBuilder("\"");
        for (char c : text.toCharArray()) {
            switch (c) {
                case '"' -> out.append("\\\"");
                case '\\' -> out.append("\\\\");
                case '\n' -> out.append("\\n");
                case '\r' -> out.append("\\r");
                case '\t' -> out.append("\\t");
                default -> {
                    if (c < 0x20) {
                        out.append(String.format("\\u%04x", (int) c));
                    } else {
                        out.append(c);
                    }
                }
            }
        }
        return out.append('"').toString();
    }
}
