package dev.mcsupermods.spike.b1096;

import com.destroystokyo.paper.event.player.PlayerPostRespawnEvent;
import com.destroystokyo.paper.event.server.ServerTickEndEvent;
import io.papermc.paper.event.player.AsyncChatEvent;
import io.papermc.paper.event.player.PlayerDeepSleepEvent;
import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.gson.GsonComponentSerializer;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.SoundCategory;
import org.bukkit.Statistic;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.boss.BarColor;
import org.bukkit.boss.BarStyle;
import org.bukkit.boss.KeyedBossBar;
import org.bukkit.command.BlockCommandSender;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.event.Cancellable;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.HandlerList;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.entity.EntityDismountEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.entity.EntityMountEvent;
import org.bukkit.event.entity.EntityPickupItemEvent;
import org.bukkit.event.entity.ExplosionPrimeEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.CraftItemEvent;
import org.bukkit.event.player.PlayerAdvancementDoneEvent;
import org.bukkit.event.player.PlayerBedEnterEvent;
import org.bukkit.event.player.PlayerBedLeaveEvent;
import org.bukkit.event.player.PlayerChangedWorldEvent;
import org.bukkit.event.player.PlayerCommandPreprocessEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemConsumeEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerRespawnEvent;
import org.bukkit.event.server.ServerCommandEvent;
import org.bukkit.event.server.ServerLoadEvent;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataHolder;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.util.RayTraceResult;
import org.bukkit.util.Vector;

/**
 * B1096 throwaway plugin: traces the 23 Paper events ADR 0144 D3 maps (tick, state before, at the end of the same tick
 * and at the next tick; cancel on demand), hosts Rhino scripts ({@link ScriptHost}) and runs the console experiments of
 * PR2, PR4, PR7 to PR15. Every line it writes begins {@code [b1096]}.
 */
public class SpikePlugin extends JavaPlugin implements Listener {
    static SpikePlugin instance;
    final Set<String> cancel = ConcurrentHashMap.newKeySet();
    /** PR2: names the main thread decided to mute (read by the asynchronous chat handler). */
    final Set<String> muted = ConcurrentHashMap.newKeySet();
    String chatMode = "none";
    final List<Runnable> atTickEnd = new ArrayList<>();
    ScriptHost scripts;
    long tickNanos;
    long ticksTimed;
    long maxTickNanos;
    int tickHandlers;

    @Override
    public void onEnable() {
        instance = this;
        getServer().getPluginManager().registerEvents(this, this);
        scripts = new ScriptHost(this);
        scripts.load();
        log("enable: listeners=" + HandlerList.getRegisteredListeners(this).size() + " rhinoLoader="
                + System.identityHashCode(org.mozilla.javascript.Context.class.getClassLoader()) + " pluginLoader="
                + System.identityHashCode(getClass().getClassLoader()) + " rhino="
                + org.mozilla.javascript.Context.class.getProtectionDomain().getCodeSource().getLocation());
    }

    @Override
    public void onDisable() {
        if (ticksTimed > 0) {
            log("cost: ticks=" + ticksTimed + " meanMicros=" + (tickNanos / ticksTimed / 1000.0) + " maxMicros="
                    + (maxTickNanos / 1000.0));
        }
        log("disable");
    }

    // ---------------------------------------------------------------------------------------------------- logging

    static long gt() {
        return Bukkit.getWorlds().isEmpty() ? -1 : Bukkit.getWorlds().get(0).getGameTime();
    }

    void log(String line) {
        getLogger().info("[b1096] gt=" + gt() + " tick=" + Bukkit.getCurrentTick() + " main=" + Bukkit.isPrimaryThread()
                + " " + line);
    }

    /** Logs {@code read} now (pre), at the end of this tick (end) and at the start of the next (next). */
    void trace(String ev, String fields, Supplier<String> read, Cancellable c) {
        if (c != null && cancel.contains(ev)) {
            c.setCancelled(true);
        }
        log("ev=" + ev + " " + fields + " pre=" + read.get() + (c != null ? " cancelled=" + c.isCancelled() : ""));
        atTickEnd.add(() -> log("ev=" + ev + " end=" + read.get()));
        Bukkit.getScheduler().runTask(this, () -> log("ev=" + ev + " next=" + read.get()));
        scripts.fire(ev, fields);
    }

    static String pos(Location l) {
        return l == null ? "none" : String.format("%s:%.2f,%.2f,%.2f", l.getWorld().getName(), l.getX(), l.getY(), l.getZ());
    }

    static String count(Player p, Material m) {
        int n = 0;
        for (ItemStack s : p.getInventory().getContents()) {
            if (s != null && s.getType() == m) {
                n += s.getAmount();
            }
        }
        return m.name().toLowerCase() + "x" + n;
    }

    @EventHandler
    public void tickEnd(ServerTickEndEvent e) {
        List<Runnable> run = new ArrayList<>(atTickEnd);
        atTickEnd.clear();
        run.forEach(Runnable::run);
        long start = System.nanoTime();
        int before = tickHandlers;
        scripts.tick();
        if (tickHandlers > before || scripts.timing) {
            long took = System.nanoTime() - start;
            tickNanos += took;
            ticksTimed++;
            maxTickNanos = Math.max(maxTickNanos, took);
        }
    }

    // ---------------------------------------------------------------------------------------------------- events

    @EventHandler
    public void join(PlayerJoinEvent e) {
        Player p = e.getPlayer();
        trace("player.join", "player=" + p.getName(), () -> "online=" + p.isOnline() + " valid=" + p.isValid() + " pos="
                + pos(p.getLocation()) + " inList=" + Bukkit.getOnlinePlayers().contains(p), null);
    }

    @EventHandler
    public void quit(PlayerQuitEvent e) {
        Player p = e.getPlayer();
        trace("player.leave", "player=" + p.getName() + " reason=" + e.getReason(), () -> "online=" + p.isOnline()
                + " valid=" + p.isValid() + " inList=" + Bukkit.getOnlinePlayers().contains(p), null);
    }

    @EventHandler
    public void respawn(PlayerRespawnEvent e) {
        Player p = e.getPlayer();
        log("ev=player.respawn(PlayerRespawnEvent) player=" + p.getName() + " dead=" + p.isDead() + " pos="
                + pos(p.getLocation()) + " respawnAt=" + pos(e.getRespawnLocation()));
    }

    @EventHandler
    public void postRespawn(PlayerPostRespawnEvent e) {
        Player p = e.getPlayer();
        trace("player.respawn", "player=" + p.getName(), () -> "dead=" + p.isDead() + " health=" + p.getHealth() + " pos="
                + pos(p.getLocation()), null);
    }

    @EventHandler
    public void death(EntityDeathEvent e) {
        LivingEntity d = e.getEntity();
        String fields = "entity=" + d.getType().getKey() + " player=" + (e instanceof PlayerDeathEvent) + " killer="
                + (d.getKiller() == null ? "none" : d.getKiller().getName()) + " cause="
                + e.getDamageSource().getDamageType().getKey() + " causing="
                + (e.getDamageSource().getCausingEntity() == null ? "none" : e.getDamageSource().getCausingEntity().getName())
                + " direct=" + (e.getDamageSource().getDirectEntity() == null ? "none"
                        : e.getDamageSource().getDirectEntity().getType().getKey());
        trace("entity.death", fields, () -> "dead=" + d.isDead() + " valid=" + d.isValid() + " health=" + d.getHealth(),
                null);
    }

    @EventHandler
    public void chat(AsyncChatEvent e) {
        Player p = e.getPlayer();
        String message = PlainTextComponentSerializer.plainText().serialize(e.message());
        long t0 = System.nanoTime();
        switch (chatMode) {
            case "decided" -> {
                if (muted.contains(p.getName())) {
                    e.setCancelled(true);
                }
            }
            case "sync" -> {
                try {
                    boolean stop = Bukkit.getScheduler().callSyncMethod(this, () -> {
                        log("ev=player.chat(sync rule) message=" + message);
                        scripts.fire("player.chat", "player=" + p.getName() + " message=" + message);
                        return message.contains("stop");
                    }).get(2, TimeUnit.SECONDS);
                    e.setCancelled(stop);
                } catch (Exception ex) {
                    log("ev=player.chat sync failed: " + ex);
                }
            }
            case "later" -> Bukkit.getScheduler().runTask(this, () -> {
                log("ev=player.chat(later rule) message=" + message);
                if (message.contains("stop")) {
                    e.setCancelled(true);
                }
            });
            default -> {
            }
        }
        log("ev=player.chat mode=" + chatMode + " thread=" + Thread.currentThread().getName() + " player=" + p.getName()
                + " message=" + message + " cancelled=" + e.isCancelled() + " waitedMicros="
                + (System.nanoTime() - t0) / 1000);
    }

    @EventHandler
    public void changedWorld(PlayerChangedWorldEvent e) {
        Player p = e.getPlayer();
        trace("player.changeDimension", "player=" + p.getName() + " from=" + e.getFrom().getKey(), () -> "world="
                + p.getWorld().getKey() + " pos=" + pos(p.getLocation()), null);
    }

    @EventHandler
    public void mount(EntityMountEvent e) {
        trace("player.mounted(EntityMountEvent)", "entity=" + e.getEntity().getName() + " mount=" + e.getMount().getType().getKey(),
                () -> "vehicle=" + (e.getEntity().getVehicle() == null ? "none" : e.getEntity().getVehicle().getType().getKey()), e);
    }

    @EventHandler
    public void dismount(EntityDismountEvent e) {
        trace("player.dismounted(EntityDismountEvent)", "entity=" + e.getEntity().getName(), () -> "vehicle="
                + (e.getEntity().getVehicle() == null ? "none" : e.getEntity().getVehicle().getType().getKey()), e);
    }

    @EventHandler
    public void crafted(CraftItemEvent e) {
        Player p = (Player) e.getWhoClicked();
        ItemStack r = e.getRecipe().getResult();
        trace("item.crafted", "player=" + p.getName() + " result=" + r.getType().getKey() + "x" + r.getAmount() + " click="
                + e.getClick() + " current=" + (e.getCurrentItem() == null ? "none" : e.getCurrentItem().getAmount()),
                () -> count(p, r.getType()) + " cursor=" + (p.getItemOnCursor().getType() == Material.AIR ? "empty"
                        : p.getItemOnCursor().getType().getKey() + "x" + p.getItemOnCursor().getAmount()), e);
    }

    @EventHandler
    public void pickup(EntityPickupItemEvent e) {
        if (!(e.getEntity() instanceof Player p)) {
            return;
        }
        ItemStack s = e.getItem().getItemStack();
        trace("item.picked_up", "player=" + p.getName() + " item=" + s.getType().getKey() + "x" + s.getAmount() + " remaining="
                + e.getRemaining(), () -> count(p, s.getType()) + " itemEntityValid=" + e.getItem().isValid(), e);
    }

    @EventHandler
    public void consume(PlayerItemConsumeEvent e) {
        Player p = e.getPlayer();
        trace("player.ate", "player=" + p.getName() + " item=" + e.getItem().getType().getKey() + " edible="
                + e.getItem().getType().isEdible(), () -> "food=" + p.getFoodLevel() + " sat=" + p.getSaturation() + " "
                + count(p, e.getItem().getType()), e);
    }

    @EventHandler
    public void bedEnter(PlayerBedEnterEvent e) {
        Player p = e.getPlayer();
        trace("player.slept(PlayerBedEnterEvent)", "player=" + p.getName() + " result=" + e.getBedEnterResult() + " bed="
                + pos(e.getBed().getLocation()), () -> "sleeping=" + p.isSleeping(), e);
    }

    @EventHandler
    public void deepSleep(PlayerDeepSleepEvent e) {
        log("ev=player.deepSleep player=" + e.getPlayer().getName() + " sleeping=" + e.getPlayer().isSleeping());
    }

    @EventHandler
    public void bedLeave(PlayerBedLeaveEvent e) {
        Player p = e.getPlayer();
        trace("player.woke", "player=" + p.getName() + " bed=" + pos(e.getBed().getLocation()), () -> "sleeping="
                + p.isSleeping() + " daytime=" + p.getWorld().getTime(), null);
    }

    @EventHandler
    public void advancement(PlayerAdvancementDoneEvent e) {
        Player p = e.getPlayer();
        trace("player.advancement", "player=" + p.getName() + " advancement=" + e.getAdvancement().getKey(), () -> "done="
                + p.getAdvancementProgress(e.getAdvancement()).isDone(), null);
    }

    @EventHandler
    public void serverLoad(ServerLoadEvent e) {
        trace("server.started", "type=" + e.getType(), () -> "players=" + Bukkit.getOnlinePlayers().size(), null);
    }

    @EventHandler
    public void explosionPrime(ExplosionPrimeEvent e) {
        trace("world.explosion(ExplosionPrimeEvent)", "entity=" + e.getEntity().getType().getKey() + " radius=" + e.getRadius()
                + " fire=" + e.getFire(), () -> "entityValid=" + e.getEntity().isValid(), e);
    }

    @EventHandler
    public void entityExplode(EntityExplodeEvent e) {
        Location at = e.getLocation();
        Block under = at.clone().add(0, -1, 0).getBlock();
        if (cancel.contains("keepBlocks")) {
            e.blockList().clear();
        }
        trace("world.explosion(EntityExplodeEvent)", "entity=" + e.getEntity().getType().getKey() + " at=" + pos(at)
                + " blocks=" + e.blockList().size() + " yield=" + e.getYield() + " result=" + e.getExplosionResult(),
                () -> "under=" + under.getType().getKey(), e);
    }

    @EventHandler
    public void blockExplode(BlockExplodeEvent e) {
        trace("world.explosion(BlockExplodeEvent)", "block=" + e.getExplodedBlockState().getType().getKey() + " blocks="
                + e.blockList().size(), () -> "at=" + e.getBlock().getType().getKey(), e);
    }

    @EventHandler(priority = EventPriority.NORMAL)
    public void interact(PlayerInteractEvent e) {
        Player p = e.getPlayer();
        Action a = e.getAction();
        if (a == Action.RIGHT_CLICK_BLOCK && e.getClickedBlock() != null) {
            Block b = e.getClickedBlock();
            if (cancel.contains("block.interact")) {
                e.setUseInteractedBlock(org.bukkit.event.Event.Result.DENY);
            }
            trace("block.interact", "player=" + p.getName() + " block=" + b.getType().getKey() + " hand=" + e.getHand()
                    + " item=" + (e.getItem() == null ? "none" : e.getItem().getType().getKey()), () -> "state="
                    + b.getBlockData().getAsString(), null);
        }
        if ((a == Action.RIGHT_CLICK_AIR || a == Action.RIGHT_CLICK_BLOCK) && e.getItem() != null) {
            Material m = e.getItem().getType();
            if (cancel.contains("item.use")) {
                e.setUseItemInHand(org.bukkit.event.Event.Result.DENY);
            }
            trace("item.use", "player=" + p.getName() + " action=" + a + " item=" + m.getKey() + " hand=" + e.getHand(),
                    () -> count(p, m), null);
        }
    }

    @EventHandler
    public void breakBlock(BlockBreakEvent e) {
        Block b = e.getBlock();
        String type = b.getType().getKey().toString();
        trace("block.break", "player=" + e.getPlayer().getName() + " block=" + type + " drops=" + e.isDropItems() + " xp="
                + e.getExpToDrop(), () -> "at=" + b.getType().getKey(), e);
    }

    @EventHandler
    public void place(BlockPlaceEvent e) {
        Block b = e.getBlockPlaced();
        trace("block.place", "player=" + e.getPlayer().getName() + " block=" + b.getType().getKey() + " item="
                + e.getItemInHand().getType().getKey() + " against=" + e.getBlockAgainst().getType().getKey(), () -> "at="
                + b.getType().getKey() + " " + count(e.getPlayer(), e.getItemInHand().getType()), e);
    }

    @EventHandler
    public void damage(EntityDamageEvent e) {
        if (!(e.getEntity() instanceof LivingEntity l)) {
            return;
        }
        String by = e instanceof EntityDamageByEntityEvent d ? d.getDamager().getName() : "none";
        trace("entity.hurt", "entity=" + l.getType().getKey() + " amount=" + e.getDamage() + " final=" + e.getFinalDamage()
                + " cause=" + e.getCause() + " type=" + e.getDamageSource().getDamageType().getKey() + " by=" + by, () -> "health="
                + l.getHealth(), e);
    }

    @EventHandler
    public void interactEntity(PlayerInteractEntityEvent e) {
        Entity t = e.getRightClicked();
        trace("entity.interact", "player=" + e.getPlayer().getName() + " entity=" + t.getType().getKey() + " hand=" + e.getHand(),
                () -> "valid=" + t.isValid() + " " + count(e.getPlayer(), Material.BUCKET) + " " + count(e.getPlayer(),
                        Material.MILK_BUCKET), e);
    }

    @EventHandler
    public void playerCommand(PlayerCommandPreprocessEvent e) {
        log("ev=command(PlayerCommandPreprocessEvent) player=" + e.getPlayer().getName() + " line=" + e.getMessage());
    }

    @EventHandler
    public void serverCommand(ServerCommandEvent e) {
        if (!e.getCommand().startsWith("b1096") && !e.getCommand().startsWith("time query") && !e.getCommand().startsWith("say STEP")) {
            log("ev=command(ServerCommandEvent) sender=" + e.getSender().getName() + " line=" + e.getCommand());
        }
    }

    // ---------------------------------------------------------------------------------------------------- commands

    /** The bridge's signal (PR4, PR13): logs and fires the script host's {@code command} event. */
    static void signal(String word, CommandSender sender, Entity executor) {
        SpikePlugin p = instance;
        p.log("signal word=" + word + " sender=" + sender.getName() + " (" + sender.getClass().getSimpleName() + ") executor="
                + (executor == null ? "none" : executor.getName()));
        p.scripts.fireCommand(word, executor);
        p.log("signal done word=" + word);
    }

    /** PR9: a project command's event, each action by the Paper API with self = the source entity. */
    static void commandEvent(String actions, CommandSender sender, Entity self, Location here) {
        SpikePlugin p = instance;
        String kind = sender instanceof Player ? "player" : sender instanceof BlockCommandSender ? "command_block" : "console";
        p.log("cmdevent from=" + kind + " sender=" + sender.getName() + " self=" + (self == null ? "none" : self.getName())
                + " here=" + pos(here));
        for (String a : actions.split(" ")) {
            String result;
            try {
                result = p.action(a, self, here);
            } catch (Exception e) {
                result = "error " + e;
            }
            p.log("cmdevent from=" + kind + " action=" + a + " -> " + result);
        }
    }

    String action(String a, Entity self, Location here) {
        LivingEntity living = self instanceof LivingEntity l ? l : null;
        Player player = self instanceof Player pl ? pl : null;
        switch (a) {
            case "give_item" -> {
                if (player == null) {
                    return "skipped: no player";
                }
                var left = player.getInventory().addItem(new ItemStack(Material.DIAMOND, 2));
                return "ok left=" + left.size() + " " + count(player, Material.DIAMOND);
            }
            case "heal" -> {
                if (living == null) {
                    return "skipped: no living";
                }
                double h = living.getHealth();
                living.heal(4);
                return "ok " + h + "->" + living.getHealth();
            }
            case "damage" -> {
                if (living == null) {
                    return "skipped: no living";
                }
                double h = living.getHealth();
                living.damage(2);
                return "ok " + h + "->" + living.getHealth();
            }
            case "launch" -> {
                if (self == null) {
                    return "skipped: no entity";
                }
                self.setVelocity(new Vector(0, 1.5, 0));
                return "ok vel=" + self.getVelocity();
            }
            case "apply_effect" -> {
                if (living == null) {
                    return "skipped: no living";
                }
                PotionEffectType t = RegistryAccess.registryAccess().getRegistry(RegistryKey.MOB_EFFECT)
                        .get(NamespacedKey.minecraft("speed"));
                boolean ok = living.addPotionEffect(new PotionEffect(t, 200, 1));
                return "ok " + ok + " has=" + living.hasPotionEffect(t);
            }
            case "run_function" -> {
                String line = self == null ? "execute positioned " + here.getX() + " " + here.getY() + " " + here.getZ()
                        + " run function b1096:hello" : "execute as " + self.getUniqueId() + " at @s run function b1096:hello";
                return "ok " + Bukkit.dispatchCommand(Bukkit.getConsoleSender(), line);
            }
            case "run_script" -> {
                scripts.fireCommand("cmd_script", self);
                return "ok";
            }
            case "open_dialog" -> {
                if (player == null) {
                    return "skipped: no player";
                }
                var d = RegistryAccess.registryAccess().getRegistry(RegistryKey.DIALOG).get(NamespacedKey.fromString("b1096:hello"));
                if (d == null) {
                    return "no dialog b1096:hello";
                }
                player.showDialog(d);
                return "ok";
            }
            case "play_sound" -> {
                here.getWorld().playSound(here, "minecraft:block.note_block.chime", SoundCategory.MASTER, 1f, 1f);
                return "ok";
            }
            case "spawn_particle" -> {
                here.getWorld().spawnParticle(Particle.HAPPY_VILLAGER, here, 10, 0.5, 0.5, 0.5, 0.1);
                return "ok";
            }
            case "explode" -> {
                boolean ok = here.getWorld().createExplosion(here.clone().add(0, -3, 0), 1f, false, false, self);
                return "ok " + ok;
            }
            case "set_block_state" -> {
                Block b = here.clone().add(0, -1, 0).getBlock();
                b.setBlockData(Bukkit.createBlockData("minecraft:oak_stairs[facing=east,half=bottom]"));
                return "ok " + b.getBlockData().getAsString();
            }
            default -> {
                return "unknown";
            }
        }
    }

    /** The spike's console controls: {@code b1096 <verb> [args]}. */
    static void control(String args, CommandSender sender) {
        SpikePlugin p = instance;
        String[] a = args.split(" ");
        try {
            p.log("control " + args + " -> " + p.run(a));
        } catch (Exception e) {
            p.log("control " + args + " -> error " + e);
        }
    }

    String run(String[] a) {
        switch (a[0]) {
            case "cancel" -> {
                if (a[2].equals("on")) {
                    cancel.add(a[1]);
                } else {
                    cancel.remove(a[1]);
                }
                return "cancel=" + cancel;
            }
            case "chat" -> {
                chatMode = a[1];
                if (a.length > 2) {
                    muted.add(a[2]);
                }
                return "chat=" + chatMode + " muted=" + muted;
            }
            case "listeners" -> {
                return "listeners=" + HandlerList.getRegisteredListeners(this).size() + " commandsHandlers="
                        + SpikeBootstrap.commandsRegistrations + " scriptHandlers=" + scripts.handlerCount() + " tasks="
                        + Bukkit.getScheduler().getPendingTasks().stream().filter(t -> t.getOwner() == this).count();
            }
            case "script" -> {
                return scripts.eval(String.join(" ", java.util.Arrays.copyOfRange(a, 1, a.length)));
            }
            case "pdc" -> {
                return pdc(a);
            }
            case "bossbar" -> {
                NamespacedKey key = new NamespacedKey(this, "rules_" + a[2]);
                if (a[1].equals("make")) {
                    KeyedBossBar bar = Bukkit.createBossBar(key, "Round " + a[2], BarColor.RED, BarStyle.SOLID);
                    bar.setProgress(0.5);
                    Bukkit.getOnlinePlayers().forEach(bar::addPlayer);
                    return "made " + key;
                }
                KeyedBossBar bar = Bukkit.getBossBar(key);
                return bar == null ? "no bar " + key : "bar " + key + " title=" + bar.getTitle() + " progress=" + bar.getProgress()
                        + " players=" + bar.getPlayers().size() + " visible=" + bar.isVisible();
            }
            case "member" -> {
                return member(a);
            }
            case "cost" -> {
                scripts.timing = a[1].equals("on");
                tickNanos = 0;
                ticksTimed = 0;
                maxTickNanos = 0;
                return "timing=" + scripts.timing;
            }
            case "costreport" -> {
                return "ticks=" + ticksTimed + " meanMicros=" + (ticksTimed == 0 ? 0 : tickNanos / ticksTimed / 1000.0)
                        + " maxMicros=" + (maxTickNanos / 1000.0) + " players=" + Bukkit.getOnlinePlayers().size();
            }
            case "senders" -> {
                return senders(a[1]);
            }
            case "unloadchunk" -> {
                World w = Bukkit.getWorlds().get(0);
                int x = Integer.parseInt(a[1]) >> 4;
                int z = Integer.parseInt(a[2]) >> 4;
                w.setChunkForceLoaded(x, z, false);
                return "unloaded=" + w.unloadChunk(x, z, true) + " loaded=" + w.isChunkLoaded(x, z);
            }
            case "text" -> {
                Player pl = Bukkit.getPlayerExact(a[1]);
                String json = String.join(" ", java.util.Arrays.copyOfRange(a, 2, a.length));
                Component c = GsonComponentSerializer.gson().deserialize(json);
                pl.sendMessage(c);
                pl.sendActionBar(c);
                pl.showTitle(net.kyori.adventure.title.Title.title(c, Component.empty()));
                return "sent " + GsonComponentSerializer.gson().serialize(c);
            }
            default -> {
                return "unknown";
            }
        }
    }

    String pdc(String[] a) {
        // pdc set|get player <name>|entity <uuid>|world <value>
        PersistentDataHolder holder = switch (a[2]) {
            case "player" -> Bukkit.getPlayerExact(a[3]);
            case "entity" -> Bukkit.getEntity(java.util.UUID.fromString(a[3]));
            default -> Bukkit.getWorlds().get(0);
        };
        if (holder == null) {
            return "no holder";
        }
        PersistentDataContainer c = holder.getPersistentDataContainer();
        NamespacedKey key = new NamespacedKey(this, "storage");
        if (a[1].equals("big")) {
            String big = "x".repeat(Integer.parseInt(a[4]) * 1024);
            c.set(new NamespacedKey(this, "big"), PersistentDataType.STRING, big);
            return "set big " + big.length();
        }
        if (a[1].equals("bigbytes")) {
            byte[] big = "y".repeat(Integer.parseInt(a[4]) * 1024).getBytes(java.nio.charset.StandardCharsets.UTF_8);
            c.set(new NamespacedKey(this, "bigbytes"), PersistentDataType.BYTE_ARRAY, big);
            return "set bigbytes " + big.length;
        }
        if (a[1].equals("getbigbytes")) {
            byte[] v = c.get(new NamespacedKey(this, "bigbytes"), PersistentDataType.BYTE_ARRAY);
            return "bigbytes " + (v == null ? "none" : v.length);
        }
        if (a[1].equals("getbig")) {
            String v = c.get(new NamespacedKey(this, "big"), PersistentDataType.STRING);
            return "big " + (v == null ? "none" : v.length());
        }
        if (a[1].equals("set")) {
            String json = "{\"clicks\":" + a[4] + ",\"name\":\"" + a[2] + "\",\"flag\":true,\"nested\":{\"list\":[1,2,3]}}";
            c.set(key, PersistentDataType.STRING, json);
            return "set " + json;
        }
        return "get " + c.get(key, PersistentDataType.STRING) + " keys=" + c.getKeys();
    }

    String senders(String who) {
        Player p = Bukkit.getPlayerExact(who);
        StringBuilder out = new StringBuilder();
        out.append("consoleSay=").append(Bukkit.dispatchCommand(Bukkit.getConsoleSender(), "say from console dispatch"));
        out.append(" executeAs=").append(Bukkit.dispatchCommand(Bukkit.getConsoleSender(),
                "execute as " + p.getUniqueId() + " at @s run say from execute as"));
        out.append(" playerPerform=").append(p.performCommand("say from player performCommand"));
        out.append(" playerDispatch=").append(Bukkit.dispatchCommand(p, "say from player dispatch"));
        out.append(" failing=").append(Bukkit.dispatchCommand(Bukkit.getConsoleSender(), "give nobody_here minecraft:dirt"));
        out.append(" tellraw=").append(Bukkit.dispatchCommand(Bukkit.getConsoleSender(),
                "tellraw " + who + " {\"text\":\"from tellraw\",\"color\":\"gold\"}"));
        return out.toString();
    }

    /** PR7: the members with no one exact API call, measured. */
    String member(String[] a) {
        Player p = Bukkit.getPlayerExact(a[2]);
        World w = p.getWorld();
        Location l = p.getLocation();
        switch (a[1]) {
            case "take" -> {
                // Inventory.remove(item, n): removeItemAnySlot on stacks of one type
                String before = count(p, Material.BREAD);
                var left = p.getInventory().removeItemAnySlot(new ItemStack(Material.BREAD, Integer.parseInt(a[3])));
                return before + " -> " + count(p, Material.BREAD) + " notRemoved=" + (left.isEmpty() ? 0 : left.get(0).getAmount());
            }
            case "food" -> {
                // Does Paper clamp saturation to the food level (Fabric's setFood clamps it itself)?
                String before = "food=" + p.getFoodLevel() + " sat=" + p.getSaturation();
                p.setFoodLevel(6);
                p.setSaturation(10f);
                return before + " -> setFoodLevel(6) setSaturation(10) -> food=" + p.getFoodLevel() + " sat=" + p.getSaturation();
            }
            case "stat" -> {
                int before = p.getStatistic(Statistic.JUMP);
                p.incrementStatistic(Statistic.JUMP, 3);
                return "jump " + before + " -> " + p.getStatistic(Statistic.JUMP);
            }
            case "break" -> {
                Block b = l.clone().add(Integer.parseInt(a[3]), 0, 0).getBlock();
                b.setType(Material.STONE);
                boolean ok;
                switch (a[4]) {
                    case "drops" -> ok = b.breakNaturally(true, true);
                    case "nodrops" -> ok = b.breakNaturally(new ItemStack(Material.AIR), true, false);
                    default -> {
                        // the break effect (particles and sound, as destroyBlock plays) then the block removed
                        w.playEffect(b.getLocation(), org.bukkit.Effect.STEP_SOUND, b.getBlockData());
                        b.setType(Material.AIR);
                        ok = true;
                    }
                }
                long items = w.getNearbyEntities(b.getLocation(), 2, 2, 2, e -> e instanceof org.bukkit.entity.Item).size();
                return "broke=" + ok + " now=" + b.getType().getKey() + " itemsNear=" + items;
            }
            case "breakset" -> {
                Block b = l.clone().add(Integer.parseInt(a[3]), 0, 0).getBlock();
                b.setType(Material.STONE);
                b.setType(Material.AIR);
                return "now=" + b.getType().getKey();
            }
            case "explode" -> {
                Location at = l.clone().add(10, 0, 0);
                boolean fire = a[3].equals("fire");
                boolean blocks = a[4].equals("blocks");
                at.clone().add(0, -1, 0).getBlock().setType(Material.STONE);
                boolean ok = w.createExplosion(at, 2f, fire, blocks);
                return "ok=" + ok + " under=" + at.clone().add(0, -1, 0).getBlock().getType().getKey();
            }
            case "raycast" -> {
                RayTraceResult r = w.rayTrace(p.getEyeLocation(), p.getEyeLocation().getDirection(), 20,
                        org.bukkit.FluidCollisionMode.NEVER, true, 0.0, e -> e != p);
                return r == null ? "miss" : "hit block=" + (r.getHitBlock() == null ? "none" : r.getHitBlock().getType().getKey())
                        + " entity=" + (r.getHitEntity() == null ? "none" : r.getHitEntity().getType().getKey()) + " pos="
                        + r.getHitPosition() + " face=" + r.getHitBlockFace();
            }
            case "particle" -> {
                w.spawnParticle(Particle.FLAME, l, 20, 0.5, 0.5, 0.5, 0.05);
                w.spawnParticle(Particle.DUST, l, 5, 0.2, 0.2, 0.2, 0, new Particle.DustOptions(org.bukkit.Color.RED, 1f));
                return "ok";
            }
            case "dialog" -> {
                var reg = RegistryAccess.registryAccess().getRegistry(RegistryKey.DIALOG);
                var d = reg.get(NamespacedKey.fromString(a[3]));
                if (d == null) {
                    return "no dialog " + a[3];
                }
                p.showDialog(d);
                return "shown " + a[3];
            }
            case "gamerule" -> {
                var rule = org.bukkit.GameRules.class;
                return "gamerule api: " + rule.getName();
            }
            case "mobwait" -> {
                // PR14: a rule waiting on a mob (a held reference) whose chunk is unloaded meanwhile.
                Entity mob = Bukkit.getEntity(java.util.UUID.fromString(a[3]));
                if (mob == null) {
                    return "no mob";
                }
                java.util.UUID id = mob.getUniqueId();
                Bukkit.getScheduler().runTaskLater(this, () -> log("mobwait done valid=" + mob.isValid() + " dead=" + mob.isDead()
                        + " lookup=" + (Bukkit.getEntity(id) != null) + " chunkLoaded=" + mob.getLocation().isChunkLoaded()), 40);
                return "waiting on " + mob.getType().getKey() + " valid=" + mob.isValid();
            }
            case "weather" -> {
                w.setStorm(true);
                w.setWeatherDuration(600);
                w.setThundering(false);
                return "storm=" + w.hasStorm() + " thunder=" + w.isThundering() + " clear=" + w.isClearWeather();
            }
            default -> {
                return "unknown member";
            }
        }
    }

    Map<String, Object> unused() {
        return Map.of("set", new HashSet<>());
    }
}
