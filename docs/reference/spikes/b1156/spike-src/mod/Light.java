package b1156;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.block.state.properties.Half;
import net.minecraft.world.level.block.state.properties.SlabType;

/**
 * TQ3's layouts: each built in the open air at y 120 (sky light 15 above), at its own origin, with normal block updates;
 * block and sky light read through the level's {@code getBrightness} after the light engine has run (40 ticks), as a
 * slice x -8..8, y -6..7 at z 0 of the layout, and, for the lamp and the broken wall, again after the change.
 */
final class Light {
    static final int Y = 120;
    static final int Z = 2000;
    static final List<Map<String, Object>> LAYOUTS = new ArrayList<>();

    record Layout(String name, BlockPos o, List<Object[]> build) {}

    static final List<Layout> ALL = new ArrayList<>();

    static void run(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        ALL.clear();
        int x = 0;
        add(x += 40, "torch_open", l -> { l.set(0, -1, 0, Blocks.STONE); l.set(0, 0, 0, Blocks.TORCH); });
        add(x += 40, "torch_closed_room", Light::room);
        add(x += 40, "glowstone_open", l -> l.set(0, 0, 0, Blocks.GLOWSTONE));
        add(x += 40, "under_glass", l -> { floor(l, 4); roof(l, 4, 4, Blocks.GLASS.defaultBlockState()); l.set(0, 0, 0, Blocks.TORCH); });
        add(x += 40, "under_leaves_1", l -> { floor(l, 4); roof(l, 4, 4, leaves()); l.set(0, 0, 0, Blocks.TORCH); });
        add(x += 40, "under_leaves_2", l -> { floor(l, 4); roof(l, 4, 4, leaves()); roof(l, 5, 4, leaves()); });
        String[] tunnelKinds = {"air", "glass", "stone", "slab_bottom", "slab_top", "slab_double", "stairs_bottom_east", "stairs_bottom_west",
                "stairs_bottom_north", "stairs_top_east", "leaves", "water", "carpet", "snow_layer_1", "snow_layer_8", "fence", "glass_pane",
                "iron_bars", "chest", "farmland", "dirt_path", "soul_sand", "ice", "tinted_glass", "cobweb"};
        for (String k : tunnelKinds) {
            add(x += 40, "tunnel_" + k, l -> tunnel(l, k));
            add(x += 40, "shaft_" + k, l -> shaft(l, k));
        }
        add(x += 40, "water_shaft_deep", l -> {
            for (int y = -12; y <= 0; y++) for (int dx = -1; dx <= 1; dx++) for (int dz = -1; dz <= 1; dz++) {
                if (dx != 0 || dz != 0) l.set(dx, y, dz, Blocks.STONE);
            }
            l.set(0, -13, 0, Blocks.STONE);
            for (int y = -12; y <= 0; y++) l.set(0, y, 0, Blocks.WATER.defaultBlockState());
        });
        add(x += 40, "glowing_project_block", l -> {
            Block b = BuiltInRegistries.BLOCK.getOptional(Identifier.parse("msm_sample_mod:glow_stone")).orElse(null);
            Block s = BuiltInRegistries.BLOCK.getOptional(Identifier.parse("msm_sample_portals:sky_stone")).orElse(null);
            if (b != null) l.set(0, 0, 0, b);
            if (s != null) l.set(0, 0, 6, s);
        });
        add(x += 40, "lamp", l -> { l.set(0, 0, 0, Blocks.REDSTONE_LAMP); });
        add(x += 40, "light_block_7", l -> l.set(0, 0, 0, Blocks.LIGHT.defaultBlockState().setValue(BlockStateProperties.LEVEL, 7)));
        add(x += 40, "light_block_15", l -> l.set(0, 0, 0, Blocks.LIGHT.defaultBlockState().setValue(BlockStateProperties.LEVEL, 15)));
        add(x += 40, "two_sources", l -> {
            l.set(-4, -1, 0, Blocks.STONE); l.set(-4, 0, 0, Blocks.TORCH);
            l.set(4, -1, 0, Blocks.STONE); l.set(4, 0, 0, Blocks.GLOWSTONE);
        });
        add(x += 40, "column_under_roof", l -> { floor(l, 8); roof(l, 6, 4, Blocks.STONE.defaultBlockState()); });
        add(x += 40, "broken_wall", Light::room);
        add(x += 40, "lava_open", l -> { l.set(0, -1, 0, Blocks.STONE); l.set(0, 0, 0, Blocks.LAVA.defaultBlockState()); });

        for (Layout l : ALL) {
            clear(level, l.o());
            for (Object[] b : l.build()) {
                level.setBlock(l.o().offset((int) b[0], (int) b[1], (int) b[2]), (BlockState) b[3], 3);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Object> builds = new LinkedHashMap<>();
        for (Layout l : ALL) {
            List<String> bl = new ArrayList<>();
            for (Object[] b : l.build()) bl.add(b[0] + " " + b[1] + " " + b[2] + " " + b[3]);
            builds.put(l.name(), bl);
        }
        out.put("builds", builds);
        out.put("slice", "rows y 7..-6 (top first), columns x -8..8, at z 0; each cell 'block/sky'");
        Map<String, Object> reads = new LinkedHashMap<>();
        out.put("reads", reads);
        B1156Spike.after(40, () -> {
            for (Layout l : ALL) reads.put(l.name(), slice(level, l.o()));
            Layout lamp = find("lamp");
            Layout broken = find("broken_wall");
            level.setBlock(lamp.o().below(), Blocks.REDSTONE_BLOCK.defaultBlockState(), 3);
            level.setBlock(broken.o().offset(2, 0, 0), Blocks.AIR.defaultBlockState(), 3);
            Map<String, Object> lampReads = new LinkedHashMap<>();
            reads.put("lamp_switched", lampReads);
            for (int t : new int[] {0, 1, 2, 3, 5, 10, 20}) {
                final int tt = t;
                Runnable r = () -> lampReads.put("on+" + tt, line(level, lamp.o()) + " lit=" + level.getBlockState(lamp.o()).getValue(BlockStateProperties.LIT));
                if (t == 0) r.run(); else B1156Spike.after(t, r);
            }
            B1156Spike.after(20, () -> reads.put("broken_wall_after", slice(level, broken.o())));
            B1156Spike.after(30, () -> {
                level.setBlock(lamp.o().below(), Blocks.AIR.defaultBlockState(), 3);
                for (int t : new int[] {0, 1, 2, 3, 4, 5, 6, 10, 20}) {
                    final int tt = t;
                    Runnable r = () -> lampReads.put("off+" + tt, line(level, lamp.o()) + " lit=" + level.getBlockState(lamp.o()).getValue(BlockStateProperties.LIT));
                    if (t == 0) r.run(); else B1156Spike.after(t, r);
                }
                B1156Spike.after(30, () -> {
                    B1156Spike.write(file, out);
                    B1156Spike.say("DONE light");
                });
            });
        });
    }

    interface Builder {
        void build(L l);
    }

    static final class L {
        final List<Object[]> blocks = new ArrayList<>();

        void set(int x, int y, int z, Block b) {
            set(x, y, z, b.defaultBlockState());
        }

        void set(int x, int y, int z, BlockState s) {
            blocks.add(new Object[] {x, y, z, s});
        }
    }

    static void add(int x, String name, Builder b) {
        L l = new L();
        b.build(l);
        ALL.add(new Layout(name, new BlockPos(x, Y, Z), l.blocks));
    }

    static Layout find(String name) {
        for (Layout l : ALL) if (l.name().equals(name)) return l;
        throw new IllegalStateException(name);
    }

    static BlockState leaves() {
        return Blocks.OAK_LEAVES.defaultBlockState().setValue(BlockStateProperties.PERSISTENT, true);
    }

    static void floor(L l, int r) {
        for (int x = -r; x <= r; x++) for (int z = -r; z <= r; z++) l.set(x, -1, z, Blocks.STONE);
    }

    static void roof(L l, int y, int r, BlockState s) {
        for (int x = -r; x <= r; x++) for (int z = -r; z <= r; z++) l.set(x, y, z, s);
    }

    static void room(L l) {
        for (int x = -2; x <= 2; x++) for (int y = -1; y <= 3; y++) for (int z = -2; z <= 2; z++) {
            boolean inside = x > -2 && x < 2 && y > -1 && y < 3 && z > -2 && z < 2;
            if (!inside) l.set(x, y, z, Blocks.STONE);
        }
        l.set(0, 0, 0, Blocks.TORCH);
    }

    static BlockState kind(String k) {
        return switch (k) {
            case "air" -> Blocks.AIR.defaultBlockState();
            case "glass" -> Blocks.GLASS.defaultBlockState();
            case "stone" -> Blocks.STONE.defaultBlockState();
            case "slab_bottom" -> Blocks.STONE_SLAB.defaultBlockState().setValue(BlockStateProperties.SLAB_TYPE, SlabType.BOTTOM);
            case "slab_top" -> Blocks.STONE_SLAB.defaultBlockState().setValue(BlockStateProperties.SLAB_TYPE, SlabType.TOP);
            case "slab_double" -> Blocks.STONE_SLAB.defaultBlockState().setValue(BlockStateProperties.SLAB_TYPE, SlabType.DOUBLE);
            case "stairs_bottom_east" -> stairs(net.minecraft.core.Direction.EAST, Half.BOTTOM);
            case "stairs_bottom_west" -> stairs(net.minecraft.core.Direction.WEST, Half.BOTTOM);
            case "stairs_bottom_north" -> stairs(net.minecraft.core.Direction.NORTH, Half.BOTTOM);
            case "stairs_top_east" -> stairs(net.minecraft.core.Direction.EAST, Half.TOP);
            case "leaves" -> leaves();
            case "water" -> Blocks.WATER.defaultBlockState();
            case "carpet" -> BuiltInRegistries.BLOCK.getValue(Identifier.parse("minecraft:white_carpet")).defaultBlockState();
            case "snow_layer_1" -> Blocks.SNOW.defaultBlockState();
            case "snow_layer_8" -> Blocks.SNOW.defaultBlockState().setValue(BlockStateProperties.LAYERS, 8);
            case "fence" -> Blocks.OAK_FENCE.defaultBlockState();
            case "glass_pane" -> Blocks.GLASS_PANE.defaultBlockState();
            case "iron_bars" -> Blocks.IRON_BARS.defaultBlockState();
            case "chest" -> Blocks.CHEST.defaultBlockState();
            case "farmland" -> Blocks.FARMLAND.defaultBlockState();
            case "dirt_path" -> Blocks.DIRT_PATH.defaultBlockState();
            case "soul_sand" -> Blocks.SOUL_SAND.defaultBlockState();
            case "ice" -> Blocks.ICE.defaultBlockState();
            case "tinted_glass" -> Blocks.TINTED_GLASS.defaultBlockState();
            case "cobweb" -> Blocks.COBWEB.defaultBlockState();
            default -> throw new IllegalArgumentException(k);
        };
    }

    static BlockState stairs(net.minecraft.core.Direction d, Half h) {
        return Blocks.STONE_STAIRS.defaultBlockState().setValue(BlockStateProperties.HORIZONTAL_FACING, d).setValue(BlockStateProperties.HALF, h);
    }

    /** A 1 by 1 stone tunnel along x from -1 to 6 (caps at -2 and 7), a torch at 0 on the floor... the torch is the floor's. */
    static void tunnel(L l, String k) {
        for (int x = -2; x <= 7; x++) {
            for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
                boolean hole = y == 0 && z == 0 && x >= -1 && x <= 6;
                if (!hole) l.set(x, y, z, Blocks.STONE);
            }
        }
        l.set(-1, 0, 0, Blocks.GLOWSTONE);
        l.set(3, 0, 0, kind(k));
    }

    /** A 1 by 1 shaft open to the sky at the top (y 0 holds the block tried), stone walls, down to y -8. */
    static void shaft(L l, String k) {
        for (int y = -9; y <= 0; y++) for (int dx = -1; dx <= 1; dx++) for (int dz = -1; dz <= 1; dz++) {
            if (dx != 0 || dz != 0 || y == -9) l.set(dx, y, dz, Blocks.STONE);
        }
        l.set(0, 0, 0, kind(k));
    }

    static void clear(ServerLevel level, BlockPos o) {
        for (int x = -10; x <= 10; x++) for (int y = -14; y <= 9; y++) for (int z = -10; z <= 10; z++) {
            level.setBlock(o.offset(x, y, z), Blocks.AIR.defaultBlockState(), 2 | 16);
        }
    }

    static List<String> slice(ServerLevel level, BlockPos o) {
        List<String> rows = new ArrayList<>();
        for (int y = 7; y >= -13; y--) {
            StringBuilder sb = new StringBuilder();
            for (int x = -8; x <= 8; x++) {
                BlockPos p = o.offset(x, y, 0);
                if (x > -8) sb.append(' ');
                sb.append(level.getBrightness(LightLayer.BLOCK, p)).append('/').append(level.getBrightness(LightLayer.SKY, p));
            }
            rows.add(String.format("y%+d: %s", y, sb));
        }
        return rows;
    }

    static String line(ServerLevel level, BlockPos o) {
        StringBuilder sb = new StringBuilder();
        for (int x = 0; x <= 8; x++) sb.append(level.getBrightness(LightLayer.BLOCK, o.offset(x, 0, 0))).append(' ');
        return sb.toString().trim();
    }
}
