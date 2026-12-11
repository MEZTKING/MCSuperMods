package dev.mcsupermods.runtime.gametest;

import com.google.gson.JsonParser;
import com.mojang.serialization.JsonOps;
import dev.mcsupermods.runtime.events.EventContext;
import dev.mcsupermods.runtime.events.EventRunner;
import dev.mcsupermods.runtime.events.Events;
import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.display.BlockAnimPayload;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import dev.mcsupermods.runtime.registry.mob.MobVariants;
import dev.mcsupermods.runtime.scripting.ScriptHost;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.animal.pig.Pig;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.Vec3;

/**
 * Script API 1.9 and the two actions of ADR 0142 D12 (B1008), on the variant mob {@code msm/msm_test/entity/vm_golem.json}
 * (B1006) and the display blocks {@code display_fan} (a model) and {@code display_pedestal} (items only) of B1005:
 *
 * <ul>
 *   <li>{@code Entity.variant} and {@code Entity.setVariant} through {@code msm/msm_test/script/api19.js} on the golem and
 *   a pig;</li>
 *   <li>{@code World.playBlockAnimation} and {@code Container.role} on the fan, the pedestal, the display machine (the default
 *   layout: an input, a fuel and an output slot), a furnace, a chest and a brewing stand;</li>
 *   <li>the {@code set_variant} action (a named variant with its size, a random one, an unknown id, no mob, a mob without
 *   variants) and the {@code play_block_animation} action (sent to a tracking player; nothing for a block without a
 *   model or an event without a block).</li>
 * </ul>
 */
public class MsmScriptApi19GameTest {
    private static final String SCRIPT = "msm_test:api19: ";
    private static final BlockPos FAN = new BlockPos(1, 1, 1);
    private static final BlockPos MOB = new BlockPos(1, 1, 4);

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static Block block(String path) {
        return BuiltInRegistries.BLOCK.getValue(id(path));
    }

    private static ScriptHost host(GameTestHelper helper) {
        ScriptHost host = ScriptHost.current();
        helper.assertTrue(host != null, "no ScriptHost: SERVER_STARTING did not load scripts");
        return host;
    }

    /** The last api19.js log line that starts with {@code start}, without the prefix and start, or null. */
    private static String logged(GameTestHelper helper, String start) {
        List<String> logs = ScriptLogs.of(host(helper));
        for (int i = logs.size() - 1; i >= 0; i--) {
            if (logs.get(i).startsWith(SCRIPT + start)) {
                return logs.get(i).substring(SCRIPT.length() + start.length());
            }
        }
        return null;
    }

    private static void run(GameTestHelper helper, String handler, EventContext ctx) {
        ScriptHost host = host(helper);
        host.action(id("api19"), id("api19"), id(handler), ctx);
        helper.assertTrue(host.handlerErrors().stream().noneMatch(e -> e.startsWith("script msm_test:api19:")),
                "api19.js errors: " + host.handlerErrors());
    }

    private static void eq(GameTestHelper helper, Object actual, Object expected, String what) {
        helper.assertValueEqual(actual, expected, what);
    }

    @SuppressWarnings("unchecked")
    private static Mob golem(GameTestHelper helper, BlockPos at) {
        EntityType<Mob> type = (EntityType<Mob>) BuiltInRegistries.ENTITY_TYPE.getValue(id("vm_golem"));
        Mob mob = type.spawn(helper.getLevel(), helper.absolutePos(at), EntitySpawnReason.SPAWN_ITEM_USE);
        helper.assertTrue(mob != null, "no vm_golem spawned");
        mob.setNoAi(true);
        // Kept, as GameTestHelper.spawn keeps its mobs: vanilla's Mob.checkDespawn otherwise discards a spawn-egg mob
        // when no (mock) player is within 128 blocks (MsmVariantModelGameTest's helper; the Windows run of 2026-12-11).
        mob.setPersistenceRequired();
        return mob;
    }

    private static String variant(Mob mob) {
        return ((MsmMob) mob).driver().variants().id().orElse("none");
    }

    /** A recording player that tracks the chunks around {@code rel}, every chunk sent and acknowledged (as B1005's test). */
    private static RecordingPlayers.Recorded tracking(GameTestHelper helper, String name, Vec3 rel) {
        RecordingPlayers.Recorded rec = RecordingPlayers.join(helper, name, rel, GameType.CREATIVE);
        ServerPlayer p = rec.player();
        helper.getLevel().getChunkSource().move(p);
        for (int i = 0; i < 250; i++) {
            p.connection.chunkSender.sendNextChunks(p);
            p.connection.chunkSender.onChunkBatchReceivedByClient(64f);
            if (i > 50 && !p.connection.chunkSender.isPending(ChunkPos.containing(p.blockPosition()).pack())) {
                break;
            }
        }
        rec.connection().take();
        return rec;
    }

    // ---- the script members ------------------------------------------------------------------------------

    /** {@code variant} reads the golem's id, {@code setVariant} takes a known id, refuses others and picks at random. */
    @GameTest
    public void scriptsReadAndChangeAMobsVariant(GameTestHelper helper) {
        Mob mob = golem(helper, MOB);
        MobVariants.set((MsmMob) mob, "plain");
        run(helper, "api19_variant", EventContext.forEntity(helper.getLevel(), mob, null, null));
        eq(helper, logged(helper, "variant "),
                "type:msm_test:vm_golem before:plain big:true now:big purple:false still:big random:true known:true number:false",
                "api19_variant on the golem");
        helper.assertTrue(Math.abs(mob.getAttributeValue(Attributes.SCALE) - variantScale(variant(mob))) < 1e-4,
                "the random variant's size: " + variant(mob) + " at " + mob.getAttributeValue(Attributes.SCALE));
        Pig pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, MOB.east(3));
        run(helper, "api19_variant", EventContext.forEntity(helper.getLevel(), pig, null, null));
        eq(helper, logged(helper, "variant "),
                "type:minecraft:pig before:undefined big:false now:undefined purple:false still:undefined random:false "
                        + "known:none number:false",
                "api19_variant on a pig");
        mob.discard();
        pig.discard();
        helper.succeed();
    }

    private static double variantScale(String id) {
        return switch (id) {
            case "horned" -> 1.5;
            case "big" -> 2.0;
            default -> 1.0;
        };
    }

    /**
     * {@code playBlockAnimation} is true for the fan and false for the pedestal (no model) and an empty name; a missing name
     * is a TypeError. {@code role} names each slot by the block's kind, and a slot past the size is a RangeError.
     */
    @GameTest
    public void scriptsPlayBlockAnimationsAndReadSlotRoles(GameTestHelper helper) {
        helper.setBlock(FAN, block("display_fan"));
        helper.setBlock(FAN.east(1), block("display_pedestal"));
        helper.setBlock(FAN.east(2), block("display_machine"));
        helper.setBlock(FAN.east(3), Blocks.FURNACE);
        helper.setBlock(FAN.east(4), Blocks.CHEST);
        helper.setBlock(FAN.east(5), Blocks.BREWING_STAND);
        run(helper, "api19_blocks", EventContext.forBlock(helper.getLevel(), helper.absolutePos(FAN), null));
        eq(helper, logged(helper, "blocks "),
                "fan:true pedestal:false empty:false noname:TypeError pedestal=storage machine=input,fuel,output "
                        + "furnace=input,fuel,output chest=storage,storage,storage,storage "
                        + "brewing=undefined,undefined,undefined,undefined range:RangeError",
                "api19_blocks");
        helper.succeed();
    }

    // ---- the actions -----------------------------------------------------------------------------------------

    /**
     * {@code set_variant} in a mob's own event: a named variant with its size, then one at random; an unknown id changes
     * nothing; a block event without a mob and a pig's event (no variants) do nothing.
     */
    @GameTest(maxTicks = 20)
    public void setVariantActionChangesTheEventsMob(GameTestHelper helper) {
        Events events = Events.CODEC.parse(JsonOps.INSTANCE, JsonParser.parseString("""
                {"msm_test:big": {"actions": [{"type": "set_variant", "variant": "big"}]},
                 "msm_test:purple": {"actions": [{"type": "set_variant", "variant": "purple"}]},
                 "msm_test:any": {"actions": [{"type": "set_variant"}]}}""")).getOrThrow();
        eq(helper, events.errors(), List.of(), "events decode");
        Identifier owner = id("vm_golem");
        Mob mob = golem(helper, MOB);
        MobVariants.set((MsmMob) mob, "plain");
        EventRunner.fire(owner, events, id("big"), EventContext.forEntity(helper.getLevel(), mob, null, null));
        eq(helper, variant(mob), "big", "the variant after set_variant big");
        eq(helper, mob.getAttributeValue(Attributes.SCALE), 2.0, "big's scale");
        EventRunner.fire(owner, events, id("purple"), EventContext.forEntity(helper.getLevel(), mob, null, null));
        eq(helper, variant(mob), "big", "an unknown id changes nothing");
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 60; i++) {
            EventRunner.fire(owner, events, id("any"), EventContext.forEntity(helper.getLevel(), mob, null, null));
            seen.add(variant(mob));
        }
        helper.assertTrue(seen.size() >= 3 && Set.of("plain", "horned", "big", "aiming", "lost").containsAll(seen),
                "random variants over 60 firings: " + seen);
        EventRunner.fire(owner, events, id("big"), EventContext.forBlock(helper.getLevel(), helper.absolutePos(FAN), null));
        Pig pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, MOB.east(3));
        EventRunner.fire(owner, events, id("big"), EventContext.forEntity(helper.getLevel(), pig, null, null));
        helper.assertTrue(pig.isAlive(), "the pig is untouched");
        mob.discard();
        pig.discard();
        helper.succeed();
    }

    /**
     * {@code play_block_animation} in a block event sends the fan's animation to the player tracking it, with or without
     * {@code at}; nothing for the pedestal (no model) or an event without a block.
     */
    @GameTest(maxTicks = 40)
    public void playBlockAnimationActionSendsToTrackingPlayers(GameTestHelper helper) {
        Events events = Events.CODEC.parse(JsonOps.INSTANCE, JsonParser.parseString("""
                {"msm_test:wave": {"actions": [
                  {"type": "play_block_animation", "animation": "wave"},
                  {"type": "play_block_animation", "animation": "spin", "at": "self"}]}}""")).getOrThrow();
        eq(helper, events.errors(), List.of(), "events decode");
        helper.setBlock(FAN, block("display_fan"));
        helper.setBlock(FAN.east(1), block("display_pedestal"));
        Identifier owner = id("display_fan");
        List<String> sent = new ArrayList<>();
        RecordingPlayers.Recorded near = tracking(helper, "b1008near", new Vec3(1.5, 1, 2.5));
        BlockDisplays.observe((player, payload) -> {
            if (player == near.player()) {
                BlockPos rel = payload.pos().subtract(helper.absolutePos(BlockPos.ZERO));
                sent.add(rel.getX() + "," + rel.getY() + "," + rel.getZ() + " " + payload.animation());
            }
        });
        try {
            EventRunner.fire(owner, events, id("wave"), EventContext.forBlock(helper.getLevel(), helper.absolutePos(FAN), null));
            eq(helper, sent, List.of("1,1,1 wave", "1,1,1 spin"), "the fan's animations sent");
            sent.clear();
            EventRunner.fire(owner, events, id("wave"), EventContext.forBlock(helper.getLevel(), helper.absolutePos(FAN.east(1)), null));
            Pig pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, MOB);
            EventRunner.fire(owner, events, id("wave"), EventContext.forEntity(helper.getLevel(), pig, null, null));
            eq(helper, sent, List.of(), "nothing sent for the pedestal or an event without a block");
            pig.discard();
        } finally {
            BlockDisplays.observe(null);
            near.close();
        }
        helper.assertTrue(BlockAnimPayload.MAX_NAME >= 4, "the payload takes the names used here");
        helper.succeed();
    }
}
