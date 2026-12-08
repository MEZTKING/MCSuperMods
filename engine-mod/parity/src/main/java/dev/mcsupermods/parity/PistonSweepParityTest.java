package dev.mcsupermods.parity;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.block.state.properties.DoubleBlockHalf;
import net.minecraft.world.level.block.piston.PistonMovingBlockEntity;
import net.minecraft.world.level.block.state.properties.PistonType;
import net.minecraft.world.level.levelgen.structure.BoundingBox;
import net.minecraft.world.phys.AABB;

/**
 * The registry sweep on the real game (ADR 0138 D9, plan brief B1086): every block of the server's block registry, in
 * its default state, is pushed by a piston, pulled by an extended sticky piston and dragged by a slime block a piston
 * pushes, as the B1076 spike's sweep did ({@code docs/reference/spikes/b1076/spike-src/mod/b900/B1076Sweep.java}, R30),
 * and what happens is compared with what the target's facts say ({@code TargetFacts.redstone.pistons.sweep}), read
 * from the file the parity build's {@code pistonSweepFacts} task writes from the targets
 * ({@code fixtures/redstone-parity/write_sweep.ts}; {@code MSM_PISTON_SWEEP}). Any block that behaves otherwise, any
 * block of the registry the facts do not name and any block the facts name that the registry lacks fails the test, so
 * a new target's facts are checked, not trusted.
 *
 * <p>Each try has a place of its own, cleared first as the spike's (air above, grass for the floor row, dirt under it,
 * eleven blocks along the push and nine across, nothing beyond), its block placed without updates (both halves of a door, the head of a bed), and two ticks later
 * the trigger at the start of a tick: a redstone block behind the piston, or taken away behind the sticky piston. Over
 * the next eight ticks the block is looked for at the end of every tick, standing or carried by a moving block (x
 * east; y 0 stands on the floor):
 * <ul>
 *   <li>{@code push}: a piston facing east at (0,0,0), the block at (1,0,0). Moves if it is seen at (2,0,0); breaks if
 *   the piston extended without it; stays if the piston did not extend.</li>
 *   <li>{@code pull}: an extended sticky piston at (0,0,0), its head at (1,0,0), a redstone block behind it, the block
 *   at (2,0,0); the redstone block taken away. Moves if it is seen at (1,0,0); else stays (also when it popped off,
 *   R30).</li>
 *   <li>{@code slimePull}: a piston facing east at (0,0,0), a slime block at (1,0,0) on obsidian, the block at (1,0,-1)
 *   north of the slime, on obsidian. Moves if it is seen at (2,0,-1); else stays (also when it popped off).</li>
 * </ul>
 * Air, cave air and void air are not tried, nor soul fire, which does not stand on grass (the facts' {@code notTried}).
 * The project blocks of the redstone fixture jar ({@code b900:*}, and one {@code b1076:t_<type>} block of each of the
 * runtime's block types, with {@code msm_runtime} beside it) are checked against the facts' {@code project} part by
 * their type. Blocks of any other namespace are counted and left alone.
 *
 * <p>The tries run side by side in {@value #LANES_X} by {@value #LANES_Z} places, {@value #SPACING_X} and
 * {@value #SPACING_Z} blocks apart (farther than a calibrated sculk sensor hears), far from the GameTests. Run with
 * {@code --gametest-filter msm_parity_tests:piston_sweep_parity_test_*} (the parity build's {@code pistonSweepParity}).
 */
public class PistonSweepParityTest {
    static final String FILE_ENV = "MSM_PISTON_SWEEP";
    static final int MAX_TICKS = 40_000;
    static final String[] MODES = {"push", "pull", "slimePull"};
    static final int ORIGIN_X = -4096;
    static final int ORIGIN_Y = 100;
    static final int ORIGIN_Z = -4096;
    static final int LANES_X = 6;
    static final int LANES_Z = 6;
    static final int SPACING_X = 48;
    static final int SPACING_Z = 32;
    /**
     * The cleared ground of a place, as the spike's sweep cleared it: x from {@value #WEST} to {@value #EAST}, z from
     * -{@value #FLOOR_Z} to {@value #FLOOR_Z}, with nothing beyond (the spike's flat world had its ground far below).
     * A slime or honey block on this floor pulls the grass under it and the short row it pushes, so it moves (R30).
     */
    static final int WEST = -4;
    static final int EAST = 6;
    static final int FLOOR_Z = 4;
    /** The ring round the floor put back to air before each try, wider than water runs (seven blocks). */
    static final int RING = 8;
    /** Ticks from forcing the places' chunks to the first try, at the least. */
    static final int LOAD_TICKS = 20;
    /** Ticks from placing the block to the trigger, and from the trigger to the reading (the spike's). */
    static final int PLACE_TICKS = 2;
    static final int WATCH_TICKS = 8;

    @GameTest(maxTicks = MAX_TICKS)
    public void checksEveryBlockAgainstTheFacts(GameTestHelper helper) {
        String file = System.getenv(FILE_ENV);
        helper.assertTrue(file != null && !file.isBlank(), FILE_ENV + " is not set; run the parity build's"
                + " pistonSweepParity task");
        JsonObject facts;
        try {
            facts = JsonParser.parseString(Files.readString(Path.of(file), StandardCharsets.UTF_8)).getAsJsonObject();
        } catch (IOException e) {
            throw new IllegalStateException(file + ": " + e, e);
        }
        JsonObject vanilla = facts.getAsJsonObject("vanilla");
        JsonObject project = facts.getAsJsonObject("project");
        Set<String> notTried = new HashSet<>();
        for (JsonElement e : facts.getAsJsonArray("notTried")) notTried.add(e.getAsString());

        List<String> problems = new ArrayList<>();
        Map<String, JsonObject> expected = new TreeMap<>();
        Set<String> registry = new HashSet<>();
        int skipped = 0;
        int others = 0;
        Sweeper sweeper = new Sweeper(helper.getLevel().getServer());
        for (Block block : BuiltInRegistries.BLOCK) {
            Identifier key = BuiltInRegistries.BLOCK.getKey(block);
            String id = key.getNamespace().equals("minecraft") ? key.getPath() : key.toString();
            registry.add(id);
            JsonObject want;
            if (key.getNamespace().equals("minecraft")) {
                if (notTried.contains(id)) {
                    skipped++;
                    continue;
                }
                want = vanilla.has(id) ? vanilla.getAsJsonObject(id) : null;
                if (want == null) {
                    problems.add(id + ": in the registry, not in the facts");
                    continue;
                }
            } else if (project.has(id)) {
                want = project.getAsJsonObject(id);
            } else {
                others++;
                continue;
            }
            expected.put(id, want);
            for (String mode : MODES) sweeper.submit(new Try(block, id, mode));
        }
        for (String id : vanilla.keySet()) {
            if (!registry.contains(id)) problems.add(id + ": in the facts, not in the registry");
        }
        for (String id : notTried) {
            if (!registry.contains(id)) problems.add(id + ": not tried by the facts, not in the registry");
        }
        for (String id : project.keySet()) {
            if (!registry.contains(id)) problems.add(id + ": a project block of the fixture jar not registered");
        }
        int tries = sweeper.queued();
        int blocks = expected.size();
        int skippedBlocks = skipped;
        int otherBlocks = others;
        long started = System.nanoTime();
        String target = facts.get("target").getAsString();
        boolean[] reported = {false};
        helper.onEachTick(() -> {
            if (!sweeper.done() || reported[0]) return;
            reported[0] = true;
            Map<String, Map<String, String>> measured = sweeper.results();
            Map<String, Map<String, Integer>> counts = new TreeMap<>();
            int same = 0;
            for (Map.Entry<String, JsonObject> e : expected.entrySet()) {
                Map<String, String> got = measured.get(e.getKey());
                List<String> off = new ArrayList<>();
                for (String mode : MODES) {
                    String want = e.getValue().get(mode).getAsString();
                    String was = got == null ? "not tried" : got.getOrDefault(mode, "not tried");
                    counts.computeIfAbsent(mode, m -> new TreeMap<>()).merge(was, 1, Integer::sum);
                    if (!want.equals(was)) off.add(mode + " " + was + " (the facts: " + want + ")");
                }
                if (off.isEmpty()) {
                    same++;
                } else {
                    problems.add(e.getKey() + ": " + String.join(", ", off));
                }
            }
            log(String.format(Locale.ROOT, "%s: %d blocks tried (%d tries) in %.1f s, %d not tried, %d of other"
                    + " namespaces left alone; %s", target, blocks, tries, (System.nanoTime() - started) / 1e9,
                    skippedBlocks, otherBlocks, counts));
            log(target + ": " + same + " of " + blocks + " blocks as the facts say; " + problems.size() + " problem(s)"
                    + (problems.isEmpty() ? "" : ": " + String.join("; ", problems)));
            helper.assertTrue(problems.isEmpty(), "the real game differs from pistons.sweep (" + target + "): "
                    + String.join("; ", problems.subList(0, Math.min(problems.size(), 12)))
                    + (problems.size() > 12 ? "; and " + (problems.size() - 12) + " more" : ""));
            helper.succeed();
        });
    }

    static void log(String line) {
        System.out.println("[msm piston sweep] " + line);
    }

    /** One block tried one way. */
    record Try(Block block, String id, String mode) {}

    /** A place where tries run one after another. */
    static final class Lane {
        final BlockPos origin;
        Try cur;
        int phase;
        long at;
        boolean placed;
        boolean seenMoved;
        boolean extended;
        boolean slimeMoved;

        Lane(BlockPos origin) {
            this.origin = origin;
        }

        BlockPos r(int x, int y, int z) {
            return origin.offset(x, y, z);
        }
    }

    /**
     * Runs the queued tries in the lanes from the server's own tick events: placing and triggering at the start of a
     * server tick (as the spike's sweep did), looking at the end of every tick.
     */
    static final class Sweeper {
        private final ServerLevel level;
        private final Deque<Try> tries = new ArrayDeque<>();
        private final List<Lane> lanes = new ArrayList<>();
        private final List<ChunkPos> forced = new ArrayList<>();
        private final Map<String, Map<String, String>> results = new TreeMap<>();
        private long tick;
        private boolean ready;
        private boolean finished;
        private int queued;

        Sweeper(MinecraftServer server) {
            this.level = server.overworld();
            for (int i = 0; i < LANES_X; i++) {
                for (int j = 0; j < LANES_Z; j++) {
                    lanes.add(new Lane(new BlockPos(ORIGIN_X + i * SPACING_X, ORIGIN_Y, ORIGIN_Z + j * SPACING_Z)));
                }
            }
            int x0 = ORIGIN_X + WEST;
            int x1 = ORIGIN_X + (LANES_X - 1) * SPACING_X + EAST;
            int z0 = ORIGIN_Z - FLOOR_Z;
            int z1 = ORIGIN_Z + (LANES_Z - 1) * SPACING_Z + FLOOR_Z;
            for (int cx = x0 >> 4; cx <= x1 >> 4; cx++) {
                for (int cz = z0 >> 4; cz <= z1 >> 4; cz++) {
                    level.setChunkForced(cx, cz, true);
                    forced.add(new ChunkPos(cx, cz));
                }
            }
            level.getServer().getCommands().performPrefixedCommand(
                    level.getServer().createCommandSourceStack().withSuppressedOutput(), "gamerule random_tick_speed 0");
            ServerTickEvents.START_SERVER_TICK.register(s -> {
                if (s == level.getServer() && !finished) start();
            });
            ServerTickEvents.END_SERVER_TICK.register(s -> {
                if (s == level.getServer() && !finished) end();
            });
        }

        void submit(Try one) {
            tries.add(one);
            queued++;
        }

        int queued() {
            return queued;
        }

        boolean done() {
            return finished;
        }

        Map<String, Map<String, String>> results() {
            return results;
        }

        void start() {
            tick++;
            if (!ready) {
                if (tick < LOAD_TICKS) return;
                for (ChunkPos p : forced) {
                    if (!level.shouldTickBlocksAt(p.pack())) return;
                }
                for (Lane lane : lanes) {
                    if (!level.isPositionEntityTicking(lane.origin)) return;
                }
                ready = true;
                log("places ready after " + tick + " ticks; " + queued + " tries in " + lanes.size() + " places");
            }
            boolean busy = false;
            for (Lane lane : lanes) {
                if (lane.cur != null && lane.phase == 1 && tick >= lane.at) trigger(lane);
                if (lane.cur != null && lane.phase == 2 && tick >= lane.at) read(lane);
                if (lane.cur == null && !tries.isEmpty()) place(lane, tries.poll());
                busy |= lane.cur != null;
            }
            if (!busy && tries.isEmpty()) {
                finished = true;
                for (ChunkPos p : forced) level.setChunkForced(p.x(), p.z(), false);
            }
        }

        void end() {
            if (!ready) return;
            for (Lane lane : lanes) {
                if (lane.cur == null || lane.phase != 2) continue;
                Block block = lane.cur.block();
                switch (lane.cur.mode()) {
                    case "push" -> {
                        lane.seenMoved |= holds(lane.r(2, 0, 0), block);
                        BlockState base = level.getBlockState(lane.r(0, 0, 0));
                        lane.extended |= base.hasProperty(BlockStateProperties.EXTENDED)
                                && base.getValue(BlockStateProperties.EXTENDED);
                    }
                    case "pull" -> lane.seenMoved |= holds(lane.r(1, 0, 0), block);
                    default -> {
                        lane.seenMoved |= holds(lane.r(2, 0, -1), block);
                        lane.slimeMoved |= holds(lane.r(2, 0, 0), Blocks.SLIME_BLOCK);
                    }
                }
            }
        }

        /**
         * Whether the block stands at {@code p} or is being carried there (a moving block holding it): a carried block
         * moved, even one that drops at once where it lands (a wall fan with nothing behind it), as the spike's tracer
         * saw it set there.
         */
        boolean holds(BlockPos p, Block block) {
            BlockState state = level.getBlockState(p);
            if (state.getBlock() == block) return true;
            return state.is(Blocks.MOVING_PISTON) && level.getBlockEntity(p) instanceof PistonMovingBlockEntity moving
                    && moving.getMovedState().getBlock() == block;
        }

        void set(BlockPos p, BlockState s) {
            level.setBlock(p, s, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
        }

        /** Clears the place, sets the piston up for the try's mode and places the block without updates. */
        void place(Lane lane, Try one) {
            lane.cur = one;
            lane.placed = false;
            lane.seenMoved = false;
            lane.extended = false;
            lane.slimeMoved = false;
            for (int x = WEST; x <= EAST; x++) {
                for (int z = -FLOOR_Z; z <= FLOOR_Z; z++) {
                    for (int y = -2; y <= 5; y++) {
                        set(lane.r(x, y, z), y >= 0 ? Blocks.AIR.defaultBlockState()
                                : y == -1 ? Blocks.GRASS_BLOCK.defaultBlockState() : Blocks.DIRT.defaultBlockState());
                    }
                }
            }
            // Water a try leaves (a waterlogged block that popped) runs past the floor; the ring is put back to air.
            for (int x = WEST - RING; x <= EAST + RING; x++) {
                for (int z = -FLOOR_Z - RING; z <= FLOOR_Z + RING; z++) {
                    if (x >= WEST && x <= EAST && z >= -FLOOR_Z && z <= FLOOR_Z) continue;
                    for (int y = -RING; y <= 5; y++) {
                        BlockPos p = lane.r(x, y, z);
                        if (!level.getBlockState(p).isAir()) set(p, Blocks.AIR.defaultBlockState());
                    }
                }
            }
            BlockPos o = lane.origin;
            // A tick the last try scheduled (that water's flow) would otherwise run on this try's block: a waterlogged
            // wall fan then spreads its own water and drops before the piston pulls it.
            BoundingBox box = new BoundingBox(o.getX() + WEST - RING, o.getY() - RING, o.getZ() - FLOOR_Z - RING,
                    o.getX() + EAST + RING, o.getY() + 5, o.getZ() + FLOOR_Z + RING);
            level.getBlockTicks().clearArea(box);
            level.getFluidTicks().clearArea(box);
            for (Entity e : level.getEntities((Entity) null, new AABB(o.getX() + WEST - 2, o.getY() - 3,
                    o.getZ() - FLOOR_Z - 2, o.getX() + EAST + 3, o.getY() + 8, o.getZ() + FLOOR_Z + 3),
                    e -> !(e instanceof Player))) {
                e.discard();
            }
            BlockPos at;
            switch (one.mode()) {
                case "push" -> {
                    set(lane.r(0, 0, 0), Blocks.PISTON.defaultBlockState()
                            .setValue(BlockStateProperties.FACING, Direction.EAST));
                    at = lane.r(1, 0, 0);
                }
                case "pull" -> {
                    set(lane.r(-1, 0, 0), Blocks.REDSTONE_BLOCK.defaultBlockState());
                    set(lane.r(0, 0, 0), Blocks.STICKY_PISTON.defaultBlockState()
                            .setValue(BlockStateProperties.FACING, Direction.EAST)
                            .setValue(BlockStateProperties.EXTENDED, true));
                    set(lane.r(1, 0, 0), Blocks.PISTON_HEAD.defaultBlockState()
                            .setValue(BlockStateProperties.FACING, Direction.EAST)
                            .setValue(BlockStateProperties.PISTON_TYPE, PistonType.STICKY));
                    at = lane.r(2, 0, 0);
                }
                default -> {
                    set(lane.r(0, 0, 0), Blocks.PISTON.defaultBlockState()
                            .setValue(BlockStateProperties.FACING, Direction.EAST));
                    set(lane.r(1, -1, 0), Blocks.OBSIDIAN.defaultBlockState());
                    set(lane.r(1, -1, -1), Blocks.OBSIDIAN.defaultBlockState());
                    set(lane.r(1, 0, 0), Blocks.SLIME_BLOCK.defaultBlockState());
                    at = lane.r(1, 0, -1);
                }
            }
            placeWhole(at, one.block().defaultBlockState());
            lane.at = tick + PLACE_TICKS;
            lane.phase = 1;
        }

        /** Places the block whole: the upper half of a two-high block, the head of a bed. */
        void placeWhole(BlockPos p, BlockState s) {
            set(p, s);
            if (s.hasProperty(BlockStateProperties.DOUBLE_BLOCK_HALF)
                    && s.getValue(BlockStateProperties.DOUBLE_BLOCK_HALF) == DoubleBlockHalf.LOWER) {
                set(p.above(), s.setValue(BlockStateProperties.DOUBLE_BLOCK_HALF, DoubleBlockHalf.UPPER));
            }
            if (s.hasProperty(BlockStateProperties.BED_PART) && s.hasProperty(BlockStateProperties.HORIZONTAL_FACING)
                    && s.getValue(BlockStateProperties.BED_PART) == BedPart.FOOT) {
                Direction f = s.getValue(BlockStateProperties.HORIZONTAL_FACING);
                set(p.relative(f), s.setValue(BlockStateProperties.BED_PART, BedPart.HEAD));
            }
        }

        BlockPos where(Lane lane) {
            return switch (lane.cur.mode()) {
                case "push" -> lane.r(1, 0, 0);
                case "pull" -> lane.r(2, 0, 0);
                default -> lane.r(1, 0, -1);
            };
        }

        /** Two ticks after placing: whether the block still stands, then the redstone block set or taken away. */
        void trigger(Lane lane) {
            lane.placed = level.getBlockState(where(lane)).getBlock() == lane.cur.block();
            if (lane.cur.mode().equals("pull")) {
                level.setBlock(lane.r(-1, 0, 0), Blocks.AIR.defaultBlockState(), Block.UPDATE_ALL);
            } else {
                level.setBlock(lane.r(-1, 0, 0), Blocks.REDSTONE_BLOCK.defaultBlockState(), Block.UPDATE_ALL);
            }
            lane.at = tick + WATCH_TICKS;
            lane.phase = 2;
        }

        /** Eight ticks after the trigger: the outcome, as the spike's sweep read it (a pop counts as staying). */
        void read(Lane lane) {
            Try one = lane.cur;
            String outcome;
            if (!lane.placed) {
                outcome = "unplaced";
            } else {
                outcome = switch (one.mode()) {
                    case "push" -> lane.seenMoved ? "moves" : lane.extended ? "breaks" : "stays";
                    case "pull" -> lane.seenMoved ? "moves" : "stays";
                    default -> !lane.slimeMoved ? "blocks" : lane.seenMoved ? "moves" : "stays";
                };
            }
            results.computeIfAbsent(one.id(), k -> new TreeMap<>()).put(one.mode(), outcome);
            lane.cur = null;
            lane.phase = 0;
        }
    }
}
