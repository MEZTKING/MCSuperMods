package dev.mcsupermods.runtime.gametest;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.storage.LevelResource;

/**
 * B1156 TQ9 (spike, never part of the product): a single-player world with a world spawn, a player's own respawn point
 * and the player standing in the Nether, saved by closing the world; the save is copied to
 * {@code <gameDir>/b1156-save/} with {@code b1156-tq9.txt} saying what was set, for the spike's reader.
 */
public class B1156SaveClientGameTest implements FabricClientGameTest {
    @Override
    public void runTest(ClientGameTestContext context) {
        Path game = FabricLoader.getInstance().getGameDir();
        StringBuilder note = new StringBuilder();
        Path[] root = new Path[1];
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("gamerule advance_time false");
            server.runCommand("setworldspawn 5 100 7");
            server.runCommand("spawnpoint @a 1 101 2");
            server.runCommand("gamemode creative @a");
            context.waitTicks(5);
            server.runCommand("execute in minecraft:the_nether run tp @a 10.5 70 20.5 30 15");
            context.waitTicks(60);
            server.runOnServer(s -> {
                ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
                root[0] = s.getWorldPath(LevelResource.ROOT).toAbsolutePath().normalize();
                note.append("uuid=").append(p.getUUID()).append('\n');
                note.append("level=").append(p.level().dimension()).append('\n');
                note.append("pos=").append(p.getX()).append(',').append(p.getY()).append(',').append(p.getZ()).append('\n');
                note.append("rot=").append(p.getYRot()).append(',').append(p.getXRot()).append('\n');
                note.append("worldPath=").append(root[0]).append('\n');
            });
        }
        context.waitTicks(20);
        try {
            Path out = game.resolve("b1156-save");
            copy(root[0], out);
            Files.writeString(game.resolve("b1156-tq9.txt"), note.toString());
        } catch (IOException e) {
            throw new AssertionError("B1156 copy failed: " + e);
        }
    }

    private static void copy(Path from, Path to) throws IOException {
        try (Stream<Path> files = Files.walk(from)) {
            for (Path f : (Iterable<Path>) files::iterator) {
                if (f.getFileName().toString().equals("session.lock")) continue;
                Path t = to.resolve(from.relativize(f).toString());
                if (Files.isDirectory(f)) Files.createDirectories(t);
                else Files.copy(f, t, StandardCopyOption.REPLACE_EXISTING);
            }
        }
    }
}
