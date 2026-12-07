package dev.mcsupermods.parity;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.mojang.authlib.GameProfile;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.entity.FakePlayer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.boss.enderdragon.EnderDragon;
import net.minecraft.world.item.BucketItem;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.EndPortalBlock;
import net.minecraft.world.level.block.NetherPortalBlock;
import net.minecraft.world.level.block.entity.TheEndGatewayBlockEntity;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.dimension.end.EnderDragonFight;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.levelgen.feature.EndSpikeFeature;
import net.minecraft.world.level.levelgen.structure.StructureSet;
import net.minecraft.world.level.levelgen.structure.StructureStart;
import net.minecraft.world.level.levelgen.structure.placement.RandomSpreadStructurePlacement;
import net.minecraft.world.level.portal.TeleportTransition;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * B1030 spike (throwaway): a play check on a dedicated server whose world was made from one of the spike's World
 * Types ({@code level-type=b1030:play_x}, or {@code minecraft:normal} for the control). Runs on its own when
 * {@code B1030_PROBE_OUT} is set: S13 and S14 (the Nether loads, portals link both ways, fortresses and bastions
 * start, the Nether's rules), S18 (the dragon at the first entry, pillars and crystals, the exit portal, gateways,
 * End cities) and S21 (a World Type without a Nether or an End). Only vanilla's own methods are called, on the
 * server thread; the server halts itself when the probe is done.
 */
public class B1030Probe implements ModInitializer {
    private final JsonObject out = new JsonObject();
    private final List<String> log = new ArrayList<>();
    private int tick;
    private int stage;
    private int stageTick;
    private Entity overworldPiglin;
    private Entity netherPiglin;
    private FakePlayer endPlayer;
    private EnderDragon dragon;

    @Override
    public void onInitialize() {
        String path = System.getenv("B1030_PROBE_OUT");
        if (path == null || path.isBlank()) return;
        ServerLifecycleEvents.SERVER_STARTED.register(server -> note("started"));
        ServerTickEvents.END_SERVER_TICK.register(server -> {
            try {
                step(server, Path.of(path));
            } catch (Throwable t) {
                t.printStackTrace();
                out.addProperty("fatal", String.valueOf(t));
                finish(server, Path.of(path));
            }
        });
    }

    private void note(String s) {
        log.add(tick + ": " + s);
        System.out.println("[b1030] " + s);
    }

    private void step(MinecraftServer server, Path file) {
        tick++;
        stageTick++;
        ServerLevel overworld = server.overworld();
        ServerLevel nether = server.getLevel(Level.NETHER);
        ServerLevel end = server.getLevel(Level.END);
        switch (stage) {
            case 0 -> {
                if (tick < 20) return;
                levels(server);
                if (nether != null) {
                    safe("netherRules", () -> netherRules(nether));
                    safe("portal", () -> portal(overworld, nether));
                    safe("netherStructures", () -> starts(server, nether, "nether_complexes", 6));
                    safe("piglins", () -> spawnPiglins(overworld, nether));
                    safe("water", () -> water(overworld, nether));
                } else {
                    safe("portal", () -> portal(overworld, null));
                }
                if (end != null) {
                    safe("endEntry", () -> enterEnd(overworld, end));
                    safe("endCities", () -> starts(server, end, "end_cities", 12));
                }
                next();
            }
            case 1 -> {
                // 400 ticks: piglins zombify after 300 in a dimension that zombifies them; the dragon appears.
                if (end != null && stageTick % 100 == 0) note("end dragons " + end.getDragons().size());
                if (stageTick < 400) return;
                safe("piglinsAfter", this::piglinsAfter);
                if (end == null) {
                    finish(server, file);
                    return;
                }
                safe("endBefore", () -> endBefore(end));
                next();
            }
            case 2 -> {
                if (end.getDragons().isEmpty() && stageTick < 400) {
                    // No dragon yet: load the arena as a player in it would, then wait again.
                    if (stageTick == 1) {
                        out.addProperty("forcedArena", true);
                        for (int x = -8; x <= 8; x++) for (int z = -8; z <= 8; z++) end.setChunkForced(x, z, true);
                    }
                    return;
                }
                safe("dragonSeen", () -> {
                    JsonObject d = obj("dragon");
                    d.addProperty("dragons", end.getDragons().size());
                    d.addProperty("seenAtStageTick", stageTick);
                    endBefore2(end, d);
                });
                if (!end.getDragons().isEmpty()) {
                    dragon = end.getDragons().get(0);
                    safe("kill", () -> dragon.kill(end));
                }
                next();
            }
            case 3 -> {
                EnderDragonFight fight = end.getDragonFight();
                boolean killed = fight != null && fight.hasPreviouslyKilledDragon();
                if (!killed && stageTick < 500) return;
                obj("dragon").addProperty("killRegisteredAfterTicks", killed ? stageTick : -1);
                if (!killed && fight != null && dragon != null) {
                    safe("setDragonKilled", () -> fight.setDragonKilled(dragon));
                    obj("dragon").addProperty("killFallback", "setDragonKilled");
                }
                next();
            }
            case 4 -> {
                if (stageTick < 40) return;
                safe("exitPortal", () -> exitPortal(end));
                safe("gateway", () -> gateway(end));
                finish(server, file);
            }
            default -> {
            }
        }
    }

    private void next() {
        stage++;
        stageTick = 0;
    }

    private JsonObject obj(String name) {
        if (!out.has(name)) out.add(name, new JsonObject());
        return out.getAsJsonObject(name);
    }

    private void safe(String name, Runnable r) {
        try {
            r.run();
        } catch (Throwable t) {
            t.printStackTrace();
            obj("errors").addProperty(name, String.valueOf(t));
        }
    }

    private void levels(MinecraftServer server) {
        JsonArray levels = new JsonArray();
        for (ServerLevel level : server.getAllLevels()) {
            JsonObject l = new JsonObject();
            l.addProperty("key", level.dimension().identifier().toString());
            l.addProperty("type", String.valueOf(level.dimensionTypeRegistration().unwrapKey().map(k -> k.identifier().toString()).orElse("inline")));
            l.addProperty("minY", level.getMinY());
            l.addProperty("height", level.getHeight());
            l.addProperty("logicalHeight", level.dimensionType().logicalHeight());
            l.addProperty("coordinateScale", level.dimensionType().coordinateScale());
            l.addProperty("generator", level.getChunkSource().getGenerator().getClass().getSimpleName());
            l.addProperty("biomeSource", level.getChunkSource().getGenerator().getBiomeSource().getClass().getSimpleName());
            l.addProperty("dragonFight", level.getDragonFight() != null);
            levels.add(l);
        }
        out.add("levels", levels);
        note("levels " + levels.size());
    }

    private void netherRules(ServerLevel nether) {
        JsonObject r = obj("netherRules");
        var a = nether.environmentAttributes();
        r.addProperty("waterEvaporates", a.getDimensionValue(EnvironmentAttributes.WATER_EVAPORATES));
        r.addProperty("bedDestroyOnUse", a.getDimensionValue(EnvironmentAttributes.BED_RULE).destroyOnUse());
        r.addProperty("piglinsZombify", a.getDimensionValue(EnvironmentAttributes.PIGLINS_ZOMBIFY));
        r.addProperty("respawnAnchorWorks", a.getDimensionValue(EnvironmentAttributes.RESPAWN_ANCHOR_WORKS));
        r.addProperty("fastLava", a.getDimensionValue(EnvironmentAttributes.FAST_LAVA));
        r.addProperty("seaLevel", nether.getSeaLevel());
    }

    private static int ground(ServerLevel level, int x, int z) {
        level.getChunk(x >> 4, z >> 4);
        return level.getHeight(Heightmap.Types.MOTION_BLOCKING, x, z);
    }

    /** A portal built in the overworld at (800, ground, 400), its way into the Nether and back. */
    private void portal(ServerLevel overworld, ServerLevel nether) {
        JsonObject p = obj("portal");
        int x = 800, z = 400;
        int y = ground(overworld, x, z);
        var rect = overworld.getPortalForcer().createPortal(new BlockPos(x, y, z), Direction.Axis.X).orElseThrow();
        BlockPos from = rect.minCorner;
        p.addProperty("overworldPortal", from.toShortString());
        Entity stand = EntityTypes.ARMOR_STAND.create(overworld, EntitySpawnReason.COMMAND);
        stand.snapTo(from.getX() + 0.5, from.getY(), from.getZ() + 0.5);
        TeleportTransition there = ((NetherPortalBlock) Blocks.NETHER_PORTAL).getPortalDestination(overworld, stand, from);
        if (there == null) {
            p.addProperty("there", "null");
            return;
        }
        p.addProperty("thereLevel", there.newLevel().dimension().identifier().toString());
        p.addProperty("therePos", there.position().toString());
        p.addProperty("scaleX", from.getX() / Math.max(1e-9, there.position().x));
        p.addProperty("scaleZ", from.getZ() / Math.max(1e-9, there.position().z));
        ServerLevel target = there.newLevel();
        var found = target.getPortalForcer().findClosestPortalPosition(BlockPos.containing(there.position()), true,
                target.getWorldBorder());
        p.addProperty("netherPortalFound", found.map(BlockPos::toShortString).orElse("none"));
        if (found.isEmpty()) return;
        BlockPos back = found.get();
        p.addProperty("netherPortalY", back.getY());
        p.addProperty("netherLogicalHeight", target.dimensionType().logicalHeight());
        Entity stand2 = EntityTypes.ARMOR_STAND.create(target, EntitySpawnReason.COMMAND);
        stand2.snapTo(back.getX() + 0.5, back.getY(), back.getZ() + 0.5);
        TeleportTransition home = ((NetherPortalBlock) Blocks.NETHER_PORTAL).getPortalDestination(target, stand2, back);
        if (home == null) {
            p.addProperty("home", "null");
            return;
        }
        p.addProperty("homeLevel", home.newLevel().dimension().identifier().toString());
        p.addProperty("homePos", home.position().toString());
        p.addProperty("homeDistance", home.position().distanceTo(Vec3.atBottomCenterOf(from)));
        note("portal " + p);
    }

    /** Starts of a structure set at its potential chunks in `regions` x `regions` regions round the origin. */
    private void starts(MinecraftServer server, ServerLevel level, String setName, int regions) {
        Holder<StructureSet> set = server.registryAccess().lookupOrThrow(Registries.STRUCTURE_SET)
                .getOrThrow(ResourceKey.create(Registries.STRUCTURE_SET, Identifier.withDefaultNamespace(setName)));
        RandomSpreadStructurePlacement placement = (RandomSpreadStructurePlacement) set.value().placement();
        JsonObject s = obj("starts_" + setName);
        int potential = 0;
        JsonObject byStructure = new JsonObject();
        JsonArray where = new JsonArray();
        long seed = level.getSeed();
        for (int rx = -regions / 2; rx < regions - regions / 2; rx++) {
            for (int rz = -regions / 2; rz < regions - regions / 2; rz++) {
                if (setName.equals("end_cities") && Math.abs(rx) < 3 && Math.abs(rz) < 3) continue;
                ChunkPos c = placement.getPotentialStructureChunk(seed, rx * placement.spacing(), rz * placement.spacing());
                potential++;
                ChunkAccess chunk = level.getChunkSource().getChunk(c.x(), c.z(), ChunkStatus.STRUCTURE_STARTS, true);
                for (var e : chunk.getAllStarts().entrySet()) {
                    StructureStart start = e.getValue();
                    if (start == null || start.getPieces().isEmpty()) continue;
                    String id = server.registryAccess().lookupOrThrow(Registries.STRUCTURE).getKey(e.getKey()).toString();
                    byStructure.addProperty(id, (byStructure.has(id) ? byStructure.get(id).getAsInt() : 0) + 1);
                    where.add(id + " at chunk " + c.x() + " " + c.z() + " pieces " + start.getPieces().size());
                }
            }
        }
        s.addProperty("potential", potential);
        s.add("started", byStructure);
        s.add("where", where);
        note(setName + " " + byStructure);
    }

    private void spawnPiglins(ServerLevel overworld, ServerLevel nether) {
        overworldPiglin = place(overworld, EntityTypes.PIGLIN, 16, 16);
        netherPiglin = place(nether, EntityTypes.PIGLIN, 16, 16);
    }

    private static Entity place(ServerLevel level, EntityType<?> type, int x, int z) {
        level.setChunkForced(x >> 4, z >> 4, true);
        int y = ground(level, x, z);
        if (level.dimension() == Level.NETHER) {
            // The Nether's heightmap meets the roof: stand on a block of our own at y 70 instead.
            for (int dy = -1; dy <= 2; dy++) for (int dx = -1; dx <= 1; dx++) for (int dz = -1; dz <= 1; dz++) {
                level.setBlock(new BlockPos(x + dx, 70 + dy, z + dz),
                        dy == -1 ? Blocks.NETHERRACK.defaultBlockState() : Blocks.AIR.defaultBlockState(), 3);
            }
            y = 70;
        }
        Entity e = type.create(level, EntitySpawnReason.COMMAND);
        e.snapTo(x + 0.5, y, z + 0.5);
        level.addFreshEntity(e);
        return e;
    }

    private void piglinsAfter() {
        JsonObject p = obj("piglins");
        p.addProperty("overworldPiglinRemoved", overworldPiglin == null || overworldPiglin.isRemoved());
        p.addProperty("netherPiglinRemoved", netherPiglin == null || netherPiglin.isRemoved());
        if (netherPiglin != null) {
            ServerLevel nether = (ServerLevel) netherPiglin.level();
            var near = nether.getEntities(EntityTypes.ZOMBIFIED_PIGLIN, new AABB(0, 0, 0, 40, 255, 40), e -> true);
            p.addProperty("zombifiedNearNetherPiglin", near.size());
        }
        if (overworldPiglin != null) {
            ServerLevel ow = (ServerLevel) overworldPiglin.level();
            var near = ow.getEntities(EntityTypes.ZOMBIFIED_PIGLIN, new AABB(0, -64, 0, 40, 320, 40), e -> true);
            p.addProperty("zombifiedNearOverworldPiglin", near.size());
        }
    }

    /** A water bucket emptied in each dimension (the real path of a player's use). */
    private void water(ServerLevel overworld, ServerLevel nether) {
        JsonObject w = obj("water");
        for (ServerLevel level : new ServerLevel[] {overworld, nether}) {
            BlockPos pos = new BlockPos(20, 71, 20);
            level.getChunk(pos);
            for (int dy = -1; dy <= 0; dy++) {
                level.setBlock(pos.above(dy), dy == -1 ? Blocks.STONE.defaultBlockState() : Blocks.AIR.defaultBlockState(), 3);
            }
            boolean used = ((BucketItem) Items.WATER_BUCKET).emptyContents(null, level, pos, null);
            w.addProperty(level.dimension().identifier().getPath() + "Used", used);
            w.addProperty(level.dimension().identifier().getPath() + "Block",
                    level.getBlockState(pos).getBlock().getDescriptionId());
        }
    }

    /** A fake player goes through an End portal as a player does. */
    private void enterEnd(ServerLevel overworld, ServerLevel end) {
        JsonObject e = obj("endEntry");
        e.addProperty("dragonFightBefore", end.getDragonFight() != null);
        BlockPos at = new BlockPos(0, ground(overworld, 0, 0) + 2, 0);
        endPlayer = FakePlayer.get(overworld, new GameProfile(UUID.fromString("00000000-0000-4000-8000-00000000b103"), "b1030"));
        endPlayer.snapTo(at.getX() + 0.5, at.getY(), at.getZ() + 0.5);
        TeleportTransition t = ((EndPortalBlock) Blocks.END_PORTAL).getPortalDestination(overworld, endPlayer, at);
        e.addProperty("transitionLevel", t == null ? "null" : t.newLevel().dimension().identifier().toString());
        if (t == null) return;
        e.addProperty("transitionPos", t.position().toString());
        try {
            overworld.addNewPlayer(endPlayer);
            Entity moved = endPlayer.teleport(t);
            e.addProperty("teleported", moved != null);
            e.addProperty("playerLevel", endPlayer.level().dimension().identifier().toString());
            e.addProperty("playersInEnd", end.players().size());
        } catch (Throwable ex) {
            e.addProperty("teleportError", String.valueOf(ex));
            ex.printStackTrace();
        }
    }

    private void endBefore(ServerLevel end) {
        JsonObject d = obj("dragon");
        d.addProperty("dragonsAfter400", end.getDragons().size());
        d.addProperty("fight", end.getDragonFight() != null);
    }

    private void endBefore2(ServerLevel end, JsonObject d) {
        JsonArray spikes = new JsonArray();
        int standing = 0;
        for (EndSpikeFeature.EndSpike spike : EndSpikeFeature.getSpikesForLevel(end)) {
            int x = spike.getCenterX(), z = spike.getCenterZ();
            end.getChunk(x >> 4, z >> 4);
            int obsidian = 0;
            for (int y = 0; y < end.getMaxY(); y++) if (end.getBlockState(new BlockPos(x, y, z)).is(Blocks.OBSIDIAN)) obsidian++;
            if (obsidian > 0) standing++;
            spikes.add(x + " " + z + " r" + spike.getRadius() + " h" + spike.getHeight() + " obsidian " + obsidian);
        }
        d.add("spikes", spikes);
        d.addProperty("spikesStanding", standing);
        d.addProperty("crystals", end.getEntities(EntityTypes.END_CRYSTAL, new AABB(-128, 0, -128, 128, 256, 128), x -> true).size());
        EnderDragonFight fight = end.getDragonFight();
        if (fight != null) d.addProperty("aliveCrystals", fight.aliveCrystals());
        JsonObject biomes = new JsonObject();
        for (int[] p : new int[][] {{0, 0}, {100, 0}, {0, 300}, {1500, 0}, {0, -2500}}) {
            biomes.addProperty(p[0] + "," + p[1], end.getBiome(new BlockPos(p[0], 64, p[1])).getRegisteredName());
        }
        d.add("biomes", biomes);
    }

    private void exitPortal(ServerLevel end) {
        JsonObject x = obj("exitPortal");
        int portal = 0, bedrock = 0, lowest = Integer.MAX_VALUE;
        for (int dx = -4; dx <= 4; dx++) for (int dz = -4; dz <= 4; dz++) for (int y = end.getMinY(); y < end.getMaxY(); y++) {
            var s = end.getBlockState(new BlockPos(dx, y, dz));
            if (s.is(Blocks.END_PORTAL)) {
                portal++;
                lowest = Math.min(lowest, y);
            }
            if (s.is(Blocks.BEDROCK)) bedrock++;
        }
        x.addProperty("endPortalBlocks", portal);
        x.addProperty("bedrockBlocks", bedrock);
        x.addProperty("portalY", lowest == Integer.MAX_VALUE ? -1 : lowest);
    }

    private void gateway(ServerLevel end) {
        JsonObject g = obj("gateway");
        BlockPos found = null;
        for (int a = 0; a < 360 && found == null; a += 1) {
            int gx = (int) Math.floor(96 * Math.cos(Math.toRadians(a)));
            int gz = (int) Math.floor(96 * Math.sin(Math.toRadians(a)));
            for (int y = 60; y < 90 && found == null; y++) {
                BlockPos p = new BlockPos(gx, y, gz);
                for (int dx = -1; dx <= 1 && found == null; dx++) for (int dz = -1; dz <= 1 && found == null; dz++) {
                    if (end.getBlockState(p.offset(dx, 0, dz)).is(Blocks.END_GATEWAY)) found = p.offset(dx, 0, dz);
                }
            }
        }
        g.addProperty("gateway", found == null ? "none" : found.toShortString());
        if (found == null) return;
        if (end.getBlockEntity(found) instanceof TheEndGatewayBlockEntity be) {
            Vec3 exit = be.getPortalPosition(end, found);
            g.addProperty("exit", String.valueOf(exit));
            if (exit != null) {
                g.addProperty("exitDistance", Math.sqrt(exit.x * exit.x + exit.z * exit.z));
                BlockPos e = BlockPos.containing(exit);
                g.addProperty("blockBelowExit", end.getBlockState(e.below()).getBlock().getDescriptionId());
                int land = 0;
                for (int dx = -24; dx <= 24; dx += 4) for (int dz = -24; dz <= 24; dz += 4) {
                    if (end.getHeight(Heightmap.Types.WORLD_SURFACE, e.getX() + dx, e.getZ() + dz) > end.getMinY()) land++;
                }
                g.addProperty("landColumnsNearExitOf169", land);
                g.addProperty("exitBiome", end.getBiome(e).getRegisteredName());
            }
        }
    }

    private void finish(MinecraftServer server, Path file) {
        if (stage == 99) return;
        stage = 99;
        JsonArray l = new JsonArray();
        log.forEach(l::add);
        out.add("log", l);
        try {
            if (file.getParent() != null) Files.createDirectories(file.getParent());
            Files.writeString(file, new GsonBuilder().setPrettyPrinting().create().toJson(out) + "\n", StandardCharsets.UTF_8);
        } catch (IOException e) {
            e.printStackTrace();
        }
        System.out.println("[b1030] probe done");
        server.halt(false);
    }
}
