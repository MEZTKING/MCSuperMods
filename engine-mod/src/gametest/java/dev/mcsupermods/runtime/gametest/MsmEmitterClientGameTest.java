package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.client.emitter.EmitterClient;
import dev.mcsupermods.runtime.client.emitter.EmitterMath;
import java.util.Locale;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.Vec3;

/**
 * Client GameTest for particle emitters (ADR 0142 D8 as amended after B1000 CS20), run by
 * {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: see {@code MsmParticleClientGameTest}):
 *
 * <ul>
 *   <li>ten still {@code em_smoker}s (three emitters of 20 a tick each that always spawn, one only while moving) ask
 *       600 a tick; the client spawns exactly {@link EmitterMath#MAX_PER_TICK} and never more; one smoker alone gets all
 *       60, at its {@code head} bone (1.5 blocks up);
 *   <li>a thrown {@code em_star} leaves its {@code trail} at the thrown item;
 *   <li>{@code em_wand} ({@code msm:held_particles}) in the player's main hand spawns at the player's hand
 *       ({@code getRopeHoldPosition}), and held by {@code em_wizard} at its right hand bone's arm end.
 * </ul>
 *
 * <p>The screenshot {@code msm_emitters_cap} is kept as an artefact, never compared.
 */
public class MsmEmitterClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final int X = 500;

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    /** The one player, on the server thread (1.21.11's harness refuses {@code computeOnServer} from there, B1395b). */
    private static ServerPlayer player(MinecraftServer server) {
        return server.getPlayerList().getPlayers().getFirst();
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
            server.runOnServer(s -> {
                ServerLevel level = s.overworld();
                for (int x = X - 12; x <= X + 12; x++) {
                    for (int z = -12; z <= 12; z++) {
                        level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                        for (int y = Y; y <= Y + 6; y++) {
                            level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                        }
                    }
                }
            });
            server.runCommand(String.format(Locale.ROOT, "tp @a %d.5 %d -6.5 0 20", X, Y));
            ClientTestCalls.lookAt(context, 0, 20);
            ClientTestCalls.waitForChunksRender(world);
            context.waitTicks(10);
            cap(context, world);
            trail(context, world);
            held(context, world);
        }
    }

    private static void cap(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        for (int i = 0; i < 10; i++) {
            server.runCommand(String.format(Locale.ROOT, "summon msm_test:em_smoker %.1f %d %.1f {NoAI:1b,Silent:1b}",
                    X - 4.5 + i, Y, 2.5));
        }
        context.waitTicks(20);
        EmitterClient.Stats before = context.computeOnClient(mc -> EmitterClient.stats());
        context.waitTicks(40);
        EmitterClient.Stats after = context.computeOnClient(mc -> EmitterClient.stats());
        context.takeScreenshot("msm_emitters_cap");
        check(after.maxSpawnedInATick() <= EmitterMath.MAX_PER_TICK, "a tick spawned " + after.maxSpawnedInATick());
        check(after.lastRequested() >= 600, "ten smokers asked " + after.lastRequested() + " a tick");
        check(after.lastSpawned() == EmitterMath.MAX_PER_TICK, "the capped tick spawned " + after.lastSpawned());
        long ticks = after.ticks() - before.ticks();
        long spawned = after.spawned() - before.spawned();
        check(spawned == ticks * EmitterMath.MAX_PER_TICK, spawned + " particles in " + ticks + " ticks");
        server.runCommand("kill @e[type=msm_test:em_smoker]");
        server.runCommand(String.format(Locale.ROOT, "summon msm_test:em_smoker %d.5 %d 2.5 {NoAI:1b,Silent:1b}", X, Y));
        context.waitTicks(20);
        EmitterClient.Stats one = context.computeOnClient(mc -> EmitterClient.stats());
        check(one.lastRequested() == 60 && one.lastSpawned() == 60, "one smoker: " + one.lastRequested() + " asked, " + one.lastSpawned() + " spawned");
        Vec3 at = one.lastPlace().get(EmitterClient.Kind.MOB);
        check(at != null && Math.abs(at.y - (Y + 1.5)) < 0.05 && Math.abs(at.x - (X + 0.5)) < 0.05 && Math.abs(at.z - 2.5) < 0.05,
                "the smoker's particles start at " + at + ", not at its head bone");
        server.runCommand("kill @e[type=msm_test:em_smoker]");
        context.waitTicks(5);
    }

    private static void trail(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        long before = context.computeOnClient(mc -> EmitterClient.stats()).spawnedByKind().getOrDefault(EmitterClient.Kind.TRAIL, 0L);
        server.runCommand(String.format(Locale.ROOT,
                "summon msm_runtime:thrown_item %d.5 %d 0.5 {NoGravity:1b,Item:{id:\"msm_test:em_star\",count:1}}", X + 3, Y + 2));
        context.waitTicks(20);
        EmitterClient.Stats after = context.computeOnClient(mc -> EmitterClient.stats());
        long trail = after.spawnedByKind().getOrDefault(EmitterClient.Kind.TRAIL, 0L) - before;
        check(trail >= 40, "the thrown star's trail spawned " + trail + " particles in 20 ticks");
        Vec3 star = context.computeOnClient(mc -> {
            for (Entity e : mc.level.entitiesForRendering()) {
                if (BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()).equals(Identifier.fromNamespaceAndPath("msm_runtime", "thrown_item"))) {
                    return e.position();
                }
            }
            return null;
        });
        Vec3 at = after.lastPlace().get(EmitterClient.Kind.TRAIL);
        check(star != null && at != null && at.distanceTo(star) < 1.0, "the trail starts at " + at + ", the star is at " + star);
        server.runCommand("kill @e[type=msm_runtime:thrown_item]");
        context.waitTicks(5);
    }

    private static void held(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        ItemStack wand = new ItemStack(BuiltInRegistries.ITEM.getValue(Identifier.fromNamespaceAndPath("msm_test", "em_wand")));
        check(!wand.is(Items.AIR), "em_wand is not registered");
        server.runOnServer(s -> player(s).setItemInHand(InteractionHand.MAIN_HAND, wand.copy()));
        context.waitTicks(5);
        long before = context.computeOnClient(mc -> EmitterClient.stats()).spawnedByKind().getOrDefault(EmitterClient.Kind.HELD, 0L);
        context.waitTicks(20);
        EmitterClient.Stats stats = context.computeOnClient(mc -> EmitterClient.stats());
        long held = stats.spawnedByKind().getOrDefault(EmitterClient.Kind.HELD, 0L) - before;
        check(held >= 30 && held <= 50, "the wand in the player's hand spawned " + held + " particles in 20 ticks (2 a tick)");
        Vec3 hand = context.computeOnClient(mc -> mc.player.getRopeHoldPosition(1f));
        Vec3 at = stats.lastPlace().get(EmitterClient.Kind.HELD);
        check(at != null && at.distanceTo(hand) < 0.5, "the wand's particles start at " + at + ", the hand is at " + hand);
        server.runOnServer(s -> player(s).setItemInHand(InteractionHand.MAIN_HAND, ItemStack.EMPTY));
        // A mob holding the wand: its right hand bone's arm end (pivot 2 pixels from the top of a 24-pixel model, then
        // 10 down: 0.75 blocks up, 5/16 to its right).
        // Spawned as a spawn egg does: /summon with NBT skips finalizeSpawn, which gives the held items.
        server.runOnServer(s -> {
            var type = BuiltInRegistries.ENTITY_TYPE.getValue(Identifier.fromNamespaceAndPath("msm_test", "em_wizard"));
            Entity wizard = type.spawn(s.overworld(), new BlockPos(X, Y, 3), EntitySpawnReason.SPAWN_ITEM_USE);
            check(wizard instanceof Mob, "no em_wizard spawned");
            ((Mob) wizard).setNoAi(true);
            wizard.setSilent(true);
        });
        context.waitTicks(20);
        String hands = context.computeOnClient(mc -> {
            StringBuilder out = new StringBuilder("player: " + mc.player.getMainHandItem());
            for (Entity e : mc.level.entitiesForRendering()) {
                if (e instanceof net.minecraft.world.entity.LivingEntity l && !(e instanceof net.minecraft.world.entity.player.Player)) {
                    out.append("; ").append(BuiltInRegistries.ENTITY_TYPE.getKey(e.getType())).append(": ").append(l.getMainHandItem());
                }
            }
            return out.toString();
        });
        check(context.computeOnClient(mc -> mc.player.getMainHandItem().isEmpty()), "the player still holds something: " + hands);
        long heldBefore = context.computeOnClient(mc -> EmitterClient.stats()).spawnedByKind().getOrDefault(EmitterClient.Kind.HELD, 0L);
        context.waitTicks(20);
        EmitterClient.Stats mob = context.computeOnClient(mc -> EmitterClient.stats());
        check(mob.spawnedByKind().getOrDefault(EmitterClient.Kind.HELD, 0L) > heldBefore, "the wizard's wand spawned nothing: " + hands);
        Vec3 mobHand = mob.lastPlace().get(EmitterClient.Kind.HELD);
        double side = mobHand == null ? -1 : Math.hypot(mobHand.x - (X + 0.5), mobHand.z - 3.5);
        check(mobHand != null && Math.abs(mobHand.y - (Y + 0.75)) < 0.05 && Math.abs(side - 5 / 16.0) < 0.05,
                "the wizard's wand particles start at " + mobHand + " (" + side + " from its middle)");
        server.runCommand("kill @e[type=msm_test:em_wizard]");
    }
}
