package dev.mcsupermods.paper.games;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import org.bukkit.Bukkit;
import org.bukkit.GameRules;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.entity.Entity;
import org.bukkit.entity.ExperienceOrb;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerTeleportEvent;
import org.bukkit.inventory.ItemStack;
import org.bukkit.potion.PotionEffect;

/**
 * {@code no_death_screen} (B780 P12): a player who dies in the round being played sees no death screen; the death goes
 * straight to what the game does with a dead player. Paper's death event is cancelled (no death packet reaches the
 * client) and the runtime does what a death and a press of Respawn would have done, so the data pack's round engine sees
 * the same death it sees on any server:
 *
 * <ol>
 *   <li>drops as the game's rules say: with {@code keep_inventory} off the event's drops fall where the player died and
 *       the experience the event names drops as orbs; with it on the player keeps both;</li>
 *   <li>the death message, when the game shows them;</li>
 *   <li>the scores and advancements a death and a kill move ({@link KillCredit}): {@code deathCount} rises, so the round
 *       engine runs its {@code died} and the hook {@code player_died} on its next tick, and the kill pair of the hearts
 *       mechanic still moves hearts to the killer;</li>
 *   <li>on the next tick, before the data pack's functions run, the respawn: full health and food, no fire, no effects,
 *       at the player's respawn point (a bed, an anchor or a {@code spawnpoint} the game set; the world's spawn without
 *       one). The round engine then finds the player alive and runs {@code respawned} and the hook
 *       {@code player_respawned}, as after a press of Respawn.</li>
 * </ol>
 *
 * A death outside a round (in the lobby, or by a player not in the round) is a plain death. A totem of undying still
 * saves its holder before any of this.
 */
public final class NoDeathScreen implements Extra {
    private final GameContext context;
    private final KillCredit credit;

    public NoDeathScreen(GameContext context, KillCredit credit) {
        this.context = context;
        this.credit = credit;
    }

    @Override
    public String setting() {
        return "no_death_screen";
    }

    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onDeath(PlayerDeathEvent event) {
        Player player = event.getPlayer();
        if (!context.inPlay(player)) {
            return;
        }
        event.setCancelled(true);
        event.setReviveHealth(maxHealth(player));
        Location at = player.getLocation();
        World world = at.getWorld();
        if (!event.getKeepInventory()) {
            List<ItemStack> keep = new ArrayList<>(event.getItemsToKeep());
            for (ItemStack drop : event.getDrops()) {
                if (drop != null && !drop.isEmpty()) {
                    world.dropItemNaturally(at, drop);
                }
            }
            player.getInventory().clear();
            for (ItemStack item : keep) {
                player.getInventory().addItem(item);
            }
        }
        if (!event.getKeepLevel()) {
            int exp = event.getDroppedExp();
            if (exp > 0 && event.shouldDropExperience()) {
                world.spawn(at, ExperienceOrb.class, orb -> orb.setExperience(exp));
            }
            player.setLevel(event.getNewLevel());
            player.setExp(0);
            player.setTotalExperience(event.getNewTotalExp());
        }
        Component message = event.deathMessage();
        if (message != null && Boolean.TRUE.equals(world.getGameRuleValue(GameRules.SHOW_DEATH_MESSAGES))) {
            Bukkit.broadcast(message);
        }
        Entity killer = player.getKiller() != null ? player.getKiller() : event.getDamageSource().getCausingEntity();
        credit.credit(player, killer == player ? null : killer, event.getDamageSource());
        context.log().info(context.file().name() + ": " + player.getName() + " died in the round; no death screen, respawned");
        UUID uuid = player.getUniqueId();
        Bukkit.getScheduler().runTask(context.plugin(), () -> respawn(uuid));
    }

    /** What a press of Respawn does, without a new player. */
    void respawn(UUID uuid) {
        Player player = Bukkit.getPlayer(uuid);
        if (player == null || player.isDead()) {
            return;
        }
        player.setHealth(maxHealth(player));
        player.setFoodLevel(20);
        player.setSaturation(5.0f);
        player.setExhaustion(0.0f);
        player.setFireTicks(0);
        player.setFreezeTicks(0);
        player.setFallDistance(0.0f);
        player.setArrowsInBody(0);
        player.setRemainingAir(player.getMaximumAir());
        for (PotionEffect effect : player.getActivePotionEffects()) {
            player.removePotionEffect(effect.getType());
        }
        Location spawn = player.getRespawnLocation();
        if (spawn == null) {
            spawn = Bukkit.getWorlds().getFirst().getSpawnLocation();
        }
        player.setVelocity(new org.bukkit.util.Vector());
        player.teleport(spawn, PlayerTeleportEvent.TeleportCause.PLUGIN);
    }

    private static double maxHealth(Player player) {
        AttributeInstance max = player.getAttribute(Attribute.MAX_HEALTH);
        return max == null ? 20.0 : max.getValue();
    }
}
