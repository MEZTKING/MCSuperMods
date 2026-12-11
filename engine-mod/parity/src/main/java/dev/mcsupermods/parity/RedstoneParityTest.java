package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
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
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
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
import net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket;
import net.minecraft.network.protocol.game.ServerboundChunkBatchReceivedPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerInputPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.decoration.ItemFrame;
import net.minecraft.world.entity.player.Input;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * Redstone parity (ADR 0138 D2, plan brief B909): the builds of {@code fixtures/redstone-parity} played on the real
 * game, their block traces compared with {@code expectations.json}, which the same test writes in its record mode.
 * {@code @msm/sim}'s {@code test/redstone-parity.test.ts} plays the same builds through the signal engine and compares
 * its own trace with the file, tick for tick.
 *
 * <p>The method is the B900 spike's ({@code docs/reference/spikes/b900}), without its Mixins: each case is cleared
 * into a box of its own far from the GameTests (a grass floor at y -1 over dirt, air above), its build placed block by
 * block with updates at the start of a server tick ({@code settle} ticks before its first step, tick 0), its setup
 * lines run, every placed block told of its neighbours once, then its steps played at the start of their ticks by a
 * stand-in player, {@code Pat} (the spike's: a real {@link ServerPlayer} on a vanilla {@code Connection} in a Netty
 * {@code EmbeddedChannel}, in creative mode, holding redstone dust as the spike's did (or what a case's setup line
 * puts in its hand), ticked at the end of every
 * server tick as a client would tick it, parked looking south before each case). A step uses a block (from two
 * blocks above it, looking at the used face), stands on one or steps off, places or breaks a block, runs a command,
 * drops items, closes a screen, or hangs and turns an item frame (RL9; the spike's summon line was refused); since
 * B1186 (ADR 0138 D24 as amended) the stand-in also hangs a frame by hand (sneaking), uses and hits one, drops an item
 * or an arrow straight down and hurts or kills a mob, as the B1184 probe drove him (R41 to R55). At the
 * end of every tick the box is read and every block that differs from the end of the tick before is the trace of that
 * tick: the state a block was left in, written as the spike wrote it (the id without {@code minecraft:}, the
 * properties sorted, {@code air} for air); the build tick names every block of the build,
 * even one that dropped at once (a part placed before the block that holds it). Blocks only (RL1); the order of changes
 * inside a tick is not part of it (RL5). Cases run one after another, each at its own place.
 *
 * <p>Every case is built when the world's game time puts its tick 0 at the same phase of 20 ticks
 * ({@link #PHASE}), so a daylight detector, which looks at the sky when the game time is a multiple of 20, looks in the
 * same ticks on every run (RL2): during tick 0's level tick the game time is a multiple of 20. The world's time of day
 * is set to 1000 before each case (no daylight cycle; a case may set it), random ticks and weather are off and the
 * difficulty is peaceful, as in the spike, and no mob spawns by itself ({@code spawn_mobs}, B1191b).
 *
 * <p>Tests: {@code plays_vanilla_cases} (the B900 spike's vanilla cases, the three RL9 cases, the B1076 spike's
 * kept cases (B1086; recorded here, not by the spike's tracer) and the showroom's 29 contraptions) and
 * {@code plays_project_blocks} (R18: the four cases of the spike's project blocks, {@code b900:*},
 * whose content is the fixture jar's {@code msm/} files, run by the MSM runtime); since B1214 a third,
 * {@code plays_dispense_behaviours}, on a game with dispense behaviours only. {@code MSM_REDSTONE_FIXTURE} names the
 * fixture folder, {@code MSM_REDSTONE_TARGET} the target ({@code mc-26.3}); without {@code MSM_REDSTONE_UPDATE} each
 * case's trace is compared exactly with the file (only at {@code compareOnly} positions where a case lists them: the
 * tripwire trap's hooks and dispenser, RL4). With it (the task's {@code -PupdateRedstoneParity}) every case is played
 * twice, the first run written and any case whose two runs differ reported. Run with
 * {@code --gametest-filter msm_parity_tests:redstone_parity_test_*}.
 */
public class RedstoneParityTest {
    static final String FIXTURE_ENV = "MSM_REDSTONE_FIXTURE";
    static final String TARGET_ENV = "MSM_REDSTONE_TARGET";
    static final String UPDATE_ENV = "MSM_REDSTONE_UPDATE";
    static final int FORMAT = 1;
    static final int MAX_TICKS = 80_000;
    /** The game time at the start of a case's tick 0, modulo 20 (its level tick then runs at a multiple of 20). */
    static final int PHASE = 19;
    /**
     * Where the cases are played: one after another eastwards from x {@value #ORIGIN_X}, each box
     * {@value #GAP} blocks from the one before, so no case stands where another stood.
     */
    static final int ORIGIN_X = 4096;
    static final int ORIGIN_Y = 100;
    static final int ORIGIN_Z = 4096;
    static final int GAP = 48;
    /** Ticks from forcing a case's chunks to its build, at the least. */
    static final int LOAD_TICKS = 20;
    static final String PAT = "Pat";
    /** The stand-in's rotation when parked ({@code yaw pitch}): south, level. */
    static final String PARKED = "0 0";
    static final String R18 = "R18";
    /** A player's attack that kills any mob of the cases ({@code attack} with {@code kill}; the B1184 probe's 100). */
    static final float KILL_DAMAGE = 100f;

    @GameTest(maxTicks = MAX_TICKS)
    public void playsVanillaCases(GameTestHelper helper) {
        List<JsonObject> cases = new ArrayList<>();
        for (JsonObject one : readCases(helper, "cases.json")) {
            if (!R18.equals(one.get("group").getAsString())) cases.add(one);
        }
        cases.addAll(readCases(helper, "contraptions.json"));
        play(helper, "vanilla", cases);
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void playsProjectBlocks(GameTestHelper helper) {
        helper.assertTrue(BuiltInRegistries.BLOCK.containsKey(Identifier.fromNamespaceAndPath("b900", "emitter")),
                "the project block b900:emitter is not registered; run with the redstone fixture jar and msm_runtime");
        List<JsonObject> cases = new ArrayList<>();
        for (JsonObject one : readCases(helper, "cases.json")) {
            if (R18.equals(one.get("group").getAsString())) cases.add(one);
        }
        helper.assertTrue(cases.size() == 4, "expected the four R18 cases, found " + cases.size());
        play(helper, "project blocks", cases);
    }

    /**
     * B1214 (ADR 0149 D4): {@code builds/dispense.json}, a dispenser or dropper with each first-level dispense type,
     * played with the project items of the fixture's {@code targets/<target id>/} folder (in the fixture jar for that
     * version only). A game without the item component {@code minecraft:dispense_behavior} has none of this: the test
     * then plays nothing and says so.
     */
    @GameTest(maxTicks = MAX_TICKS)
    public void playsDispenseBehaviours(GameTestHelper helper) {
        if (!BuiltInRegistries.DATA_COMPONENT_TYPE.containsKey(Identifier.withDefaultNamespace("dispense_behavior"))) {
            log("dispense behaviours: this game has none; builds/dispense.json not played");
            helper.succeed();
            return;
        }
        helper.assertTrue(BuiltInRegistries.ITEM.containsKey(Identifier.fromNamespaceAndPath("b1214", "dropping")),
                "the project item b1214:dropping is not registered; run with the redstone fixture jar of this version"
                        + " (fixtures/redstone-parity/targets/" + target(helper) + "/) and msm_runtime");
        play(helper, "dispense behaviours", readCases(helper, "dispense.json"));
    }

    // --- the tests' side ----------------------------------------------------------------------------------------------

    static Path fixture(GameTestHelper helper) {
        String dir = System.getenv(FIXTURE_ENV);
        helper.assertTrue(dir != null && !dir.isBlank(), FIXTURE_ENV + " is not set; run the parity build's"
                + " redstoneParity task");
        return Path.of(dir);
    }

    static String target(GameTestHelper helper) {
        String target = System.getenv(TARGET_ENV);
        helper.assertTrue(target != null && !target.isBlank(), TARGET_ENV + " is not set; run the parity build's"
                + " redstoneParity task");
        return target;
    }

    static boolean updating() {
        String update = System.getenv(UPDATE_ENV);
        return update != null && !update.isBlank();
    }

    static List<JsonObject> readCases(GameTestHelper helper, String file) {
        Path path = fixture(helper).resolve("builds").resolve(file);
        try {
            JsonObject root = JsonParser.parseString(Files.readString(path, StandardCharsets.UTF_8)).getAsJsonObject();
            List<JsonObject> out = new ArrayList<>();
            for (JsonElement e : root.getAsJsonArray("cases")) out.add(e.getAsJsonObject());
            return out;
        } catch (IOException e) {
            throw new IllegalStateException(path + ": " + e, e);
        }
    }

    /** Queues every case (twice when recording), then checks or writes when all have run. */
    static void play(GameTestHelper helper, String what, List<JsonObject> cases) {
        String target = target(helper);
        boolean update = updating();
        Path expectations = fixture(helper).resolve("expectations.json");
        JsonObject expected = update ? null : readTarget(expectations, target);
        Map<String, Trace> first = new LinkedHashMap<>();
        Map<String, Trace> second = new LinkedHashMap<>();
        int[] pending = {0};
        Driver driver = Driver.get(helper.getLevel().getServer());
        for (int run = 0; run < (update ? 2 : 1); run++) {
            Map<String, Trace> into = run == 0 ? first : second;
            for (JsonObject one : cases) {
                String name = one.get("name").getAsString();
                Integer end = null;
                if (!update) {
                    helper.assertTrue(expected.has(name), "expectations.json has no case " + name + " for " + target
                            + "; run the parity build's redstoneParity task with -PupdateRedstoneParity");
                    end = expected.getAsJsonObject(name).get("end").getAsInt();
                }
                pending[0]++;
                driver.submit(new Job(one, end, trace -> {
                    into.put(name, trace);
                    pending[0]--;
                }));
            }
        }
        long started = System.nanoTime();
        helper.onEachTick(() -> {
            if (pending[0] != 0) return;
            pending[0] = -1;
            log(String.format(Locale.ROOT, "%s: played %d case(s)%s in %.1f s", what, cases.size(),
                    update ? " twice" : "", (System.nanoTime() - started) / 1e9));
            if (update) {
                List<String> varied = new ArrayList<>();
                for (JsonObject one : cases) {
                    String name = one.get("name").getAsString();
                    String difference = first.get(name).firstDifference(second.get(name), compared(one));
                    if (difference != null) varied.add(name + " (" + difference + ")");
                }
                try {
                    writeCases(expectations, target, first);
                } catch (IOException e) {
                    throw new IllegalStateException("expectations.json: " + e, e);
                }
                log("wrote " + target + ": " + first.size() + " case(s); two runs differ in " + varied.size()
                        + (varied.isEmpty() ? "" : ": " + String.join("; ", varied)));
                helper.assertTrue(varied.isEmpty(), "the game ran these cases differently twice: " + String.join("; ",
                        varied));
                helper.succeed();
                return;
            }
            List<String> problems = new ArrayList<>();
            for (JsonObject one : cases) {
                String name = one.get("name").getAsString();
                Trace want = Trace.read(expected.getAsJsonObject(name));
                String difference = want.firstDifference(first.get(name), compared(one));
                if (difference != null) problems.add(name + ": " + difference);
            }
            log("checked " + target + " " + what + ": " + (cases.size() - problems.size()) + " of " + cases.size()
                    + " case(s) as recorded");
            helper.assertTrue(problems.isEmpty(), "the real game differs from expectations.json (" + target + "): "
                    + String.join("; ", problems.subList(0, Math.min(problems.size(), 8)))
                    + (problems.size() > 8 ? "; and " + (problems.size() - 8) + " more" : ""));
            helper.succeed();
        });
    }

    static JsonObject readTarget(Path file, String target) {
        try {
            JsonObject root = JsonParser.parseString(Files.readString(file, StandardCharsets.UTF_8)).getAsJsonObject();
            JsonObject targets = root.getAsJsonObject("targets");
            if (targets == null || !targets.has(target)) {
                throw new IllegalStateException("expectations.json has no target " + target
                        + "; run the parity build's redstoneParity task with -PupdateRedstoneParity");
            }
            return targets.getAsJsonObject(target);
        } catch (IOException e) {
            throw new IllegalStateException(file + ": " + e, e);
        }
    }

    /** Writes this target's cases into the expectations file (sorted keys, two-space indents). */
    static synchronized void writeCases(Path file, String target, Map<String, Trace> traces) throws IOException {
        JsonObject root = Files.isRegularFile(file)
                ? JsonParser.parseString(Files.readString(file, StandardCharsets.UTF_8)).getAsJsonObject()
                : new JsonObject();
        root.addProperty("format", FORMAT);
        root.addProperty("about", "Measured by RedstoneParityTest on the real game (ADR 0138 D2, B909): per target and"
                + " case of builds/, its block trace (for each tick from the build on, the state every block that"
                + " changed in the tick was left in, as the B900 spike wrote it) and its last tick. Rewritten by the"
                + " parity build's redstoneParity task with -PupdateRedstoneParity; never edited by hand.");
        JsonObject targets = root.has("targets") ? root.getAsJsonObject("targets") : new JsonObject();
        JsonObject section = targets.has(target) ? targets.getAsJsonObject(target) : new JsonObject();
        for (Map.Entry<String, Trace> e : traces.entrySet()) section.add(e.getKey(), e.getValue().toJson());
        targets.add(target, section);
        root.add("targets", targets);
        StringBuilder out = new StringBuilder();
        WorldgenParityTest.writeJson(out, root, 0);
        out.append('\n');
        Files.writeString(file, out.toString(), StandardCharsets.UTF_8);
    }

    /** The positions a case is compared at ({@code compareOnly}), or {@code null} for all. */
    static Set<String> compared(JsonObject one) {
        if (!one.has("compareOnly")) return null;
        Set<String> only = new HashSet<>();
        for (JsonElement p : one.getAsJsonArray("compareOnly")) only.add(key(p.getAsJsonArray()));
        return only;
    }

    static String key(JsonArray p) {
        return p.get(0).getAsInt() + "," + p.get(1).getAsInt() + "," + p.get(2).getAsInt();
    }

    static void log(String line) {
        System.out.println("[msm redstone parity] " + line);
    }

    // --- traces -------------------------------------------------------------------------------------------------------

    /** A case's block trace: by tick, the state of every block changed in it; and the last tick read. */
    static final class Trace {
        final TreeMap<Integer, TreeMap<String, String>> ticks = new TreeMap<>();
        int end;

        void note(int tick, String pos, String state) {
            ticks.computeIfAbsent(tick, t -> new TreeMap<>()).put(pos, state);
        }

        JsonObject toJson() {
            JsonObject out = new JsonObject();
            out.addProperty("end", end);
            JsonObject trace = new JsonObject();
            for (Map.Entry<Integer, TreeMap<String, String>> e : ticks.entrySet()) {
                JsonObject tick = new JsonObject();
                e.getValue().forEach(tick::addProperty);
                trace.add(String.valueOf(e.getKey()), tick);
            }
            out.add("trace", trace);
            return out;
        }

        static Trace read(JsonObject json) {
            Trace out = new Trace();
            out.end = json.get("end").getAsInt();
            for (Map.Entry<String, JsonElement> e : json.getAsJsonObject("trace").entrySet()) {
                int tick = Integer.parseInt(e.getKey());
                for (Map.Entry<String, JsonElement> c : e.getValue().getAsJsonObject().entrySet()) {
                    out.note(tick, c.getKey(), c.getValue().getAsString());
                }
            }
            return out;
        }

        /**
         * The first tick at which the two traces leave a compared block in different states, with up to four of its
         * blocks ({@code this} as expected, {@code other} as measured); {@code null} when they agree to the end.
         */
        String firstDifference(Trace other, Set<String> only) {
            if (other == null) return "not played";
            if (other.end != end) return "ended at tick " + other.end + ", expected " + end;
            Map<String, String> a = new HashMap<>();
            Map<String, String> b = new HashMap<>();
            Set<Integer> all = new java.util.TreeSet<>(ticks.keySet());
            all.addAll(other.ticks.keySet());
            for (int tick : all) {
                Map<String, String> mine = ticks.getOrDefault(tick, new TreeMap<>());
                Map<String, String> theirs = other.ticks.getOrDefault(tick, new TreeMap<>());
                a.putAll(mine);
                b.putAll(theirs);
                Set<String> keys = new java.util.TreeSet<>(mine.keySet());
                keys.addAll(theirs.keySet());
                List<String> out = new ArrayList<>();
                for (String k : keys) {
                    if (only != null && !only.contains(k)) continue;
                    String x = a.getOrDefault(k, "(unchanged)");
                    String y = b.getOrDefault(k, "(unchanged)");
                    if (!x.equals(y)) out.add(k + " expected " + x + ", game " + y);
                }
                if (!out.isEmpty()) {
                    return "tick " + tick + ": " + String.join(", ", out.subList(0, Math.min(out.size(), 4)))
                            + (out.size() > 4 ? " and " + (out.size() - 4) + " more" : "");
                }
            }
            return null;
        }
    }

    /** One case to play: its build, the tick to stop after (when checking) and where its trace goes. */
    record Job(JsonObject c, Integer end, Consumer<Trace> done) {
        String name() {
            return c.get("name").getAsString();
        }

        int get(String key, int fallback) {
            return c.has(key) ? c.get(key).getAsInt() : fallback;
        }
    }

    // --- the driver ---------------------------------------------------------------------------------------------------

    /**
     * Plays the queued cases one after another, from the server's own tick events: steps at the start of a server tick
     * (before the levels tick), the stand-in player's client and the box's trace at its end.
     */
    static final class Driver {
        private static Driver instance;
        private final MinecraftServer server;
        private final ServerLevel level;
        private final Deque<Job> jobs = new ArrayDeque<>();
        private Pat pat;
        private Job cur;
        private int state;
        private int cursor = ORIGIN_X;
        private long serverTick;
        private long t0;
        private long readyAt;
        private int lastChange;
        private int lastAt;
        private BlockPos origin = BlockPos.ZERO;
        private int minX, minY, minZ, maxX, maxY, maxZ;
        private final List<ChunkPos> forced = new ArrayList<>();
        private final Map<String, String> last = new HashMap<>();
        /** The build's blocks: the build tick's trace names each of them, even one left as it was (a part that dropped). */
        private final Set<String> built = new HashSet<>();
        private int buildTick;
        private Trace trace;
        private boolean recording;
        private boolean beyondNoted;
        /**
         * Ticks the case being prepared waited only for what {@link #ticking()} asks beyond the tickets
         * ({@code waited}); in how many of them a chunk's entities were not loaded yet ({@code waitedForEntities}) and
         * in how many a chunk's ticking chunk was not made yet ({@code waitedForTicking}).
         */
        private int waited;
        private int waitedForEntities;
        private int waitedForTicking;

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
                // No animal spawns on a case's grass floor by itself (B1191b): a rabbit came into things_lightning's
                // place on a local run, and an animal moving about three blocks from a sculk sensor of vib_distance is
                // what set it off at power 10 after its cooldown on CI (the release run of 1.5.30, attempt 2).
                driver.command("gamerule spawn_mobs false");
                driver.command("gamerule advance_time false");
                driver.command("gamerule advance_weather false");
                driver.command("gamerule send_command_feedback false");
                driver.command("gamerule command_block_output false");
                driver.command("difficulty peaceful");
                driver.command("weather clear");
                driver.command("time set 1000");
            }
            return instance;
        }

        void submit(Job job) {
            jobs.add(job);
        }

        void command(String line) {
            server.getCommands().performPrefixedCommand(server.createCommandSourceStack().withSuppressedOutput(), line);
        }

        // ---- positions ----

        BlockPos abs(JsonArray a) {
            return origin.offset(a.get(0).getAsInt(), a.get(1).getAsInt(), a.get(2).getAsInt());
        }

        String rel(BlockPos p) {
            return (p.getX() - origin.getX()) + "," + (p.getY() - origin.getY()) + "," + (p.getZ() - origin.getZ());
        }

        /** {@code $(x,y,z)} to the block's world position, {@code $c(x,y,z)} to it with commas, {@code $f(x,y,z)} to a point. */
        String sub(String line) {
            Matcher f = Pattern.compile("\\$f\\((-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)\\)").matcher(line);
            StringBuilder fb = new StringBuilder();
            while (f.find()) {
                f.appendReplacement(fb, String.format(Locale.ROOT, "%.4f %.4f %.4f",
                        origin.getX() + Double.parseDouble(f.group(1)), origin.getY() + Double.parseDouble(f.group(2)),
                        origin.getZ() + Double.parseDouble(f.group(3))));
            }
            f.appendTail(fb);
            Matcher c = Pattern.compile("\\$c\\((-?\\d+),(-?\\d+),(-?\\d+)\\)").matcher(fb.toString());
            StringBuilder cb = new StringBuilder();
            while (c.find()) {
                BlockPos p = origin.offset(Integer.parseInt(c.group(1)), Integer.parseInt(c.group(2)),
                        Integer.parseInt(c.group(3)));
                c.appendReplacement(cb, p.getX() + "," + p.getY() + "," + p.getZ());
            }
            c.appendTail(cb);
            Matcher m = Pattern.compile("\\$\\((-?\\d+),(-?\\d+),(-?\\d+)\\)").matcher(cb.toString());
            StringBuilder sb = new StringBuilder();
            while (m.find()) {
                BlockPos p = origin.offset(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)),
                        Integer.parseInt(m.group(3)));
                m.appendReplacement(sb, p.getX() + " " + p.getY() + " " + p.getZ());
            }
            m.appendTail(sb);
            return sb.toString();
        }

        BlockState parse(String text) {
            try {
                return BlockStateParser.parseForBlock(level.registryAccess().lookupOrThrow(Registries.BLOCK), text, true)
                        .blockState();
            } catch (Exception e) {
                throw new IllegalArgumentException("block " + text + ": " + e.getMessage(), e);
            }
        }

        /** A state as the spike's trace writes it: the id without {@code minecraft:}, properties sorted, air as air. */
        static String traceState(BlockState state) {
            if (state.isAir()) return "air";
            String text = BlockStateParser.serialize(state);
            if (text.startsWith("minecraft:")) text = text.substring(10);
            int open = text.indexOf('[');
            if (open < 0) return text;
            String[] pairs = text.substring(open + 1, text.lastIndexOf(']')).split(",");
            java.util.Arrays.sort(pairs);
            return text.substring(0, open) + "[" + String.join(",", pairs) + "]";
        }

        // ---- the tick events ----

        void start() {
            serverTick++;
            if (pat == null) pat = new Pat(server, level);
            try {
                drive();
            } catch (RuntimeException e) {
                log("case " + (cur == null ? "?" : cur.name()) + " failed: " + e);
                e.printStackTrace();
                if (cur != null) {
                    Trace failed = new Trace();
                    failed.end = -1;
                    finish(failed);
                }
            }
        }

        void end() {
            if (pat != null) pat.tick();
            if (recording) {
                int t = (int) (serverTick - t0);
                for (int x = minX; x <= maxX; x++) {
                    for (int y = minY; y <= maxY; y++) {
                        for (int z = minZ; z <= maxZ; z++) {
                            BlockPos p = new BlockPos(x, y, z);
                            String key = rel(p);
                            String now = traceState(level.getBlockState(p));
                            if (!now.equals(last.get(key)) || (t == buildTick && built.contains(key))) {
                                last.put(key, now);
                                trace.note(t, key, now);
                                lastChange = t;
                            }
                        }
                    }
                }
            }
        }

        void drive() {
            if (cur == null) {
                cur = jobs.poll();
                if (cur == null) return;
                prepare();
                return;
            }
            JsonObject c = cur.c();
            int settle = cur.get("settle", 20);
            if (state == 1) {
                if (serverTick < readyAt || !ticking()) return;
                if (Math.floorMod(level.getGameTime() + settle, 20) != PHASE) return;
                if (waited > 0) {
                    log("case " + cur.name() + ": waited " + waited + " tick(s) for its chunks after their tickets"
                            + " were ready (entities not loaded in " + waitedForEntities + ", ticking chunk not made in "
                            + waitedForTicking + ")");
                }
                build(c, settle);
                state = 2;
                return;
            }
            int t = (int) (serverTick - t0);
            boolean over;
            if (cur.end() != null) {
                over = t > cur.end();
            } else {
                int quiet = cur.get("quiet", 100);
                int cap = cur.get("cap", 400);
                over = (t > lastAt && t - Math.max(lastChange, 0) > quiet) || t > cap;
            }
            if (over) {
                trace.end = t - 1;
                finish(trace);
                return;
            }
            for (JsonElement e : c.getAsJsonArray("steps")) {
                JsonObject st = e.getAsJsonObject();
                if (st.get("at").getAsInt() == t) step(st);
            }
        }

        /** Clears the case's place: air in the box and a block round it, grass under it, dirt under that. */
        void prepare() {
            JsonObject c = cur.c();
            JsonArray lo = c.getAsJsonArray("lo");
            JsonArray hi = c.getAsJsonArray("hi");
            origin = new BlockPos(cursor - lo.get(0).getAsInt(), ORIGIN_Y, ORIGIN_Z);
            cursor += hi.get(0).getAsInt() - lo.get(0).getAsInt() + GAP;
            BlockPos a = abs(lo);
            BlockPos b = abs(hi);
            minX = a.getX();
            minY = a.getY();
            minZ = a.getZ();
            maxX = b.getX();
            maxY = b.getY();
            maxZ = b.getZ();
            for (int cx = (minX - 16) >> 4; cx <= (maxX + 16) >> 4; cx++) {
                for (int cz = (minZ - 16) >> 4; cz <= (maxZ + 16) >> 4; cz++) {
                    level.setChunkForced(cx, cz, true);
                    forced.add(new ChunkPos(cx, cz));
                }
            }
            for (int x = minX - 1; x <= maxX + 1; x++) {
                for (int z = minZ - 1; z <= maxZ + 1; z++) {
                    for (int y = minY - 2; y <= maxY + 1; y++) {
                        BlockState s = y >= origin.getY() ? Blocks.AIR.defaultBlockState()
                                : y == origin.getY() - 1 ? Blocks.GRASS_BLOCK.defaultBlockState()
                                        : Blocks.DIRT.defaultBlockState();
                        level.setBlock(new BlockPos(x, y, z), s, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
                    }
                }
            }
            if (!beyondNoted) {
                beyondNoted = true;
                log("beyond the cleared ground (two blocks out, at the floor and under it): " + beyond());
            }
            killEntities();
            pat.reset(this);
            command("time set 1000");
            command("weather clear");
            readyAt = serverTick + LOAD_TICKS;
            waited = 0;
            waitedForEntities = 0;
            waitedForTicking = 0;
            state = 1;
        }

        /**
         * What stands just outside the cleared ground of the case being prepared, at the floor's height and the two
         * below it, logged once a server: the preview's harness takes the world beyond the cleared ground to be air
         * ({@code Placement.floor: 'cleared'}, B1079), which this confirms.
         */
        String beyond() {
            Set<String> seen = new java.util.TreeSet<>();
            for (int y = origin.getY() - 3; y <= origin.getY(); y++) {
                for (BlockPos p : List.of(new BlockPos(minX - 2, y, minZ), new BlockPos(maxX + 2, y, maxZ),
                        new BlockPos(minX, y, minZ - 2), new BlockPos(maxX, y, maxZ + 2))) {
                    seen.add(traceState(level.getBlockState(p)));
                }
            }
            return String.join(", ", seen);
        }

        void killEntities() {
            for (Entity e : level.getEntities((Entity) null, new AABB(minX - 3, minY - 3, minZ - 3, maxX + 4, maxY + 6,
                    maxZ + 4), x -> !(x instanceof Player))) {
                e.discard();
            }
        }

        /**
         * Whether every chunk forced for the case ticks as the game ticks a chunk: its tickets in block and entity
         * ticking range, and also what the game asks of a chunk before it runs anything in it, which comes later and
         * on its own, since the entities are read and the ticking chunk made off the server thread: a block entity
         * ticks only once its chunk's entities are loaded ({@code LevelChunk.isTicking}), a scheduled block tick only
         * once the chunk is ticking with its entities loaded ({@code ServerLevel.isPositionTickingWithEntitiesLoaded}),
         * an entity only once its chunk's entities are loaded and ticking. Before this, only the tickets and two corners
         * were asked, and a case could be built while a chunk of its box was still loading (the 26.3 run of 2026-12-11:
         * {@code piston_movers}' vault, in its last chunk, had its first tick, and so its every-20-ticks check for
         * players, some ticks after the build, and missed the stand-in at tick 0). {@link #waited} counts the ticks a
         * case waited for that alone.
         */
        boolean ticking() {
            for (ChunkPos p : forced) {
                if (!level.shouldTickBlocksAt(p.pack())) return false;
            }
            if (!level.isPositionEntityTicking(new BlockPos(minX, minY, minZ))
                    || !level.isPositionEntityTicking(new BlockPos(maxX, maxY, maxZ))) {
                return false;
            }
            boolean ready = true;
            boolean loaded = true;
            boolean tickingChunks = true;
            for (ChunkPos p : forced) {
                ready &= level.isPositionTickingWithEntitiesLoaded(p.pack()) && level.areEntitiesActuallyLoadedAndTicking(p);
                loaded &= level.areEntitiesLoaded(p.pack());
                tickingChunks &= level.getChunkSource().isPositionTicking(p.pack());
            }
            if (!ready) waited++;
            if (!loaded) waitedForEntities++;
            if (!tickingChunks) waitedForTicking++;
            return ready;
        }

        /** Places the build block by block with updates, fixes shapes, runs the setup, tells each block of its neighbours. */
        void build(JsonObject c, int settle) {
            last.clear();
            for (int x = minX; x <= maxX; x++) {
                for (int y = minY; y <= maxY; y++) {
                    for (int z = minZ; z <= maxZ; z++) {
                        BlockPos p = new BlockPos(x, y, z);
                        last.put(rel(p), traceState(level.getBlockState(p)));
                    }
                }
            }
            trace = new Trace();
            built.clear();
            buildTick = -settle;
            t0 = serverTick + settle;
            lastChange = -settle;
            lastAt = 0;
            for (JsonElement e : c.getAsJsonArray("steps")) lastAt = Math.max(lastAt, e.getAsJsonObject().get("at").getAsInt());
            recording = true;
            List<BlockPos> placed = new ArrayList<>();
            for (JsonElement e : c.getAsJsonArray("build")) {
                JsonArray one = e.getAsJsonArray();
                BlockPos p = abs(one.get(0).getAsJsonArray());
                level.setBlock(p, parse(one.get(1).getAsString()), Block.UPDATE_ALL);
                placed.add(p);
                built.add(rel(p));
            }
            for (BlockPos p : placed) {
                BlockState s = level.getBlockState(p);
                BlockState u = Block.updateFromNeighbourShapes(s, level, p);
                if (u != s) level.setBlock(p, u, Block.UPDATE_ALL);
            }
            if (c.has("setup")) {
                for (JsonElement e : c.getAsJsonArray("setup")) command(sub(e.getAsString()));
            }
            for (BlockPos p : placed) level.neighborChanged(p, Blocks.AIR, null);
        }

        void step(JsonObject st) {
            String d = st.get("do").getAsString();
            switch (d) {
                case "use" -> {
                    BlockPos p = abs(st.getAsJsonArray("pos"));
                    Direction face = Direction.byName(st.has("face") ? st.get("face").getAsString() : "up");
                    // stand two blocks over the used block (a chest counts its openers within reach), looking at the
                    // used face: some uses follow the user's look (a fence gate opens to face the way they look)
                    command("tp " + PAT + " " + (p.getX() + 0.5) + " " + (p.getY() + 2) + " " + (p.getZ() + 0.5) + " "
                            + look(face));
                    ServerPlayer player = pat.player();
                    player.setShiftKeyDown(false);
                    // what the stand-in holds: redstone dust from reset(), or what a setup line gave it (B1076's
                    // vibration cases place stone with `item replace entity Pat weapon.mainhand`)
                    BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(p)
                            .add(Vec3.atLowerCornerOf(face.getUnitVec3i()).scale(0.5)), face, p, false);
                    player.gameMode.useItemOn(player, level, player.getMainHandItem(), InteractionHand.MAIN_HAND, hit);
                }
                case "close" -> pat.player().closeContainer();
                case "place" -> {
                    BlockPos p = abs(st.getAsJsonArray("pos"));
                    BlockState s = Block.updateFromNeighbourShapes(parse(st.get("block").getAsString()), level, p);
                    level.setBlock(p, s, Block.UPDATE_ALL);
                }
                case "break" -> level.destroyBlock(abs(st.getAsJsonArray("pos")), false, null, 512);
                case "cmd" -> command(sub(st.get("cmd").getAsString()));
                case "step_on", "stand" -> {
                    BlockPos p = abs(st.getAsJsonArray("pos"));
                    command("tp " + PAT + " " + (p.getX() + 0.5) + " " + p.getY() + " " + (p.getZ() + 0.5));
                }
                case "step_off" -> pat.park(this);
                case "items" -> {
                    JsonArray a = st.getAsJsonArray("pos");
                    int n = st.get("n").getAsInt();
                    for (int i = 0; i < n; i++) {
                        command(String.format(Locale.ROOT, "summon item %.4f %.4f %.4f {Item:{id:\"minecraft:stone\","
                                + "count:1},PickupDelay:32767,Motion:[0.0,0.0,0.0]}", origin.getX() + a.get(0).getAsDouble(),
                                origin.getY() + a.get(1).getAsDouble(), origin.getZ() + a.get(2).getAsDouble()));
                    }
                }
                case "frame" -> frame(st);
                case "hang_frame" -> hangFrame(st);
                case "use_frame" -> useFrame(st);
                case "hit_frame" -> hitFrame(st);
                case "drop" -> drop(st);
                case "attack" -> attack(st);
                case "probe" -> {}
                default -> throw new IllegalArgumentException("unknown step " + d);
            }
        }

        /**
         * The stand-in's rotation ({@code yaw pitch}) for using {@code face}: looking into the block through that
         * face, or straight down on its top and up at its bottom, looking south. Never left to the stand-in's own look,
         * which a new player takes at random (the 1.5.21 release's failure: the oak fence gate of {@code doors}, used
         * through its west face, opened facing west in about one run in four).
         */
        static String look(Direction face) {
            if (face == Direction.UP) return "0 90";
            if (face == Direction.DOWN) return "0 -90";
            return String.format(Locale.ROOT, "%.1f 0", face.getOpposite().toYRot());
        }

        /** Hangs an item frame in the block at {@code pos} (facing away from the block it hangs on), or changes it. */
        void frame(JsonObject st) {
            BlockPos p = abs(st.getAsJsonArray("pos"));
            ItemFrame frame = null;
            for (ItemFrame one : level.getEntitiesOfClass(ItemFrame.class, new AABB(p).inflate(0.5))) {
                if (one.getPos().equals(p)) frame = one;
            }
            if (frame == null) {
                frame = new ItemFrame(level, p, Direction.byName(st.get("facing").getAsString()));
                level.addFreshEntity(frame);
            }
            if (st.has("item")) {
                Identifier id = Identifier.parse(st.get("item").getAsString());
                frame.setItem(new ItemStack(BuiltInRegistries.ITEM.getValue(id)));
            }
            if (st.has("rotation")) frame.setRotation(st.get("rotation").getAsInt());
        }

        /**
         * Pat hangs an item frame by hand (B1186; the B1184 probe's R41): the frame item ({@code item}, an item frame or
         * a glow item frame) in the hand, sneaking (so a block's own use never takes the click), a click on {@code face}
         * of the block at {@code pos} from two blocks over it, looking into that face; then the hand as it was.
         */
        void hangFrame(JsonObject st) {
            BlockPos p = abs(st.getAsJsonArray("pos"));
            Direction face = Direction.byName(st.get("face").getAsString());
            command("tp " + PAT + " " + (p.getX() + 0.5) + " " + (p.getY() + 2) + " " + (p.getZ() + 0.5) + " "
                    + look(face));
            ServerPlayer player = pat.player();
            ItemStack before = player.getMainHandItem().copy();
            player.setItemInHand(InteractionHand.MAIN_HAND, stack(st.get("item").getAsString()));
            sneak(player, true);
            BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(p)
                    .add(Vec3.atLowerCornerOf(face.getUnitVec3i()).scale(0.5)), face, p, false);
            player.gameMode.useItemOn(player, level, player.getMainHandItem(), InteractionHand.MAIN_HAND, hit);
            sneak(player, false);
            player.setItemInHand(InteractionHand.MAIN_HAND, before);
        }

        /**
         * Pat uses the frame hanging in the cell {@code pos} facing {@code facing} (R42), with {@code hand} in the hand
         * (an empty hand when it is absent), sneaking when {@code sneak} says so; then the hand as it was.
         */
        void useFrame(JsonObject st) {
            ItemFrame frame = frameAt(st);
            if (frame == null) {
                log("case " + cur.name() + ": no frame to use at tick " + st.get("at").getAsInt());
                return;
            }
            ServerPlayer player = pat.player();
            ItemStack before = player.getMainHandItem().copy();
            player.setItemInHand(InteractionHand.MAIN_HAND, st.has("hand") ? stack(st.get("hand").getAsString())
                    : ItemStack.EMPTY);
            boolean sneaking = st.has("sneak") && st.get("sneak").getAsBoolean();
            sneak(player, sneaking);
            player.interactOn(frame, InteractionHand.MAIN_HAND, Vec3.ZERO);
            sneak(player, false);
            player.setItemInHand(InteractionHand.MAIN_HAND, before);
        }

        /** Pat hits the frame in the cell {@code pos} facing {@code facing} (R42), sneaking when {@code sneak} says so. */
        void hitFrame(JsonObject st) {
            ItemFrame frame = frameAt(st);
            if (frame == null) {
                log("case " + cur.name() + ": no frame to hit at tick " + st.get("at").getAsInt());
                return;
            }
            ServerPlayer player = pat.player();
            boolean sneaking = st.has("sneak") && st.get("sneak").getAsBoolean();
            sneak(player, sneaking);
            player.attack(frame);
            sneak(player, false);
        }

        /** The frame hanging in the cell {@code pos} (facing {@code facing} when the step names one), or none. */
        ItemFrame frameAt(JsonObject st) {
            BlockPos p = abs(st.getAsJsonArray("pos"));
            Direction facing = st.has("facing") ? Direction.byName(st.get("facing").getAsString()) : null;
            for (ItemFrame one : level.getEntitiesOfClass(ItemFrame.class, new AABB(p).inflate(0.5))) {
                if (one.isRemoved() || !one.getPos().equals(p)) continue;
                if (facing == null || one.getDirection() == facing) return one;
            }
            return null;
        }

        /**
         * Drops a thing straight down from the point {@code pos} (R50): an item ({@code thing} {@code item}, the item
         * {@code item}, stone when absent) with no motion and no pick-up, or an arrow ({@code arrow}) moving 0.1 a tick
         * down that cannot be picked up, as the B1184 probe summoned them.
         */
        void drop(JsonObject st) {
            JsonArray a = st.getAsJsonArray("pos");
            String at = String.format(Locale.ROOT, "%.4f %.4f %.4f", origin.getX() + a.get(0).getAsDouble(),
                    origin.getY() + a.get(1).getAsDouble(), origin.getZ() + a.get(2).getAsDouble());
            String thing = st.get("thing").getAsString();
            switch (thing) {
                case "item" -> command("summon item " + at + " {Item:{id:\"" + (st.has("item") ? st.get("item")
                        .getAsString() : "minecraft:stone") + "\",count:1},PickupDelay:32767,Motion:[0.0,0.0,0.0]}");
                case "arrow" -> command("summon arrow " + at + " {Motion:[0.0,-0.1,0.0],pickup:0b}");
                default -> throw new IllegalArgumentException("drop " + thing);
            }
        }

        /**
         * Pat attacks the mob standing nearest the point {@code pos} (R49): his own hit, or, with {@code kill}, a
         * player's attack of {@value #KILL_DAMAGE} that kills it, as the B1184 probe hurt and killed its mobs.
         */
        void attack(JsonObject st) {
            JsonArray a = st.getAsJsonArray("pos");
            Vec3 at = new Vec3(origin.getX() + a.get(0).getAsDouble(), origin.getY() + a.get(1).getAsDouble(),
                    origin.getZ() + a.get(2).getAsDouble());
            LivingEntity mob = null;
            for (LivingEntity one : level.getEntitiesOfClass(LivingEntity.class, new AABB(at, at).inflate(1.0),
                    x -> !(x instanceof Player) && x.isAlive())) {
                if (mob == null || one.distanceToSqr(at) < mob.distanceToSqr(at)) mob = one;
            }
            if (mob == null) {
                log("case " + cur.name() + ": no mob to attack at tick " + st.get("at").getAsInt());
                return;
            }
            ServerPlayer player = pat.player();
            if (st.has("kill") && st.get("kill").getAsBoolean()) {
                mob.hurtServer(level, level.damageSources().playerAttack(player), KILL_DAMAGE);
            } else {
                player.attack(mob);
            }
        }

        ItemStack stack(String item) {
            return new ItemStack(BuiltInRegistries.ITEM.getValue(Identifier.parse(item)));
        }

        /** The stand-in sneaks or stands up, as a client says it (its input) and the server keeps it. */
        static void sneak(ServerPlayer player, boolean on) {
            player.connection.handlePlayerInput(new ServerboundPlayerInputPacket(new Input(false, false, false, false,
                    false, on, false)));
            player.setShiftKeyDown(on);
        }

        void finish(Trace done) {
            recording = false;
            Job job = cur;
            // What lives in the case's place at its end (B1191b): only what its steps made; a mob that came by itself
            // would be heard by a sculk sensor or stand on a plate.
            Map<String, Integer> living = new TreeMap<>();
            for (Entity e : level.getEntities((Entity) null, new AABB(minX - 3, minY - 3, minZ - 3, maxX + 4, maxY + 6,
                    maxZ + 4), x -> x instanceof net.minecraft.world.entity.LivingEntity && !(x instanceof Player))) {
                living.merge(net.minecraft.world.entity.EntityType.getKey(e.getType()).toString(), 1, Integer::sum);
            }
            if (!living.isEmpty()) log("case " + job.name() + ": living things in its place at its end: " + living);
            cur = null;
            state = 0;
            killEntities();
            for (ChunkPos p : forced) level.setChunkForced(p.x(), p.z(), false);
            forced.clear();
            pat.park(this);
            job.done().accept(done);
        }
    }

    // --- the stand-in player ------------------------------------------------------------------------------------------

    /** The spike's stand-in, "Pat": a real player whose client the driver plays (answers keep-alives and teleports). */
    static final class Pat {
        private final MinecraftServer server;
        private final EmbeddedChannel channel;

        Pat(MinecraftServer server, ServerLevel level) {
            this.server = server;
            GameProfile profile = new GameProfile(UUIDUtil.createOfflinePlayerUUID(PAT), PAT);
            CommonListenerCookie cookie = CommonListenerCookie.createInitial(profile, false);
            ServerPlayer player = new ServerPlayer(server, level, profile, cookie.clientInformation());
            Connection connection = new Connection(PacketFlow.SERVERBOUND);
            channel = new EmbeddedChannel(connection);
            server.getPlayerList().placeNewPlayer(connection, player, cookie);
            player().connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
            player().setGameMode(GameType.CREATIVE);
            answer();
        }

        ServerPlayer player() {
            ServerPlayer player = server.getPlayerList().getPlayerByName(PAT);
            if (player == null) throw new IllegalStateException("the stand-in " + PAT + " is not online");
            return player;
        }

        /**
         * Before a case: no screen open, redstone dust in the hand and nothing else carried (the spike's stand-in held
         * dust; a case's setup line may give it something else), out of the way over the case's place.
         */
        void reset(Driver driver) {
            ServerPlayer player = player();
            player.closeContainer();
            player.getInventory().clearContent();
            player.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.REDSTONE, 64));
            park(driver);
        }

        /**
         * Out of the way, 40 blocks over the case's place, looking south and level ({@link RedstoneParityTest#PARKED}):
         * a new player looks a random way ({@code LivingEntity}'s constructor) and {@code tp} without a rotation keeps
         * it, so the stand-in starts every case with this look instead.
         */
        void park(Driver driver) {
            driver.command("tp " + PAT + " " + driver.origin.getX() + " " + (driver.origin.getY() + 40) + " "
                    + driver.origin.getZ() + " " + PARKED);
        }

        /** What a client does each tick: its listener's tick, then the answers to what it was sent. */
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
        }

        private static void open(Packet<?> packet, List<Packet<?>> out) {
            if (packet instanceof ClientboundBundlePacket bundle) {
                bundle.subPackets().forEach(p -> open(p, out));
            } else {
                out.add(packet);
            }
        }
    }
}
