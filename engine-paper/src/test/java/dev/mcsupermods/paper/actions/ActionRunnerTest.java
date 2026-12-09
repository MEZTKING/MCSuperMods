package dev.mcsupermods.paper.actions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import dev.mcsupermods.paper.actions.ActionBench.Call;
import java.util.List;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.SoundCategory;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.Item;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.util.Vector;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/**
 * Each of the twelve actions of a command's event under MockBukkit (ADR 0144 D5, B1096 PR9): run by a player, by a mob
 * and by no entity (the console, a command block), with {@code self} and {@code other} as on the Fabric runtime.
 */
class ActionRunnerTest {
    private ActionBench bench;
    private ActionRunner runner;
    private PlayerMock ann;
    private LivingEntity cow;

    @BeforeEach
    void setUp() {
        bench = new ActionBench();
        runner = new ActionRunner(bench.log, () -> bench.host);
        ann = bench.server.addPlayer("Ann");
        ann.teleport(new Location(bench.world, 8.5, 5, 8.5, 0, 0));
        cow = (LivingEntity) bench.world.spawnEntity(new Location(bench.world, 2.5, 5, 2.5, 90, 0), EntityType.COW);
    }

    @AfterEach
    void tearDown() {
        bench.close();
    }

    /** Run by {@code self} where it stands, in the world that writes down its particles, explosions and sounds. */
    private ActionSource by(Entity self) {
        Location at = self.getLocation();
        at.setWorld(bench.seen);
        return new ActionSource(at, self, null);
    }

    /** Run by no entity, as the console or a command block, at a place. */
    private ActionSource byNoOne() {
        return new ActionSource(new Location(bench.seen, 0.5, 5, 0.5), null, null);
    }

    private void run(String json, ActionSource source) {
        runner.run("demo:hello", ActionBench.actions(json), source);
    }

    private int count(Material item) {
        int total = 0;
        for (ItemStack stack : ann.getInventory().getContents()) {
            total += stack != null && stack.getType() == item ? stack.getAmount() : 0;
        }
        return total;
    }

    @Test
    void giveItemGivesThePlayerWholeStacks() {
        String give = "[{\"type\":\"give_item\",\"item\":\"minecraft:diamond\",\"count\":70}]";
        run(give, by(ann));
        assertEquals(70, count(Material.DIAMOND));
        assertEquals(64, ann.getInventory().getItem(0).getAmount());
        assertEquals(6, ann.getInventory().getItem(1).getAmount());
        // Only a player holds things: a mob and the console get nothing, and nothing fails.
        run(give, by(cow));
        run(give, byNoOne());
        assertEquals(70, count(Material.DIAMOND));
        run("[{\"type\":\"give_item\",\"item\":\"demo:not_an_item\"},{\"type\":\"give_item\",\"item\":\"minecraft:stick\"}]", by(ann));
        assertEquals(1, count(Material.STICK), "an unknown item is skipped; the next action still runs");
    }

    @Test
    void giveItemDropsWhatDoesNotFitAtThePlayer() {
        for (int slot = 0; slot < ann.getInventory().getSize(); slot++) {
            ann.getInventory().setItem(slot, new ItemStack(Material.STONE, 64));
        }
        run("[{\"type\":\"give_item\",\"item\":\"minecraft:diamond\",\"count\":3}]", by(ann));
        List<Item> dropped = bench.world.getEntitiesByClass(Item.class).stream().toList();
        assertEquals(1, dropped.size());
        assertEquals(new ItemStack(Material.DIAMOND, 3), dropped.getFirst().getItemStack());
    }

    @Test
    void healAndDamageActOnSelfOrTheOtherWhenItLives() {
        // Whoever ran the command is self, and the other entity too, when it lives.
        LivingEntity seenCow = bench.seen(cow, LivingEntity.class);
        Player seenAnn = bench.seen(ann, Player.class);
        run("[{\"type\":\"heal\",\"amount\":3},{\"type\":\"heal\",\"amount\":2.5,\"target\":\"other\"}]", by(seenCow));
        run("[{\"type\":\"heal\",\"amount\":4},{\"type\":\"heal\",\"amount\":1,\"target\":\"other\"}]", by(seenAnn));
        assertEquals(List.of(List.of(cow, 3.0), List.of(cow, 2.5), List.of(ann, 4.0), List.of(ann, 1.0)),
                bench.calls("heal").stream().map(Call::args).toList());
        run("[{\"type\":\"damage\",\"amount\":3},{\"type\":\"damage\",\"amount\":1.5,\"target\":\"other\"}]", by(seenCow));
        run("[{\"type\":\"damage\",\"amount\":5}]", by(seenAnn));
        List<Call> hurt = bench.calls("damage");
        assertEquals(List.of(List.of(cow, 3.0), List.of(cow, 1.5), List.of(ann, 5.0)), hurt.stream().map(call -> call.args().subList(0, 2)).toList());
        // Magic damage, as poison and instant damage deal, with no one to blame.
        for (Call call : hurt) {
            DamageSource source = (DamageSource) call.args().get(2);
            assertEquals(DamageType.MAGIC, source.getDamageType());
            assertNull(source.getCausingEntity());
        }
        // Nothing for an amount of 0, and nothing without an entity or for one that does not live.
        bench.calls.clear();
        run("[{\"type\":\"damage\",\"amount\":0},{\"type\":\"heal\",\"amount\":0}]", by(seenAnn));
        run("[{\"type\":\"damage\",\"amount\":5},{\"type\":\"heal\",\"amount\":5,\"target\":\"other\"}]", byNoOne());
        Item item = bench.world.dropItem(new Location(bench.world, 4.5, 5, 4.5), new ItemStack(Material.STICK));
        run("[{\"type\":\"damage\",\"amount\":5},{\"type\":\"heal\",\"amount\":5,\"target\":\"other\"}]", by(bench.seen(item, Item.class)));
        assertEquals(List.of(), bench.calls);
    }

    @Test
    void healAndDamageLeaveTheDeadAlone() {
        cow.setHealth(0);
        assertTrue(cow.isDead());
        run("[{\"type\":\"heal\",\"amount\":4},{\"type\":\"damage\",\"amount\":4}]", by(bench.seen(cow, LivingEntity.class)));
        assertEquals(List.of(), bench.calls);
    }

    @Test
    void launchPushesAlongTheLookFlatOrUp() {
        // Yaw 0 and pitch 0 look along +z.
        run("[{\"type\":\"launch\",\"strength\":2,\"up\":0.5}]", by(ann));
        assertVector(0, 0.5, 2, ann.getVelocity());
        run("[{\"type\":\"launch\",\"strength\":1,\"direction\":\"up\",\"add\":true}]", by(ann));
        assertVector(0, 1.5, 2, ann.getVelocity());
        ann.teleport(new Location(bench.world, 8.5, 5, 8.5, 0, -90));
        run("[{\"type\":\"launch\",\"strength\":3,\"direction\":\"horizontal\",\"up\":1}]", by(ann));
        assertVector(0, 1, 0, ann.getVelocity());
        ann.teleport(new Location(bench.world, 8.5, 5, 8.5, 0, -45));
        run("[{\"type\":\"launch\",\"strength\":3,\"direction\":\"horizontal\"}]", by(ann));
        assertVector(0, 0, 3, ann.getVelocity());
        run("[{\"type\":\"launch\",\"strength\":10,\"direction\":\"up\",\"up\":10,\"target\":\"other\"}]", by(ann));
        assertVector(0, 10, 0, ann.getVelocity());
        assertEquals(0.0, ActionRunner.limit(Double.NaN));
        assertEquals(-10.0, ActionRunner.limit(-12));
    }

    @Test
    void launchMovesAnyEntityAsSelfButOnlyALivingOther() {
        Item item = bench.world.dropItem(new Location(bench.world, 4.5, 5, 4.5), new ItemStack(Material.STICK));
        item.setVelocity(new Vector());
        run("[{\"type\":\"launch\",\"strength\":1,\"direction\":\"up\",\"target\":\"other\"}]", by(item));
        assertVector(0, 0, 0, item.getVelocity());
        run("[{\"type\":\"launch\",\"strength\":1,\"direction\":\"up\"}]", by(item));
        assertVector(0, 1, 0, item.getVelocity());
        run("[{\"type\":\"launch\",\"strength\":1,\"direction\":\"up\"}]", byNoOne());
    }

    private static void assertVector(double x, double y, double z, Vector actual) {
        assertEquals(x, actual.getX(), 1.0E-6, "x of " + actual);
        assertEquals(y, actual.getY(), 1.0E-6, "y of " + actual);
        assertEquals(z, actual.getZ(), 1.0E-6, "z of " + actual);
    }

    @Test
    void applyEffectGivesTheEffectAsTheGameDoes() {
        run("[{\"type\":\"apply_effect\",\"effect\":\"minecraft:speed\",\"seconds\":10,\"amplifier\":1}]", by(ann));
        PotionEffect speed = ann.getPotionEffect(PotionEffectType.SPEED);
        assertNotNull(speed);
        assertEquals(200, speed.getDuration());
        assertEquals(1, speed.getAmplifier());
        assertFalse(speed.isAmbient(), "not a beacon's faint particles");
        assertTrue(speed.hasParticles());
        assertTrue(speed.hasIcon());
        run("[{\"type\":\"apply_effect\",\"effect\":\"minecraft:glowing\",\"seconds\":1,\"target\":\"other\"}]", by(cow));
        assertNotNull(cow.getPotionEffect(PotionEffectType.GLOWING));
        run("[{\"type\":\"apply_effect\",\"effect\":\"demo:not_an_effect\",\"seconds\":1},"
                + "{\"type\":\"apply_effect\",\"effect\":\"minecraft:slowness\",\"seconds\":1}]", by(ann));
        assertNotNull(ann.getPotionEffect(PotionEffectType.SLOWNESS), "an unknown effect is skipped; the next action still runs");
        run("[{\"type\":\"apply_effect\",\"effect\":\"minecraft:speed\",\"seconds\":10}]", byNoOne());
    }

    @Test
    void runFunctionGoesToTheServerFromTheConsoleAsAndAtTheSource() {
        String function = "[{\"type\":\"run_function\",\"function\":\"demo:arena/reset\"}]";
        ann.teleport(new Location(bench.world, 8.5, 5, 8.5, 45, 10));
        run(function, by(ann));
        run(function, by(cow));
        run(function, byNoOne());
        String arena = bench.world.getKey().asString();
        assertEquals(List.of(
                "execute in " + arena + " positioned 8.5 5 8.5 rotated 45 10 as " + ann.getUniqueId() + " run function demo:arena/reset",
                "execute in " + arena + " positioned 2.5 5 2.5 rotated 90 0 as " + cow.getUniqueId() + " run function demo:arena/reset",
                "execute in " + arena + " positioned 0.5 5 0.5 rotated 0 0 run function demo:arena/reset"), bench.dispatched);
        // Never a made-up sender (B1096 PR11): the console hands every line to the server.
        bench.senders.forEach(sender -> assertSame(bench.server.getConsoleSender(), sender));
    }

    @Test
    void runFunctionRunsAtTheSourcesPlaceWhenThatIsNotWhereTheEntityStands() {
        Location elsewhere = new Location(bench.seen, -3, 20, 7.25);
        runner.run("demo:hello", ActionBench.actions("[{\"type\":\"run_function\",\"function\":\"demo:f\"}]"), new ActionSource(elsewhere, ann, null));
        assertEquals(List.of("execute in " + bench.world.getKey().asString() + " positioned -3 20 7.25 rotated 0 0 as " + ann.getUniqueId()
                + " run function demo:f"), bench.dispatched);
    }

    @Test
    void runScriptCallsTheHostsHandlerWithTheCommandsArguments() {
        bench.load("msm.actions.define('demo:rules/rules/hello/command_used', function (e) {"
                + " say(e.player ? e.player.name : 'nobody', e.pos.x, e.pos.y, e.pos.z, e.block ? 'block' : 'no block', JSON.stringify(e.args)); });");
        String script = "[{\"type\":\"run_script\",\"handler\":\"demo:rules/rules/hello/command_used\"}]";
        JsonObject args = new JsonObject();
        args.addProperty("who", "Bo");
        args.addProperty("count", 3);
        Location at = ann.getLocation();
        at.setWorld(bench.seen);
        runner.run("demo:hello", ActionBench.actions(script), new ActionSource(at, ann, args));
        run(script, by(cow));
        run(script, byNoOne());
        assertEquals(List.of("Ann 8.5 5 8.5 no block {\"who\":\"Bo\",\"count\":3}", "nobody 2.5 5 2.5 no block {}", "nobody 0.5 5 0.5 no block {}"),
                bench.said());
        run("[{\"type\":\"run_script\",\"handler\":\"demo:rules/rules/hello/other\"}]", by(ann));
        assertEquals(List.of("demo:hello: run_script handler demo:rules/rules/hello/other is not defined"), bench.host.handlerErrors());
    }

    @Test
    void runScriptWithoutAHostDoesNothing() {
        run("[{\"type\":\"run_script\",\"handler\":\"demo:h\"},{\"type\":\"give_item\",\"item\":\"minecraft:stick\"}]", by(ann));
        assertEquals(1, count(Material.STICK), "the next action still runs");
    }

    @Test
    void openDialogIsForAPlayerOnlyAndAnUnknownDialogDoesNothing() {
        String dialog = "[{\"type\":\"open_dialog\",\"dialog\":\"demo:not_a_dialog\"},{\"type\":\"give_item\",\"item\":\"minecraft:stick\"}]";
        run(dialog, by(ann));
        assertEquals(1, count(Material.STICK), "an unknown dialog is skipped; the next action still runs");
        run("[{\"type\":\"open_dialog\",\"dialog\":\"demo:not_a_dialog\",\"target\":\"other\"}]", by(cow));
        run(dialog, byNoOne());
    }

    @Test
    void playSoundPlaysAtTheSourcesPlace() {
        run("[{\"type\":\"play_sound\",\"sound\":\"minecraft:block.note_block.pling\"}]", by(ann));
        run("[{\"type\":\"play_sound\",\"sound\":\"demo:horn\",\"volume\":0.5,\"pitch\":2}]", by(cow));
        run("[{\"type\":\"play_sound\",\"sound\":\"demo:horn\"}]", byNoOne());
        List<Call> sounds = bench.calls("playSound");
        assertEquals(3, sounds.size());
        assertEquals(List.of(new Location(bench.seen, 8.5, 5, 8.5), "minecraft:block.note_block.pling", SoundCategory.BLOCKS, 1.0f, 1.0f),
                sounds.get(0).args());
        // A mob's sound is in the neutral category, as on Fabric; a player's and the console's in the blocks one.
        assertEquals(List.of(new Location(bench.seen, 2.5, 5, 2.5, 90, 0), "demo:horn", SoundCategory.NEUTRAL, 0.5f, 2.0f), sounds.get(1).args());
        assertEquals(List.of(new Location(bench.seen, 0.5, 5, 0.5), "demo:horn", SoundCategory.BLOCKS, 1.0f, 1.0f), sounds.get(2).args());
    }

    @Test
    void spawnParticleSendsTheGamesParticleWithItsOptions() {
        run("[{\"type\":\"spawn_particle\",\"particle\":\"minecraft:flame\"}]", byNoOne());
        run("[{\"type\":\"spawn_particle\",\"particle\":{\"type\":\"minecraft:dust\",\"color\":[1,0.5,0],\"scale\":1.5},"
                + "\"count\":8,\"spread\":0.5,\"speed\":0.1,\"force\":true}]", by(ann));
        List<Call> particles = bench.calls("spawnParticle");
        assertEquals(2, particles.size());
        assertEquals(java.util.Arrays.asList(Particle.FLAME, new Location(bench.seen, 0.5, 5, 0.5), 1, 0.0, 0.0, 0.0, 0.0, null, false),
                particles.get(0).args());
        List<Object> dust = particles.get(1).args();
        assertEquals(List.of(Particle.DUST, new Location(bench.seen, 8.5, 5, 8.5), 8), dust.subList(0, 3));
        assertEquals(0.5, (double) dust.get(3), 1.0E-6);
        assertEquals(0.1, (double) dust.get(6), 1.0E-6);
        Particle.DustOptions options = assertInstanceOf(Particle.DustOptions.class, dust.get(7));
        assertEquals(1.5f, options.getSize());
        assertEquals(org.bukkit.Color.fromRGB(255, 128, 0), options.getColor());
        assertEquals(true, dust.get(8));
    }

    @Test
    void spawnParticleWithAMotionSendsOneParticleAPacket() {
        run("[{\"type\":\"spawn_particle\",\"particle\":\"minecraft:flame\",\"count\":3,\"motion\":[0,0.2,-0.1]}]", by(ann));
        List<Call> particles = bench.calls("spawnParticle");
        assertEquals(3, particles.size());
        for (Call call : particles) {
            // A count of 0: the client gives the particle its offsets times the speed, 1, as its motion.
            assertEquals(java.util.Arrays.asList(Particle.FLAME, new Location(bench.seen, 8.5, 5, 8.5), 0, 0.0, 0.2, -0.1, 1.0, null, false), call.args());
        }
        bench.calls.clear();
        run("[{\"type\":\"spawn_particle\",\"particle\":\"minecraft:flame\",\"count\":20,\"spread\":2,\"motion\":[1,0,0]}]", by(ann));
        long places = bench.calls("spawnParticle").stream().map(call -> call.args().get(1)).distinct().count();
        assertTrue(places > 1, "with a spread the server places each particle");
    }

    @Test
    void spawnParticleSkipsAParticleItCannotMake() {
        run("[{\"type\":\"spawn_particle\",\"particle\":\"demo:not_a_particle\"},{\"type\":\"spawn_particle\",\"particle\":\"minecraft:dust\"},"
                + "{\"type\":\"give_item\",\"item\":\"minecraft:stick\"}]", by(ann));
        assertEquals(List.of(), bench.calls("spawnParticle"), "an unknown particle and dust without a colour send nothing");
        assertEquals(1, count(Material.STICK), "the next action still runs");
    }

    @Test
    void explodeNamesWhoCausedIt() {
        run("[{\"type\":\"explode\",\"power\":3}]", by(ann));
        run("[{\"type\":\"explode\",\"power\":2,\"fire\":true,\"breaks_blocks\":true,\"at\":\"other\"}]", by(cow));
        run("[{\"type\":\"explode\",\"power\":1}]", byNoOne());
        // Nothing at the other entity when there is none: no entity, or one that does not live.
        run("[{\"type\":\"explode\",\"power\":1,\"at\":\"other\"}]", byNoOne());
        Item item = bench.world.dropItem(new Location(bench.world, 4.5, 5, 4.5), new ItemStack(Material.STICK));
        run("[{\"type\":\"explode\",\"power\":1,\"at\":\"other\"}]", by(item));
        List<Call> explosions = bench.calls("createExplosion");
        assertEquals(3, explosions.size());
        // A player is the cause and is hurt as anyone near; a mob is the cause and is spared, as Fabric's direct source.
        assertEquals(List.of(ann, new Location(bench.seen, 8.5, 5, 8.5), 3.0f, false, false, false), explosions.get(0).args());
        assertEquals(List.of(cow, cow.getLocation(), 2.0f, true, true, true), explosions.get(1).args());
        assertEquals(List.of(new Location(bench.seen, 0.5, 5, 0.5), 1.0f, false, false), explosions.get(2).args());
    }

    @Test
    void setBlockStateCountsItsOffsetFromTheSourcesBlock() {
        run("[{\"type\":\"set_block_state\",\"state\":\"minecraft:stone\"},"
                + "{\"type\":\"set_block_state\",\"state\":\"minecraft:oak_stairs[facing=east]\",\"offset\":[1,2,-3]}]", by(ann));
        assertEquals(Material.STONE, bench.world.getBlockAt(8, 5, 8).getType());
        assertEquals("minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]",
                bench.world.getBlockAt(9, 7, 5).getBlockData().getAsString());
        run("[{\"type\":\"set_block_state\",\"state\":\"minecraft:gold_block\",\"offset\":[0,-1,0]}]", byNoOne());
        assertEquals(Material.GOLD_BLOCK, bench.world.getBlockAt(0, 4, 0).getType());
        run("[{\"type\":\"set_block_state\",\"state\":\"not a state\"},{\"type\":\"set_block_state\",\"state\":\"minecraft:glass\",\"offset\":[0,3,0]}]",
                byNoOne());
        assertEquals(Material.GLASS, bench.world.getBlockAt(0, 8, 0).getType(), "an invalid state is skipped; the next action still runs");
    }

    @Test
    void fromTheConsoleTheSixActionsOnAnEntityAreSkippedAndTheOtherSixAct() {
        bench.load("msm.actions.define('demo:h', function (e) { say('script', e.player === undefined); });");
        String all = "[{\"type\":\"give_item\",\"item\":\"minecraft:diamond\"},{\"type\":\"heal\",\"amount\":1},{\"type\":\"damage\",\"amount\":1},"
                + "{\"type\":\"launch\",\"strength\":1},{\"type\":\"apply_effect\",\"effect\":\"minecraft:speed\",\"seconds\":1},"
                + "{\"type\":\"open_dialog\",\"dialog\":\"demo:d\"},"
                + "{\"type\":\"run_function\",\"function\":\"demo:f\"},{\"type\":\"run_script\",\"handler\":\"demo:h\"},"
                + "{\"type\":\"play_sound\",\"sound\":\"demo:s\"},{\"type\":\"spawn_particle\",\"particle\":\"minecraft:flame\"},"
                + "{\"type\":\"explode\",\"power\":1},{\"type\":\"set_block_state\",\"state\":\"minecraft:stone\"}]";
        assertEquals(ActionReader.TYPES, ActionBench.actions(all).stream().map(EventAction::type).sorted().toList());
        run(all, byNoOne());
        assertEquals(1, bench.dispatched.size());
        assertEquals(List.of("script true"), bench.said());
        assertEquals(List.of("playSound", "spawnParticle", "createExplosion"), bench.calls.stream().map(Call::method).toList());
        assertEquals(Material.STONE, bench.world.getBlockAt(0, 5, 0).getType());
        assertEquals(0, count(Material.DIAMOND));
        assertNull(ann.getPotionEffect(PotionEffectType.SPEED));
        assertVector(0, 0, 0, ann.getVelocity());

        // The same twelve run by a player: all of them act (the dialog is not one of this game, so it alone shows nothing).
        bench.calls.clear();
        ann.setVelocity(new Vector());
        run(all, by(bench.seen(ann, Player.class)));
        assertEquals(List.of("heal", "damage", "playSound", "spawnParticle", "createExplosion"), bench.calls.stream().map(Call::method).toList());
        assertEquals(1, count(Material.DIAMOND));
        assertNotNull(ann.getPotionEffect(PotionEffectType.SPEED));
        assertVector(0, 0, 1, ann.getVelocity());
        assertEquals(2, bench.dispatched.size());
        assertEquals(List.of("script true", "script false"), bench.said());
        assertEquals(Material.STONE, bench.world.getBlockAt(8, 5, 8).getType());
    }
}
