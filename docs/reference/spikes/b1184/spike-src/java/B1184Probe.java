package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.mojang.authlib.GameProfile;
import io.netty.channel.embedded.EmbeddedChannel;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.core.SectionPos;
import net.minecraft.core.UUIDUtil;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.common.ClientboundKeepAlivePacket;
import net.minecraft.network.protocol.common.ServerboundKeepAlivePacket;
import net.minecraft.network.protocol.game.ClientboundBundlePacket;
import net.minecraft.network.protocol.game.ClientboundChunkBatchFinishedPacket;
import net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket;
import net.minecraft.network.protocol.game.ClientboundSoundEntityPacket;
import net.minecraft.network.protocol.game.ClientboundSoundPacket;
import net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket;
import net.minecraft.network.protocol.game.ServerboundChunkBatchReceivedPacket;
import net.minecraft.network.protocol.game.ServerboundMovePlayerPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerInputPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.decoration.GlowItemFrame;
import net.minecraft.world.entity.decoration.ItemFrame;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Input;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.Rotation;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.ComparatorBlockEntity;
import net.minecraft.world.level.block.entity.SculkSensorBlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.gameevent.BlockPositionSource;
import net.minecraft.world.level.gameevent.GameEvent;
import net.minecraft.world.level.gameevent.GameEventListener;
import net.minecraft.world.level.gameevent.PositionSource;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * The B1184 probe's driver (ADR 0138 Part 3, R41 to R57; scratch copy of the parity mod only, never product code). It
 * plays probe cases one after another, each at two places and in up to four turns, with the stand-in player "Pat" (a
 * real {@link ServerPlayer} on an {@code EmbeddedChannel}, as {@code RedstoneParityTest}'s) and a spectator "Ears" whose
 * received sound packets are the sounds. It observes only: a {@link GameEventListener} of its own registered through the
 * chunk's public listener registry in every section round the case records each game event (name, exact position,
 * tick, source); watched blocks are read at the end of every tick (state, a sculk sensor's last frequency, a
 * comparator's output); entities in the box are listed. Every position, direction and block state is written in the
 * case's own frame (turned back), so the runs of a case can be compared as they are.
 */
final class B1184Probe {
    static final String OUT_ENV = "B1184_OUT";
    static final String TARGET_ENV = "B1184_TARGET";
    /** The game time at the start of a case's tick 0, modulo 20 (as RedstoneParityTest's PHASE). */
    static final int PHASE = 19;
    static final int GAP = 40;
    static final int LOAD_TICKS = 20;
    /** The two places: where the cursor of each starts (x grows eastwards case by case). */
    static final int[][] PLACES = {{8192, 100, 8192}, {-12288, 90, -8195}};
    static final Rotation[] TURNS = {Rotation.NONE, Rotation.CLOCKWISE_90, Rotation.CLOCKWISE_180,
            Rotation.COUNTERCLOCKWISE_90};

    private B1184Probe() {}

    static void log(String line) {
        System.out.println("[b1184] " + line);
    }

    static Path out() {
        String dir = System.getenv(OUT_ENV);
        if (dir == null || dir.isBlank()) throw new IllegalStateException(OUT_ENV + " is not set");
        return Path.of(dir);
    }

    static String target() {
        String t = System.getenv(TARGET_ENV);
        return t == null ? "unknown" : t;
    }

    static void write(String file, JsonObject root) {
        try {
            Path p = out().resolve(file);
            Files.createDirectories(p.getParent());
            StringBuilder sb = new StringBuilder();
            WorldgenParityTest.writeJson(sb, root, 0);
            sb.append('\n');
            Files.writeString(p, sb.toString(), StandardCharsets.UTF_8);
            log("wrote " + p);
        } catch (IOException e) {
            throw new IllegalStateException(file + ": " + e, e);
        }
    }

    static String id(Holder<?> h) {
        String s = h.getRegisteredName();
        return s.startsWith("minecraft:") ? s.substring(10) : s;
    }

    static String stateText(BlockState state) {
        if (state.isAir()) return "air";
        return RedstoneParityTest.Driver.traceState(state);
    }

    static double r3(double v) {
        return Math.round(v * 1000.0) / 1000.0;
    }

    static JsonArray vec(Vec3 v) {
        JsonArray a = new JsonArray();
        a.add(r3(v.x));
        a.add(r3(v.y));
        a.add(r3(v.z));
        return a;
    }

    // --- the stand-in players ---------------------------------------------------------------------------------------

    /** A real player whose client the driver plays: answers keep-alives, teleports and chunk batches. */
    static final class Client {
        final String name;
        private final MinecraftServer server;
        private final EmbeddedChannel channel;
        final List<Packet<?>> received = new ArrayList<>();

        Client(MinecraftServer server, ServerLevel level, String name, GameType mode) {
            this.server = server;
            this.name = name;
            GameProfile profile = new GameProfile(UUIDUtil.createOfflinePlayerUUID(name), name);
            CommonListenerCookie cookie = CommonListenerCookie.createInitial(profile, false);
            ServerPlayer player = new ServerPlayer(server, level, profile, cookie.clientInformation());
            Connection connection = new Connection(PacketFlow.SERVERBOUND);
            channel = new EmbeddedChannel(connection);
            server.getPlayerList().placeNewPlayer(connection, player, cookie);
            player().connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
            player().setGameMode(mode);
            answer();
        }

        ServerPlayer player() {
            ServerPlayer player = server.getPlayerList().getPlayerByName(name);
            if (player == null) throw new IllegalStateException(name + " is not online");
            return player;
        }

        void tick() {
            ServerPlayer player = player();
            if (!player.isRemoved()) {
                if (!player.connection.hasClientLoaded()) {
                    player.connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
                }
                player.connection.tick();
            }
            answer();
        }

        void answer() {
            channel.flushOutbound();
            List<Packet<?>> packets = new ArrayList<>();
            for (Object message = channel.readOutbound(); message != null; message = channel.readOutbound()) {
                if (message instanceof Packet<?> packet) open(packet, packets);
            }
            ServerPlayer player = player();
            for (Packet<?> packet : packets) {
                switch (packet) {
                    case ClientboundKeepAlivePacket k -> player.connection.handleKeepAlive(
                            new ServerboundKeepAlivePacket(k.getId()));
                    case ClientboundPlayerPositionPacket p -> player.connection.handleAcceptTeleportPacket(
                            new ServerboundAcceptTeleportationPacket(p.id(), player.getX(), player.getY(), player.getZ(),
                                    player.getYRot(), player.getXRot()));
                    case ClientboundChunkBatchFinishedPacket b -> player.connection.handleChunkBatchReceived(
                            new ServerboundChunkBatchReceivedPacket(25.0f));
                    default -> {}
                }
            }
            received.addAll(packets);
        }

        private static void open(Packet<?> packet, List<Packet<?>> out) {
            if (packet instanceof ClientboundBundlePacket bundle) {
                bundle.subPackets().forEach(p -> open(p, out));
            } else {
                out.add(packet);
            }
        }
    }

    // --- the event listener ---------------------------------------------------------------------------------------

    /** One listener a section: records every game event it is told of, through the driver (which drops repeats). */
    static final class Ear implements GameEventListener {
        private final PositionSource source;
        private final Driver driver;

        Ear(Driver driver, BlockPos at) {
            this.driver = driver;
            this.source = new BlockPositionSource(at);
        }

        @Override
        public PositionSource getListenerSource() {
            return source;
        }

        @Override
        public int getListenerRadius() {
            return 40;
        }

        @Override
        public boolean handleGameEvent(ServerLevel level, Holder<GameEvent> event, GameEvent.Context context, Vec3 pos) {
            driver.heard(event, context, pos);
            return false;
        }
    }

    // --- cases --------------------------------------------------------------------------------------------------------

    @FunctionalInterface
    interface Builder {
        void build(Ctx c);
    }

    @FunctionalInterface
    interface Stepper {
        void step(Ctx c, int t);
    }

    /** One probe case: its box, Pat's spot and mode, the build, the steps by tick, what to watch. */
    static final class Case {
        final String name;
        String about = "";
        int[] lo = {-3, -1, -3};
        int[] hi = {3, 3, 3};
        int end = 60;
        int settle = 20;
        Rotation[] turns = TURNS;
        String turnsWhy;
        GameType mode = GameType.CREATIVE;
        /** Pat's spot in the case's frame (feet), or null for parked 60 blocks over the case. */
        double[] pat;
        float patYaw;
        float patPitch;
        String time = "1000";
        String difficulty = "peaceful";
        Builder build = c -> {};
        Stepper step = (c, t) -> {};
        final List<int[]> watch = new ArrayList<>();
        /** The floor block under the box (y -1). */
        String floor = "minecraft:stone";
        /** Extra margin round the box for the event record. */
        int margin = 3;

        Case(String name) {
            this.name = name;
        }

        Case box(int x0, int y0, int z0, int x1, int y1, int z1) {
            lo = new int[] {x0, y0, z0};
            hi = new int[] {x1, y1, z1};
            return this;
        }

        Case watch(int x, int y, int z) {
            watch.add(new int[] {x, y, z});
            return this;
        }

        Case pat(double x, double y, double z, float yaw, float pitch) {
            pat = new double[] {x, y, z};
            patYaw = yaw;
            patPitch = pitch;
            return this;
        }
    }

    /** What a case sees of the world while it runs: positions in its own frame, turned by the run's turn. */
    static final class Ctx {
        final Driver d;
        final ServerLevel level;
        final BlockPos origin;
        final Rotation rot;
        final int turn;
        final Case c;
        final List<BlockPos> placed = new ArrayList<>();
        final Map<String, Object> scratch = new HashMap<>();

        Ctx(Driver d, BlockPos origin, Rotation rot, int turn, Case c) {
            this.d = d;
            this.level = d.level;
            this.origin = origin;
            this.rot = rot;
            this.turn = turn;
            this.c = c;
        }

        ServerPlayer pat() {
            return d.pat.player();
        }

        BlockPos p(int x, int y, int z) {
            return origin.offset(new BlockPos(x, y, z).rotate(rot));
        }

        Direction dir(Direction d) {
            return rot.rotate(d);
        }

        /** A point of the case's frame in the world (turned about the centre of block (0, y, 0)). */
        Vec3 v(double x, double y, double z) {
            double rx = x - 0.5;
            double rz = z - 0.5;
            for (int i = 0; i < turn; i++) {
                double nx = -rz;
                double nz = rx;
                rx = nx;
                rz = nz;
            }
            return new Vec3(origin.getX() + rx + 0.5, origin.getY() + y, origin.getZ() + rz + 0.5);
        }

        /** A world point back in the case's frame. */
        Vec3 back(Vec3 w) {
            double rx = w.x - origin.getX() - 0.5;
            double rz = w.z - origin.getZ() - 0.5;
            for (int i = 0; i < (4 - turn) % 4; i++) {
                double nx = -rz;
                double nz = rx;
                rx = nx;
                rz = nz;
            }
            return new Vec3(rx + 0.5, w.y - origin.getY(), rz + 0.5);
        }

        String backPos(BlockPos w) {
            Vec3 b = back(Vec3.atLowerCornerOf(w).add(0.5, 0, 0.5));
            return (int) Math.floor(b.x) + "," + (w.getY() - origin.getY()) + "," + (int) Math.floor(b.z);
        }

        Direction backDir(Direction w) {
            Direction out = w;
            for (int i = 0; i < (4 - turn) % 4; i++) out = Rotation.CLOCKWISE_90.rotate(out);
            return out;
        }

        BlockState backState(BlockState s) {
            Rotation inv = TURNS[(4 - turn) % 4];
            return s.rotate(inv);
        }

        float yaw(float caseYaw) {
            return caseYaw + 90f * turn;
        }

        BlockState st(String text) {
            return d.parse(text).rotate(rot);
        }

        void set(int x, int y, int z, String state) {
            BlockPos p = p(x, y, z);
            level.setBlock(p, st(state), Block.UPDATE_ALL);
            placed.add(p);
        }

        /** {@code $(x,y,z)} to the turned block's world position, {@code $f(x,y,z)} to a turned point. */
        String sub(String line) {
            Matcher f = Pattern.compile("\\$f\\((-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)\\)").matcher(line);
            StringBuilder fb = new StringBuilder();
            while (f.find()) {
                Vec3 w = v(Double.parseDouble(f.group(1)), Double.parseDouble(f.group(2)), Double.parseDouble(f.group(3)));
                f.appendReplacement(fb, String.format(Locale.ROOT, "%.4f %.4f %.4f", w.x, w.y, w.z));
            }
            f.appendTail(fb);
            Matcher m = Pattern.compile("\\$\\((-?\\d+),(-?\\d+),(-?\\d+)\\)").matcher(fb.toString());
            StringBuilder sb = new StringBuilder();
            while (m.find()) {
                BlockPos p = p(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
                m.appendReplacement(sb, p.getX() + " " + p.getY() + " " + p.getZ());
            }
            m.appendTail(sb);
            return sb.toString();
        }

        void cmd(String line) {
            d.command(sub(line));
        }

        /** Notes a value into the run's record (change-only, by tick). */
        void note(String key, String value) {
            d.note(key, value);
        }

        // ---- Pat's hand ----

        void hand(String item, int count) {
            ItemStack s = item == null ? ItemStack.EMPTY
                    : new ItemStack(BuiltInRegistries.ITEM.getValue(net.minecraft.resources.Identifier.parse(item)), count);
            pat().setItemInHand(InteractionHand.MAIN_HAND, s);
        }

        void hand(ItemStack stack) {
            pat().setItemInHand(InteractionHand.MAIN_HAND, stack);
        }

        void sneak(boolean on) {
            ServerPlayer p = pat();
            p.connection.handlePlayerInput(new ServerboundPlayerInputPacket(new Input(false, false, false, false, false, on,
                    false)));
            p.setShiftKeyDown(on);
        }

        /** Pat uses its main hand on block (x,y,z)'s face (in the case's frame), as a click on that face's centre. */
        String useOn(int x, int y, int z, Direction face) {
            BlockPos p = p(x, y, z);
            Direction f = dir(face);
            BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(p).add(Vec3.atLowerCornerOf(f.getUnitVec3i()).scale(0.5)),
                    f, p, false);
            ServerPlayer pl = pat();
            String r = pl.gameMode.useItemOn(pl, level, pl.getMainHandItem(), InteractionHand.MAIN_HAND, hit).toString();
            note("use " + x + "," + y + "," + z + " " + face.getName(), r);
            return r;
        }

        String useItem() {
            ServerPlayer pl = pat();
            String r = pl.gameMode.useItem(pl, level, pl.getMainHandItem(), InteractionHand.MAIN_HAND).toString();
            note("use item", r);
            return r;
        }

        ItemFrame frameAt(int x, int y, int z) {
            BlockPos p = p(x, y, z);
            for (ItemFrame f : level.getEntitiesOfClass(ItemFrame.class, new AABB(p).inflate(0.5))) {
                if (f.getPos().equals(p) && !f.isRemoved()) return f;
            }
            return null;
        }

        String useFrame(int x, int y, int z) {
            ItemFrame f = frameAt(x, y, z);
            if (f == null) {
                note("use frame " + x + "," + y + "," + z, "no frame");
                return "no frame";
            }
            String r = pat().interactOn(f, InteractionHand.MAIN_HAND, Vec3.ZERO).toString();
            note("use frame " + x + "," + y + "," + z, r);
            return r;
        }

        String hitFrame(int x, int y, int z) {
            ItemFrame f = frameAt(x, y, z);
            if (f == null) {
                note("hit frame " + x + "," + y + "," + z, "no frame");
                return "no frame";
            }
            pat().attack(f);
            note("hit frame " + x + "," + y + "," + z, "done");
            return "done";
        }

        /**
         * Pat moving: the game's own movement of an entity ({@code Entity.move}, collisions, steps, landing) by the delta to
         * its new position in the case's frame, then its look. Raw movement packets are refused by the server's checks at
         * walking speed (B740's finding, seen again here: "Invalid move player packet received"), so the probe moves Pat on
         * the server as the packet handler would after its checks.
         */
        void move(double x, double y, double z, float yaw, float pitch, boolean onGround) {
            Vec3 w = v(x, y, z);
            ServerPlayer p = pat();
            Vec3 delta = w.subtract(p.position());
            p.move(net.minecraft.world.entity.MoverType.PLAYER, delta);
            // then what the server does with a client's movement after moving it: the ground flag the client sends and
            // the fall check (landing, fall damage and its game event)
            p.setOnGroundWithMovement(onGround, delta);
            checkFall(p, delta, onGround);
            p.setYRot(yaw(yaw));
            p.setYHeadRot(yaw(yaw));
            p.setXRot(pitch);
        }

        /** Emits a game event straight through the level's public method (the source's event of D21 by its name). */
        void emit(Holder<GameEvent> event, double x, double y, double z, Entity source) {
            level.gameEvent(event, v(x, y, z), new GameEvent.Context(source, null));
        }
    }

    // --- the driver ---------------------------------------------------------------------------------------------------

    /** A job the driver plays: {@link #start} at the start of every server tick until it returns true. */
    interface Job {
        boolean start(Driver d);

        default void end(Driver d) {}
    }

    /** The data of one run of a case, in the case's frame. */
    static final class Run {
        int place;
        int turn;
        final JsonArray events = new JsonArray();
        final TreeMap<String, JsonArray> watch = new TreeMap<>();
        final JsonArray entities = new JsonArray();
        final JsonArray pat = new JsonArray();
        final JsonArray sounds = new JsonArray();
        final TreeMap<String, JsonArray> notes = new TreeMap<>();

        JsonObject data() {
            JsonObject o = new JsonObject();
            o.add("events", events);
            JsonObject w = new JsonObject();
            watch.forEach(w::add);
            o.add("watch", w);
            o.add("entities", entities);
            o.add("pat", pat);
            o.add("sounds", sounds);
            JsonObject n = new JsonObject();
            notes.forEach(n::add);
            o.add("notes", n);
            return o;
        }
    }

    static final class Driver {
        private static Driver instance;
        final MinecraftServer server;
        final ServerLevel level;
        final Deque<Job> jobs = new ArrayDeque<>();
        Client pat;
        Client ears;
        private Job cur;
        long serverTick;
        final int[] cursor = {0, 0};

        // the running case
        Ctx ctx;
        Run run;
        long t0;
        boolean stepping;
        int minX, minY, minZ, maxX, maxY, maxZ;
        final List<ChunkPos> forced = new ArrayList<>();
        final List<Ear> ears_ = new ArrayList<>();
        final List<net.minecraft.world.level.gameevent.GameEventListenerRegistry> registries = new ArrayList<>();
        final Set<String> seenThisTick = new HashSet<>();
        long seenTick = -1;
        final Map<String, String> lastWatch = new HashMap<>();
        String lastEntities = "";
        String lastPat = "";
        final Map<String, String> lastNote = new HashMap<>();

        private Driver(MinecraftServer server) {
            this.server = server;
            this.level = server.overworld();
        }

        static synchronized Driver get(MinecraftServer server) {
            if (instance == null || instance.server != server) {
                Driver driver = new Driver(server);
                instance = driver;
                ServerTickEvents.START_SERVER_TICK.register(s -> {
                    if (s == driver.server) driver.start();
                });
                ServerTickEvents.END_SERVER_TICK.register(s -> {
                    if (s == driver.server) driver.end();
                });
                driver.command("gamerule random_tick_speed 0");
                driver.command("gamerule advance_time false");
                driver.command("gamerule advance_weather false");
                driver.command("gamerule send_command_feedback false");
                driver.command("gamerule command_block_output false");
                driver.command("gamerule spawn_mobs false");
                driver.command("difficulty peaceful");
                driver.command("weather clear");
                driver.command("time set 1000");
                driver.command("tick sprint 100000000");
            }
            return instance;
        }

        synchronized void submit(Job job) {
            jobs.add(job);
        }

        void command(String line) {
            server.getCommands().performPrefixedCommand(server.createCommandSourceStack().withSuppressedOutput(), line);
        }

        BlockState parse(String text) {
            try {
                return BlockStateParser.parseForBlock(level.registryAccess().lookupOrThrow(Registries.BLOCK), text, true)
                        .blockState();
            } catch (Exception e) {
                throw new IllegalArgumentException("block " + text + ": " + e.getMessage(), e);
            }
        }

        void start() {
            serverTick++;
            if (pat == null) {
                pat = new Client(server, level, "Pat", GameType.CREATIVE);
                ears = new Client(server, level, "Ears", GameType.SPECTATOR);
            }
            if (cur == null) {
                synchronized (this) {
                    cur = jobs.poll();
                }
                if (cur == null) return;
            }
            try {
                if (cur.start(this)) {
                    cur = null;
                }
            } catch (RuntimeException e) {
                log("job failed: " + e);
                e.printStackTrace();
                cur = null;
            }
        }

        void end() {
            if (pat != null) {
                pat.tick();
                ears.tick();
            }
            if (cur != null) cur.end(this);
        }

        // ---- the case runs ----

        /** Clears the run's place, forces its chunks, resets Pat and Ears. */
        void prepare(Case c, int place, int turn) {
            int[] base = PLACES[place];
            int width = Math.max(c.hi[0] - c.lo[0], c.hi[2] - c.lo[2]) + 1;
            BlockPos origin = new BlockPos(base[0] + cursor[place] + width + 4, base[1], base[2]);
            cursor[place] += 2 * width + GAP + 8;
            ctx = new Ctx(this, origin, TURNS[turn], turn, c);
            lampState = 0;
            run = new Run();
            run.place = place;
            run.turn = turn;
            BlockPos a = ctx.p(c.lo[0], c.lo[1], c.lo[2]);
            BlockPos b = ctx.p(c.hi[0], c.hi[1], c.hi[2]);
            minX = Math.min(a.getX(), b.getX());
            maxX = Math.max(a.getX(), b.getX());
            minY = Math.min(a.getY(), b.getY());
            maxY = Math.max(a.getY(), b.getY());
            minZ = Math.min(a.getZ(), b.getZ());
            maxZ = Math.max(a.getZ(), b.getZ());
            for (int cx = (minX - 32) >> 4; cx <= (maxX + 32) >> 4; cx++) {
                for (int cz = (minZ - 32) >> 4; cz <= (maxZ + 32) >> 4; cz++) {
                    level.setChunkForced(cx, cz, true);
                    forced.add(new ChunkPos(cx, cz));
                }
            }
            BlockState floor = parse(c.floor);
            for (int x = minX - 2; x <= maxX + 2; x++) {
                for (int z = minZ - 2; z <= maxZ + 2; z++) {
                    for (int y = origin.getY() - 3; y <= maxY + 2; y++) {
                        BlockState s = y >= origin.getY() ? Blocks.AIR.defaultBlockState()
                                : y == origin.getY() - 1 ? floor : Blocks.DIRT.defaultBlockState();
                        level.setBlock(new BlockPos(x, y, z), s, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
                    }
                }
            }
            killEntities();
            command("time set " + c.time);
            command("weather clear");
            command("difficulty " + c.difficulty);
            ServerPlayer p = pat.player();
            p.closeContainer();
            p.getInventory().clearContent();
            p.setGameMode(c.mode);
            p.setShiftKeyDown(false);
            p.connection.handlePlayerInput(new ServerboundPlayerInputPacket(Input.EMPTY));
            p.setSprinting(false);
            p.setHealth(p.getMaxHealth());
            p.getFoodData().setFoodLevel(20);
            p.getFoodData().setSaturation(5f);
            p.setDeltaMovement(Vec3.ZERO);
            p.resetFallDistance();
            p.removeAllEffects();
            if (c.pat == null) {
                command(String.format(Locale.ROOT, "tp Pat %d %d %d 0 0", origin.getX(), origin.getY() + 60, origin.getZ()));
            } else {
                Vec3 w = ctx.v(c.pat[0], c.pat[1], c.pat[2]);
                command(String.format(Locale.ROOT, "tp Pat %.4f %.4f %.4f %.1f %.1f", w.x, w.y, w.z, ctx.yaw(c.patYaw),
                        c.patPitch));
            }
            Vec3 e = ctx.v((c.lo[0] + c.hi[0]) / 2.0, 6, (c.lo[2] + c.hi[2]) / 2.0);
            command(String.format(Locale.ROOT, "tp Ears %.4f %.4f %.4f", e.x, e.y, e.z));
        }

        void killEntities() {
            for (Entity e : level.getEntities((Entity) null, new AABB(minX - 6, minY - 6, minZ - 6, maxX + 7, maxY + 12,
                    maxZ + 7), x -> !(x instanceof Player))) {
                e.discard();
            }
        }

        boolean warmed;

        /** 0: no readiness lamps yet; 1: lamps placed and told; 2: ready. */
        int lampState;

        /**
         * Whether the case's area runs scheduled block ticks. The chunks' ticking flags were not enough: freshly loaded
         * chunks reported ticking while a comparator beside a turned frame did not update for 100 ticks or more. So two
         * lit redstone lamps without power are set above the box, one in each chunk column it spans and two at opposite corners, and told of a neighbour change; the
         * area is ready once both have gone out by their scheduled tick, and the lamps are then removed (before the
         * build, so nothing of them is in a run).
         */
        boolean ticking() {
            for (ChunkPos p : forced) {
                if (!level.shouldTickBlocksAt(p.pack())) return false;
            }
            if (!level.isPositionEntityTicking(new BlockPos(minX, minY, minZ))
                    || !level.isPositionEntityTicking(new BlockPos(maxX, maxY, maxZ))) {
                return false;
            }
            // One lamp in every chunk column the box spans (B1184, 26.4 run B180: with lamps at two corners only, the
            // middle chunks of a long box still had no scheduled ticks for some 60 ticks).
            List<BlockPos> lamps = new ArrayList<>();
            for (int cx = minX >> 4; cx <= maxX >> 4; cx++) {
                for (int cz = minZ >> 4; cz <= maxZ >> 4; cz++) {
                    int x = Math.max(minX, Math.min(maxX, (cx << 4) + 8));
                    int z = Math.max(minZ, Math.min(maxZ, (cz << 4) + 8));
                    lamps.add(new BlockPos(x, maxY + 2, z));
                }
            }
            lamps.add(new BlockPos(minX - 1, maxY + 2, minZ - 1));
            lamps.add(new BlockPos(maxX + 1, maxY + 2, maxZ + 1));
            if (lampState == 2) return true;
            if (lampState == 0) {
                BlockState lit = Blocks.REDSTONE_LAMP.defaultBlockState()
                        .setValue(net.minecraft.world.level.block.RedstoneLampBlock.LIT, true);
                for (BlockPos l : lamps) {
                    level.setBlock(l, lit, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
                    level.neighborChanged(l, Blocks.AIR, null);
                }
                lampState = 1;
                return false;
            }
            for (BlockPos l : lamps) {
                BlockState st = level.getBlockState(l);
                if (st.is(Blocks.REDSTONE_LAMP) && st.getValue(net.minecraft.world.level.block.RedstoneLampBlock.LIT)) {
                    return false;
                }
            }
            for (BlockPos l : lamps) {
                level.setBlock(l, Blocks.AIR.defaultBlockState(), Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
            }
            lampState = 2;
            return true;
        }

        void build(Case c) {
            int m = c.margin + 16;
            for (int sx = (minX - m) >> 4; sx <= (maxX + m) >> 4; sx++) {
                for (int sz = (minZ - m) >> 4; sz <= (maxZ + m) >> 4; sz++) {
                    for (int sy = (minY - m) >> 4; sy <= (maxY + m) >> 4; sy++) {
                        BlockPos centre = new BlockPos(SectionPos.sectionToBlockCoord(sx) + 8,
                                SectionPos.sectionToBlockCoord(sy) + 8, SectionPos.sectionToBlockCoord(sz) + 8);
                        var registry = level.getChunkAt(centre).getListenerRegistry(sy);
                        Ear ear = new Ear(this, centre);
                        registry.register(ear);
                        ears_.add(ear);
                        registries.add(registry);
                    }
                }
            }
            t0 = serverTick + c.settle;
            ctx.placed.clear();
            c.build.build(ctx);
            for (BlockPos p : ctx.placed) {
                BlockState s = level.getBlockState(p);
                BlockState u = Block.updateFromNeighbourShapes(s, level, p);
                if (u != s) level.setBlock(p, u, Block.UPDATE_ALL);
            }
            for (BlockPos p : ctx.placed) level.neighborChanged(p, Blocks.AIR, null);
            // Pat as a client after its teleport: standing where it is
            if (c.pat != null) {
                Vec3 w = ctx.v(c.pat[0], c.pat[1], c.pat[2]);
                ServerPlayer p = pat.player();
                p.setOnGround(true);
            }
        }

        int tick() {
            return (int) (serverTick - t0);
        }

        void heard(Holder<GameEvent> event, GameEvent.Context context, Vec3 pos) {
            if (run == null || ctx == null) return;
            int m = ctx.c.margin;
            if (pos.x < minX - m || pos.x > maxX + 1 + m || pos.y < minY - m || pos.y > maxY + 1 + m || pos.z < minZ - m
                    || pos.z > maxZ + 1 + m) {
                return;
            }
            Entity src = context.sourceEntity();
            String source = src == null ? "-" : src instanceof ServerPlayer sp ? sp.getScoreboardName()
                    : id(src.getType().builtInRegistryHolder());
            String key = id(event) + "|" + pos + "|" + (src == null ? -1 : src.getId());
            if (seenTick != serverTick) {
                seenTick = serverTick;
                seenThisTick.clear();
            }
            if (!seenThisTick.add(key)) return;
            JsonArray e = new JsonArray();
            e.add(tick());
            e.add(stepping ? "step" : "tick");
            e.add(id(event));
            e.add(vec(ctx.back(pos)));
            e.add(source);
            BlockState affected = context.affectedState();
            e.add(affected == null ? JsonNullValue() : new JsonPrimitive(stateText(ctx.backState(affected))));
            run.events.add(e);
        }

        static JsonElement JsonNullValue() {
            return com.google.gson.JsonNull.INSTANCE;
        }

        void note(String key, String value) {
            if (run == null) return;
            JsonArray a = run.notes.computeIfAbsent(key, k -> new JsonArray());
            JsonArray e = new JsonArray();
            e.add(tick());
            e.add(value);
            a.add(e);
        }

        /** At the end of every tick of a run: watched blocks, entities, Pat, sounds. */
        void record() {
            int t = tick();
            for (int[] w : ctx.c.watch) {
                BlockPos p = ctx.p(w[0], w[1], w[2]);
                String key = w[0] + "," + w[1] + "," + w[2];
                StringBuilder v = new StringBuilder(stateText(ctx.backState(level.getBlockState(p))));
                BlockEntity be = level.getBlockEntity(p);
                if (be instanceof SculkSensorBlockEntity s) v.append(" freq=").append(s.getLastVibrationFrequency());
                if (be instanceof ComparatorBlockEntity cb) v.append(" out=").append(cb.getOutputSignal());
                String now = v.toString();
                if (!now.equals(lastWatch.get(key))) {
                    lastWatch.put(key, now);
                    JsonArray e = new JsonArray();
                    e.add(t);
                    e.add(now);
                    run.watch.computeIfAbsent(key, k -> new JsonArray()).add(e);
                }
            }
            List<String> ents = new ArrayList<>();
            for (Entity e : level.getEntities((Entity) null, new AABB(minX - 3, minY - 3, minZ - 3, maxX + 4, maxY + 8,
                    maxZ + 4), x -> !(x instanceof Player))) {
                ents.add(describe(e));
            }
            java.util.Collections.sort(ents);
            String now = String.join("; ", ents);
            if (!now.equals(lastEntities)) {
                lastEntities = now;
                JsonArray e = new JsonArray();
                e.add(t);
                e.add(now);
                run.entities.add(e);
            }
            ServerPlayer p = pat.player();
            ItemStack hand = p.getMainHandItem();
            String ps = String.format(Locale.ROOT, "%s hand=%s food=%d health=%.1f shift=%s",
                    vec(ctx.back(p.position())), hand.isEmpty() ? "-" : id(hand.getItem().builtInRegistryHolder()) + "x"
                            + hand.getCount(), p.getFoodData().getFoodLevel(), p.getHealth(), p.isShiftKeyDown());
            if (!ps.equals(lastPat)) {
                lastPat = ps;
                JsonArray e = new JsonArray();
                e.add(t);
                e.add(ps);
                run.pat.add(e);
            }
            for (Packet<?> packet : ears.received) {
                String sid = null;
                Vec3 at = null;
                if (packet instanceof ClientboundSoundPacket s) {
                    sid = s.getSound().getRegisteredName();
                    at = new Vec3(s.getX(), s.getY(), s.getZ());
                } else if (packet instanceof ClientboundSoundEntityPacket s) {
                    sid = s.getSound().getRegisteredName();
                    Entity src = level.getEntity(s.getId());
                    at = src == null ? null : src.position();
                }
                if (sid == null) continue;
                // only sounds of the case's place (a sound of the previous place can still arrive at its first tick)
                if (at != null && (at.x < minX - 32 || at.x > maxX + 33 || at.z < minZ - 32 || at.z > maxZ + 33)) continue;
                JsonArray e = new JsonArray();
                e.add(t);
                e.add(sid.startsWith("minecraft:") ? sid.substring(10) : sid);
                if (at != null) e.add(vec(ctx.back(at)));
                run.sounds.add(e);
            }
            ears.received.clear();
        }

        String describe(Entity e) {
            String type = id(e.getType().builtInRegistryHolder());
            if (e instanceof ItemFrame f) {
                ItemStack item = f.getItem();
                return type + " at " + ctx.backPos(f.getPos()) + " facing " + ctx.backDir(f.getDirection()).getName()
                        + " item " + (item.isEmpty() ? "-" : id(item.getItem().builtInRegistryHolder()) + "x" + item.getCount())
                        + " rotation " + f.getRotation();
            }
            if (e instanceof ItemEntity it) {
                ItemStack item = it.getItem();
                return type + " " + id(item.getItem().builtInRegistryHolder()) + "x" + item.getCount();
            }
            if (e instanceof LivingEntity l) {
                return type + (l.isDeadOrDying() ? " dead" : "") ;
            }
            return type;
        }

        void finishRun() {
            for (int i = 0; i < ears_.size(); i++) registries.get(i).unregister(ears_.get(i));
            ears_.clear();
            registries.clear();
            killEntities();
            for (ChunkPos p : forced) level.setChunkForced(p.x(), p.z(), false);
            forced.clear();
            lastWatch.clear();
            lastEntities = "";
            lastPat = "";
            ctx = null;
            ServerPlayer p = pat.player();
            p.closeContainer();
            p.setShiftKeyDown(false);
            p.connection.handlePlayerInput(new ServerboundPlayerInputPacket(Input.EMPTY));
            p.setSprinting(false);
            p.stopUsingItem();
        }
    }

    /** Plays one case at both places in each of its turns, then hands the runs over. */
    static final class CaseJob implements Job {
        final Case c;
        final Consumer<List<Run>> done;
        final List<int[]> order = new ArrayList<>();
        final List<Run> runs = new ArrayList<>();
        int index = -1;
        int state;
        long readyAt;

        CaseJob(Case c, Consumer<List<Run>> done) {
            this.c = c;
            this.done = done;
            for (int place = 0; place < 2; place++) {
                for (Rotation r : c.turns) {
                    int turn = java.util.Arrays.asList(TURNS).indexOf(r);
                    order.add(new int[] {place, turn});
                }
            }
        }

        @Override
        public boolean start(Driver d) {
            if (state == 0) {
                index++;
                if (index >= order.size()) {
                    done.accept(runs);
                    return true;
                }
                d.prepare(c, order.get(index)[0], order.get(index)[1]);
                // the server's first run waits longer: in a first trial its scheduled block ticks were not run for the
                // first 145 ticks after the build (a warm-up of the freshly started server, not of the case)
                readyAt = d.serverTick + (d.warmed ? LOAD_TICKS : 400);
                d.warmed = true;
                state = 1;
                return false;
            }
            if (state == 1) {
                if (d.serverTick < readyAt || !d.ticking()) return false;
                if (Math.floorMod(d.level.getGameTime() + c.settle, 20) != PHASE) return false;
                d.build(c);
                state = 2;
                return false;
            }
            int t = d.tick();
            if (t > c.end) {
                runs.add(d.run);
                d.run = null;
                d.finishRun();
                state = 0;
                return false;
            }
            if (t >= 0) {
                d.stepping = true;
                try {
                    c.step.step(d.ctx, t);
                } finally {
                    d.stepping = false;
                }
            }
            return false;
        }

        @Override
        public void end(Driver d) {
            if (state == 2 && d.ctx != null && d.run != null) d.record();
        }
    }

    /** A case's result: its runs compared; the distinct outcomes with the runs that gave each. */
    static JsonObject result(Case c, List<Run> runs) {
        JsonObject o = new JsonObject();
        o.addProperty("name", c.name);
        o.addProperty("about", c.about);
        o.addProperty("mode", c.mode.getName());
        JsonArray turns = new JsonArray();
        for (Rotation r : c.turns) turns.add(java.util.Arrays.asList(TURNS).indexOf(r) * 90);
        o.add("turns", turns);
        if (c.turnsWhy != null) o.addProperty("turnsWhy", c.turnsWhy);
        o.addProperty("runs", runs.size());
        Map<String, JsonObject> variants = new LinkedHashMap<>();
        Map<String, JsonArray> who = new LinkedHashMap<>();
        Map<String, double[]> spread = new LinkedHashMap<>();
        for (Run r : runs) {
            JsonObject data = r.data();
            // sound packets carry positions in eighths of a block, so a turned run's positions can differ by an eighth:
            // runs are compared without the sounds' positions, and the largest difference is kept per variant
            JsonObject keyData = data.deepCopy();
            if (keyData.has("sounds")) {
                for (var e : keyData.getAsJsonArray("sounds")) {
                    if (e.getAsJsonArray().size() > 2) e.getAsJsonArray().remove(2);
                }
            }
            String key = keyData.toString();
            variants.putIfAbsent(key, data);
            double[] sp = spread.computeIfAbsent(key, k -> new double[1]);
            JsonObject first = variants.get(key);
            if (first.has("sounds") && data.has("sounds")) {
                JsonArray a = first.getAsJsonArray("sounds");
                JsonArray b = data.getAsJsonArray("sounds");
                for (int i = 0; i < Math.min(a.size(), b.size()); i++) {
                    if (a.get(i).getAsJsonArray().size() < 3 || b.get(i).getAsJsonArray().size() < 3) continue;
                    JsonArray pa = a.get(i).getAsJsonArray().get(2).getAsJsonArray();
                    JsonArray pb = b.get(i).getAsJsonArray().get(2).getAsJsonArray();
                    for (int k = 0; k < 3; k++) {
                        sp[0] = Math.max(sp[0], Math.abs(pa.get(k).getAsDouble() - pb.get(k).getAsDouble()));
                    }
                }
            }
            JsonArray w = who.computeIfAbsent(key, k -> new JsonArray());
            w.add((r.place == 0 ? "A" : "B") + r.turn * 90);
        }
        o.addProperty("sameInEveryRun", variants.size() == 1);
        JsonArray vs = new JsonArray();
        for (Map.Entry<String, JsonObject> e : variants.entrySet()) {
            JsonObject v = new JsonObject();
            v.add("runs", who.get(e.getKey()));
            v.addProperty("soundPositionSpread", r3(spread.get(e.getKey())[0]));
            v.add("data", e.getValue());
            vs.add(v);
        }
        o.add("variants", vs);
        return o;
    }

    /** Plays the cases one after another (each at both places and its turns) and writes {@code cases-<subject>.json}. */
    /**
     * Runs {@code check} at the end of every server tick until it returns true, then lets the test pass. The helper's
     * own per-tick hook registers a callback for every tick up to the test's timeout, which the framework walks each
     * tick (quadratic over a long test), so the probe uses a server tick listener instead.
     */
    /**
     * The server's fall check after a move, by whichever public method the target has: 26.3's
     * {@code ServerPlayer.doCheckFallDamage(dx, dy, dz, onGround)} or 26.4's
     * {@code Entity.updateFallDistanceAndCheckFallDamageForClientControlledEntity(delta, onGround)} (signatures by javap).
     */
    static void checkFall(ServerPlayer p, Vec3 delta, boolean onGround) {
        try {
            java.lang.reflect.Method m = p.getClass().getMethod("doCheckFallDamage", double.class, double.class, double.class,
                    boolean.class);
            m.invoke(p, delta.x, delta.y, delta.z, onGround);
            return;
        } catch (NoSuchMethodException e) {
            // 26.4 below
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        try {
            java.lang.reflect.Method m = p.getClass().getMethod("updateFallDistanceAndCheckFallDamageForClientControlledEntity",
                    Vec3.class, boolean.class);
            m.invoke(p, delta, onGround);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    static void untilDone(GameTestHelper helper, java.util.function.BooleanSupplier check) {
        MinecraftServer server = helper.getLevel().getServer();
        boolean[] over = {false};
        ServerTickEvents.END_SERVER_TICK.register(s -> {
            if (over[0] || s != server) return;
            if (check.getAsBoolean()) {
                over[0] = true;
                helper.succeed();
            }
        });
    }

    static void playCases(GameTestHelper helper, String subject, List<Case> cases) {
        Driver d = Driver.get(helper.getLevel().getServer());
        Map<String, JsonObject> results = new LinkedHashMap<>();
        int[] pending = {cases.size()};
        long started = System.nanoTime();
        for (Case c : cases) {
            d.submit(new CaseJob(c, runs -> {
                results.put(c.name, result(c, runs));
                pending[0]--;
                log(subject + ": " + c.name + " done (" + runs.size() + " runs, "
                        + (results.get(c.name).get("sameInEveryRun").getAsBoolean() ? "same" : "DIFFERS") + ")");
            }));
        }
        untilDone(helper, () -> {
            if (pending[0] != 0) return false;
            pending[0] = -1;
            JsonObject root = new JsonObject();
            root.addProperty("target", target());
            root.addProperty("subject", subject);
            root.addProperty("seconds", Math.round((System.nanoTime() - started) / 1e9));
            JsonArray all = new JsonArray();
            results.values().forEach(all::add);
            root.add("cases", all);
            write("cases-" + subject + ".json", root);
            return true;
        });
    }

    static UUID unused() {
        return UUID.randomUUID();
    }

    static boolean isGlow(ItemFrame f) {
        return f instanceof GlowItemFrame;
    }
}
