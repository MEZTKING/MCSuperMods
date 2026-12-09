package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.decoration.ItemFrame;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.MapItem;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * R41 to R45: item frames by hand. {@code sweep}: every block's default state of the registry, each of the six faces,
 * a frame hung by Pat's hand (sneaking, as a player hangs one on a block that has a use; and not sneaking); the frame's
 * box by facing; a second frame on a face; a filled cell. {@code hand}: hang, fill, turn, empty and take down by hand
 * (creative and survival, item frame and glow item frame), a comparator behind the block, a sculk sensor near.
 * {@code coming_down}: the block behind broken, set, replaced, pushed and pulled. {@code items}: items with their own
 * turns.
 */
public class B1184Frames {
    static final int CLICK = Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE;

    // ---- R41 the sweep ----------------------------------------------------------------------------------------------

    @GameTest(maxTicks = 400_000)
    public void sweep(GameTestHelper helper) {
        B1184Probe.Driver d = B1184Probe.Driver.get(helper.getLevel().getServer());
        JsonObject root = new JsonObject();
        root.addProperty("target", B1184Probe.target());
        JsonObject places = new JsonObject();
        boolean[] done = {false};
        long started = System.nanoTime();
        d.submit(new SweepJob(new BlockPos(7900, 150, 7900), "A", places));
        d.submit(new SweepJob(new BlockPos(-12500, 140, -8411), "B", places));
        d.submit(dd -> {
            done[0] = true;
            return true;
        });
        B1184Probe.untilDone(helper, () -> {
            if (!done[0]) return false;
            done[0] = false;
            root.add("places", places);
            root.addProperty("seconds", Math.round((System.nanoTime() - started) / 1e9));
            B1184Probe.write("frames-sweep.json", root);
            return true;
        });
    }

    static final class SweepJob implements B1184Probe.Job {
        final BlockPos s;
        final String place;
        final JsonObject into;
        final List<Block> blocks = new ArrayList<>();
        final JsonObject rows = new JsonObject();
        int state;
        long readyAt;
        int next;
        final List<ChunkPos> forced = new ArrayList<>();

        SweepJob(BlockPos s, String place, JsonObject into) {
            this.s = s;
            this.place = place;
            this.into = into;
            TreeMap<String, Block> sorted = new TreeMap<>();
            for (Block b : BuiltInRegistries.BLOCK) sorted.put(BuiltInRegistries.BLOCK.getKey(b).toString(), b);
            blocks.addAll(sorted.values());
        }

        @Override
        public boolean start(B1184Probe.Driver d) {
            if (state == 0) {
                for (int cx = (s.getX() - 32) >> 4; cx <= (s.getX() + 32) >> 4; cx++) {
                    for (int cz = (s.getZ() - 32) >> 4; cz <= (s.getZ() + 32) >> 4; cz++) {
                        d.level.setChunkForced(cx, cz, true);
                        forced.add(new ChunkPos(cx, cz));
                    }
                }
                d.command(String.format(Locale.ROOT, "tp Pat %d %d %d 0 0", s.getX() - 3, s.getY(), s.getZ()));
                d.pat.player().setGameMode(GameType.CREATIVE);
                readyAt = d.serverTick + 40;
                state = 1;
                return false;
            }
            if (state == 1) {
                if (d.serverTick < readyAt || !d.level.isPositionEntityTicking(s)) return false;
                state = 2;
                return false;
            }
            if (state == 2) {
                for (int k = 0; k < 4 && next < blocks.size(); k++, next++) sweepOne(d, blocks.get(next));
                if (next >= blocks.size()) {
                    JsonObject p = new JsonObject();
                    p.addProperty("at", s.toShortString());
                    p.add("blocks", rows);
                    p.add("extras", extras(d));
                    into.add(place, p);
                    for (ChunkPos c : forced) d.level.setChunkForced(c.x(), c.z(), false);
                    B1184Probe.log("sweep " + place + " done: " + blocks.size() + " blocks");
                    return true;
                }
            }
            return false;
        }

        void clear(B1184Probe.Driver d) {
            for (int x = -2; x <= 2; x++) {
                for (int y = -2; y <= 2; y++) {
                    for (int z = -2; z <= 2; z++) {
                        d.level.setBlock(s.offset(x, y, z), Blocks.AIR.defaultBlockState(), CLICK);
                    }
                }
            }
            for (Entity e : d.level.getEntities((Entity) null, new AABB(s).inflate(4), x -> !(x instanceof Player))) {
                e.discard();
            }
        }

        /** Hangs one frame on {@code face} of the block at s; the frames that came of it, described. */
        List<ItemFrame> hang(B1184Probe.Driver d, Direction face, boolean sneak, ItemStack item) {
            ServerPlayer p = d.pat.player();
            p.setShiftKeyDown(sneak);
            p.connection.handlePlayerInput(new net.minecraft.network.protocol.game.ServerboundPlayerInputPacket(
                    new net.minecraft.world.entity.player.Input(false, false, false, false, false, sneak, false)));
            p.setItemInHand(InteractionHand.MAIN_HAND, item);
            BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(s).add(Vec3.atLowerCornerOf(face.getUnitVec3i()).scale(0.5)),
                    face, s, false);
            p.gameMode.useItemOn(p, d.level, p.getMainHandItem(), InteractionHand.MAIN_HAND, hit);
            return d.level.getEntitiesOfClass(ItemFrame.class, new AABB(s).inflate(2.5), f -> !f.isRemoved());
        }

        void sweepOne(B1184Probe.Driver d, Block block) {
            String id = BuiltInRegistries.BLOCK.getKey(block).toString();
            BlockState state = block.defaultBlockState();
            JsonObject row = new JsonObject();
            StringBuilder sneakFrame = new StringBuilder();
            StringBuilder sneakGlow = new StringBuilder();
            StringBuilder plainFrame = new StringBuilder();
            StringBuilder changed = new StringBuilder();
            StringBuilder sturdy = new StringBuilder();
            boolean placed = true;
            for (Direction face : Direction.values()) {
                for (int v = 0; v < 3; v++) {
                    clear(d);
                    d.level.setBlock(s, state, CLICK);
                    if (d.level.getBlockState(s) != state) placed = false;
                    if (v == 0) sturdy.append(state.isFaceSturdy(d.level, s, face) ? 'Y' : 'N');
                    ItemStack item = new ItemStack(v == 1 ? Items.GLOW_ITEM_FRAME : Items.ITEM_FRAME);
                    List<ItemFrame> frames = hang(d, face, v != 2, item);
                    char c = 'N';
                    for (ItemFrame f : frames) {
                        if (f.getPos().equals(s.relative(face)) && f.getDirection() == face) c = 'Y';
                        else c = '?';
                    }
                    (v == 0 ? sneakFrame : v == 1 ? sneakGlow : plainFrame).append(c);
                    if (v == 2) changed.append(d.level.getBlockState(s) == state ? 'N' : 'Y');
                }
            }
            clear(d);
            row.addProperty("sneakFrame", sneakFrame.toString());
            row.addProperty("sneakGlow", sneakGlow.toString());
            row.addProperty("plainFrame", plainFrame.toString());
            row.addProperty("plainChangedBlock", changed.toString());
            row.addProperty("sturdy", sturdy.toString());
            row.addProperty("solid", state.isSolid());
            row.addProperty("solidRender", state.isSolidRender());
            row.addProperty("placed", placed);
            rows.add(id.startsWith("minecraft:") ? id.substring(10) : id, row);
        }

        JsonObject extras(B1184Probe.Driver d) {
            JsonObject o = new JsonObject();
            BlockState stone = Blocks.STONE.defaultBlockState();
            // the frame's box and position by facing
            JsonObject boxes = new JsonObject();
            for (ItemStack item : new ItemStack[] {new ItemStack(Items.ITEM_FRAME), new ItemStack(Items.GLOW_ITEM_FRAME)}) {
                JsonObject byFace = new JsonObject();
                for (Direction face : Direction.values()) {
                    clear(d);
                    d.level.setBlock(s, stone, CLICK);
                    List<ItemFrame> frames = hang(d, face, true, item.copy());
                    JsonObject one = new JsonObject();
                    if (frames.size() == 1) {
                        ItemFrame f = frames.get(0);
                        BlockPos cell = f.getPos();
                        AABB b = f.getBoundingBox();
                        JsonArray box = new JsonArray();
                        for (double v : new double[] {b.minX - cell.getX(), b.minY - cell.getY(), b.minZ - cell.getZ(),
                                b.maxX - cell.getX(), b.maxY - cell.getY(), b.maxZ - cell.getZ()}) {
                            box.add(B1184Probe.r3(v * 16));
                        }
                        one.add("boxInPixelsOfItsCell", box);
                        one.addProperty("cellFromBlock", face.getName());
                        one.addProperty("cellIsNeighbour", cell.equals(s.relative(face)));
                        one.addProperty("facing", f.getDirection().getName());
                        Vec3 pos = f.position().subtract(Vec3.atLowerCornerOf(cell));
                        one.add("positionInCell", B1184Probe.vec(pos));
                        one.addProperty("type", B1184Probe.id(f.getType().builtInRegistryHolder()));
                    } else {
                        one.addProperty("frames", frames.size());
                    }
                    byFace.add(face.getName(), one);
                }
                boxes.add(B1184Probe.id(item.getItem().builtInRegistryHolder()), byFace);
            }
            o.add("boxes", boxes);
            // a second frame on the same face, and a frame in the same cell on another wall
            clear(d);
            d.level.setBlock(s, stone, CLICK);
            hang(d, Direction.NORTH, true, new ItemStack(Items.ITEM_FRAME));
            int after1 = hang(d, Direction.NORTH, true, new ItemStack(Items.ITEM_FRAME)).size();
            o.addProperty("secondFrameSameFace", after1 == 1 ? "refused" : "hung (" + after1 + " frames)");
            clear(d);
            d.level.setBlock(s, stone, CLICK);
            BlockPos cell = s.relative(Direction.NORTH);
            d.level.setBlock(cell.relative(Direction.WEST), stone, CLICK);
            hang(d, Direction.NORTH, true, new ItemStack(Items.ITEM_FRAME));
            // a frame hung on the west block's east face lands in the same cell, facing east
            ServerPlayer p = d.pat.player();
            p.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.ITEM_FRAME));
            BlockPos w = cell.relative(Direction.WEST);
            p.gameMode.useItemOn(p, d.level, p.getMainHandItem(), InteractionHand.MAIN_HAND, new BlockHitResult(
                    Vec3.atCenterOf(w).add(0.5, 0, 0), Direction.EAST, w, false));
            int inCell = 0;
            for (ItemFrame f : d.level.getEntitiesOfClass(ItemFrame.class, new AABB(cell).inflate(0.5))) {
                if (f.getPos().equals(cell)) inCell++;
            }
            o.addProperty("secondFrameSameCellOtherWall", inCell == 2 ? "hung" : "refused (" + inCell + " in the cell)");
            // the cell in front filled
            JsonObject filled = new JsonObject();
            for (String fill : new String[] {"minecraft:stone", "minecraft:glass", "minecraft:short_grass",
                    "minecraft:water", "minecraft:torch", "minecraft:snow", "minecraft:oak_slab", "minecraft:redstone_wire",
                    "minecraft:rail", "minecraft:white_carpet", "minecraft:oak_fence", "minecraft:cobweb",
                    "minecraft:oak_pressure_plate", "minecraft:ladder[facing=north]"}) {
                clear(d);
                d.level.setBlock(s, stone, CLICK);
                d.level.setBlock(cell, d.parse(fill), CLICK);
                int n = hang(d, Direction.NORTH, true, new ItemStack(Items.ITEM_FRAME)).size();
                filled.addProperty(fill.substring(10), n == 1 ? "hung" : n == 0 ? "refused" : n + " frames");
            }
            o.add("cellInFrontFilled", filled);
            // an entity in the cell (an armour stand)
            clear(d);
            d.level.setBlock(s, stone, CLICK);
            d.command(String.format(Locale.ROOT, "summon armor_stand %.2f %d %.2f {NoGravity:1b}", cell.getX() + 0.5,
                    cell.getY(), cell.getZ() + 0.5));
            int n = hang(d, Direction.NORTH, true, new ItemStack(Items.ITEM_FRAME)).size();
            o.addProperty("armourStandInCell", n == 1 ? "hung" : "refused");
            clear(d);
            return o;
        }
    }

    // ---- R42, R44 by hand ---------------------------------------------------------------------------------------------

    /** The hand actions, each 50 ticks apart (a sensor's 30 active and 10 cooling ticks between). */
    static final String[][] ACTIONS = {
        // hand item, count, sneak, action
        {"minecraft:item_frame", "2", "n", "place"},
        {"minecraft:stone", "2", "n", "use"},
        {"-", "0", "n", "use"}, {"-", "0", "n", "use"}, {"-", "0", "n", "use"}, {"-", "0", "n", "use"},
        {"-", "0", "n", "use"}, {"-", "0", "n", "use"}, {"-", "0", "n", "use"}, {"-", "0", "n", "use"},
        {"minecraft:stone", "2", "n", "use"},
        {"minecraft:stone", "2", "y", "use"},
        {"-", "0", "y", "use"},
        {"-", "0", "n", "hit"},
        {"-", "0", "n", "use"},
        {"minecraft:stone", "2", "y", "use"},
        {"-", "0", "y", "hit"},
        {"-", "0", "n", "hit"},
        {"minecraft:item_frame", "2", "n", "place"},
        {"minecraft:item_frame", "2", "n", "place"},
    };

    static B1184Probe.Case hand(String frame, GameType mode) {
        String short_ = frame.substring(10);
        B1184Probe.Case c = new B1184Probe.Case("hand_" + short_ + "_" + mode.getName());
        c.about = "Pat (" + mode.getName() + ") at 3 blocks hangs a " + short_ + " on the west face of stone (0,0,0) by hand,"
                + " then acts every 50 ticks: " + describe(frame) + "; comparator (1,0,0) facing west behind the stone;"
                + " sculk sensor at (-1,0,4), 4 blocks south of the frame's cell.";
        c.box(-5, -1, -3, 3, 3, 6);
        c.mode = mode;
        c.pat(-2.5, 0, 0.5, -90f, 0f);
        c.end = 50 * ACTIONS.length + 40;
        c.watch(1, 0, 0).watch(-1, 0, 4).watch(0, 0, 0);
        c.build = x -> {
            x.set(0, 0, 0, "minecraft:stone");
            x.set(1, 0, 0, "minecraft:comparator[facing=west]");
            x.set(-1, 0, 4, "minecraft:sculk_sensor");
        };
        c.step = (x, t) -> {
            if (t % 50 != 0 || t / 50 >= ACTIONS.length) return;
            String[] a = ACTIONS[t / 50];
            String item = "-".equals(a[0]) ? null : a[0].equals("minecraft:item_frame") ? frame : a[0];
            x.hand(item, Integer.parseInt(a[1]));
            x.sneak("y".equals(a[2]));
            x.note("action", (t / 50) + " " + a[3] + " hand=" + (item == null ? "-" : item.substring(10) + "x" + a[1])
                    + ("y".equals(a[2]) ? " sneaking" : ""));
            switch (a[3]) {
                case "place" -> x.useOn(0, 0, 0, Direction.WEST);
                case "use" -> x.useFrame(-1, 0, 0);
                case "hit" -> x.hitFrame(-1, 0, 0);
                default -> throw new IllegalStateException(a[3]);
            }
            x.sneak(false);
        };
        return c;
    }

    static String describe(String frame) {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < ACTIONS.length; i++) {
            String[] a = ACTIONS[i];
            out.add(i * 50 + " " + a[3] + ("-".equals(a[0]) ? " empty hand" : " with " + (a[0].equals("minecraft:item_frame")
                    ? frame.substring(10) : a[0].substring(10))) + ("y".equals(a[2]) ? " sneaking" : ""));
        }
        return String.join(", ", out);
    }

    @GameTest(maxTicks = 400_000)
    public void hand(GameTestHelper helper) {
        List<B1184Probe.Case> cases = new ArrayList<>();
        for (String frame : new String[] {"minecraft:item_frame", "minecraft:glow_item_frame"}) {
            for (GameType mode : new GameType[] {GameType.CREATIVE, GameType.SURVIVAL}) cases.add(hand(frame, mode));
        }
        B1184Probe.playCases(helper, "frames-hand", cases);
    }

    // ---- R43 coming down ----------------------------------------------------------------------------------------------

    /** Each lane: what happens to the block behind, and when. */
    static final String[][] LANES = {
        {"pat_breaks", "20"}, {"setblock_air", "20"}, {"setblock_air", "45"}, {"setblock_air", "70"},
        {"setblock_air", "95"}, {"setblock_air", "120"}, {"setblock_glass", "20"}, {"setblock_oak_fence", "20"},
        {"setblock_cobweb", "20"}, {"setblock_water", "20"}, {"setblock_short_grass", "20"}, {"level_destroy", "20"},
        {"piston_push", "20"}, {"piston_pull", "20"}, {"late_frame_setblock_air", "20"}, {"setblock_oak_slab", "20"},
    };

    @GameTest(maxTicks = 400_000)
    public void comingDown(GameTestHelper helper) {
        B1184Probe.Case c = new B1184Probe.Case("coming_down");
        StringBuilder about = new StringBuilder("Lanes 6 apart along z (lane k at z = 6k): stone (0,0,z), a frame hung on its"
                + " west face by Pat's hand at 0 (lane 14 at 7) and stone put in at 2, comparator (1,0,z) facing west; at the"
                + " lane's tick the block behind: ");
        for (int i = 0; i < LANES.length; i++) about.append(i).append(' ').append(LANES[i][0]).append(" at ").append(LANES[i][1]).append("; ");
        about.append("piston_push: a sticky piston at (0,0,z-1) facing south, a redstone block set at (0,0,z-2) at 20 and"
                + " removed at 60; piston_pull: the redstone block there from the build (stone pushed to (0,0,z+1) before 0,"
                + " frame on it), removed at 20.");
        c.about = about.toString();
        c.box(-4, -1, -4, 3, 3, 6 * LANES.length + 2);
        c.end = 260;
        c.pat(-2.5, 0, -2.5, -90f, 0f);
        for (int i = 0; i < LANES.length; i++) c.watch(1, 0, 6 * i).watch(0, 0, 6 * i).watch(0, 0, 6 * i + 1).watch(1, 0, 6 * i + 1);
        c.build = x -> {
            for (int i = 0; i < LANES.length; i++) {
                int z = 6 * i;
                x.set(0, 0, z, "minecraft:stone");
                x.set(1, 0, z, "minecraft:comparator[facing=west]");
                if (LANES[i][0].startsWith("piston")) {
                    x.set(0, 0, z - 1, "minecraft:sticky_piston[facing=south]");
                }
                if (LANES[i][0].equals("piston_pull")) {
                    x.set(1, 0, z, "minecraft:air");
                    x.set(1, 0, z + 1, "minecraft:comparator[facing=west]");
                    x.set(0, 0, z - 2, "minecraft:redstone_block");
                }
            }
        };
        c.step = (x, t) -> {
            for (int i = 0; i < LANES.length; i++) {
                int z = 6 * i;
                String what = LANES[i][0];
                int at = Integer.parseInt(LANES[i][1]);
                int hangAt = what.startsWith("late_frame") ? 7 : 0;
                int backZ = what.equals("piston_pull") ? z + 1 : z;
                if (t == hangAt) {
                    x.hand("minecraft:item_frame", 1);
                    x.useOn(0, 0, backZ, Direction.WEST);
                }
                if (t == hangAt + 2) {
                    x.hand("minecraft:stone", 1);
                    x.useFrame(-1, 0, backZ);
                }
                if (t == at) {
                    x.note("lane " + i, what);
                    switch (what) {
                        case "pat_breaks" -> x.pat().gameMode.destroyBlock(x.p(0, 0, z));
                        case "setblock_air", "late_frame_setblock_air" -> x.cmd("setblock $(0,0," + z + ") minecraft:air");
                        case "setblock_glass" -> x.cmd("setblock $(0,0," + z + ") minecraft:glass");
                        case "setblock_oak_fence" -> x.cmd("setblock $(0,0," + z + ") minecraft:oak_fence");
                        case "setblock_cobweb" -> x.cmd("setblock $(0,0," + z + ") minecraft:cobweb");
                        case "setblock_water" -> x.cmd("setblock $(0,0," + z + ") minecraft:water");
                        case "setblock_short_grass" -> x.cmd("setblock $(0,0," + z + ") minecraft:short_grass");
                        case "setblock_oak_slab" -> x.cmd("setblock $(0,0," + z + ") minecraft:oak_slab");
                        case "level_destroy" -> x.level.destroyBlock(x.p(0, 0, z), false, null, 512);
                        case "piston_push" -> x.cmd("setblock $(0,0," + (z - 2) + ") minecraft:redstone_block");
                        case "piston_pull" -> x.cmd("setblock $(0,0," + (z - 2) + ") minecraft:air");
                        default -> throw new IllegalStateException(what);
                    }
                }
                if (what.equals("piston_push") && t == 60) x.cmd("setblock $(0,0," + (z - 2) + ") minecraft:air");
            }
        };
        B1184Probe.playCases(helper, "frames-down", List.of(c));
    }

    // ---- R45 items with their own turns -------------------------------------------------------------------------------

    static final String[] ITEMS = {"minecraft:stone", "minecraft:filled_map", "minecraft:map", "minecraft:compass",
        "minecraft:clock", "minecraft:player_head", "minecraft:shield", "minecraft:white_banner", "minecraft:item_frame",
        "minecraft:recovery_compass"};

    @GameTest(maxTicks = 400_000)
    public void items(GameTestHelper helper) {
        B1184Probe.Case c = new B1184Probe.Case("items");
        c.about = "Lanes 4 apart along z: stone (0,0,z), comparator (1,0,z) facing west; a frame hung by hand at 0, the lane's"
                + " item put in by hand at 2, then used by an empty hand at 4, 6, ..., 22 (10 uses); items: "
                + String.join(", ", ITEMS) + " (the filled map made by MapItem.create at the lane).";
        c.box(-4, -1, -3, 3, 3, 4 * ITEMS.length);
        c.end = 40;
        c.turns = new net.minecraft.world.level.block.Rotation[] {B1184Probe.TURNS[0], B1184Probe.TURNS[1]};
        c.turnsWhy = "a frame's turns are counted on the item, not the world; two turns check the facing";
        c.pat(-2.5, 0, -2.5, -90f, 0f);
        for (int i = 0; i < ITEMS.length; i++) c.watch(1, 0, 4 * i);
        c.build = x -> {
            for (int i = 0; i < ITEMS.length; i++) {
                x.set(0, 0, 4 * i, "minecraft:stone");
                x.set(1, 0, 4 * i, "minecraft:comparator[facing=west]");
            }
        };
        c.step = (x, t) -> {
            for (int i = 0; i < ITEMS.length; i++) {
                int z = 4 * i;
                if (t == 0) {
                    x.hand("minecraft:item_frame", 1);
                    x.useOn(0, 0, z, Direction.WEST);
                }
                if (t == 2) {
                    if (ITEMS[i].equals("minecraft:filled_map")) {
                        BlockPos at = x.p(-1, 0, z);
                        x.hand(MapItem.create(x.level, at.getX(), at.getZ(), (byte) 0, false, false));
                    } else {
                        x.hand(ITEMS[i], 1);
                    }
                    x.useFrame(-1, 0, z);
                }
                if (t >= 4 && t <= 22 && t % 2 == 0) {
                    x.hand(null, 0);
                    x.useFrame(-1, 0, z);
                }
            }
        };
        B1184Probe.playCases(helper, "frames-items", List.of(c));
    }
}
