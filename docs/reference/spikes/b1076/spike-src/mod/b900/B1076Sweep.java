package b900;

import com.google.gson.GsonBuilder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.Rotation;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.block.state.properties.DoubleBlockHalf;
import net.minecraft.world.phys.AABB;

/**
 * B1076 spike (throwaway), R30: the registry sweep. Every block of the server's block registry, in its default state
 * (a two-block block placed whole), is pushed by a piston, pulled by a sticky piston and dragged by a slime block that a
 * piston pushes, each in a place of its own cleared before the try; the outcome is read from the block changes the
 * tracer saw (`Level.setBlock`), not from any method of the block. Behaviour by observation only.
 *
 * <p>Layouts (x east; y 0 stands on the grass floor at y -1; the trigger at the start of a tick):
 * <ul>
 *   <li>push: piston facing east at (0,0,0), the block at (1,0,0); a redstone block set at (-1,0,0). Moves if the block
 *   appears at (2,0,0); breaks if the piston extends without it; stays if the piston does not extend.</li>
 *   <li>pull: an extended sticky piston at (0,0,0) with its head at (1,0,0) and a redstone block at (-1,0,0), the block at
 *   (2,0,0); the redstone block removed. Moves if the block appears at (1,0,0); stays if it is still at (2,0,0).</li>
 *   <li>slimePull: piston facing east at (0,0,0), a slime block at (1,0,0) on obsidian, the block at (1,0,-1) north of
 *   the slime, on obsidian; a redstone block set at (-1,0,0). Moves if the block appears at (2,0,-1); stays if it is
 *   left where it was; blocks if the slime does not move.</li>
 * </ul>
 */
final class B1076Sweep {
    static final String[] MODES = {"push", "pull", "slimePull"};
    static boolean on;
    static String outFile;
    static List<Block> blocks;
    static int idx;
    static int mode;
    static int state;
    static long at;
    static boolean placedOk;
    static String placedState;
    static final Map<String, Map<String, Object>> RESULTS = new TreeMap<>();
    static final BlockPos SO = new BlockPos(150, 4, 150);

    static boolean active() {
        return on;
    }

    static void start(String file) {
        outFile = file;
        blocks = new ArrayList<>();
        for (Block b : BuiltInRegistries.BLOCK) {
            blocks.add(b);
        }
        idx = 0;
        mode = 0;
        state = 0;
        RESULTS.clear();
        on = true;
        B900Spike.say("sweep of " + blocks.size() + " blocks");
    }

    static BlockPos r(int x, int y, int z) {
        return SO.offset(x, y, z);
    }

    static void set(ServerLevel level, BlockPos p, BlockState s) {
        level.setBlock(p, s, 2 | 16);
    }

    /** Places the block whole: the upper half of a two-high block, the head of a bed. */
    static void placeWhole(ServerLevel level, BlockPos p, BlockState s) {
        set(level, p, s);
        if (s.hasProperty(BlockStateProperties.DOUBLE_BLOCK_HALF) && s.getValue(BlockStateProperties.DOUBLE_BLOCK_HALF) == DoubleBlockHalf.LOWER) {
            set(level, p.above(), s.setValue(BlockStateProperties.DOUBLE_BLOCK_HALF, DoubleBlockHalf.UPPER));
        }
        if (s.hasProperty(BlockStateProperties.BED_PART) && s.hasProperty(BlockStateProperties.HORIZONTAL_FACING)
                && s.getValue(BlockStateProperties.BED_PART) == BedPart.FOOT) {
            Direction f = s.getValue(BlockStateProperties.HORIZONTAL_FACING);
            set(level, p.relative(f), s.setValue(BlockStateProperties.BED_PART, BedPart.HEAD));
        }
    }

    static void tick(MinecraftServer server) throws Exception {
        ServerLevel level = server.overworld();
        if (idx >= blocks.size()) {
            finish();
            return;
        }
        Block block = blocks.get(idx);
        String id = B900Spike.blockId(block);
        String m = MODES[mode];
        if (state == 0) {
            B900Spike.REC = false;
            // clear: air above, grass for the floor row, dirt under it
            for (int x = -4; x <= 6; x++) {
                for (int z = -4; z <= 4; z++) {
                    for (int y = -2; y <= 5; y++) {
                        set(level, r(x, y, z), y >= 0 ? Blocks.AIR.defaultBlockState() : y == -1 ? Blocks.GRASS_BLOCK.defaultBlockState()
                                : Blocks.DIRT.defaultBlockState());
                    }
                }
            }
            for (Entity en : level.getEntities((Entity) null, new AABB(SO.getX() - 6, SO.getY() - 3, SO.getZ() - 6, SO.getX() + 8, SO.getY() + 8, SO.getZ() + 6), x -> !(x instanceof Player))) {
                en.discard();
            }
            BlockState def = block.defaultBlockState();
            BlockPos at0;
            switch (m) {
                case "push" -> {
                    set(level, r(0, 0, 0), Blocks.PISTON.defaultBlockState().setValue(BlockStateProperties.FACING, Direction.EAST));
                    at0 = r(1, 0, 0);
                }
                case "pull" -> {
                    set(level, r(-1, 0, 0), Blocks.REDSTONE_BLOCK.defaultBlockState());
                    set(level, r(0, 0, 0), Blocks.STICKY_PISTON.defaultBlockState().setValue(BlockStateProperties.FACING, Direction.EAST)
                            .setValue(BlockStateProperties.EXTENDED, true));
                    set(level, r(1, 0, 0), Blocks.PISTON_HEAD.defaultBlockState().setValue(BlockStateProperties.FACING, Direction.EAST)
                            .setValue(BlockStateProperties.PISTON_TYPE, net.minecraft.world.level.block.state.properties.PistonType.STICKY));
                    at0 = r(2, 0, 0);
                }
                default -> {
                    set(level, r(0, 0, 0), Blocks.PISTON.defaultBlockState().setValue(BlockStateProperties.FACING, Direction.EAST));
                    set(level, r(1, -1, 0), Blocks.OBSIDIAN.defaultBlockState());
                    set(level, r(1, -1, -1), Blocks.OBSIDIAN.defaultBlockState());
                    set(level, r(1, 0, 0), Blocks.SLIME_BLOCK.defaultBlockState());
                    at0 = r(1, 0, -1);
                }
            }
            B900Spike.ORIGIN = SO;
            B900Spike.ROT = Rotation.NONE;
            B900Spike.INV = Rotation.NONE;
            B900Spike.minX = SO.getX() - 4;
            B900Spike.maxX = SO.getX() + 6;
            B900Spike.minY = SO.getY() - 2;
            B900Spike.maxY = SO.getY() + 5;
            B900Spike.minZ = SO.getZ() - 4;
            B900Spike.maxZ = SO.getZ() + 4;
            B900Spike.EVENTS = new ArrayList<>();
            B900Spike.t0 = B900Spike.serverTick;
            try {
                placeWhole(level, at0, def);
            } catch (Exception e) {
                B900Spike.say("place error " + id + " " + e);
            }
            B900Spike.REC = true;
            at = B900Spike.serverTick + 2;
            state = 1;
            return;
        }
        BlockPos at0 = m.equals("push") ? r(1, 0, 0) : m.equals("pull") ? r(2, 0, 0) : r(1, 0, -1);
        if (state == 1) {
            if (B900Spike.serverTick < at) {
                return;
            }
            BlockState now = level.getBlockState(at0);
            placedOk = now.getBlock() == block;
            placedState = B900Spike.str(now);
            B900Spike.EVENTS = new ArrayList<>();
            if (m.equals("pull")) {
                level.setBlock(r(-1, 0, 0), Blocks.AIR.defaultBlockState(), 3);
            } else {
                level.setBlock(r(-1, 0, 0), Blocks.REDSTONE_BLOCK.defaultBlockState(), 3);
            }
            at = B900Spike.serverTick + 8;
            state = 2;
            return;
        }
        if (state == 2) {
            if (B900Spike.serverTick < at) {
                return;
            }
            B900Spike.REC = false;
            boolean air = block.defaultBlockState().isAir();
            String outcome;
            if (air) {
                outcome = "air";
            } else if (!placedOk) {
                outcome = "unplaced";
            } else if (m.equals("push")) {
                boolean moved = seen(2, 0, 0, id);
                boolean ext = seenText(0, 0, 0, "extended=true");
                outcome = moved ? "moves" : ext ? "breaks" : "stays";
            } else if (m.equals("pull")) {
                boolean moved = seen(1, 0, 0, id);
                boolean still = level.getBlockState(at0).getBlock() == block;
                outcome = moved ? "moves" : still ? "stays" : "breaks";
            } else {
                boolean slime = seen(2, 0, 0, "minecraft:slime_block");
                boolean moved = seen(2, 0, -1, id);
                boolean still = level.getBlockState(at0).getBlock() == block;
                outcome = !slime ? "blocks" : moved ? "moves" : still ? "stays" : "breaks";
            }
            Map<String, Object> one = RESULTS.computeIfAbsent(id, k -> new LinkedHashMap<>());
            one.put(m, outcome);
            if (!placedOk && !air) {
                one.put(m + "Placed", placedState);
            }
            mode++;
            if (mode >= MODES.length) {
                mode = 0;
                idx++;
                if (idx % 100 == 0) {
                    B900Spike.say("sweep " + idx + " of " + blocks.size());
                }
            }
            state = 0;
        }
    }

    /** Whether the tracer saw the block `id` set at the relative position during the try. */
    static boolean seen(int x, int y, int z, String id) {
        for (Object[] e : B900Spike.EVENTS) {
            if (!"set".equals(e[2]) || e[3] == null) {
                continue;
            }
            int[] p = (int[]) e[3];
            String st = (String) e[4];
            if (p[0] == x && p[1] == y && p[2] == z && (st.equals(id) || st.startsWith(id + "["))) {
                return true;
            }
        }
        return false;
    }

    static boolean seenText(int x, int y, int z, String text) {
        for (Object[] e : B900Spike.EVENTS) {
            if (!"set".equals(e[2]) || e[3] == null) {
                continue;
            }
            int[] p = (int[]) e[3];
            if (p[0] == x && p[1] == y && p[2] == z && ((String) e[4]).contains(text)) {
                return true;
            }
        }
        return false;
    }

    static void finish() throws Exception {
        on = false;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("count", RESULTS.size());
        Map<String, Map<String, Integer>> counts = new TreeMap<>();
        for (Map<String, Object> one : RESULTS.values()) {
            for (String m : MODES) {
                counts.computeIfAbsent(m, k -> new TreeMap<>()).merge(String.valueOf(one.get(m)), 1, Integer::sum);
            }
        }
        out.put("counts", counts);
        out.put("blocks", RESULTS);
        Files.writeString(Path.of(outFile), new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(out));
        B900Spike.say("SWEEPDONE " + RESULTS.size());
    }
}
