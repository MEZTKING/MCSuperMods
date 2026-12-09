package b1156;

import com.google.gson.stream.JsonWriter;
import java.io.Writer;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collection;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.context.BlockPlaceContext;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.Property;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.phys.shapes.CollisionContext;
import net.minecraft.world.phys.shapes.VoxelShape;

/**
 * TQ1 to TQ4: every block state of the registry placed (no updates) at one spot of a frozen server and read through the
 * state's own public methods: shapes, light, sound type, surface factors, "can be replaced". Rows are written by block,
 * states in the order "the block's properties as the state definition lists them, last property fastest".
 */
final class StateSweep {
    static final BlockPos P = new BlockPos(1000, 100, 1000);

    static void run(MinecraftServer server, String file) throws Exception {
        ServerLevel level = server.overworld();
        long t0 = System.nanoTime();
        // A detached stand-in player (never added to the level) for entity collision contexts and place contexts.
        com.mojang.authlib.GameProfile profile = new com.mojang.authlib.GameProfile(java.util.UUID.randomUUID(), "Probe");
        ServerPlayer probe = new ServerPlayer(server, level, profile, CommonListenerCookie.createInitial(profile, false).clientInformation());
        ItemStack stone = new ItemStack(Items.STONE);
        Map<String, Integer> shapeIndex = new LinkedHashMap<>();
        List<String> shapeList = new ArrayList<>();
        shapeIndex.put("[]", 0);
        shapeList.add("[]");
        shapeIndex.put("[[0,0,0,1,1,1]]", 1);
        shapeList.add("[[0,0,0,1,1,1]]");
        // Clear round the spot: stone under it (the place context reads it), air elsewhere.
        for (int dx = -2; dx <= 2; dx++) for (int dy = -2; dy <= 3; dy++) for (int dz = -2; dz <= 2; dz++) {
            level.setBlock(P.offset(dx, dy, dz), Blocks.AIR.defaultBlockState(), 2 | 16);
        }
        level.setBlock(P.below(), Blocks.STONE.defaultBlockState(), 2 | 16);
        int states = 0;
        int blocks = 0;
        Path out = Path.of(file);
        if (out.getParent() != null) Files.createDirectories(out.getParent());
        try (Writer w = Files.newBufferedWriter(out, StandardCharsets.UTF_8); JsonWriter j = new JsonWriter(w)) {
            j.beginObject();
            j.name("soundTypes").beginObject();
            for (Map.Entry<String, String[]> e : Sounds.table(server).entrySet()) {
                String[] v = e.getValue();
                j.name(e.getKey()).beginObject();
                j.name("break").value(v[0]).name("step").value(v[1]).name("place").value(v[2]).name("hit").value(v[3]).name("fall").value(v[4]);
                j.name("volume").value(Double.parseDouble(v[5])).name("pitch").value(Double.parseDouble(v[6]));
                j.endObject();
            }
            j.endObject();
            j.name("blocks").beginObject();
            for (Block block : BuiltInRegistries.BLOCK) {
                Identifier key = BuiltInRegistries.BLOCK.getKey(block);
                blocks++;
                j.name(key.toString()).beginObject();
                Collection<Property<?>> props = block.getStateDefinition().getProperties();
                j.name("properties").beginArray();
                for (Property<?> p : props) {
                    j.beginArray().value(p.getName()).beginArray();
                    for (Object v : p.getPossibleValues()) j.value(valueName(p, v));
                    j.endArray().endArray();
                }
                j.endArray();
                j.name("default").value(stateIndex(block.defaultBlockState()));
                j.name("friction").value(block.getFriction());
                j.name("speedFactor").value(block.getSpeedFactor());
                j.name("jumpFactor").value(block.getJumpFactor());
                // Offsets by position for blocks the game offsets (sampled on a 16 by 16 grid and three heights).
                BlockState def = block.defaultBlockState();
                if (def.hasOffsetFunction()) {
                    j.name("offsetGrid").beginArray();
                    for (int y : new int[] {0, 1, 7}) for (int x = 0; x < 16; x++) for (int z = 0; z < 16; z++) {
                        Vec3 o = def.getOffset(P.offset(x, y, z));
                        j.beginArray().value(x).value(y).value(z).value(r(o.x)).value(r(o.y)).value(r(o.z)).endArray();
                    }
                    j.endArray();
                }
                List<BlockState> all = new ArrayList<>(block.getStateDefinition().getPossibleStates());
                BlockState[] ordered = new BlockState[all.size()];
                for (BlockState s : all) ordered[stateIndex(s)] = s;
                j.name("states").beginArray();
                for (BlockState s : ordered) {
                    states++;
                    j.beginObject();
                    try {
                        level.setBlock(P, s, 2 | 16);
                        BlockState placed = level.getBlockState(P);
                        if (placed != s) j.name("placedAs").value(placed.toString());
                        Vec3 off = s.hasOffsetFunction() ? s.getOffset(P) : Vec3.ZERO;
                        if (s.hasOffsetFunction()) j.name("offsetHere").beginArray().value(r(off.x)).value(r(off.y)).value(r(off.z)).endArray();
                        VoxelShape col = s.getCollisionShape(level, P).move(off.scale(-1));
                        VoxelShape out1 = s.getShape(level, P).move(off.scale(-1));
                        j.name("collision").value(idx(shapeIndex, shapeList, col));
                        j.name("outline").value(idx(shapeIndex, shapeList, out1));
                        // Entity contexts: standing on top, sneaking on top, below.
                        probe.setShiftKeyDown(false);
                        probe.setPos(P.getX() + 0.5, P.getY() + 1.0, P.getZ() + 0.5);
                        int above = idx(shapeIndex, shapeList, s.getCollisionShape(level, P, CollisionContext.of(probe)).move(off.scale(-1)));
                        probe.setShiftKeyDown(true);
                        int aboveSneak = idx(shapeIndex, shapeList, s.getCollisionShape(level, P, CollisionContext.of(probe)).move(off.scale(-1)));
                        probe.setShiftKeyDown(false);
                        probe.setPos(P.getX() + 0.5, P.getY() - 1.8, P.getZ() + 0.5);
                        int below = idx(shapeIndex, shapeList, s.getCollisionShape(level, P, CollisionContext.of(probe)).move(off.scale(-1)));
                        int c = idx(shapeIndex, shapeList, col);
                        if (above != c || aboveSneak != c || below != c) {
                            j.name("collisionByEntity").beginArray().value(above).value(aboveSneak).value(below).endArray();
                        }
                        j.name("emission").value(s.getLightEmission());
                        j.name("dampening").value(s.getLightDampening());
                        j.name("skylightDown").value(s.propagatesSkylightDown());
                        j.name("canOcclude").value(s.canOcclude());
                        j.name("solidRender").value(s.isSolidRender());
                        if (s.useShapeForLightOcclusion()) {
                            j.name("faceOcclusion").beginArray();
                            for (Direction d : Direction.values()) j.value(idx(shapeIndex, shapeList, s.getFaceOcclusionShape(d)));
                            j.endArray();
                        }
                        if (s.canOcclude()) j.name("occlusion").value(idx(shapeIndex, shapeList, s.getOcclusionShape()));
                        j.name("sound").value(Sounds.name(s, level, P));
                        j.name("replaceable").value(s.canBeReplaced());
                        BlockPlaceContext clicked = new BlockPlaceContext(probe, InteractionHand.MAIN_HAND, stone,
                                new BlockHitResult(Vec3.atCenterOf(P), Direction.UP, P, false));
                        j.name("replaceClicked").value(clicked.replacingClickedOnBlock());
                        BlockPlaceContext beside = new BlockPlaceContext(probe, InteractionHand.MAIN_HAND, stone,
                                new BlockHitResult(Vec3.atCenterOf(P.below()).add(0, 0.5, 0), Direction.UP, P.below(), false));
                        j.name("replaceAdjacent").value(beside.getClickedPos().equals(P) && beside.canPlace());
                        j.name("sturdyUp").value(s.isFaceSturdy(level, P, Direction.UP));
                        if (!s.getFluidState().isEmpty()) {
                            j.name("fluid").value(BuiltInRegistries.FLUID.getKey(s.getFluidState().getType()) + "#" + s.getFluidState().getAmount());
                        }
                        if (s.hasBlockEntity()) j.name("blockEntity").value(true);
                        if (s.isAir()) j.name("air").value(true);
                    } catch (Throwable e) {
                        j.name("error").value(e.toString());
                    }
                    j.endObject();
                    level.setBlock(P, Blocks.AIR.defaultBlockState(), 2 | 16);
                }
                j.endArray();
                j.endObject();
            }
            j.endObject();
            j.name("shapes").beginArray();
            for (String s : shapeList) j.jsonValue(s);
            j.endArray();
            j.name("counts").beginObject().name("blocks").value(blocks).name("states").value(states).name("shapes").value(shapeList.size())
                    .name("ms").value((System.nanoTime() - t0) / 1_000_000).endObject();
            j.endObject();
        }
        B1156Spike.say("states: " + blocks + " blocks, " + states + " states, " + shapeList.size() + " shapes");
    }

    static int stateIndex(BlockState s) {
        int idx = 0;
        for (Property<?> p : s.getBlock().getStateDefinition().getProperties()) {
            List<?> vals = p.getPossibleValues();
            idx = idx * vals.size() + vals.indexOf(s.getValue(p));
        }
        return idx;
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    static String valueName(Property p, Object v) {
        return p.getName((Comparable) v);
    }

    static int idx(Map<String, Integer> index, List<String> list, VoxelShape shape) {
        String k = key(shape);
        Integer i = index.get(k);
        if (i != null) return i;
        index.put(k, list.size());
        list.add(k);
        return list.size() - 1;
    }

    static String key(VoxelShape shape) {
        if (shape.isEmpty()) return "[]";
        List<String> boxes = new ArrayList<>();
        for (AABB b : shape.toAabbs()) {
            boxes.add("[" + f(b.minX) + "," + f(b.minY) + "," + f(b.minZ) + "," + f(b.maxX) + "," + f(b.maxY) + "," + f(b.maxZ) + "]");
        }
        boxes.sort(null);
        return "[" + String.join(",", boxes) + "]";
    }

    static String f(double d) {
        double v = Math.round(d * 1e6) / 1e6;
        if (v == Math.rint(v)) return Long.toString((long) v);
        String s = String.format(Locale.ROOT, "%.6f", v);
        s = s.replaceAll("0+$", "");
        return s;
    }

    static double r(double d) {
        return Math.round(d * 1e6) / 1e6;
    }

}
