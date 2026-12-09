package b1156;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/** TQ7: project portal frames lit by their igniter and by light_portal; travel through them. */
final class Portals {
    static final int X0 = 5000;
    static final int Y0 = 120;
    static final int Z0 = 5000;
    static final Map<String, Object> OUT = new LinkedHashMap<>();
    static final List<Runnable> STEPS = new ArrayList<>();
    static final List<Integer> DELAYS = new ArrayList<>();
    static int stepIndex;

    static Block block(String id) {
        return BuiltInRegistries.BLOCK.getOptional(Identifier.parse(id)).orElse(Blocks.AIR);
    }

    /** A frame on axis x (width along x) or z, the inside w by h, its lowest inside block at {@code min}. */
    static void frame(ServerLevel level, BlockPos min, Direction.Axis axis, int w, int h, Block frame, boolean corners) {
        Direction along = axis == Direction.Axis.X ? Direction.EAST : Direction.SOUTH;
        for (int a = -1; a <= w; a++) for (int u = -1; u <= h; u++) {
            BlockPos p = min.relative(along, a).above(u);
            boolean inside = a >= 0 && a < w && u >= 0 && u < h;
            boolean corner = (a == -1 || a == w) && (u == -1 || u == h);
            level.setBlock(p, inside || (corner && !corners) ? Blocks.AIR.defaultBlockState() : frame.defaultBlockState(), 3);
        }
    }

    static Map<String, Object> inside(ServerLevel level, BlockPos min, Direction.Axis axis, int w, int h) {
        Direction along = axis == Direction.Axis.X ? Direction.EAST : Direction.SOUTH;
        Map<String, Integer> counts = new TreeMap<>();
        for (int a = 0; a < w; a++) for (int u = 0; u < h; u++) {
            BlockState s = level.getBlockState(min.relative(along, a).above(u));
            counts.merge(s.toString().replace("Block{", "").replace("}", ""), 1, Integer::sum);
        }
        return new LinkedHashMap<>(counts);
    }

    static void step(int delay, Runnable r) {
        DELAYS.add(delay);
        STEPS.add(r);
    }

    static void next() {
        if (stepIndex >= STEPS.size()) return;
        int i = stepIndex++;
        B1156Spike.after(DELAYS.get(i), () -> {
            try {
                STEPS.get(i).run();
            } catch (Throwable e) {
                B1156Spike.say("ERROR portals step " + i + " " + e);
                e.printStackTrace();
            }
            next();
        });
    }

    static InteractionResult use(ServerPlayer pat, ItemStack held, BlockPos clicked, Direction face) {
        pat.setItemSlot(EquipmentSlot.MAINHAND, held);
        BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(clicked).relative(face, 0.5), face, clicked, false);
        return pat.gameMode.useItemOn(pat, pat.level(), pat.getMainHandItem(), InteractionHand.MAIN_HAND, hit);
    }

    static void run(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        ServerPlayer pat = B1156Spike.pat();
        OUT.clear();
        STEPS.clear();
        DELAYS.clear();
        stepIndex = 0;
        pat.setGameMode(GameType.SURVIVAL);
        OUT.put("gamerules", B1156Spike.obj("players_nether_portal_default_delay", level.getGameRules().get(GameRules.PLAYERS_NETHER_PORTAL_DEFAULT_DELAY),
                "players_nether_portal_creative_delay", level.getGameRules().get(GameRules.PLAYERS_NETHER_PORTAL_CREATIVE_DELAY)));
        Map<String, Object> sizes = new LinkedHashMap<>();
        OUT.put("frames", sizes);
        Object[][] cases = {
            {"sky_2x3_x", "msm_sample_portals:sky_stone", "x", 2, 3, true, "minecraft:flint_and_steel", ""},
            {"sky_1x3_x", "msm_sample_portals:sky_stone", "x", 1, 3, true, "minecraft:flint_and_steel", ""},
            {"sky_2x2_x", "msm_sample_portals:sky_stone", "x", 2, 2, true, "minecraft:flint_and_steel", ""},
            {"sky_21x21_x", "msm_sample_portals:sky_stone", "x", 21, 21, true, "minecraft:flint_and_steel", ""},
            {"sky_22x3_x", "msm_sample_portals:sky_stone", "x", 22, 3, true, "minecraft:flint_and_steel", ""},
            {"sky_2x22_x", "msm_sample_portals:sky_stone", "x", 2, 22, true, "minecraft:flint_and_steel", ""},
            {"sky_4x5_x", "msm_sample_portals:sky_stone", "x", 4, 5, true, "minecraft:flint_and_steel", ""},
            {"sky_2x3_no_corners", "msm_sample_portals:sky_stone", "x", 2, 3, false, "minecraft:flint_and_steel", ""},
            {"sky_2x3_stone_inside", "msm_sample_portals:sky_stone", "x", 2, 3, true, "minecraft:flint_and_steel", "stone"},
            {"sky_3x3_z", "msm_sample_portals:sky_stone", "z", 3, 3, true, "minecraft:flint_and_steel", ""},
            {"sky_2x3_fire_inside", "msm_sample_portals:sky_stone", "x", 2, 3, true, "minecraft:flint_and_steel", "fire"},
            {"stone_2x3_flint", "minecraft:stone", "x", 2, 3, true, "minecraft:flint_and_steel", ""},
            {"obsidian_2x3_flint_vanilla", "minecraft:obsidian", "x", 2, 3, true, "minecraft:flint_and_steel", ""},
            {"obsidian_1x2_flint_vanilla", "minecraft:obsidian", "x", 1, 2, true, "minecraft:flint_and_steel", ""},
            {"ember_2x3_gold_key", "minecraft:gold_block", "x", 2, 3, true, "msm_sample_portals:ember_key", ""},
            {"ember_2x3_copper_key", "minecraft:copper_block", "x", 2, 3, true, "msm_sample_portals:ember_key", ""},
            {"ember_2x3_gold_flint", "minecraft:gold_block", "x", 2, 3, true, "minecraft:flint_and_steel", ""},
            {"sky_2x3_ember_key", "msm_sample_portals:sky_stone", "x", 2, 3, true, "msm_sample_portals:ember_key", ""},
        };
        int k = 0;
        for (Object[] c : cases) {
            final BlockPos min = new BlockPos(X0, Y0, Z0 + 40 * k++);
            final Direction.Axis axis = c[2].equals("x") ? Direction.Axis.X : Direction.Axis.Z;
            final int w = (int) c[3];
            final int h = (int) c[4];
            step(1, () -> {
                frame(level, min, axis, w, h, block((String) c[1]), (boolean) c[5]);
                if (c[7].equals("stone")) level.setBlock(min.above(1), Blocks.STONE.defaultBlockState(), 3);
                if (c[7].equals("fire")) level.setBlock(min, Blocks.FIRE.defaultBlockState(), 3);
            });
            step(2, () -> {
                ItemStack held = new ItemStack(BuiltInRegistries.ITEM.getValue(Identifier.parse((String) c[6])));
                InteractionResult r = use(pat, held, min.below(), Direction.UP);
                ItemStack after = pat.getMainHandItem();
                sizes.put((String) c[0], B1156Spike.obj("inside", w + "x" + h + " axis " + c[2], "frame", c[1], "igniter", c[6],
                        "result", r.toString(), "heldAfter", Screens.show(after), "insideAfter", inside(level, min, axis, w, h)));
            });
        }
        // light_portal: the drift beacon beside an empty drift frame (crying obsidian), used with an empty hand.
        final BlockPos dmin = new BlockPos(X0 + 100, Y0, Z0);
        step(1, () -> {
            frame(level, dmin, Direction.Axis.X, 2, 3, Blocks.CRYING_OBSIDIAN, true);
            level.setBlock(dmin.north(), block("msm_sample_portals:drift_beacon").defaultBlockState(), 3);
            level.setBlock(dmin.offset(0, 0, -3), block("msm_sample_portals:drift_beacon").defaultBlockState(), 3);
        });
        step(2, () -> {
            InteractionResult far = use(pat, ItemStack.EMPTY, dmin.offset(0, 0, -3), Direction.UP);
            Map<String, Object> afterFar = inside(level, dmin, Direction.Axis.X, 2, 3);
            InteractionResult r = use(pat, ItemStack.EMPTY, dmin.north(), Direction.UP);
            OUT.put("light_portal_drift", B1156Spike.obj("beaconTwoAwayResult", far.toString(), "insideAfterFar", afterFar,
                    "beaconBesideResult", r.toString(), "insideAfter", inside(level, dmin, Direction.Axis.X, 2, 3)));
        });
        // Travel: the 2x3 sky portal (case 0), the drift portal, the ember portal (case 14) and the vanilla portal (case 12).
        travel("sky_survival", pat, new BlockPos(X0, Y0, Z0), GameType.SURVIVAL);
        travel("sky_back_creative", pat, null, GameType.CREATIVE);
        travel("drift_survival", pat, dmin, GameType.SURVIVAL);
        travel("ember_creative", pat, new BlockPos(X0, Y0, Z0 + 40 * 14), GameType.CREATIVE);
        travel("vanilla_nether_creative", pat, new BlockPos(X0, Y0, Z0 + 40 * 12), GameType.CREATIVE);
        step(1, () -> {
            pat.teleportTo(level, X0 + 0.5, Y0 + 10, Z0 - 20.5, java.util.Set.of(), 0f, 0f, false);
            pat.setGameMode(GameType.SURVIVAL);
            B1156Spike.write(file, OUT);
            B1156Spike.say("DONE portals");
        });
        next();
    }

    static final Map<String, Object> TRIP = new LinkedHashMap<>();

    /** Puts the player in the portal at {@code inside} (or, for null, back into the exit it arrived in) and counts ticks until its level changes. */
    static void travel(String name, ServerPlayer pat, BlockPos inside, GameType mode) {
        final Object[] st = new Object[4];
        step(1, () -> {
            pat.setGameMode(mode);
            BlockPos at = inside;
            if (at == null) at = (BlockPos) TRIP.get("lastExitInside");
            ServerLevel from = inside == null ? (ServerLevel) TRIP.get("lastLevel") : B1156Spike.SERVER.overworld();
            if (at == null || from == null) {
                OUT.put("travel_" + name, "no portal to stand in");
                st[0] = Boolean.TRUE;
                return;
            }
            pat.setPortalCooldown(0);
            pat.teleportTo(from, at.getX() + 0.5, at.getY(), at.getZ() + 0.5, java.util.Set.of(), 0f, 0f, false);
            st[1] = pat.level().dimension().identifier().toString();
            st[2] = B1156Spike.serverTick;
            st[3] = from.getBlockState(at).toString();
        });
        for (int t = 0; t < 140; t++) {
            step(1, () -> {
                if (st[0] != null) return;
                String now = pat.level().dimension().identifier().toString();
                if (!now.equals(st[1])) {
                    st[0] = Boolean.TRUE;
                    ServerLevel to = pat.level();
                    BlockPos feet = pat.blockPosition();
                    Map<String, Integer> near = new TreeMap<>();
                    BlockPos exit = null;
                    for (BlockPos p : BlockPos.betweenClosed(feet.offset(-4, -3, -4), feet.offset(4, 5, 4))) {
                        BlockState s = to.getBlockState(p);
                        String id = BuiltInRegistries.BLOCK.getKey(s.getBlock()).toString();
                        if (id.contains("portal") || id.contains("sky_stone") || id.contains("gold_block") || id.contains("obsidian")) {
                            String rel = (p.getX() - feet.getX()) + "," + (p.getY() - feet.getY()) + "," + (p.getZ() - feet.getZ());
                            near.merge(id, 1, Integer::sum);
                            if (id.endsWith("portal") && (exit == null || p.getY() < exit.getY())) exit = p.immutable();
                        }
                    }
                    TRIP.put("lastExitInside", exit);
                    TRIP.put("lastLevel", to);
                    OUT.put("travel_" + name, B1156Spike.obj("from", st[1], "standingIn", st[3], "mode", pat.gameMode.getGameModeForPlayer().toString(),
                            "ticksUntilMoved", B1156Spike.serverTick - (long) st[2], "to", now,
                            "arrivedAt", String.format("%.3f %.3f %.3f", pat.getX(), pat.getY(), pat.getZ()),
                            "exitPortalLowest", exit == null ? null : exit.toShortString(), "blocksNear", near,
                            "portalCooldownOnArrival", pat.getPortalCooldown(), "yRot", pat.getYRot()));
                }
            });
        }
        step(1, () -> {
            if (st[0] == null) OUT.put("travel_" + name, B1156Spike.obj("from", st[1], "standingIn", st[3], "movedWithin140", false));
        });
    }
}
