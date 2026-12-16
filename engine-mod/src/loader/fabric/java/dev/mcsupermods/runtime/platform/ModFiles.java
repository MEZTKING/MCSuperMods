package dev.mcsupermods.runtime.platform;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import net.fabricmc.api.EnvType;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.ModContainer;
import net.fabricmc.loader.api.metadata.ModDependency;

/**
 * Loader seam ModFiles (ADR 0159 D3), Fabric: the loaded mods and their files, the game folder and the side. A mod's
 * files are read through {@link Mod#find}, a path in the mod as Fabric's {@code ModContainer.findPath} resolves it
 * (across the mod's roots), so the scanners keep their walking code on every loader.
 */
public final class ModFiles {
    private ModFiles() {}

    /** One loaded mod. */
    public static final class Mod {
        private final ModContainer container;

        private Mod(ModContainer container) {
            this.container = container;
        }

        /** The mod id. */
        public String id() {
            return container.getMetadata().getId();
        }

        /** The mod's version as its metadata gives it. */
        public String version() {
            return container.getMetadata().getVersion().getFriendlyString();
        }

        /** The file or folder {@code path} (with {@code /}) in the mod, when it has one. */
        public Optional<Path> find(String path) {
            return container.findPath(path);
        }

        /** Whether the mod's metadata declares a required dependency on {@code modId}. */
        public boolean dependsOn(String modId) {
            for (ModDependency dependency : container.getMetadata().getDependencies()) {
                if (dependency.getKind() == ModDependency.Kind.DEPENDS && dependency.getModId().equals(modId)) {
                    return true;
                }
            }
            return false;
        }
    }

    /** Every loaded mod, in the loader's order. */
    public static List<Mod> all() {
        List<Mod> mods = new ArrayList<>();
        for (ModContainer container : FabricLoader.getInstance().getAllMods()) {
            mods.add(new Mod(container));
        }
        return mods;
    }

    /** The loaded mod {@code modId}. */
    public static Optional<Mod> get(String modId) {
        return FabricLoader.getInstance().getModContainer(modId).map(Mod::new);
    }

    /** Whether the mod {@code modId} is loaded. */
    public static boolean isLoaded(String modId) {
        return FabricLoader.getInstance().isModLoaded(modId);
    }

    /** The game folder (the instance's {@code .minecraft}, or the server's folder). */
    public static Path gameDir() {
        return FabricLoader.getInstance().getGameDir();
    }

    /** Whether the game is the loader's GameTest server: Fabric API's, which Loom's {@code runGameTest} starts. */
    public static boolean isGameTestServer() {
        return System.getProperty("fabric-api.gametest") != null;
    }

    /** Whether the game is the client (with or without its integrated server), not a dedicated server. */
    public static boolean isClient() {
        return FabricLoader.getInstance().getEnvironmentType() == EnvType.CLIENT;
    }
}
