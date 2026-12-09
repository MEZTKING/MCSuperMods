package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import java.nio.charset.StandardCharsets;
import java.util.List;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Statistic;
import org.bukkit.boss.BarColor;
import org.bukkit.boss.BarStyle;
import org.bukkit.boss.KeyedBossBar;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.Item;
import org.bukkit.entity.LivingEntity;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.scoreboard.Objective;
import org.bukkit.util.Vector;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/**
 * Each member of the Rules profile over Paper's API, as far as MockBukkit carries the API behind it (B780 P7: it stands
 * in for the server's own classes, part by part). A test whose member reaches a part MockBukkit has not written is
 * aborted with that part's name, never failed and never quietly passed: those members are checked on a real Paper
 * server by the parity suite (B1106), and a later MockBukkit that carries them runs the test by itself.
 *
 * <p>A script runs as the handler of the {@code command} event: {@code w} is the world, {@code me} the source,
 * {@code p} the source as a player, and {@code fails(fn)} gives an error's name and message.
 */
class ScriptMembersTest {
    private ScriptBench bench;
    private PlayerMock ann;

    @BeforeEach
    void setUp() {
        bench = new ScriptBench();
        ann = bench.server.addPlayer("Ann");
        ann.teleport(new Location(bench.world, 1.5, 5, -2.5, 0, 0));
    }

    @AfterEach
    void tearDown() {
        bench.close();
    }

    /** Runs {@code body} once with {@code source} as the command's source; what it said. */
    private List<String> run(Entity source, String body) {
        ScriptHost host = bench.load("var fails = function (fn) { try { fn(); return 'no error'; } catch (x) { return x.name + ': ' + x.message; } };"
                + " msm.events.on('command', function (e) { var w = e.world; var me = e.source; var p = me ? me.asPlayer() : undefined; " + body + " });");
        assertEquals(List.of(), host.loadErrors());
        host.fireCommand("demo:test", bench.world, source, new JsonObject());
        for (String error : host.handlerErrors()) {
            Assumptions.assumeFalse(error.contains("UnimplementedOperationException"), "MockBukkit does not carry this member yet: " + error);
        }
        for (String said : bench.said()) {
            Assumptions.assumeFalse(said.contains("UnimplementedOperationException"), "MockBukkit does not carry this member yet: " + said);
        }
        assertEquals(List.of(), host.handlerErrors());
        return bench.said();
    }

    private static String plain(Component component) {
        return PlainTextComponentSerializer.plainText().serialize(component);
    }

    private LivingEntity cow() {
        return (LivingEntity) bench.world.spawnEntity(new Location(bench.world, 4.5, 5, 4.5), EntityType.COW);
    }

    private String dimension() {
        return bench.world.getKey().toString();
    }

    // ---- Pos, msm ----------------------------------------------------------------------------------------

    @Test
    void aPosIsItsThreeNumbersAndOffsetGivesANewOne() {
        assertEquals(List.of("1.5 5 -2.5", "2.5 7 0.5", "1.5", "TypeError: cannot assign to Pos.x: script API objects are read-only"),
                run(ann, "var a = me.pos; var b = a.offset(1, 2, 3); say(a.x, a.y, a.z); say(b.x, b.y, b.z); say(a.x);"
                        + " say(fails(function () { a.x = 9; }));"));
    }

    @Test
    void msmPlayersListsThePlayersOnline() {
        bench.server.addPlayer("Bo");
        assertEquals(List.of("2 Ann,Bo true"), run(null, "var all = msm.players(); say(all.length, all.map(function (x) { return x.name; }).sort().join(),"
                + " all[0].isPlayer);"));
    }

    @Test
    void msmLogErrorWritesOneLineNamingTheBook() {
        run(null, "msm.log.error('gate', 3, true);");
        assertEquals(List.of("demo:rules/book: gate 3 true"), bench.host.scriptLogs());
    }

    // ---- World -------------------------------------------------------------------------------------------

    @Test
    void aWorldTellsItsDimensionAndTheTimeOfDay() {
        bench.world.setTime(30_500);
        assertEquals(List.of(dimension() + " 6500"), run(null, "say(w.dimension, w.dayTime);"));
    }

    @Test
    void theWeatherIsReadAndSetOnEveryWorld() {
        assertEquals(List.of("false false", "true false", "true true", "false false",
                "TypeError: kind 'snow' is not \"clear\", \"rain\" or \"thunder\"",
                "RangeError: seconds is 0; it must be more than 0 and at most 1000000"),
                run(null, "say(w.isRaining, w.isThundering); w.setWeather('rain'); say(w.isRaining, w.isThundering);"
                        + " w.setWeather('thunder', 30); say(w.isRaining, w.isThundering); w.setWeather('clear', 60);"
                        + " say(w.isRaining, w.isThundering); say(fails(function () { w.setWeather('snow'); }));"
                        + " say(fails(function () { w.setWeather('rain', 0); }));"));
        assertFalse(bench.world.hasStorm());
    }

    @Test
    void getBlockAndSetBlockReadAndWriteABlockState() {
        assertEquals(List.of("minecraft:grass_block[snowy=false]", "minecraft:air", "true", "false", "false",
                "minecraft:oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]",
                "TypeError: pos is not a position { x, y, z }"),
                run(null, "say(w.getBlock({ x: 0, y: 4, z: 0 })); say(w.getBlock({ x: 0.9, y: 5.9, z: 0.9 }));"
                        + " say(w.setBlock({ x: 0, y: 5, z: 0 }, 'minecraft:oak_stairs')); say(w.setBlock({ x: 0, y: 5, z: 0 }, 'minecraft:oak_stairs'));"
                        + " say(w.setBlock({ x: 0, y: 6, z: 0 }, 'minecraft:not_a_block')); say(w.getBlock({ x: 0, y: 5, z: 0 }));"
                        + " say(fails(function () { w.getBlock('here'); }));"));
        assertEquals(Material.OAK_STAIRS, bench.world.getBlockAt(0, 5, 0).getType());
    }

    @Test
    void breakBlockWithItsDropsBreaksTheBlock() {
        bench.world.getBlockAt(2, 5, 2).setType(Material.STONE);
        assertEquals(List.of("true", "false"), run(null, "say(w.breakBlock({ x: 2, y: 5, z: 2 })); say(w.breakBlock({ x: 2, y: 5, z: 2 }));"));
        assertEquals(Material.AIR, bench.world.getBlockAt(2, 5, 2).getType());
    }

    @Test
    void breakBlockWithoutDropsLeavesAirAndDropsNothing() {
        bench.world.getBlockAt(2, 5, 2).setType(Material.STONE);
        assertEquals(List.of("true", "false"), run(null, "say(w.breakBlock({ x: 2, y: 5, z: 2 }, { drops: false }));"
                + " say(w.breakBlock({ x: 2, y: 5, z: 2 }, { drops: false }));"));
        assertEquals(Material.AIR, bench.world.getBlockAt(2, 5, 2).getType());
        assertTrue(bench.world.getEntitiesByClass(Item.class).isEmpty());
    }

    @Test
    void spawnParticleTakesAnIdOrTheGamesOptions() {
        assertEquals(List.of("done", "TypeError: unknown particle type 'minecraft:not_a_particle'",
                "TypeError: particle must be a particle type id or an options object with a type"),
                run(null, "w.spawnParticle('minecraft:flame', { x: 0, y: 6, z: 0 });"
                        + " w.spawnParticle('minecraft:flame', { x: 0, y: 6, z: 0 }, { count: 8, spread: 0.5, speed: 0.1 });"
                        + " w.spawnParticle({ type: 'minecraft:dust', color: [1, 0.5, 0], scale: 1.5 }, { x: 0, y: 6, z: 0 });"
                        + " w.spawnParticle({ type: 'minecraft:block', block_state: 'minecraft:stone' }, { x: 0, y: 6, z: 0 }); say('done');"
                        + " say(fails(function () { w.spawnParticle('minecraft:not_a_particle', { x: 0, y: 6, z: 0 }); }));"
                        + " say(fails(function () { w.spawnParticle({ color: [1, 1, 1] }, { x: 0, y: 6, z: 0 }); }));"));
    }

    @Test
    void aParticleWithoutTheOptionsItNeedsIsATypeError() {
        List<String> said = run(null, "say(fails(function () { w.spawnParticle('minecraft:dust', { x: 0, y: 6, z: 0 }); }));");
        assertTrue(said.getFirst().startsWith("TypeError: particle minecraft:dust has options a Paper server cannot read"), said.getFirst());
    }

    @Test
    void playSoundPlaysASoundByItsId() {
        assertEquals(List.of("done", "TypeError: sound 'Not A Sound' is not a valid id"),
                run(ann, "w.playSound('minecraft:block.note_block.pling', { x: 1.5, y: 5, z: -2.5 });"
                        + " w.playSound('minecraft:entity.experience_orb.pickup', me.pos, { volume: 0.5, pitch: 2 }); say('done');"
                        + " say(fails(function () { w.playSound('Not A Sound', me.pos); }));"));
    }

    @Test
    void aWorldsCommandRunsAsTheConsoleAtAPlaceOfThatWorld() {
        bench.world.setSpawnLocation(8, 5, -8);
        assertEquals(List.of("0 0", "true true", "TypeError: command is empty", "TypeError: function id 'Bad Id' is not a valid id"),
                run(null, "say(w.runCommand('say hi'), w.runCommand('/time set day', { x: 1.5, y: 64, z: -2 }));"
                        + " say(w.runFunction('demo:arena/reset'), w.runFunction('demo:arena/reset', { x: 0, y: 70, z: 0 }));"
                        + " say(fails(function () { w.runCommand('  '); })); say(fails(function () { w.runFunction('Bad Id'); }));"));
        String in = "execute in " + dimension() + " positioned ";
        assertEquals(List.of(
                in + "8 5 -8 store result score #msm_demo msm_paper.result run say hi",
                in + "1.5 64 -2 store result score #msm_demo msm_paper.result run time set day",
                in + "8 5 -8 run function demo:arena/reset",
                in + "0 70 0 run function demo:arena/reset"), bench.dispatched);
    }

    @Test
    void aCommandsNumberIsReadBackFromTheScoreboard() {
        // The stand-in for the game's execute stores a result as the game would: the number the command answers with.
        bench.storedResult = 7;
        assertEquals(List.of("7 7"), run(ann, "say(w.runCommand('clear @a minecraft:dirt'), me.runCommand('clear @s minecraft:dirt'));"));
        assertEquals(7, Bukkit.getScoreboardManager().getMainScoreboard().getObjective(ScriptCommands.RESULT_OBJECTIVE).getScore("#msm_demo")
                .getScore());
        // A command that fails stores nothing, and the result of the one before it is not read again.
        bench.storedResult = null;
        assertEquals(List.of("0"), run(ann, "say(w.runCommand('clear @a minecraft:dirt'));"));
    }

    @Test
    void spawnEntityPutsAMobAtTheBottomMiddleOfTheBlock() {
        assertEquals(List.of("minecraft:zombie 3.5 5 -3.5 true false", "undefined", "TypeError: entity type 'No Mob' is not a valid id"),
                run(null, "var z = w.spawnEntity('minecraft:zombie', { x: 3.2, y: 5.7, z: -3.9 }); say(z.type, z.pos.x, z.pos.y, z.pos.z, z.isAlive, z.isPlayer);"
                        + " say(w.spawnEntity('demo:not_a_mob', { x: 0, y: 5, z: 0 }));"
                        + " say(fails(function () { w.spawnEntity('No Mob', { x: 0, y: 5, z: 0 }); }));"));
        assertEquals(1, bench.world.getEntitiesByClass(org.bukkit.entity.Zombie.class).size());
    }

    @Test
    void dropItemDropsWholeStacksAtThePlace() {
        assertEquals(List.of("done", "TypeError: unknown item 'minecraft:not_an_item'",
                "RangeError: item.count is 4097; at most 64 stacks (4096 of this item) are dropped per call",
                "TypeError: item.components needs MSM's Fabric mod; a Paper server takes an item id and a count"),
                run(null, "w.dropItem({ x: 0.5, y: 6, z: 0.5 }, 'minecraft:diamond'); w.dropItem({ x: 0.5, y: 6, z: 0.5 }, { id: 'minecraft:arrow', count: 100 });"
                        + " say('done'); say(fails(function () { w.dropItem({ x: 0, y: 6, z: 0 }, 'minecraft:not_an_item'); }));"
                        + " say(fails(function () { w.dropItem({ x: 0, y: 6, z: 0 }, { id: 'minecraft:arrow', count: 4097 }); }));"
                        + " say(fails(function () { w.dropItem({ x: 0, y: 6, z: 0 }, { id: 'minecraft:arrow', components: {} }); }));"));
        List<Integer> amounts = bench.world.getEntitiesByClass(Item.class).stream()
                .map(item -> item.getItemStack().getType() == Material.ARROW ? item.getItemStack().getAmount() : -item.getItemStack().getAmount())
                .sorted().toList();
        assertEquals(List.of(-1, 36, 64), amounts);
        assertEquals(new Vector(0.5, 6, 0.5), bench.world.getEntitiesByClass(Item.class).iterator().next().getLocation().toVector());
    }

    @Test
    void explodeRefusesAPowerOutsideItsRange() {
        assertEquals(List.of("RangeError: power is 11; it must be 0 to 10", "RangeError: power is -1; it must be 0 to 10"),
                run(null, "say(fails(function () { w.explode({ x: 0, y: 6, z: 0 }, 11); })); say(fails(function () { w.explode({ x: 0, y: 6, z: 0 }, -1); }));"));
    }

    @Test
    void explodeMakesAnExplosion() {
        assertEquals(List.of("done"), run(null, "w.explode({ x: 0, y: 9, z: 0 }, 2, { fire: false, breaksBlocks: false }); say('done');"));
    }

    @Test
    void aGameRuleIsReadAndSetOnEveryWorld() {
        assertEquals(List.of("true", "false", "undefined", "TypeError: unknown game rule 'demo:not_a_rule'"),
                run(null, "say(w.gameRule('minecraft:advance_time')); w.setGameRule('minecraft:advance_time', false); say(w.gameRule('minecraft:advance_time'));"
                        + " say(w.gameRule('demo:not_a_rule')); say(fails(function () { w.setGameRule('demo:not_a_rule', 1); }));"));
    }

    // ---- Entity ------------------------------------------------------------------------------------------

    @Test
    void anEntityTellsWhatItIsAndWhereItIs() {
        LivingEntity cow = cow();
        assertEquals(List.of("minecraft:cow " + cow.getUniqueId() + " 4.5 5 4.5 " + dimension(), "true false undefined undefined",
                "minecraft:player Ann true true"),
                run(cow, "say(me.type, me.uuid, me.pos.x, me.pos.y, me.pos.z, me.world.dimension); say(me.isAlive, me.isPlayer, me.vehicle, p);"
                        + " var a = msm.players()[0]; say(a.type, a.name, a.isPlayer, a.asPlayer().isPlayer);"));
    }

    @Test
    void anEntitysHealthIsReadLive() {
        LivingEntity cow = cow();
        cow.setHealth(6);
        assertEquals(List.of("6 20", "0 0"), run(cow, "say(me.health, me.maxHealth); var drop = w.spawnEntity('minecraft:tnt', me.pos); say(drop.health, drop.maxHealth);"));
    }

    @Test
    void lookIsAUnitVectorAlongTheView() {
        ann.teleport(new Location(bench.world, 0, 5, 0, -90, 0));
        assertEquals(List.of("1 0 0"), run(ann, "say(Math.round(me.look.x * 1000) / 1000, Math.round(me.look.y * 1000) / 1000 + 0, Math.round(me.look.z * 1000) / 1000 + 0);"));
    }

    @Test
    void anEntityIsHeldByItsIdAndIsNotAliveOnceRemoved() {
        LivingEntity cow = cow();
        run(cow, "var held = me; say(held.isAlive); msm.schedule(1, function () { say('later', held.isAlive, held.type); });");
        cow.remove();
        bench.tick(1, 2);
        assertEquals(List.of("true", "later false minecraft:cow"), bench.said());
        assertEquals(List.of(), bench.host.handlerErrors());
    }

    @Test
    void setVelocityPushesAnEntity() {
        LivingEntity cow = cow();
        run(cow, "me.setVelocity(0.5, 1, -0.25);");
        assertEquals(new Vector(0.5, 1, -0.25), cow.getVelocity());
    }

    @Test
    void damageHurtsAnEntity() {
        LivingEntity cow = cow();
        assertEquals(List.of("20 17 17"), run(cow, "var before = me.health; me.damage(3); var after = me.health; me.damage(0); me.damage(-4); say(before, after, me.health);"));
    }

    @Test
    void damageWithATypeAndAnAttackerHurtsAnEntity() {
        LivingEntity cow = cow();
        assertEquals(List.of("TypeError: unknown damage type 'demo:not_a_type'", "7"),
                run(cow, "say(fails(function () { me.damage(1, { type: 'demo:not_a_type' }); }));"
                        + " me.damage(3, { type: 'minecraft:magic', attacker: msm.players()[0] }); say(me.health);"));
    }

    @Test
    void healGivesHealthBack() {
        LivingEntity cow = cow();
        cow.setHealth(4);
        assertEquals(List.of("7 10"), run(cow, "me.heal(3); var a = me.health; me.heal(100); say(a, me.health);"));
    }

    @Test
    void removeTakesAMobOutOfTheWorldAndNeverAPlayer() {
        LivingEntity cow = cow();
        assertEquals(List.of("false"), run(cow, "me.remove(); say(me.isAlive);"));
        assertTrue(cow.isDead() || !cow.isValid());
        assertEquals(List.of("TypeError: a player cannot be removed", "true"), run(ann, "say(fails(function () { me.remove(); })); say(me.isAlive);"));
    }

    @Test
    void teleportMovesAnEntityAndMayTurnIt() {
        // MockBukkit gives every world the Overworld's key, so another dimension is the parity suite's to check (B1106).
        assertEquals(List.of("9.5 12 -3", "TypeError: unknown dimension 'demo:nowhere'", "TypeError: pos is not a position { x, y, z }", dimension()),
                run(ann, "me.teleport({ x: 9.5, y: 12, z: -3 }, { yaw: 90, pitch: 120 }); say(me.pos.x, me.pos.y, me.pos.z);"
                        + " say(fails(function () { me.teleport(me.pos, { dimension: 'demo:nowhere' }); })); say(fails(function () { me.teleport(5); }));"
                        + " me.teleport({ x: 0, y: 5, z: 0 }, { dimension: '" + dimension() + "' }); say(me.world.dimension);"));
        assertEquals(new Vector(0, 5, 0), ann.getLocation().toVector());
    }

    @Test
    void teleportKeepsThePitchWithinStraightUpAndDown() {
        run(ann, "me.teleport({ x: 9.5, y: 12, z: -3 }, { yaw: 90, pitch: 120 });");
        assertEquals(90f, ann.getLocation().getYaw());
        assertEquals(90f, ann.getLocation().getPitch());
    }

    @Test
    void effectsAreGivenAndTakenByTheirIds() {
        LivingEntity cow = cow();
        assertEquals(List.of("true false", "TypeError: unknown effect 'demo:not_an_effect'"),
                run(cow, "me.addEffect('minecraft:speed', 200, 1); me.addEffect('minecraft:glowing', 0); say(me.removeEffect('minecraft:glowing'),"
                        + " me.removeEffect('minecraft:slowness')); say(fails(function () { me.addEffect('demo:not_an_effect', 20); }));"));
        PotionEffect speed = cow.getPotionEffect(PotionEffectType.SPEED);
        assertNotNull(speed);
        assertEquals(1, speed.getAmplifier());
        assertEquals(200, speed.getDuration());
        assertNull(cow.getPotionEffect(PotionEffectType.GLOWING));
    }

    @Test
    void anEntitysCommandRunsAsAndAtItFromTheConsole() {
        LivingEntity cow = cow();
        assertEquals(List.of("0 true"), run(cow, "say(me.runCommand('/say moo'), me.runFunction('demo:cow/moo'));"));
        String as = "execute as " + cow.getUniqueId() + " at @s ";
        assertEquals(List.of(as + "store result score #msm_demo msm_paper.result run say moo", as + "run function demo:cow/moo"), bench.dispatched);
    }

    @Test
    void anEntityThatIsGoneRunsNoCommand() {
        LivingEntity cow = cow();
        run(cow, "var held = me; msm.schedule(1, function () { say(held.runCommand('say moo'), held.runFunction('demo:cow/moo')); });");
        cow.remove();
        bench.tick(1, 2);
        assertEquals(List.of("0 false"), bench.said());
        assertEquals(List.of(), bench.dispatched);
    }

    @Test
    void equipmentTellsWhatIsHeldAndWorn() {
        ann.getInventory().setItemInMainHand(new ItemStack(Material.IRON_SWORD));
        ann.getInventory().setHelmet(new ItemStack(Material.GOLDEN_HELMET));
        assertEquals(List.of("minecraft:iron_sword minecraft:golden_helmet undefined undefined",
                "RangeError: slot 'tail' is not one of mainhand, offhand, head, chest, legs, feet"),
                run(ann, "say(me.equipment('mainhand').id, me.equipment('head').id, me.equipment('offhand'), me.equipment('feet'));"
                        + " say(fails(function () { me.equipment('tail'); }));"));
    }

    @Test
    void raycastRefusesADistanceOutsideItsRange() {
        assertEquals(List.of("RangeError: maxDistance 200 is not 0 to 128", "RangeError: maxDistance -1 is not 0 to 128", "undefined"),
                run(ann, "say(fails(function () { me.raycast(200); })); say(fails(function () { me.raycast(-1); })); say(me.raycast(0));"));
    }

    @Test
    void raycastFindsTheBlockLookedAt() {
        ann.teleport(new Location(bench.world, 0.5, 5, 0.5, 0, 90));
        assertEquals(List.of("0.5 5 0.5"), run(ann, "var hit = me.raycast(16); say(hit.pos.x, hit.pos.y, hit.pos.z);"));
    }

    @Test
    void rideSeatsAnEntityAndDismountTakesItOff() {
        LivingEntity cow = cow();
        Entity boat = bench.world.spawnEntity(cow.getLocation(), EntityType.OAK_BOAT);
        assertEquals(List.of("false false", "true true minecraft:oak_boat", "true false undefined"),
                run(cow, "var boat = w.spawnEntity('minecraft:oak_boat', me.pos); say(me.ride(me), me.ride(msm.players()[0]));"
                        + " say(me.ride(boat), me.ride(boat), me.vehicle.type); say(me.dismount(), me.dismount(), me.vehicle);"));
        assertNotNull(boat);
        assertNull(cow.getVehicle());
    }

    // ---- Entity.data and msm.storage ---------------------------------------------------------------------

    @Test
    void anEntitysDataIsKeptOnItUnderThePluginsKeyAsJsonBytes() {
        LivingEntity cow = cow();
        assertEquals(List.of("undefined", "3 gate null true 2", "{\"a\":[1,2],\"b\":{\"c\":\"d\"}}"),
                run(cow, "say(me.data.get('wins')); me.data.set('wins', 3); me.data.set('name', 'gate'); me.data.set('none', null);"
                        + " me.data.set('on', true); me.data.set('deep', { a: [1, 2], b: { c: 'd' } });"
                        + " say(me.data.get('wins'), me.data.get('name'), me.data.get('none'), me.data.get('on'), me.data.get('deep').a[1]);"
                        + " say(JSON.stringify(me.data.get('deep')));"));
        NamespacedKey key = new NamespacedKey(bench.plugin, "script_data.demo");
        byte[] bytes = cow.getPersistentDataContainer().get(key, PersistentDataType.BYTE_ARRAY);
        assertNotNull(bytes, "one BYTE_ARRAY a namespace under <plugin>:script_data.<namespace>");
        assertEquals("{\"wins\":3,\"name\":\"gate\",\"none\":null,\"on\":true,\"deep\":{\"a\":[1,2],\"b\":{\"c\":\"d\"}}}",
                new String(bytes, StandardCharsets.UTF_8).replace(".0", ""));
        assertEquals(1, cow.getPersistentDataContainer().getKeys().size());
    }

    @Test
    void dataHasTheFabricRuntimesLimits() {
        LivingEntity cow = cow();
        List<String> said = run(cow, "var key64 = new Array(65).join('k'); me.data.set(key64, 1); say(me.data.get(key64));"
                + " say(fails(function () { me.data.set(key64 + 'k', 1); })); say(fails(function () { me.data.get(key64 + 'k'); }));"
                + " say(fails(function () { me.data.set('fn', function () {}); }));"
                + " me.data.set('small', 'kept'); say(fails(function () { me.data.set('big', new Array(16 * 1024 + 1).join('x')); }));"
                + " say(me.data.get('small'), me.data.get('big'));"
                + " msm.storage.set('big', new Array(16 * 1024 + 1).join('x')); say(msm.storage.get('big').length);"
                + " say(fails(function () { msm.storage.set('huge', new Array(1024 * 1024 + 1).join('x')); })); say(msm.storage.get('huge'));");
        assertEquals("1", said.get(0));
        assertEquals("RangeError: key 'kkkkkkkkkkkkkkkk...' has 65 characters, more than 64", said.get(1));
        assertEquals(said.get(1), said.get(2));
        assertTrue(said.get(3).startsWith("TypeError: "), said.get(3));
        assertTrue(said.get(4).matches("RangeError: entity\\.data of namespace demo would hold \\d+ bytes, over its limit of 16384; the old value stays"),
                said.get(4));
        assertEquals("kept undefined", said.get(5));
        assertEquals("16384", said.get(6));
        assertTrue(said.get(7).matches("RangeError: msm\\.storage of namespace demo would hold \\d+ bytes, over its limit of 1048576; the old value stays"),
                said.get(7));
        assertEquals("undefined", said.get(8));
        assertEquals(64, ScriptStore.MAX_KEY_LENGTH);
        assertEquals(16 * 1024, ScriptStore.ENTITY_LIMIT_BYTES);
        assertEquals(1024 * 1024, ScriptStore.WORLD_LIMIT_BYTES);
    }

    @Test
    void theWorldsStorageIsOnTheFirstWorldAndEachNamespaceHasItsOwn() {
        bench.load(ScriptBench.book("book", "msm.storage.set('round', 4); msm.events.on('command', function (e) { say(msm.storage.get('round'), e.source.data.get('team')); e.source.data.set('team', 'red'); });"),
                new ScriptHost.Source("other", "rules/book", "msm/other/script/rules/book.js", ScriptBench.PRELUDE
                        + "say(msm.storage.get('round')); msm.storage.set('round', 9);"
                        + " msm.events.on('command', function (e) { say(msm.storage.get('round'), e.source.data.get('team')); e.source.data.set('team', 'blue'); });"));
        assertEquals(List.of(), bench.host.loadErrors());
        LivingEntity cow = cow();
        bench.host.fireCommand("demo:test", bench.world, cow, null);
        bench.host.fireCommand("demo:test", bench.world, cow, null);
        // One entity object reaches both scripts' handlers; data is the namespace's of the script that runs.
        assertEquals(List.of("undefined", "4 undefined", "9 undefined", "4 red", "9 blue"), bench.said());
        assertEquals(List.of(), bench.host.handlerErrors());
        assertNotNull(bench.world.getPersistentDataContainer().get(new NamespacedKey(bench.plugin, "script_data.demo"), PersistentDataType.BYTE_ARRAY));
        assertNotNull(bench.world.getPersistentDataContainer().get(new NamespacedKey(bench.plugin, "script_data.other"), PersistentDataType.BYTE_ARRAY));
        assertEquals(2, cow.getPersistentDataContainer().getKeys().size());
    }

    @Test
    void savedBytesThatAreNoJsonObjectReadAsEmpty() {
        LivingEntity cow = cow();
        cow.getPersistentDataContainer().set(new NamespacedKey(bench.plugin, "script_data.demo"), PersistentDataType.BYTE_ARRAY,
                "not json".getBytes(StandardCharsets.UTF_8));
        assertEquals(List.of("undefined", "1"), run(cow, "say(me.data.get('wins')); me.data.set('wins', 1); say(me.data.get('wins'));"));
    }

    // ---- Player ------------------------------------------------------------------------------------------

    @Test
    void aPlayerTellsItsStateLive() {
        ann.setSneaking(true);
        ann.setGameMode(GameMode.CREATIVE);
        ann.setLevel(7);
        ann.setFoodLevel(11);
        ann.setSaturation(2.5f);
        assertEquals(List.of("true true 7 11 2.5 Ann true"), run(ann, "say(p.isSneaking, p.isCreative, p.xpLevel, p.food, p.saturation, p.name, p.isPlayer);"));
    }

    @Test
    void theInventoryCountsAndTakesItems() {
        ann.getInventory().setItem(0, new ItemStack(Material.ARROW, 40));
        ann.getInventory().setItem(9, new ItemStack(Material.ARROW, 30));
        ann.getInventory().setItemInOffHand(new ItemStack(Material.ARROW, 5));
        ann.getInventory().setItem(3, new ItemStack(Material.DIRT, 2));
        assertEquals(List.of("75 2 0", "50 25", "25 0", "2 0", "TypeError: unknown item 'minecraft:not_an_item'"),
                run(ann, "var inv = p.inventory; say(inv.count('minecraft:arrow'), inv.count('minecraft:dirt'), inv.count('minecraft:stone'));"
                        + " say(inv.remove('minecraft:arrow', 50), inv.count('minecraft:arrow')); say(inv.remove('minecraft:arrow'), inv.count('minecraft:arrow'));"
                        + " say(inv.remove('minecraft:dirt', 99), inv.remove('minecraft:dirt', 1));"
                        + " say(fails(function () { inv.count('minecraft:not_an_item'); }));"));
        assertNull(ann.getInventory().getItem(0));
    }

    @Test
    void giveFillsTheInventoryInWholeStacksAndDropsWhatDoesNotFit() {
        assertEquals(List.of("70 1 3"), run(ann, "p.give('minecraft:arrow', 70); p.give('minecraft:diamond'); p.give({ id: 'minecraft:stick', count: 3 });"
                + " say(p.inventory.count('minecraft:arrow'), p.inventory.count('minecraft:diamond'), p.inventory.count('minecraft:stick'));"));
        for (int slot = 0; slot < ann.getInventory().getSize(); slot++) {
            ann.getInventory().setItem(slot, new ItemStack(Material.DIRT, 64));
        }
        run(ann, "p.give('minecraft:ender_pearl', 20);");
        List<Integer> dropped = bench.world.getEntitiesByClass(Item.class).stream().filter(i -> i.getItemStack().getType() == Material.ENDER_PEARL)
                .map(i -> i.getItemStack().getAmount()).sorted().toList();
        assertEquals(List.of(4, 16), dropped, "an ender pearl stacks to 16");
    }

    @Test
    void sendMessageAndTheActionBarShowPlainText() {
        ann.nextComponentMessage();
        run(ann, "p.sendMessage('<b>Go!</b> {\"text\":\"x\"}'); p.showActionBar('2 left');");
        assertEquals("<b>Go!</b> {\"text\":\"x\"}", plain(ann.nextComponentMessage()), "text is never read as a component (B1096 PR10)");
        assertEquals("2 left", plain(ann.nextActionBar()));
    }

    @Test
    void showTitleShowsATitleAndASubtitle() {
        // MockBukkit keeps no title shown this way, so what the player sees is the parity suite's to check (B1106).
        assertEquals(List.of("done"), run(ann, "p.showTitle('Round 2', { subtitle: 'Fight', fadeIn: 5, stay: 40, fadeOut: 5 }); p.showTitle('Alone'); say('done');"));
        assertEquals(10, ScriptPlayer.FADE_IN);
        assertEquals(70, ScriptPlayer.STAY);
        assertEquals(20, ScriptPlayer.FADE_OUT);
    }

    @Test
    void addXpLevelsGivesAndTakesLevels() {
        ann.setLevel(5);
        assertEquals(List.of("8 6"), run(ann, "p.addXpLevels(3); var a = p.xpLevel; p.addXpLevels(-2); p.addXpLevels(0); say(a, p.xpLevel);"));
    }

    @Test
    void addXpGivesExperiencePoints() {
        assertEquals(List.of("1"), run(ann, "p.addXp(7); say(p.xpLevel);"));
    }

    @Test
    void addXpTakesExperiencePoints() {
        ann.setLevel(2);
        assertEquals(List.of("1"), run(ann, "p.addXp(-7); say(p.xpLevel);"));
    }

    @Test
    void setFoodKeepsTheSaturationUnderTheFoodLevel() {
        ann.setFoodLevel(20);
        ann.setSaturation(12f);
        assertEquals(List.of("6 6", "20 5", "0 0", "20 20"),
                run(ann, "p.setFood(6); say(p.food, p.saturation); p.setFood(40, 5); say(p.food, p.saturation); p.setFood(-3); say(p.food, p.saturation);"
                        + " p.setFood(20, 99); say(p.food, p.saturation);"));
    }

    @Test
    void setGameModeChangesTheModeAndSaysWhetherItDid() {
        ann.setGameMode(GameMode.SURVIVAL);
        assertEquals(List.of("true false true", "TypeError: unknown game mode 'hardcore'"),
                run(ann, "say(p.setGameMode('adventure'), p.setGameMode('adventure'), p.setGameMode('creative') && p.isCreative);"
                        + " say(fails(function () { p.setGameMode('hardcore'); }));"));
        assertEquals(GameMode.CREATIVE, ann.getGameMode());
    }

    @Test
    void aStatisticIsReadAndChangedAndNeverBelowNothing() {
        ann.setStatistic(Statistic.JUMP, 4);
        assertEquals(List.of("4 9 0", "TypeError: unknown statistic 'demo:laps'", "TypeError: unknown statistic 'minecraft:mine_block'"),
                run(ann, "say(p.stat('minecraft:jump'), p.addStat('minecraft:jump', 5.9), p.addStat('minecraft:jump', -100));"
                        + " say(fails(function () { p.stat('demo:laps'); })); say(fails(function () { p.stat('minecraft:mine_block'); }));"));
        assertEquals(0, ann.getStatistic(Statistic.JUMP));
    }

    @Test
    void openDialogSaysNoForADialogTheGameDoesNotHave() {
        assertEquals(List.of("false", "TypeError: dialog id 'No Dialog' is not a valid id"),
                run(ann, "say(p.openDialog('demo:not_a_dialog')); say(fails(function () { p.openDialog('No Dialog'); }));"));
    }

    // ---- BlockRef, ItemRef -------------------------------------------------------------------------------

    @Test
    void aBlockAndAnItemAreTheirIds() {
        bench.load("msm.actions.define('demo:act', function (e) { say(e.block.id, e.block.pos.x, e.block.pos.y, e.block.pos.z, typeof e.block.pos.offset); });");
        bench.world.getBlockAt(6, 5, -6).setType(Material.OAK_STAIRS);
        bench.host.runAction("demo:x", "demo:act", new ScriptHost.ActionContext(bench.world, new Location(bench.world, 0, 0, 0),
                bench.world.getBlockAt(6, 5, -6), null, null));
        assertEquals(List.of("minecraft:oak_stairs 6 5 -6 function"), bench.said());
        assertEquals(List.of(), bench.host.handlerErrors());
        assertNull(ItemRef.of(new ItemStack(Material.AIR)));
        assertEquals("minecraft:golden_apple", ItemRef.of(new ItemStack(Material.GOLDEN_APPLE, 3)).id());
    }

    // ---- boss bars ---------------------------------------------------------------------------------------

    @Test
    void aBossBarIsTheServersOwnUnderTheScriptsNamespace() {
        assertEquals(List.of("true true false"), run(ann, "var bar = msm.bossBars.create('round', { title: 'Round 1', color: 'red', style: 'notched_10', progress: 0.25 });"
                + " bar.addPlayer(p); bar.addPlayer(p); say(msm.bossBars.get('round') !== undefined, msm.bossBars.get('other') === undefined,"
                + " msm.bossBars.get('round') === bar);"));
        KeyedBossBar bar = Bukkit.getBossBar(new NamespacedKey("demo", "round"));
        assertNotNull(bar, "the bar's key is <script namespace>:<id>, the one /bossbar names");
        assertEquals("Round 1", bar.getTitle());
        assertEquals(BarColor.RED, bar.getColor());
        assertEquals(BarStyle.SEGMENTED_10, bar.getStyle());
        assertEquals(0.25, bar.getProgress());
        assertEquals(List.of(ann), bar.getPlayers());

        run(ann, "var bar = msm.bossBars.get('round'); bar.setTitle('Round 2'); bar.setProgress(7); bar.setColor('blue');");
        assertEquals("Round 2", bar.getTitle());
        assertEquals(1.0, bar.getProgress());
        assertEquals(BarColor.BLUE, bar.getColor());
        assertEquals(List.of(ann), bar.getPlayers(), "a bar found again still shows to its players");
    }

    @Test
    void aBossBarsDefaultsAreAWhiteFullPlainBar() {
        run(null, "msm.bossBars.create('plain', { title: 'Plain' });");
        KeyedBossBar bar = Bukkit.getBossBar(new NamespacedKey("demo", "plain"));
        assertEquals(BarColor.WHITE, bar.getColor());
        assertEquals(BarStyle.SOLID, bar.getStyle());
        assertEquals(1.0, bar.getProgress());
    }

    @Test
    void aRemovedBossBarDoesNothingAndANewOneOfItsNameTakesItsPlace() {
        assertEquals(List.of("true", "true", "Second"), run(ann, "var first = msm.bossBars.create('round', { title: 'First' }); first.addPlayer(p);"
                + " var second = msm.bossBars.create('round', { title: 'Second' }); first.remove(); say(msm.bossBars.get('round') === undefined);"
                + " first.setTitle('gone'); first.setProgress(0.5); first.setColor('pink'); first.addPlayer(p); first.remove(); say(true);"
                + " msm.bossBars.create('round', { title: 'Second' }); say('Second');"));
        assertEquals("Second", Bukkit.getBossBar(new NamespacedKey("demo", "round")).getTitle());
        assertEquals(1, ScriptBossBars.count("demo"));
    }

    @Test
    void bossBarsRefuseBadNamesColoursAndMoreThanThirtyTwoANamespace() {
        assertEquals(List.of("TypeError: boss bar id 'Round One' is not a valid name (a-z, 0-9, _ - . /)", "TypeError: options.title is missing",
                "TypeError: unknown boss bar colour 'orange'", "TypeError: unknown boss bar style 'dots'",
                "RangeError: namespace demo already has 32 boss bars, the most it may have", "32"),
                run(null, "say(fails(function () { msm.bossBars.create('Round One', { title: 'x' }); }));"
                        + " say(fails(function () { msm.bossBars.create('a', {}); }));"
                        + " say(fails(function () { msm.bossBars.create('a', { title: 'x', color: 'orange' }); }));"
                        + " say(fails(function () { msm.bossBars.create('a', { title: 'x', style: 'dots' }); }));"
                        + " for (var i = 0; i < 32; i++) { msm.bossBars.create('bar' + i, { title: 'x' }); }"
                        + " say(fails(function () { msm.bossBars.create('one_more', { title: 'x' }); }));"
                        + " msm.bossBars.create('bar0', { title: 'again' }); say(32);"));
        assertEquals(32, ScriptBossBars.count("demo"));
        assertEquals(ScriptBossBars.MAX_PER_NAMESPACE, 32);
    }
}
