package dev.mcsupermods.paper.scripts;

import com.destroystokyo.paper.event.player.PlayerPostRespawnEvent;
import com.destroystokyo.paper.event.server.ServerTickEndEvent;
import io.papermc.paper.event.player.AsyncChatEvent;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.NamespacedKey;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.event.Event;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.entity.EntityPickupItemEvent;
import org.bukkit.event.entity.ExplosionPrimeEvent;
import org.bukkit.event.inventory.CraftItemEvent;
import org.bukkit.event.player.PlayerAdvancementDoneEvent;
import org.bukkit.event.player.PlayerBedEnterEvent;
import org.bukkit.event.player.PlayerBedLeaveEvent;
import org.bukkit.event.player.PlayerChangedWorldEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemConsumeEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.server.ServerLoadEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.Plugin;

/**
 * The Paper events behind the Script API's events, one handler a row of the spike's event map
 * ({@code docs/reference/spikes/b1096/results/event-map.json}, B1096 PR1): an event a script can stop is heard at
 * {@code HIGH}, one it can only watch at {@code MONITOR}, both skipping events another plugin already cancelled. The
 * one exception is a click ({@link #onInteract}): Paper marks a click in the air as cancelled before any plugin sees it,
 * so that handler reads the event's own two answers instead.
 *
 * <p>The {@code command} event has no listener: the runtime's own commands call {@link ScriptHost#fireCommand}.
 */
public final class ScriptListeners implements Listener {
    /** How long the chat thread waits for a rule on the server thread (B1096 PR2). */
    static final long CHAT_WAIT_MS = 2000;

    private final ScriptHost host;
    private final Plugin plugin;
    /** Explosions announced by {@link ExplosionPrimeEvent} in this tick, by the exploding entity: whether to keep the blocks. */
    private final Map<UUID, Boolean> primed = new HashMap<>();
    private final AtomicInteger chatSkips = new AtomicInteger();

    ScriptListeners(ScriptHost host, Plugin plugin) {
        this.host = host;
        this.plugin = plugin;
    }

    /** The end of a tick: explosions that were announced and never happened are forgotten. */
    void endOfTick() {
        primed.clear();
    }

    private static String hand(EquipmentSlot slot) {
        return slot == EquipmentSlot.OFF_HAND ? "off" : "main";
    }

    private static ScriptEvents.Data of(Player player) {
        ScriptEvents.Data data = new ScriptEvents.Data(player.getWorld());
        data.player = player;
        return data;
    }

    private void firePlayer(String event, Player player) {
        if (host.handles(event)) {
            host.fire(event, of(player));
        }
    }

    // ---- blocks and items ------------------------------------------------------------------------------

    /** {@code block.break}: before the block is removed; cancel keeps the block. */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onBlockBreak(BlockBreakEvent e) {
        if (!host.handles(ScriptEvents.BLOCK_BREAK)) {
            return;
        }
        ScriptEvents.Data data = of(e.getPlayer());
        data.block = BlockRef.of(e.getBlock());
        if (host.fire(ScriptEvents.BLOCK_BREAK, data)) {
            e.setCancelled(true);
        }
    }

    /**
     * {@code block.place}: on Paper the block is already in the world when the event fires (on Fabric it is not yet);
     * cancel puts the old block back and keeps the item. {@code block} is the placed block's id, without its state, as
     * on Fabric (the id of the block the item places): a rule compares it with a block id.
     */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onBlockPlace(BlockPlaceEvent e) {
        if (!host.handles(ScriptEvents.BLOCK_PLACE)) {
            return;
        }
        Block placed = e.getBlockPlaced();
        ScriptEvents.Data data = of(e.getPlayer());
        data.blockId = placed.getType().getKey().toString();
        data.pos = ScriptPos.of(placed);
        if (host.fire(ScriptEvents.BLOCK_PLACE, data)) {
            e.setCancelled(true);
        }
    }

    /**
     * {@code block.interact} and {@code item.use}, both from a right click. A block click fires {@code block.interact}
     * unless the block's use is already denied; cancel denies the block and the held item, as on Fabric.
     * {@code item.use} fires for a click in the air, and for a click on a block only when the held item is not a block
     * item (Paper tells of every item used on a block, Fabric only of an item used by itself); cancel denies the item.
     * Never {@code setCancelled}: the two answers are set one by one.
     */
    @EventHandler(priority = EventPriority.HIGH)
    public void onInteract(PlayerInteractEvent e) {
        Action action = e.getAction();
        EquipmentSlot hand = e.getHand();
        if (hand == null || (action != Action.RIGHT_CLICK_BLOCK && action != Action.RIGHT_CLICK_AIR)) {
            return;
        }
        Player player = e.getPlayer();
        if (host.suppressed(player, hand, action == Action.RIGHT_CLICK_AIR)) {
            e.setUseInteractedBlock(Event.Result.DENY);
            e.setUseItemInHand(Event.Result.DENY);
            return;
        }
        Block block = e.getClickedBlock();
        if (action == Action.RIGHT_CLICK_BLOCK && block != null && e.useInteractedBlock() != Event.Result.DENY
                && host.handles(ScriptEvents.BLOCK_INTERACT)) {
            ScriptEvents.Data data = of(player);
            data.block = BlockRef.of(block);
            data.hand = hand(hand);
            if (host.fire(ScriptEvents.BLOCK_INTERACT, data)) {
                e.setUseInteractedBlock(Event.Result.DENY);
                e.setUseItemInHand(Event.Result.DENY);
                if (hand == EquipmentSlot.HAND) {
                    host.mainHandCancelled(player);
                }
                return;
            }
        }
        ItemStack item = e.getItem();
        if (item == null || item.isEmpty() || e.useItemInHand() == Event.Result.DENY || !host.handles(ScriptEvents.ITEM_USE)) {
            return;
        }
        if (action == Action.RIGHT_CLICK_BLOCK && item.getType().isBlock()) {
            return;
        }
        ScriptEvents.Data data = of(player);
        data.item = ItemRef.of(item);
        data.hand = hand(hand);
        if (host.fire(ScriptEvents.ITEM_USE, data)) {
            e.setUseItemInHand(Event.Result.DENY);
            if (hand == EquipmentSlot.HAND) {
                host.mainHandCancelled(player);
            }
        }
    }

    /** {@code item.crafted}: the crafting grid and the table only, before the result reaches the cursor (B1096 PR1). */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onCraft(CraftItemEvent e) {
        if (!host.handles(ScriptEvents.ITEM_CRAFTED) || !(e.getWhoClicked() instanceof Player player)) {
            return;
        }
        ItemRef item = ItemRef.of(e.getRecipe().getResult());
        if (item == null) {
            return;
        }
        ScriptEvents.Data data = of(player);
        data.item = item;
        host.fire(ScriptEvents.ITEM_CRAFTED, data);
    }

    /** {@code item.picked_up}: a player's pickups; a pickup another plugin stopped comes again every tick, so those are skipped. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPickup(EntityPickupItemEvent e) {
        if (!host.handles(ScriptEvents.ITEM_PICKED_UP) || !(e.getEntity() instanceof Player player)) {
            return;
        }
        ItemRef item = ItemRef.of(e.getItem().getItemStack());
        if (item == null) {
            return;
        }
        ScriptEvents.Data data = of(player);
        data.item = item;
        host.fire(ScriptEvents.ITEM_PICKED_UP, data);
    }

    // ---- entities --------------------------------------------------------------------------------------

    /** {@code entity.interact}: before the interaction; cancel stops it. */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onInteractEntity(PlayerInteractEntityEvent e) {
        if (!host.handles(ScriptEvents.ENTITY_INTERACT)) {
            return;
        }
        Player player = e.getPlayer();
        if (host.suppressed(player, e.getHand(), false)) {
            e.setCancelled(true);
            return;
        }
        ScriptEvents.Data data = of(player);
        data.entity = e.getRightClicked();
        data.hand = hand(e.getHand());
        if (host.fire(ScriptEvents.ENTITY_INTERACT, data)) {
            e.setCancelled(true);
            if (e.getHand() == EquipmentSlot.HAND) {
                host.mainHandCancelled(player);
            }
        }
    }

    /** {@code entity.hurt}: before a living entity takes damage; cancel means no damage. */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onDamage(EntityDamageEvent e) {
        if (!host.handles(ScriptEvents.ENTITY_HURT) || !(e.getEntity() instanceof LivingEntity living)) {
            return;
        }
        ScriptEvents.Data data = new ScriptEvents.Data(living.getWorld());
        data.entity = living;
        data.attacker = e.getDamageSource().getCausingEntity();
        if (host.fire(ScriptEvents.ENTITY_HURT, data)) {
            e.setCancelled(true);
        }
    }

    /**
     * {@code entity.death}: mobs and players, once dead. The attacker is the entity that caused the last damage; the
     * killer the player the game credits, or else that same entity.
     */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDeath(EntityDeathEvent e) {
        if (!host.handles(ScriptEvents.ENTITY_DEATH)) {
            return;
        }
        LivingEntity dead = e.getEntity();
        Entity attacker = e.getDamageSource().getCausingEntity();
        Player killer = dead.getKiller();
        ScriptEvents.Data data = new ScriptEvents.Data(dead.getWorld());
        data.entity = dead;
        data.attacker = attacker;
        data.killer = killer != null ? killer : attacker;
        host.fire(ScriptEvents.ENTITY_DEATH, data);
    }

    // ---- players ---------------------------------------------------------------------------------------

    @EventHandler(priority = EventPriority.MONITOR)
    public void onJoin(PlayerJoinEvent e) {
        firePlayer(ScriptEvents.PLAYER_JOIN, e.getPlayer());
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onQuit(PlayerQuitEvent e) {
        firePlayer(ScriptEvents.PLAYER_LEAVE, e.getPlayer());
    }

    /** {@code player.respawn}: after the respawn, alive at the new place (not {@code PlayerRespawnEvent}, which comes while dead). */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onRespawn(PlayerPostRespawnEvent e) {
        firePlayer(ScriptEvents.PLAYER_RESPAWN, e.getPlayer());
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onChangedWorld(PlayerChangedWorldEvent e) {
        firePlayer(ScriptEvents.PLAYER_CHANGE_DIMENSION, e.getPlayer());
    }

    /** {@code player.ate}: the meal or drink finished, before the item is taken; {@code item} is one of what was eaten, as it was. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onConsume(PlayerItemConsumeEvent e) {
        if (!host.handles(ScriptEvents.PLAYER_ATE)) {
            return;
        }
        ItemRef item = ItemRef.of(e.getItem());
        if (item == null) {
            return;
        }
        ScriptEvents.Data data = of(e.getPlayer());
        data.item = item;
        host.fire(ScriptEvents.PLAYER_ATE, data);
    }

    /** {@code player.slept}: the player lies down (a refused bed is no sleep). */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBedEnter(PlayerBedEnterEvent e) {
        if (e.getBedEnterResult() == PlayerBedEnterEvent.BedEnterResult.OK) {
            firePlayer(ScriptEvents.PLAYER_SLEPT, e.getPlayer());
        }
    }

    /** {@code player.woke}: the player gets up (a leave another plugin stopped keeps the player in bed). */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBedLeave(PlayerBedLeaveEvent e) {
        firePlayer(ScriptEvents.PLAYER_WOKE, e.getPlayer());
    }

    /** {@code player.advancement}: not the recipe advancements ({@code <namespace>:recipes/...}), as on Fabric. */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onAdvancement(PlayerAdvancementDoneEvent e) {
        NamespacedKey key = e.getAdvancement().getKey();
        if (!host.handles(ScriptEvents.PLAYER_ADVANCEMENT) || key.getKey().startsWith("recipes/")) {
            return;
        }
        ScriptEvents.Data data = of(e.getPlayer());
        data.advancement = key.toString();
        host.fire(ScriptEvents.PLAYER_ADVANCEMENT, data);
    }

    /**
     * {@code player.chat}: Paper tells of chat on its own thread, so the rule is handed to the server thread and the
     * chat thread waits for it, up to {@value #CHAT_WAIT_MS} ms (about a tick in practice); the rule runs at the message
     * and can stop it. When the wait runs out, or the plugin is stopping, the message passes and the rule is skipped,
     * with one line in the log.
     */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onChat(AsyncChatEvent e) {
        if (!host.handles(ScriptEvents.PLAYER_CHAT)) {
            return;
        }
        Player player = e.getPlayer();
        String message = PlainTextComponentSerializer.plainText().serialize(e.message());
        if (Bukkit.isPrimaryThread()) {
            if (fireChat(player, message)) {
                e.setCancelled(true);
            }
            return;
        }
        if (host.stopping() || !plugin.isEnabled()) {
            chatSkipped("the plugin is stopping");
            return;
        }
        Future<Boolean> answer;
        try {
            answer = Bukkit.getScheduler().callSyncMethod(plugin, () -> fireChat(player, message));
        } catch (RuntimeException refused) {
            chatSkipped("the server took no more work");
            return;
        }
        try {
            if (answer.get(CHAT_WAIT_MS, TimeUnit.MILLISECONDS)) {
                e.setCancelled(true);
            }
        } catch (TimeoutException late) {
            answer.cancel(false);
            chatSkipped("the server thread did not answer within " + CHAT_WAIT_MS + " ms");
        } catch (InterruptedException interrupted) {
            answer.cancel(false);
            Thread.currentThread().interrupt();
            chatSkipped("the wait was interrupted");
        } catch (ExecutionException | CancellationException failed) {
            chatSkipped("the server stopped the work");
        }
    }

    private boolean fireChat(Player player, String message) {
        if (host.stopping() || !player.isOnline()) {
            return false;
        }
        ScriptEvents.Data data = of(player);
        data.message = message;
        return host.fire(ScriptEvents.PLAYER_CHAT, data);
    }

    /** How many chat messages passed without their rules (the wait ran out, or the plugin was stopping). */
    int chatSkips() {
        return chatSkips.get();
    }

    private void chatSkipped(String why) {
        if (chatSkips.getAndIncrement() == 0) {
            host.log().infoRaw(host.log().line("a chat message passed without its rules: " + why
                    + " (said once; later ones pass the same way)"));
        }
    }

    // ---- the server and the world ------------------------------------------------------------------------

    /** {@code server.started}: once, when the server has started; not again after {@code /minecraft:reload}. */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onServerLoad(ServerLoadEvent e) {
        if (e.getType() == ServerLoadEvent.LoadType.STARTUP && host.handles(ScriptEvents.SERVER_STARTED)) {
            host.fire(ScriptEvents.SERVER_STARTED, new ScriptEvents.Data(Bukkit.getWorlds().get(0)));
        }
    }

    /** {@code server.tick}, {@code player.tick} and the waits: the end of each server tick. */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onTickEnd(ServerTickEndEvent e) {
        host.tick(e.getTickNumber());
    }

    /**
     * {@code world.explosion}, for TNT, creepers and fireballs: before the blast. Cancel stops it; {@code keepBlocks} is
     * kept for the blast's own event, which then clears its block list without asking the scripts again.
     */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onExplosionPrime(ExplosionPrimeEvent e) {
        if (!host.handles(ScriptEvents.WORLD_EXPLOSION)) {
            return;
        }
        Entity source = e.getEntity();
        ScriptEvents.Data data = explosion(source.getWorld(), ScriptPos.of(source.getLocation()), source);
        if (host.fire(ScriptEvents.WORLD_EXPLOSION, data)) {
            e.setCancelled(true);
        } else {
            primed.put(source.getUniqueId(), data.keepBlocks);
        }
    }

    /** {@code world.explosion}, an entity's blast that breaks blocks: asked here unless its priming already was. */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onEntityExplode(EntityExplodeEvent e) {
        Boolean keep = primed.remove(e.getEntity().getUniqueId());
        if (keep != null) {
            if (keep) {
                e.blockList().clear();
            }
            return;
        }
        if (!host.handles(ScriptEvents.WORLD_EXPLOSION)) {
            return;
        }
        ScriptEvents.Data data = explosion(e.getLocation().getWorld(), ScriptPos.of(e.getLocation()), e.getEntity());
        if (host.fire(ScriptEvents.WORLD_EXPLOSION, data)) {
            e.setCancelled(true);
        } else if (data.keepBlocks) {
            e.blockList().clear();
        }
    }

    /** {@code world.explosion}, a block's blast (a bed, a respawn anchor) or one with no source. */
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onBlockExplode(BlockExplodeEvent e) {
        if (!host.handles(ScriptEvents.WORLD_EXPLOSION)) {
            return;
        }
        Block block = e.getBlock();
        ScriptEvents.Data data = explosion(block.getWorld(), ScriptPos.of(block.getLocation().add(0.5, 0.5, 0.5)), null);
        if (host.fire(ScriptEvents.WORLD_EXPLOSION, data)) {
            e.setCancelled(true);
        } else if (data.keepBlocks) {
            e.blockList().clear();
        }
    }

    private static ScriptEvents.Data explosion(World world, ScriptPos pos, Entity source) {
        ScriptEvents.Data data = new ScriptEvents.Data(world);
        data.pos = pos;
        data.source = source;
        return data;
    }
}
