package b1156;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.stream.JsonWriter;
import com.mojang.authlib.GameProfile;
import com.mojang.brigadier.arguments.StringArgumentType;
import io.netty.channel.embedded.EmbeddedChannel;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.commands.Commands;
import net.minecraft.core.BlockPos;
import net.minecraft.core.UUIDUtil;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;

/**
 * B1156 spike (throwaway, never built into the mod): a console-driven measuring mod on a real dedicated server. Each
 * task (`b1156 <task> <out.json>`) measures one of ADR 0147's questions by placing blocks, using items and reading
 * what the game reports through its public methods; behaviour by observation only, no method body read.
 */
public final class B1156Spike implements ModInitializer {
    public static MinecraftServer SERVER;
    static long serverTick;
    static final Map<String, EmbeddedChannel> CHANNELS = new HashMap<>();
    static final TreeMap<Long, List<Runnable>> SCHEDULE = new TreeMap<>();
    static final Gson GSON = new GsonBuilder().disableHtmlEscaping().setPrettyPrinting().create();

    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((d, ctx, sel) -> d.register(Commands.literal("b1156")
                .then(Commands.literal("join").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    join(c.getSource().getServer(), StringArgumentType.getString(c, "name"));
                    return 1;
                })))
                .then(Commands.argument("task", StringArgumentType.word()).then(Commands.argument("file", StringArgumentType.greedyString())
                        .executes(c -> {
                            String task = StringArgumentType.getString(c, "task");
                            String file = StringArgumentType.getString(c, "file");
                            try {
                                start(c.getSource().getServer(), task, file);
                            } catch (Throwable e) {
                                say("ERROR " + task + " " + e);
                                e.printStackTrace();
                                say("DONE " + task);
                            }
                            return 1;
                        })))));
        ServerTickEvents.START_SERVER_TICK.register(s -> {
            SERVER = s;
            serverTick++;
            while (!SCHEDULE.isEmpty() && SCHEDULE.firstKey() <= serverTick) {
                List<Runnable> due = SCHEDULE.pollFirstEntry().getValue();
                for (Runnable r : due) {
                    try {
                        r.run();
                    } catch (Throwable e) {
                        say("ERROR step " + e);
                        e.printStackTrace();
                    }
                }
            }
        });
        ServerTickEvents.END_SERVER_TICK.register(B1156Spike::endTick);
    }

    static void start(MinecraftServer server, String task, String file) throws Exception {
        SERVER = server;
        switch (task) {
            case "states" -> { StateSweep.run(server, file); say("DONE states"); }
            case "items" -> { MobLife.items(server, file); say("DONE items"); }
            case "craft" -> { Screens.craft(server, file); say("DONE craft"); }
            case "light" -> Light.run(server, file);
            case "cook" -> Screens.cook(server, file);
            case "menus" -> Screens.menus(server, file);
            case "mobs" -> MobLife.mobs(server, file);
            case "portals" -> Portals.run(server, file);
            case "held" -> Held.run(server, file);
            default -> { say("unknown task " + task); say("DONE " + task); }
        }
    }

    /** Runs {@code r} {@code ticks} server ticks from now, at the start of that tick. */
    static void after(long ticks, Runnable r) {
        SCHEDULE.computeIfAbsent(serverTick + Math.max(1, ticks), k -> new ArrayList<>()).add(r);
    }

    static void say(String s) {
        System.out.println("B1156 " + s);
    }

    static void cmd(String c) {
        SERVER.getCommands().performPrefixedCommand(SERVER.createCommandSourceStack().withSuppressedOutput(), c);
    }

    static void write(String file, Object data) {
        try {
            Path p = Path.of(file);
            if (p.getParent() != null) Files.createDirectories(p.getParent());
            Files.writeString(p, GSON.toJson(data), StandardCharsets.UTF_8);
        } catch (Exception e) {
            say("ERROR write " + file + " " + e);
        }
    }

    static Map<String, Object> obj(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    // ---- the stand-in player (as B900's) ----

    static void join(MinecraftServer server, String name) {
        GameProfile profile = new GameProfile(UUIDUtil.createOfflinePlayerUUID(name), name);
        CommonListenerCookie cookie = CommonListenerCookie.createInitial(profile, false);
        ServerPlayer player = new ServerPlayer(server, server.overworld(), profile, cookie.clientInformation());
        Connection connection = new Connection(PacketFlow.SERVERBOUND);
        EmbeddedChannel channel = new EmbeddedChannel(connection);
        CHANNELS.put(name, channel);
        server.getPlayerList().placeNewPlayer(connection, player, cookie);
        ServerPlayer placed = server.getPlayerList().getPlayerByName(name);
        placed.connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
        say("joined " + name + " id " + placed.getId());
    }

    static ServerPlayer pat() {
        return SERVER.getPlayerList().getPlayerByName("Pat");
    }

    static void endTick(MinecraftServer server) {
        for (String name : new ArrayList<>(CHANNELS.keySet())) {
            ServerPlayer p = server.getPlayerList().getPlayerByName(name);
            if (p != null && !p.isRemoved()) {
                if (!p.connection.hasClientLoaded()) {
                    p.connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
                }
                p.connection.tick();
            }
        }
        for (Map.Entry<String, EmbeddedChannel> e : CHANNELS.entrySet()) {
            EmbeddedChannel ch = e.getValue();
            if (!ch.isOpen()) continue;
            ch.flushOutbound();
            for (Object m = ch.readOutbound(); m != null; m = ch.readOutbound()) {
                ServerPlayer p = server.getPlayerList().getPlayerByName(e.getKey());
                if (p == null) continue;
                if (m instanceof net.minecraft.network.protocol.common.ClientboundKeepAlivePacket k) {
                    p.connection.handleKeepAlive(new net.minecraft.network.protocol.common.ServerboundKeepAlivePacket(k.getId()));
                } else if (m instanceof net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket pos) {
                    p.connection.handleAcceptTeleportPacket(new net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket(
                            pos.id(), p.getX(), p.getY(), p.getZ(), p.getYRot(), p.getXRot()));
                } else if (m instanceof net.minecraft.network.protocol.game.ClientboundChunkBatchFinishedPacket) {
                    p.connection.handleChunkBatchReceived(new net.minecraft.network.protocol.game.ServerboundChunkBatchReceivedPacket(25f));
                }
            }
        }
    }

    static BlockPos bp(int x, int y, int z) {
        return new BlockPos(x, y, z);
    }

    static Writer unused(Writer w) {
        return w;
    }

    static JsonWriter unusedJ(JsonWriter w) {
        return w;
    }
}
