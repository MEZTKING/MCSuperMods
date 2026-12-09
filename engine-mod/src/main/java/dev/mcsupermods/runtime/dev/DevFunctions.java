package dev.mcsupermods.runtime.dev;

import dev.mcsupermods.runtime.MsmRuntime;
import java.util.List;
import java.util.Optional;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.functions.CommandFunction;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.world.phys.Vec3;

/**
 * The dev request {@code run_function} (ADR 0145 D11, B1122): one of the project's own {@code build/} functions run on the
 * server at a spot, for the app's <b>Put it in my world</b>. Run on the server thread. Only
 * {@code <project namespace>:build/...} is ever run, where the project's namespaces are {@code dev.json}'s; everything
 * else is refused with a plain line the app shows.
 *
 * <p>The function runs as the server at permission level 2 (as a function tag's), positioned at the spot in the named
 * dimension, with no output. The answer comes when the function has returned. A building's function is only its first
 * part: it forceloads its chunks, places its pieces and schedules the next part, so the rest follows by itself over the
 * next ticks (ADR 0145 A3).
 */
public final class DevFunctions {
    /** The folder of a namespace's functions that may be run. */
    public static final String BUILD_FOLDER = "build/";
    /** The furthest a spot may be from the world's centre on any axis ({@code RUN_FUNCTION_MAX_COORDINATE} in the app). */
    public static final double MAX_COORDINATE = 30_000_000d;

    /**
     * What a run did.
     *
     * @param started the function was run and has returned
     * @param message when not started, the reason in plain words; else null
     */
    public record Result(boolean started, String message) {
        static final Result STARTED = new Result(true, null);

        static Result refused(String message) {
            return new Result(false, message);
        }
    }

    private DevFunctions() {}

    /** Whether {@code id} is {@code <namespace>:build/<path>} of one of {@code namespaces}. Pure. */
    public static boolean isBuildFunction(String id, List<String> namespaces) {
        Identifier parsed = id == null ? null : Identifier.tryParse(id);
        return parsed != null && id.indexOf(':') > 0 && namespaces.contains(parsed.getNamespace())
                && parsed.getPath().startsWith(BUILD_FOLDER) && parsed.getPath().length() > BUILD_FOLDER.length();
    }

    /** Whether a spot is three finite numbers within {@link #MAX_COORDINATE}. Pure. */
    public static boolean isSpot(double x, double y, double z) {
        return inWorld(x) && inWorld(y) && inWorld(z);
    }

    private static boolean inWorld(double n) {
        return Double.isFinite(n) && Math.abs(n) <= MAX_COORDINATE;
    }

    /**
     * Runs {@code function} for the running dev session ({@link DevMode#current()}); refused when dev mode is off (a
     * dedicated server never has it on).
     */
    public static Result run(MinecraftServer server, String function, String dimension, double x, double y, double z) {
        DevMode.State state = DevMode.current();
        if (state == null) {
            return Result.refused("This world was not opened by MCSuperMods' Play, so nothing was placed.");
        }
        return run(server, state.info().namespaces(), function, dimension, x, y, z);
    }

    /**
     * Runs {@code function} at the spot when it is a build function of {@code namespaces}, the dimension is in this world
     * and the function is loaded. Call on the server thread, outside a running command.
     */
    public static Result run(MinecraftServer server, List<String> namespaces, String function, String dimension, double x, double y,
            double z) {
        if (!isBuildFunction(function, namespaces)) {
            MsmRuntime.LOGGER.warn("[{}] dev: refused to run {}: not a build function of {}", MsmRuntime.MOD_ID, function, namespaces);
            return Result.refused("MCSuperMods only runs your project's own building functions, and " + function + " is not one.");
        }
        Identifier dimensionId = dimension == null ? null : Identifier.tryParse(dimension);
        ServerLevel level = dimensionId == null ? null : server.getLevel(ResourceKey.create(Registries.DIMENSION, dimensionId));
        if (level == null) {
            return Result.refused("This world has no dimension " + dimension + ".");
        }
        if (!isSpot(x, y, z)) {
            return Result.refused("That spot is outside the world.");
        }
        Optional<CommandFunction<CommandSourceStack>> found = server.getFunctions().get(Identifier.parse(function));
        if (found.isEmpty()) {
            return Result.refused("This world does not have the function " + function + " yet. Press Reload, then try again.");
        }
        CommandSourceStack source = server.createCommandSourceStack()
                .withLevel(level)
                .withPosition(new Vec3(x, y, z))
                .withPermission(LevelBasedPermissionSet.GAMEMASTER) // permission level 2
                .withSuppressedOutput();
        server.getFunctions().execute(found.get(), source);
        MsmRuntime.LOGGER.info("[{}] dev: ran {} at {} {} {} in {}", MsmRuntime.MOD_ID, function, x, y, z, dimension);
        return Result.STARTED;
    }
}
