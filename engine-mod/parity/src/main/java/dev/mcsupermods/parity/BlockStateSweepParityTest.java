package dev.mcsupermods.parity;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.mojang.authlib.GameProfile;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.Tag;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ClientInformation;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.ItemAttributeModifiers;
import net.minecraft.world.item.context.BlockPlaceContext;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.AbstractFurnaceBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.Property;
import net.minecraft.world.level.material.FluidState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.phys.shapes.CollisionContext;
import net.minecraft.world.phys.shapes.VoxelShape;

/**
 * The block state sweep on the real game (ADR 0147 D16 as amended by A18, plan brief B1158): every block state of the
 * server's registry is placed without updates at one spot and read through the state's own public methods, as the
 * B1156 spike's sweep did (its method, not its code; no method body of the game read), and every item is read for its
 * attack damage, attack speed and fuel. What it reads is written as JSON Lines in the layout
 * {@code tools/measure-block-states} packs into the target's {@code PreviewFacts}, and compared line for line with the
 * committed file named by {@code MSM_BLOCK_STATES} ({@code packages/targets/mc-<version>/src/preview-facts/measured.jsonl});
 * with {@code MSM_BLOCK_STATES_UPDATE=1} (the parity build's {@code -PupdateBlockStates}) it rewrites that file
 * instead. Any line that differs fails the test, so the committed facts are checked against the game, not trusted.
 *
 * <p>The lines, each one JSON object, in this order:
 * <ul>
 *   <li>{@code {"sweep":"block states","format":1,"blocks":..,"states":..,"shapes":..,"items":..,"fuels":..}}</li>
 *   <li>{@code {"soundType":name,"break":..,"step":..,"place":..,"hit":..,"fall":..,"volume":..,"pitch":..}} per sound
 *   type or set, sorted by name (the version seam {@code BlockStateSounds}); an event the type has none of is left
 *   out.</li>
 *   <li>{@code {"block":id,"properties":[[name,[values]]],"defaultState":..,...}} per {@code minecraft} block, sorted by
 *   id: its surface factors where they differ from 0.6, 1 and 1, its offset where the game moves it by position, and
 *   one field per measurement, each one value for every state or {@code {"by":[property indexes],"values":[..]}}, a
 *   table over only the properties it depends on (states and tables count the last property fastest, as the game
 *   does).</li>
 *   <li>{@code {"shape":index,"boxes":[[x1,y1,z1,x2,y2,z2]]}} per shape, in pixels (sixteenths of a block), boxes sorted;
 *   0 is empty and 1 the full cube, the rest numbered as the blocks above first use them.</li>
 *   <li>{@code {"hand":{"damage":..,"attackSpeed":..}}}: a player's base attack damage and speed.</li>
 *   <li>{@code {"item":id,"damage":..,"attackSpeed":..}} per {@code minecraft} item whose main-hand modifiers give other
 *   numbers than the hand's, sorted by id.</li>
 *   <li>{@code {"fuel":id,"ticks":..,"remainder":id}} per {@code minecraft} item a furnace burns, sorted by id: the
 *   furnace's burn time for it, and what one leaves in the fuel slot (left out when nothing).</li>
 * </ul>
 * The fields of a block, measured at the spot with air round it and stone beneath: {@code collision} and
 * {@code outline} (shape indexes), {@code collisionByEntity} (the collision for a player standing on
 * the block, sneaking on it and below it, where any differs), {@code lightEmission}, {@code lightBlock} (its light
 * dampening), {@code faceOcclusion} (six face shapes, down, up, north, south, west, east, for states that use their
 * shape for light; null otherwise), {@code flags} (bits, low first: sky light passes down, can occlude, solid render,
 * replaceable, replaceable when stone is placed by clicking it, replaceable when stone is placed on the block beneath,
 * sturdy top face, air), {@code soundType}, {@code fluid} ({@code id#amount}, or null) and {@code blockEntity}. A
 * field that is null for every state is left out.
 *
 * <p>A block with a random offset ({@code {"offset":{"xz":..,"y":..,"collision":true,"outline":true}}}) has each shape
 * read again at a second spot whose offset differs: a shape the same at both spots does not move and is kept as read;
 * one that moved by exactly the offset is kept as it is with no offset, and {@code collision} or {@code outline} in the
 * offset says that it moves; any other difference stops the sweep.
 *
 * <p>Run with {@code --gametest-filter msm_parity_tests:block_state_sweep_parity_test_*} (the parity build's
 * {@code blockStateSweepParity}).
 */
public class BlockStateSweepParityTest {
    static final String FILE_ENV = "MSM_BLOCK_STATES";
    static final String UPDATE_ENV = "MSM_BLOCK_STATES_UPDATE";
    static final int FORMAT = 1;
    /** The furnace's saved burn time of its current fuel. */
    static final String LIT_TOTAL_TIME = "lit_total_time";
    /** How many differing lines a failure names. */
    static final int SHOWN = 12;
    static final Gson GSON = new GsonBuilder().disableHtmlEscaping().create();

    @GameTest(maxTicks = 200)
    public void sweepsEveryStateAgainstTheFacts(GameTestHelper helper) {
        String file = System.getenv(FILE_ENV);
        helper.assertTrue(file != null && !file.isBlank(), FILE_ENV + " is not set; run the parity build's"
                + " blockStateSweepParity task");
        Path path = Path.of(file);
        long started = System.nanoTime();
        List<String> lines = new Sweep(helper).run();
        log(String.format(Locale.ROOT, "%s in %.1f s", lines.get(0), (System.nanoTime() - started) / 1e9));
        if ("1".equals(System.getenv(UPDATE_ENV))) {
            try {
                Files.createDirectories(path.toAbsolutePath().getParent());
                Files.writeString(path, String.join("\n", lines) + "\n", StandardCharsets.UTF_8);
            } catch (IOException e) {
                throw new IllegalStateException(path + ": " + e, e);
            }
            log("wrote " + lines.size() + " lines to " + path);
            helper.succeed();
            return;
        }
        List<String> committed;
        try {
            committed = Files.readAllLines(path, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(path + ": " + e + "; write it with -PupdateBlockStates", e);
        }
        List<String> problems = compare(committed, lines);
        log(problems.isEmpty() ? "every line as committed in " + path
                : problems.size() + " line(s) differ from " + path + ": " + String.join("; ", problems));
        helper.assertTrue(problems.isEmpty(), "the real game differs from " + path.getFileName() + ": "
                + String.join("; ", problems.subList(0, Math.min(problems.size(), SHOWN)))
                + (problems.size() > SHOWN ? "; and " + (problems.size() - SHOWN) + " more" : ""));
        helper.succeed();
    }

    /** The lines of the committed file and of the game that differ, by the key that names them. */
    static List<String> compare(List<String> committed, List<String> measured) {
        Map<String, String> was = keyed(committed);
        Map<String, String> now = keyed(measured);
        List<String> problems = new ArrayList<>();
        for (Map.Entry<String, String> e : now.entrySet()) {
            String before = was.get(e.getKey());
            if (before == null) {
                problems.add(e.getKey() + ": not in the file (the game: " + shorten(e.getValue()) + ")");
            } else if (!before.equals(e.getValue())) {
                problems.add(e.getKey() + ": the game " + shorten(e.getValue()) + ", the file " + shorten(before));
            }
        }
        for (String key : was.keySet()) {
            if (!now.containsKey(key)) problems.add(key + ": in the file, not in the game");
        }
        return problems;
    }

    /** Each line by its key: the name of its first member and that member's value. */
    static Map<String, String> keyed(List<String> lines) {
        Map<String, String> keyed = new LinkedHashMap<>();
        for (String line : lines) {
            if (line.isBlank()) continue;
            JsonObject object = GSON.fromJson(line, JsonObject.class);
            Map.Entry<String, JsonElement> first = object.entrySet().iterator().next();
            String key = first.getKey() + " " + (first.getValue().isJsonPrimitive() ? first.getValue().getAsString() : "");
            keyed.put(key.trim(), line);
        }
        return keyed;
    }

    static String shorten(String line) {
        return line.length() > 300 ? line.substring(0, 300) + "..." : line;
    }

    static void log(String line) {
        System.out.println("[msm block state sweep] " + line);
    }

    /** One run of the sweep, in the test's own place. */
    static final class Sweep {
        /** Where each state is placed, inside the test's structure, with air round it and stone beneath. */
        private final BlockPos at;
        /** Where each fuel is tried in a furnace. */
        private final BlockPos furnaceAt;
        private final ServerLevel level;
        private final MinecraftServer server;
        private final ServerPlayer probe;
        private final Map<String, Integer> shapeIndex = new HashMap<>();
        private final List<JsonArray> shapes = new ArrayList<>();
        private int states;

        Sweep(GameTestHelper helper) {
            this.level = helper.getLevel();
            this.server = level.getServer();
            this.at = helper.absolutePos(new BlockPos(3, 3, 3));
            this.furnaceAt = helper.absolutePos(new BlockPos(6, 1, 6));
            GameProfile profile = new GameProfile(UUID.nameUUIDFromBytes("msm block state sweep".getBytes(
                    StandardCharsets.UTF_8)), "Probe");
            // A stand-in player never added to the level, for the collision contexts and the placing contexts.
            this.probe = new ServerPlayer(server, level, profile, ClientInformation.createDefault());
            shape(Shapes.EMPTY);
            shape(Shapes.FULL);
        }

        List<String> run() {
            for (int dx = -2; dx <= 3; dx++) {
                for (int dy = -1; dy <= 3; dy++) {
                    for (int dz = -2; dz <= 2; dz++) {
                        level.setBlock(at.offset(dx, dy, dz), Blocks.AIR.defaultBlockState(), Block.UPDATE_CLIENTS
                                | Block.UPDATE_KNOWN_SHAPE);
                    }
                }
            }
            for (int dx = -2; dx <= 3; dx++) {
                for (int dz = -2; dz <= 2; dz++) {
                    level.setBlock(at.offset(dx, -1, dz), Blocks.STONE.defaultBlockState(), Block.UPDATE_CLIENTS
                            | Block.UPDATE_KNOWN_SHAPE);
                }
            }
            Map<String, Block> blocks = new TreeMap<>();
            for (Block block : BuiltInRegistries.BLOCK) {
                Identifier key = BuiltInRegistries.BLOCK.getKey(block);
                if (key.getNamespace().equals("minecraft")) blocks.put(key.toString(), block);
            }
            List<String> blockLines = new ArrayList<>();
            for (Map.Entry<String, Block> e : blocks.entrySet()) blockLines.add(GSON.toJson(block(e.getKey(), e.getValue())));
            List<String> soundLines = new ArrayList<>();
            for (Map.Entry<String, BlockStateSounds.Sound> e : BlockStateSounds.table(server).entrySet()) {
                soundLines.add(GSON.toJson(sound(e.getKey(), e.getValue())));
            }
            List<String> shapeLines = new ArrayList<>();
            for (int i = 0; i < shapes.size(); i++) {
                JsonObject line = new JsonObject();
                line.addProperty("shape", i);
                line.add("boxes", shapes.get(i));
                shapeLines.add(GSON.toJson(line));
            }
            List<String> itemLines = new ArrayList<>();
            List<String> fuelLines = new ArrayList<>();
            items(itemLines, fuelLines);

            JsonObject head = new JsonObject();
            head.addProperty("sweep", "block states");
            head.addProperty("format", FORMAT);
            head.addProperty("blocks", blocks.size());
            head.addProperty("states", states);
            head.addProperty("shapes", shapes.size());
            head.addProperty("items", itemLines.size() - 1);
            head.addProperty("fuels", fuelLines.size());
            List<String> lines = new ArrayList<>();
            lines.add(GSON.toJson(head));
            lines.addAll(soundLines);
            lines.addAll(blockLines);
            lines.addAll(shapeLines);
            lines.addAll(itemLines);
            lines.addAll(fuelLines);
            return lines;
        }

        static JsonObject sound(String name, BlockStateSounds.Sound sound) {
            JsonObject line = new JsonObject();
            line.addProperty("soundType", name);
            if (sound.breakSound() != null) line.addProperty("break", sound.breakSound());
            if (sound.step() != null) line.addProperty("step", sound.step());
            if (sound.place() != null) line.addProperty("place", sound.place());
            if (sound.hit() != null) line.addProperty("hit", sound.hit());
            if (sound.fall() != null) line.addProperty("fall", sound.fall());
            line.add("volume", number(sound.volume()));
            line.add("pitch", number(sound.pitch()));
            return line;
        }

        /** One block's line. */
        JsonObject block(String id, Block block) {
            List<Property<?>> properties = new ArrayList<>(block.getStateDefinition().getProperties());
            JsonObject line = new JsonObject();
            line.addProperty("block", id);
            JsonArray props = new JsonArray();
            for (Property<?> property : properties) {
                JsonArray pair = new JsonArray();
                pair.add(property.getName());
                JsonArray values = new JsonArray();
                for (Object value : property.getPossibleValues()) values.add(valueName(property, value));
                pair.add(values);
                props.add(pair);
            }
            line.add("properties", props);
            line.addProperty("defaultState", stateIndex(block.defaultBlockState(), properties));
            if (block.getFriction() != 0.6f) line.add("friction", number(block.getFriction()));
            if (block.getSpeedFactor() != 1f) line.add("speedFactor", number(block.getSpeedFactor()));
            if (block.getJumpFactor() != 1f) line.add("jumpFactor", number(block.getJumpFactor()));

            Collection<BlockState> possible = block.getStateDefinition().getPossibleStates();
            BlockState[] ordered = new BlockState[possible.size()];
            for (BlockState state : possible) ordered[stateIndex(state, properties)] = state;
            Map<String, List<JsonElement>> columns = new LinkedHashMap<>();
            for (String field : new String[] {"collision", "outline", "collisionByEntity", "lightEmission", "lightBlock",
                    "faceOcclusion", "flags", "soundType", "fluid", "blockEntity"}) {
                columns.put(field, new ArrayList<>());
            }
            boolean offsetCollision = false;
            boolean offsetOutline = false;
            for (BlockState state : ordered) {
                states++;
                Measured m = measure(state);
                offsetCollision |= m.collisionMoves;
                offsetOutline |= m.outlineMoves;
                columns.get("collision").add(new JsonPrimitive(m.collision));
                columns.get("outline").add(new JsonPrimitive(m.outline));
                columns.get("collisionByEntity").add(m.byEntity);
                columns.get("lightEmission").add(new JsonPrimitive(state.getLightEmission()));
                columns.get("lightBlock").add(new JsonPrimitive(state.getLightDampening()));
                columns.get("faceOcclusion").add(m.faces);
                columns.get("flags").add(new JsonPrimitive(m.flags));
                String sound = BlockStateSounds.name(state);
                columns.get("soundType").add(sound == null ? JsonNull.INSTANCE : new JsonPrimitive(sound));
                FluidState fluid = state.getFluidState();
                columns.get("fluid").add(fluid.isEmpty() ? JsonNull.INSTANCE : new JsonPrimitive(
                        BuiltInRegistries.FLUID.getKey(fluid.getType()) + "#" + fluid.getAmount()));
                columns.get("blockEntity").add(state.hasBlockEntity() ? new JsonPrimitive(true) : JsonNull.INSTANCE);
            }
            JsonObject offset = offset(block, offsetCollision, offsetOutline);
            if (offset != null) line.add("offset", offset);
            for (Map.Entry<String, List<JsonElement>> column : columns.entrySet()) {
                List<JsonElement> values = column.getValue();
                if (values.stream().allMatch(JsonElement::isJsonNull)) continue;
                line.add(column.getKey(), encode(properties, values));
            }
            return line;
        }

        /** What one state measures. */
        record Measured(int collision, int outline, JsonElement byEntity, JsonElement faces, int flags,
                boolean collisionMoves, boolean outlineMoves) {}

        Measured measure(BlockState state) {
            int flags = 0;
            JsonElement faces = JsonNull.INSTANCE;
            JsonElement byEntity = JsonNull.INSTANCE;
            int collision;
            int outline;
            boolean moves = false;
            boolean outlineMoves = false;
            try {
                level.setBlock(at, state, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
                VoxelShape col = state.getCollisionShape(level, at);
                VoxelShape out = state.getShape(level, at);
                Vec3 back = Vec3.ZERO;
                if (state.hasOffsetFunction()) {
                    // Whether the game moves a shape by position: read it again at a spot with another offset. A shape
                    // the same at both is kept as it is; one that moved by the offset is kept without it.
                    Vec3 off = state.getOffset(at);
                    BlockPos other = null;
                    for (int dx = 1; dx <= 3 && other == null; dx++) {
                        if (!state.getOffset(at.east(dx)).equals(off)) other = at.east(dx);
                    }
                    if (other == null) throw new IllegalStateException(state + ": the same offset at four spots");
                    level.setBlock(other, state, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
                    Vec3 offOther = state.getOffset(other);
                    VoxelShape colOther = state.getCollisionShape(level, other);
                    VoxelShape outOther = state.getShape(level, other);
                    level.setBlock(other, Blocks.AIR.defaultBlockState(), Block.UPDATE_CLIENTS
                            | Block.UPDATE_KNOWN_SHAPE);
                    moves = movedBy(state, "collision", col, colOther, off, offOther);
                    if (moves) {
                        col = col.move(off.scale(-1));
                        back = off.scale(-1);
                    }
                    outlineMoves = movedBy(state, "outline", out, outOther, off, offOther);
                    if (outlineMoves) out = out.move(off.scale(-1));
                }
                collision = shape(col);
                outline = shape(out);
                probe.setShiftKeyDown(false);
                probe.setPos(at.getX() + 0.5, at.getY() + 1.0, at.getZ() + 0.5);
                int above = shape(state.getCollisionShape(level, at, CollisionContext.of(probe)).move(back));
                probe.setShiftKeyDown(true);
                int aboveSneaking = shape(state.getCollisionShape(level, at, CollisionContext.of(probe)).move(back));
                probe.setShiftKeyDown(false);
                probe.setPos(at.getX() + 0.5, at.getY() - 1.8, at.getZ() + 0.5);
                int below = shape(state.getCollisionShape(level, at, CollisionContext.of(probe)).move(back));
                if (above != collision || aboveSneaking != collision || below != collision) {
                    JsonArray three = new JsonArray();
                    three.add(above);
                    three.add(aboveSneaking);
                    three.add(below);
                    byEntity = three;
                }
                if (state.useShapeForLightOcclusion()) {
                    JsonArray six = new JsonArray();
                    for (Direction d : Direction.values()) six.add(shape(state.getFaceOcclusionShape(d)));
                    faces = six;
                }
                ItemStack stone = new ItemStack(Items.STONE);
                BlockPlaceContext clicked = new BlockPlaceContext(probe, InteractionHand.MAIN_HAND, stone,
                        new BlockHitResult(Vec3.atCenterOf(at), Direction.UP, at, false));
                BlockPlaceContext onBeneath = new BlockPlaceContext(probe, InteractionHand.MAIN_HAND, stone,
                        new BlockHitResult(Vec3.atCenterOf(at.below()).add(0, 0.5, 0), Direction.UP, at.below(), false));
                if (state.propagatesSkylightDown()) flags |= 1;
                if (state.canOcclude()) flags |= 1 << 1;
                if (state.isSolidRender()) flags |= 1 << 2;
                if (state.canBeReplaced()) flags |= 1 << 3;
                if (clicked.replacingClickedOnBlock()) flags |= 1 << 4;
                if (onBeneath.getClickedPos().equals(at) && onBeneath.canPlace()) flags |= 1 << 5;
                if (state.isFaceSturdy(level, at, Direction.UP)) flags |= 1 << 6;
                if (state.isAir()) flags |= 1 << 7;
            } finally {
                level.setBlock(at, Blocks.AIR.defaultBlockState(), Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
            }
            return new Measured(collision, outline, byEntity, faces, flags, moves, outlineMoves);
        }

        /** Whether a shape read at two spots with other offsets moved by the offset; fails if neither holds. */
        static boolean movedBy(BlockState state, String what, VoxelShape here, VoxelShape there, Vec3 offHere,
                Vec3 offThere) {
            if (key(here).equals(key(there))) return false;
            if (key(here.move(offHere.scale(-1))).equals(key(there.move(offThere.scale(-1))))) return true;
            throw new IllegalStateException(state + ": its " + what + " changes by position other than by its offset");
        }

        /**
         * How far the game moves a block by position (its default state, on a 16 by 16 grid of spots): the largest
         * move along x or z, the deepest move down, and whether its collision moves too; null for a block it never
         * moves.
         */
        JsonObject offset(Block block, boolean collisionMoves, boolean outlineMoves) {
            BlockState state = block.defaultBlockState();
            if (!state.hasOffsetFunction()) return null;
            double xz = 0;
            double down = 0;
            for (int x = 0; x < 16; x++) {
                for (int z = 0; z < 16; z++) {
                    Vec3 o = state.getOffset(at.offset(x, 0, z));
                    xz = Math.max(xz, Math.max(Math.abs(o.x), Math.abs(o.z)));
                    down = Math.max(down, -o.y);
                }
            }
            JsonObject offset = new JsonObject();
            offset.add("xz", number(round(xz, 6)));
            if (down > 0) offset.add("y", number(round(down, 6)));
            if (collisionMoves) offset.addProperty("collision", true);
            if (outlineMoves) offset.addProperty("outline", true);
            return offset;
        }

        /** Every item's combat numbers and fuel. */
        void items(List<String> itemLines, List<String> fuelLines) {
            // A player's own base values, read on the stand-in player.
            double baseDamage = probe.getAttributeBaseValue(Attributes.ATTACK_DAMAGE);
            double baseSpeed = probe.getAttributeBaseValue(Attributes.ATTACK_SPEED);
            JsonObject hand = new JsonObject();
            hand.add("damage", number(round(baseDamage, 4)));
            hand.add("attackSpeed", number(round(baseSpeed, 4)));
            JsonObject handLine = new JsonObject();
            handLine.add("hand", hand);
            itemLines.add(GSON.toJson(handLine));
            Map<String, Item> items = new TreeMap<>();
            for (Item item : BuiltInRegistries.ITEM) {
                Identifier key = BuiltInRegistries.ITEM.getKey(item);
                if (key.getNamespace().equals("minecraft") && item != Items.AIR) items.put(key.toString(), item);
            }
            for (Map.Entry<String, Item> e : items.entrySet()) {
                ItemStack stack = new ItemStack(e.getValue());
                ItemAttributeModifiers modifiers = stack.getOrDefault(DataComponents.ATTRIBUTE_MODIFIERS,
                        ItemAttributeModifiers.EMPTY);
                double damage = round(modifiers.compute(Attributes.ATTACK_DAMAGE, baseDamage, EquipmentSlot.MAINHAND), 4);
                double speed = round(modifiers.compute(Attributes.ATTACK_SPEED, baseSpeed, EquipmentSlot.MAINHAND), 4);
                if (damage != round(baseDamage, 4) || speed != round(baseSpeed, 4)) {
                    JsonObject line = new JsonObject();
                    line.addProperty("item", e.getKey());
                    line.add("damage", number(damage));
                    line.add("attackSpeed", number(speed));
                    itemLines.add(GSON.toJson(line));
                }
            }
            for (Map.Entry<String, Item> e : items.entrySet()) {
                JsonObject fuel = fuel(e.getKey(), e.getValue());
                if (fuel != null) fuelLines.add(GSON.toJson(fuel));
            }
            if (fuelLines.isEmpty()) {
                throw new IllegalStateException("no item burnt: the furnace's saved data names no " + LIT_TOTAL_TIME);
            }
            level.setBlock(furnaceAt, Blocks.AIR.defaultBlockState(), Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
        }

        /**
         * One item as a furnace's fuel: a fresh furnace with raw iron to smelt and one of the item as fuel, ticked once
         * by the game's own furnace tick; its burn time is read from the furnace's saved data ({@code lit_total_time})
         * and what the fuel slot holds afterwards is the item's remainder. Null when the furnace does not burn it.
         */
        JsonObject fuel(String id, Item item) {
            level.setBlock(furnaceAt, Blocks.AIR.defaultBlockState(), Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
            BlockState furnaceState = Blocks.FURNACE.defaultBlockState();
            level.setBlock(furnaceAt, furnaceState, Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE);
            BlockEntity entity = level.getBlockEntity(furnaceAt);
            if (!(entity instanceof AbstractFurnaceBlockEntity furnace)) {
                throw new IllegalStateException("no furnace block entity at " + furnaceAt);
            }
            furnace.setItem(0, new ItemStack(Items.RAW_IRON));
            furnace.setItem(1, new ItemStack(item));
            AbstractFurnaceBlockEntity.serverTick(level, furnaceAt, level.getBlockState(furnaceAt), furnace);
            CompoundTag saved = furnace.saveWithoutMetadata(level.registryAccess());
            Tag total = saved.get(LIT_TOTAL_TIME);
            int ticks = total == null ? 0 : total.asInt().orElse(0);
            if (ticks <= 0) return null;
            JsonObject line = new JsonObject();
            line.addProperty("fuel", id);
            line.addProperty("ticks", ticks);
            ItemStack left = furnace.getItem(1);
            if (!left.isEmpty()) {
                line.addProperty("remainder", BuiltInRegistries.ITEM.getKey(left.getItem()).toString());
            }
            return line;
        }

        /** The index of a shape, numbering it when it is new. */
        int shape(VoxelShape shape) {
            String key = key(shape);
            Integer index = shapeIndex.get(key);
            if (index != null) return index;
            shapeIndex.put(key, shapes.size());
            shapes.add(GSON.fromJson(key, JsonArray.class));
            return shapes.size() - 1;
        }

        int shape(JsonArray boxes) {
            String key = GSON.toJson(boxes);
            shapeIndex.put(key, shapes.size());
            shapes.add(boxes);
            return shapes.size() - 1;
        }

        /** A shape's boxes in pixels, sorted, as JSON. */
        static String key(VoxelShape shape) {
            List<double[]> boxes = new ArrayList<>();
            for (AABB box : shape.toAabbs()) {
                boxes.add(new double[] {px(box.minX), px(box.minY), px(box.minZ), px(box.maxX), px(box.maxY),
                        px(box.maxZ)});
            }
            boxes.sort((a, b) -> {
                for (int i = 0; i < 6; i++) {
                    int c = Double.compare(a[i], b[i]);
                    if (c != 0) return c;
                }
                return 0;
            });
            JsonArray array = new JsonArray();
            for (double[] box : boxes) {
                JsonArray one = new JsonArray();
                for (double v : box) one.add(number(v));
                array.add(one);
            }
            return GSON.toJson(array);
        }

        /** A coordinate in pixels, to a millionth of a pixel. */
        static double px(double blocks) {
            return round(blocks * 16, 6);
        }
    }

    /** The two shapes every sweep numbers first. */
    static final class Shapes {
        static final JsonArray EMPTY = new JsonArray();
        static final JsonArray FULL = GSON.fromJson("[[0,0,0,16,16,16]]", JsonArray.class);
    }

    /**
     * One value for every state, or the table over only the properties the column depends on: each property is dropped
     * in turn, first to last, while the values still follow from the rest.
     */
    static JsonElement encode(List<Property<?>> properties, List<JsonElement> column) {
        JsonElement first = column.get(0);
        if (column.stream().allMatch(first::equals)) return first;
        int[] radix = new int[properties.size()];
        for (int i = 0; i < radix.length; i++) radix[i] = properties.get(i).getPossibleValues().size();
        List<Integer> keep = new ArrayList<>();
        for (int i = 0; i < radix.length; i++) keep.add(i);
        for (int i = 0; i < radix.length; i++) {
            List<Integer> trial = new ArrayList<>(keep);
            trial.remove(Integer.valueOf(i));
            if (dependsOnly(radix, trial, column)) keep = trial;
        }
        int size = 1;
        for (int i : keep) size *= radix[i];
        JsonElement[] table = new JsonElement[size];
        for (int state = 0; state < column.size(); state++) table[position(radix, keep, state)] = column.get(state);
        JsonArray by = new JsonArray();
        for (int i : keep) by.add(i);
        JsonArray values = new JsonArray();
        for (JsonElement value : table) values.add(value == null ? JsonNull.INSTANCE : value);
        JsonObject encoded = new JsonObject();
        encoded.add("by", by);
        encoded.add("values", values);
        return encoded;
    }

    static boolean dependsOnly(int[] radix, List<Integer> keep, List<JsonElement> column) {
        Map<Integer, JsonElement> seen = new HashMap<>();
        for (int state = 0; state < column.size(); state++) {
            JsonElement before = seen.putIfAbsent(position(radix, keep, state), column.get(state));
            if (before != null && !before.equals(column.get(state))) return false;
        }
        return true;
    }

    /** The place of a state in a table over the kept properties, the last fastest. */
    static int position(int[] radix, List<Integer> keep, int state) {
        int[] digits = new int[radix.length];
        for (int i = radix.length - 1; i >= 0; i--) {
            digits[i] = state % radix[i];
            state /= radix[i];
        }
        int position = 0;
        for (int i : keep) position = position * radix[i] + digits[i];
        return position;
    }

    /** A state's index among its block's states, the last property fastest. */
    static int stateIndex(BlockState state, List<Property<?>> properties) {
        int index = 0;
        for (Property<?> property : properties) {
            List<?> values = property.getPossibleValues();
            index = index * values.size() + values.indexOf(state.getValue(property));
        }
        return index;
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    static String valueName(Property property, Object value) {
        return property.getName((Comparable) value);
    }

    static double round(double value, int places) {
        return new BigDecimal(value).setScale(places, java.math.RoundingMode.HALF_UP).doubleValue();
    }

    /** A number as JSON: a whole number without a fraction, any other as its shortest decimal. */
    static JsonPrimitive number(double value) {
        if (value == Math.rint(value) && Math.abs(value) < 1e15) return new JsonPrimitive((long) value);
        return new JsonPrimitive(value);
    }

    /** A float as JSON by its own decimal text (0.98, not 0.9800000190734863). */
    static JsonPrimitive number(float value) {
        return number(Double.parseDouble(Float.toString(value)));
    }
}
