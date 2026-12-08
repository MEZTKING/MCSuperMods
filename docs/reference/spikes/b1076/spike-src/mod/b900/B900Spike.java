package b900;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.authlib.GameProfile;
import com.mojang.brigadier.arguments.StringArgumentType;
import io.netty.channel.embedded.EmbeddedChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.UUIDUtil;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.Container;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.Rotation;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * B900 spike (throwaway): a tick-exact tracer of block state changes on a real dedicated server. A case (JSON) is a build
 * of vanilla block names, a list of steps at fixed ticks and a box; it is run at two places and in four turns, and every
 * block state change, scheduled tick, block event, comparator output, container total and entity count inside the box is
 * recorded with the server tick (relative to the first step) and the phase of the tick it happened in. Phases are marked
 * by Mixins at the head of the server's own tick methods (names from javap signatures only; no method body read).
 */
public final class B900Spike implements ModInitializer {
    public static MinecraftServer SERVER;
    public static String PHASE = "idle";
    public static boolean REC;
    public static boolean REC_PHASES;
    static long serverTick;
    static long t0;
    static long lastChange;
    static int minX, minY, minZ, maxX, maxY, maxZ;
    static BlockPos ORIGIN = BlockPos.ZERO;
    static Rotation ROT = Rotation.NONE;
    static Rotation INV = Rotation.NONE;
    static List<Object[]> EVENTS = new ArrayList<>();
    static final Map<String, EmbeddedChannel> CHANNELS = new HashMap<>();
    static final Deque<Job> JOBS = new ArrayDeque<>();
    static Job cur;
    static int state;
    static long until;
    static Map<String, Integer> lastEnts = new TreeMap<>();
    static Map<String, Integer> lastInv = new TreeMap<>();
    static String outDir = "b900-out";
    static boolean announcedDone = true;
    static final Gson GSON = new GsonBuilder().disableHtmlEscaping().create();
    static final int[][] PLACES = {{8, 8}, {-1013, 523}};

    record Job(JsonObject c, int place, int rot) {
        String name() {
            return c.get("name").getAsString();
        }
    }

    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((d, ctx, sel) -> d.register(Commands.literal("b900")
                .then(Commands.literal("join").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    join(c.getSource().getServer(), StringArgumentType.getString(c, "name"));
                    return 1;
                })))
                .then(Commands.literal("sweep").then(Commands.argument("file", StringArgumentType.greedyString()).executes(c -> {
                    B1076Sweep.start(StringArgumentType.getString(c, "file"));
                    return 1;
                })))
                .then(Commands.literal("load").then(Commands.argument("file", StringArgumentType.greedyString()).executes(c -> {
                    try {
                        load(StringArgumentType.getString(c, "file"));
                    } catch (Exception e) {
                        say("ERROR load " + e);
                    }
                    return 1;
                })))));
        ServerTickEvents.START_SERVER_TICK.register(s -> {
            SERVER = s;
            serverTick++;
            phase("start");
            try {
                if (B1076Sweep.active()) {
                    B1076Sweep.tick(s);
                    return;
                }
                drive(s);
            } catch (Exception e) {
                say("ERROR " + e);
                e.printStackTrace();
                REC = false;
                cur = null;
            }
        });
        ServerTickEvents.END_SERVER_TICK.register(s -> {
            phase("end");
            endTick(s);
        });
    }

    static void say(String s) {
        System.out.println("B900 " + s);
    }

    // ---- recording, called from the Mixins ----

    public static void phase(String ph) {
        if (!ph.equals(PHASE)) {
            PHASE = ph;
            if (REC && REC_PHASES) {
                EVENTS.add(new Object[] {serverTick - t0, ph, "ph", null, null});
            }
        }
    }

    public static boolean inBox(BlockPos p) {
        return p.getX() >= minX && p.getX() <= maxX && p.getY() >= minY && p.getY() <= maxY && p.getZ() >= minZ && p.getZ() <= maxZ;
    }

    static int[] turn(int x, int z, Rotation r) {
        return switch (r) {
            case NONE -> new int[] {x, z};
            case CLOCKWISE_90 -> new int[] {-z, x};
            case CLOCKWISE_180 -> new int[] {-x, -z};
            case COUNTERCLOCKWISE_90 -> new int[] {z, -x};
        };
    }

    static int[] rel(BlockPos p) {
        int[] xz = turn(p.getX() - ORIGIN.getX(), p.getZ() - ORIGIN.getZ(), INV);
        return new int[] {xz[0], p.getY() - ORIGIN.getY(), xz[1]};
    }

    static BlockPos abs(JsonArray a) {
        int[] xz = turn(a.get(0).getAsInt(), a.get(2).getAsInt(), ROT);
        return new BlockPos(ORIGIN.getX() + xz[0], ORIGIN.getY() + a.get(1).getAsInt(), ORIGIN.getZ() + xz[1]);
    }

    public static String str(BlockState s) {
        return BlockStateParser.serialize(s.rotate(INV));
    }

    public static void ev(String kind, BlockPos p, Object data) {
        if (!REC) {
            return;
        }
        if (p != null && !inBox(p)) {
            return;
        }
        EVENTS.add(new Object[] {serverTick - t0, PHASE, kind, p == null ? null : rel(p), data});
        if (kind.equals("set") || kind.equals("out")) {
            lastChange = serverTick;
        }
    }

    public static void onSet(BlockPos p, BlockState s) {
        if (REC && inBox(p)) {
            ev("set", p, str(s));
        }
    }

    public static String blockId(Block b) {
        return BuiltInRegistries.BLOCK.getKey(b).toString();
    }

    // ---- stand-in player (B880's, cut down) ----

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
        say("joined " + name);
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
            if (!ch.isOpen()) {
                continue;
            }
            ch.flushOutbound();
            for (Object m = ch.readOutbound(); m != null; m = ch.readOutbound()) {
                ServerPlayer p = server.getPlayerList().getPlayerByName(e.getKey());
                if (p == null) {
                    continue;
                }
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
        if (REC) {
            ServerLevel level = server.overworld();
            Map<String, Integer> ents = new TreeMap<>();
            for (Entity en : level.getEntities((Entity) null, new AABB(minX, minY, minZ, maxX + 1, maxY + 1, maxZ + 1), x -> !(x instanceof Player))) {
                ents.merge(en.getType().toShortString(), 1, Integer::sum);
            }
            if (!ents.equals(lastEnts)) {
                EVENTS.add(new Object[] {serverTick - t0, "end", "ent", null, new TreeMap<>(ents)});
                lastEnts = ents;
                lastChange = serverTick;
            }
            Map<String, Integer> inv = new TreeMap<>();
            for (int x = minX; x <= maxX; x++) {
                for (int y = minY; y <= maxY; y++) {
                    for (int z = minZ; z <= maxZ; z++) {
                        BlockPos bp = new BlockPos(x, y, z);
                        BlockEntity be = level.getBlockEntity(bp);
                        if (be instanceof Container c) {
                            int n = 0;
                            for (int i = 0; i < c.getContainerSize(); i++) {
                                n += c.getItem(i).getCount();
                            }
                            int[] r = rel(bp);
                            inv.put(r[0] + "," + r[1] + "," + r[2], n);
                        }
                    }
                }
            }
            if (!inv.equals(lastInv)) {
                EVENTS.add(new Object[] {serverTick - t0, "end", "inv", null, new TreeMap<>(inv)});
                lastInv = inv;
                lastChange = serverTick;
            }
        }
    }

    // ---- the case runner ----

    static void load(String file) throws Exception {
        JsonObject root = JsonParser.parseString(Files.readString(Path.of(file))).getAsJsonObject();
        if (root.has("out")) {
            outDir = root.get("out").getAsString();
        }
        for (JsonElement e : root.getAsJsonArray("cases")) {
            JsonObject c = e.getAsJsonObject();
            JsonArray variants = c.has("variants") ? c.getAsJsonArray("variants") : null;
            if (variants == null) {
                for (int place = 0; place < 2; place++) {
                    for (int rot = 0; rot < 4; rot++) {
                        JOBS.add(new Job(c, place, rot));
                    }
                }
            } else {
                for (JsonElement v : variants) {
                    JOBS.add(new Job(c, v.getAsJsonArray().get(0).getAsInt(), v.getAsJsonArray().get(1).getAsInt()));
                }
            }
        }
        announcedDone = false;
        say("queued " + JOBS.size() + " runs");
    }

    static int iget(JsonObject o, String k, int d) {
        return o.has(k) ? o.get(k).getAsInt() : d;
    }

    /** A point inside the build (block-relative floats, 0.5 = a block's middle) turned with the build. */
    static double[] absF(double x, double y, double z) {
        double rx, rz;
        switch (ROT) {
            case CLOCKWISE_90 -> { rx = 1 - z; rz = x; }
            case CLOCKWISE_180 -> { rx = 1 - x; rz = 1 - z; }
            case COUNTERCLOCKWISE_90 -> { rx = z; rz = 1 - x; }
            default -> { rx = x; rz = z; }
        }
        return new double[] {ORIGIN.getX() + rx, ORIGIN.getY() + y, ORIGIN.getZ() + rz};
    }

    static String sub(String cmd) {
        Matcher fm = Pattern.compile("\\$f\\((-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)\\)").matcher(cmd);
        StringBuilder fb = new StringBuilder();
        while (fm.find()) {
            double[] q = absF(Double.parseDouble(fm.group(1)), Double.parseDouble(fm.group(2)), Double.parseDouble(fm.group(3)));
            fm.appendReplacement(fb, String.format(java.util.Locale.ROOT, "%.4f %.4f %.4f", q[0], q[1], q[2]));
        }
        fm.appendTail(fb);
        cmd = fb.toString();
        Matcher cm = Pattern.compile("\\$c\\((-?\\d+),(-?\\d+),(-?\\d+)\\)").matcher(cmd);
        StringBuilder cb = new StringBuilder();
        while (cm.find()) {
            JsonArray a = new JsonArray();
            a.add(Integer.parseInt(cm.group(1)));
            a.add(Integer.parseInt(cm.group(2)));
            a.add(Integer.parseInt(cm.group(3)));
            BlockPos p = abs(a);
            cm.appendReplacement(cb, p.getX() + "," + p.getY() + "," + p.getZ());
        }
        cm.appendTail(cb);
        cmd = cb.toString();
        Matcher m = Pattern.compile("\\$\\((-?\\d+),(-?\\d+),(-?\\d+)\\)").matcher(cmd);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            JsonArray a = new JsonArray();
            a.add(Integer.parseInt(m.group(1)));
            a.add(Integer.parseInt(m.group(2)));
            a.add(Integer.parseInt(m.group(3)));
            BlockPos p = abs(a);
            m.appendReplacement(sb, p.getX() + " " + p.getY() + " " + p.getZ());
        }
        m.appendTail(sb);
        // $(face:<dir>) turns a direction name with the build
        Matcher f = Pattern.compile("\\$\\(face:(\\w+)\\)").matcher(sb.toString());
        StringBuilder sb2 = new StringBuilder();
        while (f.find()) {
            f.appendReplacement(sb2, ROT.rotate(Direction.byName(f.group(1))).getSerializedName());
        }
        f.appendTail(sb2);
        return sb2.toString();
    }

    static void cmd(String c) {
        SERVER.getCommands().performPrefixedCommand(SERVER.createCommandSourceStack().withSuppressedOutput(), sub(c));
    }

    static BlockState parse(ServerLevel level, String s) throws Exception {
        return BlockStateParser.parseForBlock(level.registryAccess().lookupOrThrow(Registries.BLOCK), s, true).blockState();
    }

    static void drive(MinecraftServer server) throws Exception {
        ServerLevel level = server.overworld();
        if (cur == null) {
            if (JOBS.isEmpty()) {
                if (!announcedDone) {
                    announcedDone = true;
                    say("ALLDONE");
                }
                return;
            }
            cur = JOBS.poll();
            JsonObject c = cur.c();
            int[] pl = PLACES[cur.place()];
            ORIGIN = new BlockPos(pl[0], 4, pl[1]);
            ROT = Rotation.values()[cur.rot()];
            INV = switch (ROT) {
                case CLOCKWISE_90 -> Rotation.COUNTERCLOCKWISE_90;
                case COUNTERCLOCKWISE_90 -> Rotation.CLOCKWISE_90;
                default -> ROT;
            };
            JsonArray lo = c.getAsJsonArray("lo");
            JsonArray hi = c.getAsJsonArray("hi");
            BlockPos a = abs(lo);
            BlockPos b = abs(hi);
            minX = Math.min(a.getX(), b.getX());
            maxX = Math.max(a.getX(), b.getX());
            minY = Math.min(a.getY(), b.getY());
            maxY = Math.max(a.getY(), b.getY());
            minZ = Math.min(a.getZ(), b.getZ());
            maxZ = Math.max(a.getZ(), b.getZ());
            // clear without updates: air above the floor, grass for the floor row (rel y -1), stone under it
            for (int x = minX - 1; x <= maxX + 1; x++) {
                for (int z = minZ - 1; z <= maxZ + 1; z++) {
                    for (int y = minY - 1; y <= maxY + 1; y++) {
                        BlockPos p = new BlockPos(x, y, z);
                        BlockState s = y >= 4 ? Blocks.AIR.defaultBlockState() : y == 3 ? Blocks.GRASS_BLOCK.defaultBlockState()
                                : y == 0 ? Blocks.BEDROCK.defaultBlockState() : Blocks.DIRT.defaultBlockState();
                        level.setBlock(p, s, 2 | 16);
                    }
                }
            }
            for (Entity en : level.getEntities((Entity) null, new AABB(minX - 3, minY - 3, minZ - 3, maxX + 4, maxY + 6, maxZ + 4), x -> !(x instanceof Player))) {
                en.discard();
            }
            ServerPlayer p = pat();
            if (p != null) {
                p.closeContainer();
                cmd("tp Pat " + ORIGIN.getX() + " " + (ORIGIN.getY() + 40) + " " + ORIGIN.getZ());
            }
            state = 1;
            until = serverTick + 3;
            return;
        }
        JsonObject c = cur.c();
        if (state == 1) {
            if (serverTick < until) {
                return;
            }
            // build: start recording, place in order with updates, then fix shapes, then containers and commands
            EVENTS = new ArrayList<>();
            lastEnts = new TreeMap<>();
            lastInv = new TreeMap<>();
            REC_PHASES = c.has("phases") && c.get("phases").getAsBoolean();
            int settle = iget(c, "settle", 20);
            t0 = serverTick + settle;
            lastChange = serverTick;
            REC = true;
            List<BlockPos> placed = new ArrayList<>();
            for (JsonElement e : c.getAsJsonArray("build")) {
                JsonArray be = e.getAsJsonArray();
                BlockPos p = abs(be.get(0).getAsJsonArray());
                BlockState s = parse(level, be.get(1).getAsString()).rotate(ROT);
                level.setBlock(p, s, 3);
                placed.add(p);
            }
            for (BlockPos p : placed) {
                BlockState s = level.getBlockState(p);
                BlockState u = Block.updateFromNeighbourShapes(s, level, p);
                if (u != s) {
                    level.setBlock(p, u, 3);
                }
            }
            if (c.has("setup")) {
                for (JsonElement e : c.getAsJsonArray("setup")) {
                    cmd(e.getAsString());
                }
            }
            // as each placement by a player would: every placed block hears its neighbours once (a lamp beside a powered
            // block lights, a hook sees its string), so the build settles from a placed state
            for (BlockPos p : placed) {
                level.neighborChanged(p, Blocks.AIR, null);
            }
            state = 2;
            return;
        }
        if (state == 2) {
            long t = serverTick - t0;
            int lastAt = 0;
            for (JsonElement e : c.getAsJsonArray("steps")) {
                JsonObject st = e.getAsJsonObject();
                int at = st.get("at").getAsInt();
                lastAt = Math.max(lastAt, at);
                if (at == t) {
                    step(level, st);
                }
            }
            int quiet = iget(c, "quiet", 100);
            int cap = iget(c, "cap", 400);
            long sinceChange = serverTick - Math.max(lastChange, t0);
            if ((t >= lastAt && sinceChange >= quiet) || t >= cap) {
                finish(t);
            }
        }
    }

    static void step(ServerLevel level, JsonObject st) throws Exception {
        String d = st.get("do").getAsString();
        EVENTS.add(new Object[] {serverTick - t0, PHASE, "step", null, st.toString()});
        switch (d) {
            case "use" -> {
                BlockPos p = abs(st.getAsJsonArray("pos"));
                Direction face = ROT.rotate(Direction.byName(st.has("face") ? st.get("face").getAsString() : "up"));
                ServerPlayer pl = pat();
                // stand two blocks over the used block (a chest counts its openers within reach)
                cmd("tp Pat " + (p.getX() + 0.5) + " " + (p.getY() + 2) + " " + (p.getZ() + 0.5));
                pl.setShiftKeyDown(false);
                BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(p).add(Vec3.atLowerCornerOf(face.getUnitVec3i()).scale(0.5)), face, p, false);
                var r = pl.gameMode.useItemOn(pl, level, pl.getMainHandItem(), InteractionHand.MAIN_HAND, hit);
                EVENTS.add(new Object[] {serverTick - t0, PHASE, "used", null, String.valueOf(r)});
            }
            case "close" -> pat().closeContainer();
            case "place" -> {
                BlockPos p = abs(st.getAsJsonArray("pos"));
                BlockState s = parse(level, st.get("block").getAsString()).rotate(ROT);
                s = Block.updateFromNeighbourShapes(s, level, p);
                level.setBlock(p, s, 3);
            }
            case "break" -> level.destroyBlock(abs(st.getAsJsonArray("pos")), false, null, 512);
            case "cmd" -> cmd(st.get("cmd").getAsString());
            case "step_on", "stand" -> {
                BlockPos p = abs(st.getAsJsonArray("pos"));
                ServerPlayer pl = pat();
                cmd("tp Pat " + (p.getX() + 0.5) + " " + p.getY() + " " + (p.getZ() + 0.5));
            }
            case "step_off" -> {
                ServerPlayer pl = pat();
                cmd("tp Pat " + ORIGIN.getX() + " " + (ORIGIN.getY() + 40) + " " + ORIGIN.getZ());
            }
            case "items" -> {
                JsonArray a = st.getAsJsonArray("pos");
                double[] q = absF(a.get(0).getAsDouble(), a.get(1).getAsDouble(), a.get(2).getAsDouble());
                int n = st.get("n").getAsInt();
                for (int i = 0; i < n; i++) {
                    SERVER.getCommands().performPrefixedCommand(SERVER.createCommandSourceStack().withSuppressedOutput(), String.format(java.util.Locale.ROOT,
                            "summon item %.4f %.4f %.4f {Item:{id:\"minecraft:stone\",count:1},PickupDelay:32767,Motion:[0.0,0.0,0.0]}", q[0], q[1], q[2]));
                }
            }
            case "frame" -> {
                // B1076: hangs or changes an item frame, as RedstoneParityTest's frame step does
                BlockPos p = abs(st.getAsJsonArray("pos"));
                net.minecraft.world.entity.decoration.ItemFrame frame = null;
                for (net.minecraft.world.entity.decoration.ItemFrame one : level.getEntitiesOfClass(net.minecraft.world.entity.decoration.ItemFrame.class, new AABB(p).inflate(0.5))) {
                    if (one.getPos().equals(p)) {
                        frame = one;
                    }
                }
                if (frame == null) {
                    frame = new net.minecraft.world.entity.decoration.ItemFrame(level, p, ROT.rotate(Direction.byName(st.get("facing").getAsString())));
                    level.addFreshEntity(frame);
                }
                if (st.has("item")) {
                    net.minecraft.resources.Identifier id = net.minecraft.resources.Identifier.parse(st.get("item").getAsString());
                    frame.setItem(new net.minecraft.world.item.ItemStack(BuiltInRegistries.ITEM.getValue(id)));
                }
                if (st.has("rotation")) {
                    frame.setRotation(st.get("rotation").getAsInt());
                }
            }
            case "probe" -> {
                Map<String, int[]> out = new LinkedHashMap<>();
                for (JsonElement e : st.getAsJsonArray("at_pos")) {
                    BlockPos p = abs(e.getAsJsonArray());
                    out.put(e.toString(), new int[] {level.getBestNeighborSignal(p), level.getDirectSignalTo(p)});
                }
                EVENTS.add(new Object[] {serverTick - t0, PHASE, "probe", null, out});
            }
            default -> throw new IllegalArgumentException("unknown step " + d);
        }
    }

    static void finish(long t) throws Exception {
        REC = false;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("case", cur.name());
        out.put("place", cur.place());
        out.put("rot", cur.rot());
        out.put("origin", new int[] {ORIGIN.getX(), ORIGIN.getY(), ORIGIN.getZ()});
        out.put("ticks", t);
        out.put("events", EVENTS);
        Path dir = Path.of(outDir, cur.name());
        Files.createDirectories(dir);
        Files.writeString(dir.resolve(cur.place() + "-" + cur.rot() + ".json"), GSON.toJson(out));
        say("done " + cur.name() + " " + cur.place() + "-" + cur.rot() + " ticks=" + t + " events=" + EVENTS.size());
        cur = null;
    }
}
