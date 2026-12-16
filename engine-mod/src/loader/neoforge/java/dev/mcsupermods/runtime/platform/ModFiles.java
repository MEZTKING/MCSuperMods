package dev.mcsupermods.runtime.platform;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.FileSystem;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.fml.ModList;
import net.neoforged.fml.loading.FMLEnvironment;
import net.neoforged.fml.loading.FMLPaths;
import net.neoforged.neoforge.server.loading.ServerModLoader;
import net.neoforged.neoforgespi.language.IModInfo;
import net.neoforged.neoforgespi.locating.IModFile;

/**
 * Loader seam ModFiles (ADR 0159 D3; B1400 S8; B1408), NeoForge: the loaded mods and their files, the game folder and the
 * side. NeoForge gives no folder {@code Path} for a mod: a mod file's contents are a {@code JarContents} whose roots are
 * the jar (in production) or the class and resource folders (in a dev run). Each jar root is opened once as a zip file
 * system and kept open, so {@link Mod#find} gives a {@code Path} the scanners walk with their own code, as on Fabric.
 */
public final class ModFiles {
    private ModFiles() {}

    private static final Map<Path, Path> OPENED = new HashMap<>();

    /** One loaded mod. */
    public static final class Mod {
        private final IModInfo info;

        private Mod(IModInfo info) {
            this.info = info;
        }

        /** The mod id. */
        public String id() {
            return info.getModId();
        }

        /** The mod's version as its metadata gives it. */
        public String version() {
            return info.getVersion().toString();
        }

        /** The file or folder {@code path} (with {@code /}) in the mod, when it has one: the first root that holds it. */
        public Optional<Path> find(String path) {
            IModFile file = info.getOwningFile().getFile();
            for (Path root : file.getContents().getContentRoots()) {
                Path resolved = root(root).resolve(path);
                if (Files.exists(resolved)) {
                    return Optional.of(resolved);
                }
            }
            return Optional.empty();
        }

        /** Whether the mod's metadata declares a required dependency on {@code modId}. */
        public boolean dependsOn(String modId) {
            for (IModInfo.ModVersion dependency : info.getDependencies()) {
                if (dependency.getType() == IModInfo.DependencyType.REQUIRED && dependency.getModId().equals(modId)) {
                    return true;
                }
            }
            return false;
        }
    }

    /** A content root as a folder: the folder itself, or the root of the jar opened as a zip file system. */
    private static Path root(Path root) {
        if (Files.isDirectory(root)) {
            return root;
        }
        synchronized (OPENED) {
            return OPENED.computeIfAbsent(root, jar -> {
                try {
                    FileSystem fs = FileSystems.newFileSystem(jar);
                    return fs.getRootDirectories().iterator().next();
                } catch (IOException e) {
                    throw new UncheckedIOException("cannot open " + jar, e);
                }
            });
        }
    }

    /** Every loaded mod, in the loader's order. */
    public static List<Mod> all() {
        List<Mod> mods = new ArrayList<>();
        for (IModInfo info : ModList.get().getMods()) {
            mods.add(new Mod(info));
        }
        return mods;
    }

    /** The loaded mod {@code modId}. */
    public static Optional<Mod> get(String modId) {
        return ModList.get().getModContainerById(modId).map(container -> new Mod(container.getModInfo()));
    }

    /** Whether the mod {@code modId} is loaded. */
    public static boolean isLoaded(String modId) {
        return ModList.get().isLoaded(modId);
    }

    /** The game folder (the instance's {@code .minecraft}, or the server's folder). */
    public static Path gameDir() {
        return FMLPaths.GAMEDIR.get();
    }

    /** Whether the game is the loader's GameTest server: NeoForge's, which ModDevGradle's {@code gameTestServer} run starts. */
    public static boolean isGameTestServer() {
        return ServerModLoader.isGameTestServer();
    }

    /** Whether the game is the client (with or without its integrated server), not a dedicated server. */
    public static boolean isClient() {
        return FMLEnvironment.getDist() == Dist.CLIENT;
    }
}
