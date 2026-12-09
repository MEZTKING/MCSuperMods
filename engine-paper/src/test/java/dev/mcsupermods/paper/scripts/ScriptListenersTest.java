package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.destroystokyo.paper.event.player.PlayerPostRespawnEvent;
import com.destroystokyo.paper.event.server.ServerTickEndEvent;
import io.papermc.paper.block.bed.BedEnterAction;
import io.papermc.paper.block.bed.BedRuleResult;
import io.papermc.paper.chat.ChatRenderer;
import io.papermc.paper.event.player.AsyncChatEvent;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.ExplosionResult;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.advancement.Advancement;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.Item;
import org.bukkit.entity.LivingEntity;
import org.bukkit.event.Cancellable;
import org.bukkit.event.Event;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.entity.EntityPickupItemEvent;
import org.bukkit.event.entity.ExplosionPrimeEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.ClickType;
import org.bukkit.event.inventory.CraftItemEvent;
import org.bukkit.event.inventory.InventoryAction;
import org.bukkit.event.inventory.InventoryType;
import org.bukkit.event.player.PlayerAdvancementDoneEvent;
import org.bukkit.event.player.PlayerBedEnterEvent;
import org.bukkit.event.player.PlayerBedLeaveEvent;
import org.bukkit.event.player.PlayerChangedWorldEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemConsumeEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerRespawnEvent;
import org.bukkit.event.server.ServerLoadEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.InventoryView;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.ShapelessRecipe;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/**
 * Each of the Script API's events from the Paper event behind it, by the rows of the spike's event map
 * ({@code docs/reference/spikes/b1096/results/event-map.json}): the priority and {@code ignoreCancelled} of each
 * listener, what a script reads from the event, and what {@code cancel()} does to the Paper event. The events go through
 * the server's plugin manager, so the registration is tested with the mapping; chat, which Paper tells of on its own
 * thread, is called the way that thread calls it.
 */
class ScriptListenersTest {
    private ScriptBench bench;
    private PlayerMock ann;

    @BeforeEach
    void setUp() {
        bench = new ScriptBench();
        ann = bench.server.addPlayer("Ann");
    }

    @AfterEach
    void tearDown() {
        bench.close();
    }

    /** A host over one book that listens. */
    private ScriptHost listen(String body) {
        ScriptHost host = bench.load(body);
        assertEquals(List.of(), host.loadErrors());
        host.listen();
        return host;
    }

    private <E extends Event> E call(E event) {
        bench.server.getPluginManager().callEvent(event);
        assertEquals(List.of(), bench.host.handlerErrors());
        return event;
    }

    /** An object of an API interface whose methods answer {@code answers} by name, or nothing. */
    @SuppressWarnings("unchecked")
    private static <T> T stub(Class<T> type, Map<String, Object> answers) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, (proxy, method, args) -> switch (method.getName()) {
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == args[0];
            case "toString" -> type.getSimpleName() + " stub";
            default -> answers.get(method.getName());
        });
    }

    // ---- the table -------------------------------------------------------------------------------------

    private record Row(EventPriority priority, Boolean ignoreCancelled) {}

    private static final Row STOPS = new Row(EventPriority.HIGH, true);
    private static final Row WATCHES = new Row(EventPriority.MONITOR, true);
    /** A report-only listener of an event that cannot be cancelled: {@code ignoreCancelled} changes nothing. */
    private static final Row WATCHES_ANY = new Row(EventPriority.MONITOR, null);

    /** The listener of each Paper event: the row's priority, and whether it skips an event another plugin cancelled. */
    private static final Map<Class<? extends Event>, Row> ROWS = Map.ofEntries(
            Map.entry(BlockBreakEvent.class, STOPS),
            Map.entry(BlockPlaceEvent.class, STOPS),
            // The one exception: Paper marks a click in the air as cancelled before any plugin sees it.
            Map.entry(PlayerInteractEvent.class, new Row(EventPriority.HIGH, false)),
            Map.entry(PlayerInteractEntityEvent.class, STOPS),
            Map.entry(EntityDamageEvent.class, STOPS),
            Map.entry(EntityDeathEvent.class, WATCHES),
            Map.entry(PlayerJoinEvent.class, WATCHES_ANY),
            Map.entry(PlayerQuitEvent.class, WATCHES_ANY),
            Map.entry(PlayerPostRespawnEvent.class, WATCHES_ANY),
            Map.entry(AsyncChatEvent.class, STOPS),
            Map.entry(PlayerChangedWorldEvent.class, WATCHES_ANY),
            Map.entry(ServerTickEndEvent.class, WATCHES_ANY),
            Map.entry(CraftItemEvent.class, WATCHES),
            Map.entry(EntityPickupItemEvent.class, WATCHES),
            Map.entry(PlayerItemConsumeEvent.class, WATCHES),
            Map.entry(PlayerBedEnterEvent.class, WATCHES),
            Map.entry(PlayerBedLeaveEvent.class, WATCHES),
            Map.entry(PlayerAdvancementDoneEvent.class, WATCHES_ANY),
            Map.entry(ServerLoadEvent.class, WATCHES_ANY),
            Map.entry(ExplosionPrimeEvent.class, STOPS),
            Map.entry(EntityExplodeEvent.class, STOPS),
            Map.entry(BlockExplodeEvent.class, STOPS));

    @Test
    void eachListenerHasItsRowsPriorityAndSkipsWhatAnotherPluginCancelled() {
        Set<Class<?>> heard = new HashSet<>();
        for (Method method : ScriptListeners.class.getDeclaredMethods()) {
            EventHandler handler = method.getAnnotation(EventHandler.class);
            if (handler == null) {
                continue;
            }
            Class<?> event = method.getParameterTypes()[0];
            Row row = ROWS.get(event);
            assertNotNull(row, method.getName() + " hears " + event.getSimpleName() + ", which is no row of the event map");
            assertTrue(heard.add(event), event.getSimpleName() + " has two listeners");
            assertEquals(row.priority(), handler.priority(), method.getName() + " priority");
            if (row.ignoreCancelled() != null) {
                assertEquals(row.ignoreCancelled(), handler.ignoreCancelled(), method.getName() + " ignoreCancelled");
                assertTrue(Cancellable.class.isAssignableFrom(event), event.getSimpleName() + " can be cancelled");
            } else {
                assertFalse(Cancellable.class.isAssignableFrom(event), event.getSimpleName() + " cannot be cancelled, so its row says nothing");
            }
        }
        assertEquals(ROWS.keySet(), heard, "one listener for each Paper event of the map");
        // The command event has no Paper event: the runtime's own commands fire it.
        assertEquals("the runtime's own commands", ScriptEvents.EVENTS.get("command").source());
        assertEquals(23, ScriptEvents.EVENTS.size());
    }

    @Test
    void aHostThatDoesNotListenHearsNothing() {
        ScriptHost host = bench.load("msm.events.on('block.break', function (e) { say('broke'); e.cancel(); });");
        BlockBreakEvent event = new BlockBreakEvent(bench.world.getBlockAt(0, 4, 0), ann);
        bench.server.getPluginManager().callEvent(event);
        assertFalse(event.isCancelled());
        host.listen();
        host.listen();
        bench.server.getPluginManager().callEvent(event);
        assertTrue(event.isCancelled());
        assertEquals(List.of("broke"), bench.said(), "listening twice registers once");
    }

    // ---- blocks and items ------------------------------------------------------------------------------

    @Test
    void blockBreakTellsOfTheBlockAndCancelKeepsIt() {
        listen("msm.events.on('block.break', function (e) { say(e.player.name, e.block.id, e.block.pos.x, e.block.pos.y, e.block.pos.z,"
                + " e.world.dimension); if (e.block.pos.y === 4) { e.cancel(); } });");
        Block floor = bench.world.getBlockAt(2, 4, -3);
        Block stone = bench.world.getBlockAt(2, 5, -3);
        stone.setType(Material.STONE);
        assertTrue(call(new BlockBreakEvent(floor, ann)).isCancelled());
        assertFalse(call(new BlockBreakEvent(stone, ann)).isCancelled());
        assertEquals(List.of("Ann minecraft:grass_block 2 4 -3 " + bench.world.getKey(), "Ann minecraft:stone 2 5 -3 " + bench.world.getKey()),
                bench.said());
        // A break another plugin already stopped is not told.
        BlockBreakEvent stopped = new BlockBreakEvent(stone, ann);
        stopped.setCancelled(true);
        call(stopped);
        assertEquals(2, bench.said().size());
    }

    @Test
    void blockPlaceTellsOfThePlacedBlocksIdAndCancelPutsItBack() {
        // The id without the state, as on Fabric: a rule compares it with a block id (TNT's state is tnt[unstable=false]).
        listen("msm.events.on('block.place', function (e) { say(e.player.name, e.block, e.pos.x, e.pos.y, e.pos.z);"
                + " if (e.block === 'minecraft:tnt') { e.cancel(); } });");
        Block placed = bench.world.getBlockAt(1, 5, 1);
        placed.setType(Material.OAK_PLANKS);
        BlockPlaceEvent planks = call(new BlockPlaceEvent(placed, placed.getState(), bench.world.getBlockAt(1, 4, 1),
                new ItemStack(Material.OAK_PLANKS), ann, true, EquipmentSlot.HAND));
        assertFalse(planks.isCancelled());
        placed.setType(Material.TNT);
        BlockPlaceEvent tnt = call(new BlockPlaceEvent(placed, placed.getState(), bench.world.getBlockAt(1, 4, 1),
                new ItemStack(Material.TNT), ann, true, EquipmentSlot.HAND));
        assertTrue(tnt.isCancelled());
        assertEquals(List.of("Ann minecraft:oak_planks 1 5 1", "Ann minecraft:tnt 1 5 1"), bench.said());
    }

    private PlayerInteractEvent click(Action action, Material item, Block block, EquipmentSlot hand) {
        return new PlayerInteractEvent(ann, action, item == null ? null : new ItemStack(item), block,
                block == null ? BlockFace.SELF : BlockFace.UP, hand);
    }

    @Test
    void aBlockClickIsBlockInteractAndCancelDeniesTheBlockAndTheItem() {
        listen("msm.events.on('block.interact', function (e) { say('block', e.player.name, e.block.id, e.block.pos.y, e.hand);"
                + " if (e.block.id === 'minecraft:lever') { e.cancel(); } });"
                + " msm.events.on('item.use', function (e) { say('item', e.item.id); });");
        Block lever = bench.world.getBlockAt(0, 5, 0);
        lever.setType(Material.LEVER);
        Block floor = bench.world.getBlockAt(4, 4, 4);

        PlayerInteractEvent plain = call(click(Action.RIGHT_CLICK_BLOCK, null, floor, EquipmentSlot.OFF_HAND));
        assertEquals(Event.Result.ALLOW, plain.useInteractedBlock());
        assertEquals(List.of("block Ann minecraft:grass_block 4 off"), bench.said());

        PlayerInteractEvent stopped = call(click(Action.RIGHT_CLICK_BLOCK, Material.SNOWBALL, lever, EquipmentSlot.HAND));
        assertEquals(Event.Result.DENY, stopped.useInteractedBlock(), "the lever stays as it was");
        assertEquals(Event.Result.DENY, stopped.useItemInHand(), "and the held item is not used, as on Fabric");
        assertEquals(List.of("block Ann minecraft:grass_block 4 off", "block Ann minecraft:lever 5 main"), bench.said(),
                "a stopped block click is no item use");

        // A block use another plugin denied is not told, and a left click and a pressure plate are no interaction.
        PlayerInteractEvent denied = click(Action.RIGHT_CLICK_BLOCK, null, floor, EquipmentSlot.HAND);
        denied.setUseInteractedBlock(Event.Result.DENY);
        bench.host.tick(1);
        call(denied);
        call(click(Action.LEFT_CLICK_BLOCK, null, floor, EquipmentSlot.HAND));
        call(new PlayerInteractEvent(ann, Action.PHYSICAL, null, floor, BlockFace.SELF, null));
        assertEquals(2, bench.said().size());
    }

    @Test
    void oneClickIsOneEvent() {
        listen("msm.events.on('block.interact', function (e) { say('block', e.hand); e.cancel(); });"
                + " msm.events.on('item.use', function (e) { say('item', e.item.id); });");
        Block floor = bench.world.getBlockAt(4, 4, 4);
        call(click(Action.RIGHT_CLICK_BLOCK, Material.SNOWBALL, floor, EquipmentSlot.HAND));
        // The client's other attempts of the same click, in the same tick: refused without asking the scripts again.
        PlayerInteractEvent offHand = call(click(Action.RIGHT_CLICK_BLOCK, Material.SNOWBALL, floor, EquipmentSlot.OFF_HAND));
        PlayerInteractEvent itemUse = call(click(Action.RIGHT_CLICK_AIR, Material.SNOWBALL, null, EquipmentSlot.HAND));
        assertEquals(Event.Result.DENY, offHand.useInteractedBlock());
        assertEquals(Event.Result.DENY, offHand.useItemInHand());
        assertEquals(Event.Result.DENY, itemUse.useItemInHand());
        assertEquals(List.of("block main"), bench.said());
        // The next tick's click is a new one.
        bench.host.tick(1);
        call(click(Action.RIGHT_CLICK_AIR, Material.SNOWBALL, null, EquipmentSlot.HAND));
        assertEquals(List.of("block main", "item minecraft:snowball"), bench.said());
    }

    @Test
    void itemUseIsAClickInTheAirOrOnABlockWithAnItemThatIsNoBlock() {
        listen("msm.events.on('item.use', function (e) { say(e.player.name, e.item.id); if (e.item.id === 'minecraft:snowball') { e.cancel(); } });");
        Block floor = bench.world.getBlockAt(4, 4, 4);

        PlayerInteractEvent air = call(click(Action.RIGHT_CLICK_AIR, Material.ENDER_PEARL, null, EquipmentSlot.HAND));
        assertEquals(Event.Result.DENY, air.useInteractedBlock(), "Paper counts a click in the air as cancelled; the listener still hears it");
        assertEquals(Event.Result.DEFAULT, air.useItemInHand());

        PlayerInteractEvent thrown = call(click(Action.RIGHT_CLICK_AIR, Material.SNOWBALL, null, EquipmentSlot.OFF_HAND));
        assertEquals(Event.Result.DENY, thrown.useItemInHand(), "cancel: the snowball is not thrown");

        PlayerInteractEvent onBlock = call(click(Action.RIGHT_CLICK_BLOCK, Material.ENDER_PEARL, floor, EquipmentSlot.HAND));
        assertEquals(Event.Result.ALLOW, onBlock.useInteractedBlock(), "the item's cancel is not the block's");

        // Placing a block is no item use (Fabric tells of an item only when it is used by itself), nor is an empty hand.
        call(click(Action.RIGHT_CLICK_BLOCK, Material.STONE, floor, EquipmentSlot.HAND));
        call(click(Action.RIGHT_CLICK_AIR, null, null, EquipmentSlot.HAND));
        // An item use another plugin denied is not told.
        PlayerInteractEvent denied = click(Action.RIGHT_CLICK_AIR, Material.ENDER_PEARL, null, EquipmentSlot.HAND);
        denied.setUseItemInHand(Event.Result.DENY);
        call(denied);
        assertEquals(List.of("Ann minecraft:ender_pearl", "Ann minecraft:snowball", "Ann minecraft:ender_pearl"), bench.said());
    }

    @Test
    void craftingTellsOfTheRecipesResult() {
        listen("msm.events.on('item.crafted', function (e) { say(e.player.name, e.item.id); });");
        ShapelessRecipe recipe = new ShapelessRecipe(new NamespacedKey("demo", "planks"), new ItemStack(Material.OAK_PLANKS, 4));
        recipe.addIngredient(Material.OAK_LOG);
        // The crafting view, as far as the event reads it: who clicks, and the slot's place in its inventory.
        InventoryView view = stub(InventoryView.class, Map.of("getPlayer", ann, "convertSlot", 0));
        CraftItemEvent craft = new CraftItemEvent(recipe, view, InventoryType.SlotType.RESULT, 0, ClickType.LEFT,
                InventoryAction.PICKUP_ALL);
        call(craft);
        assertFalse(craft.isCancelled(), "the host never stops a craft");
        CraftItemEvent stopped = new CraftItemEvent(recipe, view, InventoryType.SlotType.RESULT, 0, ClickType.LEFT,
                InventoryAction.PICKUP_ALL);
        stopped.setCancelled(true);
        call(stopped);
        assertEquals(List.of("Ann minecraft:oak_planks"), bench.said());
    }

    @Test
    void aPlayersPickupIsToldAndAStoppedOneIsNot() {
        listen("msm.events.on('item.picked_up', function (e) { say(e.player.name, e.item.id); });");
        Item diamonds = bench.world.dropItem(ann.getLocation(), new ItemStack(Material.DIAMOND, 3));
        call(new EntityPickupItemEvent(ann, diamonds, 0));
        // A pickup another plugin stops comes again every tick while the player stands on the item.
        EntityPickupItemEvent stopped = new EntityPickupItemEvent(ann, diamonds, 0);
        stopped.setCancelled(true);
        call(stopped);
        LivingEntity zombie = (LivingEntity) bench.world.spawnEntity(ann.getLocation(), EntityType.ZOMBIE);
        call(new EntityPickupItemEvent(zombie, diamonds, 0));
        assertEquals(List.of("Ann minecraft:diamond"), bench.said());
    }

    // ---- entities --------------------------------------------------------------------------------------

    @Test
    void entityInteractTellsOfTheEntityAndCancelStopsIt() {
        listen("msm.events.on('entity.interact', function (e) { say(e.player.name, e.entity.type, e.hand, e.entity.isPlayer);"
                + " if (e.hand === 'main') { e.cancel(); } });");
        Entity cow = bench.world.spawnEntity(ann.getLocation(), EntityType.COW);
        assertFalse(call(new PlayerInteractEntityEvent(ann, cow, EquipmentSlot.OFF_HAND)).isCancelled());
        bench.host.tick(1);
        assertTrue(call(new PlayerInteractEntityEvent(ann, cow, EquipmentSlot.HAND)).isCancelled());
        // The off-hand attempt of the click a script stopped is refused without asking again.
        assertTrue(call(new PlayerInteractEntityEvent(ann, cow, EquipmentSlot.OFF_HAND)).isCancelled());
        assertEquals(List.of("Ann minecraft:cow off false", "Ann minecraft:cow main false"), bench.said());
    }

    // The event's short constructors are on their way out of the API; the long ones take the damage modifiers one by one.
    @SuppressWarnings("removal")
    @Test
    void entityHurtTellsOfTheAttackerAndCancelMeansNoDamage() {
        listen("msm.events.on('entity.hurt', function (e) { say(e.entity.type, e.attacker ? e.attacker.name : 'nobody');"
                + " if (e.entity.isPlayer) { e.cancel(); } });");
        LivingEntity cow = (LivingEntity) bench.world.spawnEntity(ann.getLocation(), EntityType.COW);
        DamageSource fall = DamageSource.builder(DamageType.FALL).build();
        DamageSource byAnn = DamageSource.builder(DamageType.PLAYER_ATTACK).withCausingEntity(ann).withDirectEntity(ann).build();
        assertFalse(call(new EntityDamageEvent(cow, EntityDamageEvent.DamageCause.FALL, fall, 2.0)).isCancelled());
        assertFalse(call(new EntityDamageByEntityEvent(ann, cow, EntityDamageEvent.DamageCause.ENTITY_ATTACK, byAnn, 3.0)).isCancelled());
        assertTrue(call(new EntityDamageEvent(ann, EntityDamageEvent.DamageCause.FALL, fall, 2.0)).isCancelled());
        // Only living entities are hurt: a dropped item's damage is not told.
        Item item = bench.world.dropItem(ann.getLocation(), new ItemStack(Material.DIAMOND));
        call(new EntityDamageEvent(item, EntityDamageEvent.DamageCause.FIRE, DamageSource.builder(DamageType.IN_FIRE).build(), 1.0));
        assertEquals(List.of("minecraft:cow nobody", "minecraft:cow Ann", "minecraft:player nobody"), bench.said());
    }

    @Test
    void deathTellsOfMobsAndPlayersWithTheAttackerAndTheKiller() {
        listen("msm.events.on('entity.death', function (e) { say(e.entity.type, e.attacker ? e.attacker.type : 'nobody',"
                + " e.killer ? e.killer.type : 'nobody', e.killer && e.killer.isPlayer ? e.killer.name : 'no credit'); });");
        PlayerMock bo = bench.server.addPlayer("Bo");
        LivingEntity cow = (LivingEntity) bench.world.spawnEntity(ann.getLocation(), EntityType.COW);
        LivingEntity zombie = (LivingEntity) bench.world.spawnEntity(ann.getLocation(), EntityType.ZOMBIE);
        DamageSource fall = DamageSource.builder(DamageType.FALL).build();
        DamageSource byZombie = DamageSource.builder(DamageType.MOB_ATTACK).withCausingEntity(zombie).withDirectEntity(zombie).build();
        DamageSource byBo = DamageSource.builder(DamageType.PLAYER_ATTACK).withCausingEntity(bo).withDirectEntity(bo).build();
        call(new EntityDeathEvent(cow, fall, new ArrayList<>()));
        call(new EntityDeathEvent(cow, byZombie, new ArrayList<>()));
        // A player's death is the same Paper event; the game's own credit (a player) comes before the last attacker.
        call(new PlayerDeathEvent(ann, byBo, new ArrayList<>(), 0, Component.text("Ann was slain by Bo"), false));
        zombie.setKiller(bo);
        call(new EntityDeathEvent(zombie, fall, new ArrayList<>()));
        assertEquals(List.of("minecraft:cow nobody nobody no credit", "minecraft:cow minecraft:zombie minecraft:zombie no credit",
                "minecraft:player minecraft:player minecraft:player Bo", "minecraft:zombie nobody minecraft:player Bo"), bench.said());
        EntityDeathEvent stopped = new EntityDeathEvent(cow, fall, new ArrayList<>());
        stopped.setCancelled(true);
        call(stopped);
        assertEquals(4, bench.said().size(), "a death another plugin stopped did not happen");
    }

    // ---- players ---------------------------------------------------------------------------------------

    @Test
    void thePlayerEventsEachTellOfThePlayer() {
        listen("['player.join', 'player.leave', 'player.respawn', 'player.changeDimension', 'player.ate', 'player.slept', 'player.woke']"
                + ".forEach(function (name) { msm.events.on(name, function (e) { say(name, e.player.name, e.player.isPlayer, e.world.dimension); }); });");
        String in = " Ann true " + bench.world.getKey();
        Block bed = bench.world.getBlockAt(0, 5, 0);
        call(new PlayerJoinEvent(ann, Component.text("Ann joined")));
        call(new PlayerQuitEvent(ann, Component.text("Ann left"), PlayerQuitEvent.QuitReason.DISCONNECTED));
        call(new PlayerPostRespawnEvent(ann, ann.getLocation(), false, false, false, PlayerRespawnEvent.RespawnReason.DEATH));
        call(new PlayerChangedWorldEvent(ann, bench.world));
        call(new PlayerItemConsumeEvent(ann, new ItemStack(Material.GOLDEN_APPLE), EquipmentSlot.HAND));
        // A bed is entered unless its action says no (the event counts as cancelled then).
        BedEnterAction action = stub(BedEnterAction.class, Map.of("canSleep", BedRuleResult.ALLOWED));
        BedEnterAction refused = stub(BedEnterAction.class, Map.of("canSleep", BedRuleResult.TOO_MUCH_LIGHT));
        call(new PlayerBedEnterEvent(ann, bed, PlayerBedEnterEvent.BedEnterResult.OK, action));
        call(new PlayerBedLeaveEvent(ann, bed, true));
        assertEquals(List.of("player.join" + in, "player.leave" + in, "player.respawn" + in, "player.changeDimension" + in, "player.ate" + in,
                "player.slept" + in, "player.woke" + in), bench.said());

        // A bed that says no is no sleep, and neither is a meal or a sleep another plugin stopped.
        call(new PlayerBedEnterEvent(ann, bed, PlayerBedEnterEvent.BedEnterResult.NOT_POSSIBLE_NOW, refused));
        call(new PlayerBedEnterEvent(ann, bed, PlayerBedEnterEvent.BedEnterResult.NOT_POSSIBLE_NOW, action));
        PlayerBedEnterEvent stoppedSleep = new PlayerBedEnterEvent(ann, bed, PlayerBedEnterEvent.BedEnterResult.OK, action);
        stoppedSleep.setCancelled(true);
        call(stoppedSleep);
        PlayerBedLeaveEvent stoppedLeave = new PlayerBedLeaveEvent(ann, bed, true);
        stoppedLeave.setCancelled(true);
        call(stoppedLeave);
        PlayerItemConsumeEvent stoppedMeal = new PlayerItemConsumeEvent(ann, new ItemStack(Material.GOLDEN_APPLE), EquipmentSlot.HAND);
        stoppedMeal.setCancelled(true);
        call(stoppedMeal);
        assertEquals(7, bench.said().size());
    }

    /** B1106b: a rule on eating one food reads {@code e.item.id}, which the host refused the whole book for before. */
    @Test
    void aMealTellsOfWhatWasEatenAsItWas() {
        listen("msm.events.on('player.ate', function (e) { say(e.player.name, e.item.id);"
                + " if (e.item.id !== 'minecraft:golden_apple') return; say('a golden apple'); });");
        call(new PlayerItemConsumeEvent(ann, new ItemStack(Material.GOLDEN_APPLE, 3), EquipmentSlot.HAND));
        call(new PlayerItemConsumeEvent(ann, new ItemStack(Material.MILK_BUCKET), EquipmentSlot.OFF_HAND));
        assertEquals(List.of("Ann minecraft:golden_apple", "a golden apple", "Ann minecraft:milk_bucket"), bench.said());
    }

    @Test
    void joiningTheServerFiresPlayerJoin() {
        listen("msm.events.on('player.join', function (e) { say('joined', e.player.name); });");
        bench.server.addPlayer("Bo");
        assertEquals(List.of("joined Bo"), bench.said());
    }

    @SuppressWarnings("removal")
    @Test
    void anAdvancementIsToldByItsIdAndARecipeAdvancementIsNot() {
        listen("msm.events.on('player.advancement', function (e) { say(e.player.name, e.advancement); });");
        for (String id : List.of("minecraft:story/mine_stone", "minecraft:recipes/misc/stick", "demo:recipes/tools/pick", "demo:arena/won",
                "demo:my_recipes/first")) {
            Advancement advancement = stub(Advancement.class, Map.of("getKey", NamespacedKey.fromString(id), "key", NamespacedKey.fromString(id)));
            call(new PlayerAdvancementDoneEvent(ann, advancement));
        }
        assertEquals(List.of("Ann minecraft:story/mine_stone", "Ann demo:arena/won", "Ann demo:my_recipes/first"), bench.said());
    }

    private AsyncChatEvent chat(String text) {
        return new AsyncChatEvent(true, ann, new HashSet<>(), ChatRenderer.defaultRenderer(), Component.text(text, NamedTextColor.RED),
                Component.text(text, NamedTextColor.RED), null);
    }

    private static final String CHAT = "msm.events.on('player.chat', function (e) { say(e.player.name, e.message);"
            + " if (e.message === 'secret') { e.cancel(); } });";

    @Test
    void chatIsHandedToTheServerThreadAndCanBeStopped() throws InterruptedException {
        ScriptHost host = listen(CHAT);
        ScriptListeners listeners = host.listeners();
        List<AsyncChatEvent> events = List.of(chat("hello all"), chat("secret"));
        AtomicBoolean done = new AtomicBoolean();
        Thread chatThread = new Thread(() -> {
            events.forEach(listeners::onChat);
            done.set(true);
        }, "chat");
        chatThread.start();
        long deadline = System.nanoTime() + 10_000_000_000L;
        while (!done.get() && System.nanoTime() < deadline) {
            bench.server.getScheduler().performOneTick();
            Thread.sleep(1);
        }
        chatThread.join(1000);
        assertTrue(done.get(), "the chat thread got its answers");
        assertFalse(events.get(0).isCancelled());
        assertTrue(events.get(1).isCancelled(), "cancel() stops the message, though the rule ran on the server thread");
        assertEquals(List.of("Ann hello all", "Ann secret"), bench.said(), "the message as plain text");
        assertEquals(0, listeners.chatSkips());
        assertEquals(List.of(), host.handlerErrors());
    }

    @Test
    void aChatMessageToldOnTheServerThreadRunsAtOnce() {
        ScriptHost host = listen(CHAT);
        AsyncChatEvent secret = chat("secret");
        host.listeners().onChat(secret);
        assertTrue(secret.isCancelled());
        assertEquals(List.of("Ann secret"), bench.said());
    }

    @Test
    void aChatMessagePassesWhenTheServerThreadDoesNotAnswerInTime() throws InterruptedException {
        ScriptHost host = listen(CHAT);
        ScriptListeners listeners = host.listeners();
        AsyncChatEvent secret = chat("secret");
        long started = System.nanoTime();
        Thread chatThread = new Thread(() -> listeners.onChat(secret), "chat");
        chatThread.start();
        // Nobody runs the server's tasks: the wait runs out.
        chatThread.join(ScriptListeners.CHAT_WAIT_MS + 5000);
        long waited = (System.nanoTime() - started) / 1_000_000;
        assertFalse(chatThread.isAlive());
        assertTrue(waited >= ScriptListeners.CHAT_WAIT_MS - 50 && waited < ScriptListeners.CHAT_WAIT_MS + 4000, "waited " + waited + " ms");
        assertFalse(secret.isCancelled(), "the message passes");
        assertEquals(List.of(), bench.said(), "and its rule is skipped");
        assertEquals(1, listeners.chatSkips());
        // The task that came too late was called off: it does not run a rule for a message already sent.
        bench.server.getScheduler().performOneTick();
        assertEquals(List.of(), bench.said());
        assertEquals(2000, ScriptListeners.CHAT_WAIT_MS);
    }

    @Test
    void aChatMessagePassesWhileThePluginStops() throws InterruptedException {
        ScriptHost host = listen(CHAT);
        ScriptListeners listeners = host.listeners();
        host.stop();
        AsyncChatEvent secret = chat("secret");
        Thread chatThread = new Thread(() -> listeners.onChat(secret), "chat");
        chatThread.start();
        chatThread.join(1000);
        assertFalse(chatThread.isAlive(), "no wait while stopping");
        assertFalse(secret.isCancelled());
        assertEquals(1, listeners.chatSkips());
        assertEquals(List.of(), bench.said());
    }

    @Test
    void aMessageAnotherPluginStoppedIsNotTold() {
        ScriptHost host = listen(CHAT);
        AsyncChatEvent stopped = chat("hello");
        stopped.setCancelled(true);
        // The plugin manager skips the listener (ignoreCancelled); called off the server thread as chat is.
        Thread chatThread = new Thread(() -> bench.server.getPluginManager().callEvent(stopped), "chat");
        chatThread.start();
        try {
            chatThread.join(5000);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        assertFalse(chatThread.isAlive());
        assertEquals(List.of(), bench.said());
        assertEquals(0, host.listeners().chatSkips());
    }

    // ---- the server and the world ------------------------------------------------------------------------

    @Test
    void serverStartedFiresOnceAtStartupAndNotAtAReload() {
        listen("msm.events.on('server.started', function (e) { say('started', e.world.dimension); });");
        call(new ServerLoadEvent(ServerLoadEvent.LoadType.RELOAD));
        call(new ServerLoadEvent(ServerLoadEvent.LoadType.STARTUP));
        assertEquals(List.of("started " + bench.world.getKey()), bench.said());
    }

    @Test
    void theEndOfATickRunsTheTickHandlersWithTheServersTickNumber() {
        listen("msm.events.on('server.tick', function (e) { say('tick', e.tick); }); msm.schedule(1, function () { say('wait over'); });");
        call(new ServerTickEndEvent(41, 3.5, 1_000_000L));
        call(new ServerTickEndEvent(42, 3.5, 1_000_000L));
        assertEquals(List.of("tick 41", "wait over", "tick 42"), bench.said());
    }

    private static final String EXPLOSION = "msm.events.on('world.explosion', function (e) {"
            + " say(e.source ? e.source.type : 'no source', e.pos.x, e.pos.y, e.pos.z, e.world.dimension === '%s');"
            + " if (e.pos.y === 9) { e.cancel(); } if (e.pos.y === 7) { e.keepBlocks(); } });";

    private List<Block> blocks() {
        return new ArrayList<>(List.of(bench.world.getBlockAt(0, 4, 0), bench.world.getBlockAt(1, 4, 0)));
    }

    @Test
    void aPrimedExplosionIsAskedOnceAndCancelStopsIt() {
        listen(EXPLOSION.formatted(bench.world.getKey()));
        Entity tnt = bench.world.spawnEntity(new Location(bench.world, 0.5, 9, 0.5), EntityType.TNT);
        assertTrue(call(new ExplosionPrimeEvent(tnt, 4.0f, false)).isCancelled(), "cancel: the blast never happens");

        Entity other = bench.world.spawnEntity(new Location(bench.world, 0.5, 5, 0.5), EntityType.TNT);
        assertFalse(call(new ExplosionPrimeEvent(other, 4.0f, false)).isCancelled());
        List<Block> list = blocks();
        EntityExplodeEvent blast = call(new EntityExplodeEvent(other, other.getLocation(), list, 0.3f, ExplosionResult.DESTROY));
        assertFalse(blast.isCancelled());
        assertEquals(2, blast.blockList().size());
        assertEquals(List.of("minecraft:tnt 0.5 9 0.5 true", "minecraft:tnt 0.5 5 0.5 true"), bench.said(),
                "the blast of a primed explosion does not ask the scripts again");
    }

    @Test
    void keepBlocksOfAPrimedExplosionClearsTheBlastsBlockList() {
        listen(EXPLOSION.formatted(bench.world.getKey()));
        Entity creeper = bench.world.spawnEntity(new Location(bench.world, 0.5, 7, 0.5), EntityType.CREEPER);
        assertFalse(call(new ExplosionPrimeEvent(creeper, 3.0f, false)).isCancelled());
        EntityExplodeEvent blast = call(new EntityExplodeEvent(creeper, creeper.getLocation(), blocks(), 0.3f, ExplosionResult.DESTROY));
        assertFalse(blast.isCancelled(), "the blast still happens and hurts");
        assertEquals(List.of(), blast.blockList(), "no block breaks");
        assertEquals(1, bench.said().size());
        // What was remembered of a priming is gone at the end of the tick: a later blast of the same entity is asked.
        call(new ExplosionPrimeEvent(creeper, 3.0f, false));
        bench.host.tick(1);
        EntityExplodeEvent later = call(new EntityExplodeEvent(creeper, creeper.getLocation(), blocks(), 0.3f, ExplosionResult.DESTROY));
        assertEquals(List.of(), later.blockList());
        assertEquals(3, bench.said().size());
    }

    @Test
    void aBlastThatWasNotPrimedIsAskedAtTheBlast() {
        listen(EXPLOSION.formatted(bench.world.getKey()));
        Entity fireball = bench.world.spawnEntity(new Location(bench.world, 2, 9, 2), EntityType.FIREBALL);
        assertTrue(call(new EntityExplodeEvent(fireball, fireball.getLocation(), blocks(), 0.3f, ExplosionResult.DESTROY)).isCancelled());
        Entity kept = bench.world.spawnEntity(new Location(bench.world, 2, 7, 2), EntityType.FIREBALL);
        EntityExplodeEvent keptBlast = call(new EntityExplodeEvent(kept, kept.getLocation(), blocks(), 0.3f, ExplosionResult.DESTROY));
        assertFalse(keptBlast.isCancelled());
        assertEquals(List.of(), keptBlast.blockList());
        assertEquals(List.of("minecraft:fireball 2 9 2 true", "minecraft:fireball 2 7 2 true"), bench.said());
    }

    @Test
    void aBlocksExplosionHasNoSourceAndIsAtTheBlocksMiddle() {
        listen("msm.events.on('world.explosion', function (e) { say(e.source === undefined ? 'no source' : e.source.type, e.pos.x, e.pos.y, e.pos.z);"
                + " if (e.pos.y === 8.5) { e.cancel(); } if (e.pos.y === 6.5) { e.keepBlocks(); } });");
        Block bed = bench.world.getBlockAt(3, 6, -3);
        BlockExplodeEvent kept = call(new BlockExplodeEvent(bed, bed.getState(), blocks(), 0.3f, ExplosionResult.DESTROY));
        assertFalse(kept.isCancelled());
        assertEquals(List.of(), kept.blockList());
        Block anchor = bench.world.getBlockAt(3, 8, -3);
        assertTrue(call(new BlockExplodeEvent(anchor, anchor.getState(), blocks(), 0.3f, ExplosionResult.DESTROY)).isCancelled());
        Block plain = bench.world.getBlockAt(3, 10, -3);
        BlockExplodeEvent untouched = call(new BlockExplodeEvent(plain, plain.getState(), blocks(), 0.3f, ExplosionResult.DESTROY));
        assertFalse(untouched.isCancelled());
        assertEquals(2, untouched.blockList().size());
        assertEquals(List.of("no source 3.5 6.5 -2.5", "no source 3.5 8.5 -2.5", "no source 3.5 10.5 -2.5"), bench.said());
        // A blast another plugin stopped is not told.
        BlockExplodeEvent stopped = new BlockExplodeEvent(plain, plain.getState(), blocks(), 0.3f, ExplosionResult.DESTROY);
        stopped.setCancelled(true);
        call(stopped);
        assertEquals(3, bench.said().size());
    }
}
