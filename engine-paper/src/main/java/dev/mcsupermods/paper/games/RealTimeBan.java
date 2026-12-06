package dev.mcsupermods.paper.games;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.bukkit.Bukkit;
import org.bukkit.NamespacedKey;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataType;

/**
 * {@code real_time_ban} on the {@code hearts} mechanic (B780 P10): the data pack keeps a player with no hearts left out
 * for {@code kept_out_seconds} of game time (it tags them {@code kept_out} and lets them back by its {@code hearts/return}
 * function); on Paper the player is also banned from the server for that many seconds of real time, the server on or off,
 * with the game's words as the reason.
 *
 * <ul>
 *   <li>Each tick, an online player carrying the kept-out tag with no ban of this game on record is banned through the API
 *       ({@code Player.ban} with an end time, which kicks them) and the end is kept in their persistent data.</li>
 *   <li>A player who joins with the tag and a record (the ban ran out, or an operator pardoned them) is let back by the
 *       game's own function, run as them on the next tick; the record goes. A record without the tag is dropped.</li>
 * </ul>
 *
 * The data pack's own clock still runs: whichever lets the player back first wins, and the other finds no tag. A ban
 * outlasts the plugin: a player banned by it stays banned until the time is up or an operator pardons them.
 */
public final class RealTimeBan implements Extra {
    private final GameContext context;
    private final GameFile.Ban ban;
    private final NamespacedKey key;

    public RealTimeBan(GameContext context, GameFile.Ban ban) {
        this.context = context;
        this.ban = ban;
        String path = context.file().game().substring(context.file().game().indexOf(':') + 1);
        this.key = new NamespacedKey(context.plugin(), "kept_out/" + path);
    }

    @Override
    public String setting() {
        return "real_time_ban";
    }

    @Override
    public void tick(long tick) {
        for (Player player : Bukkit.getOnlinePlayers()) {
            if (player.getScoreboardTags().contains(ban.tag()) && !player.getPersistentDataContainer().has(key)) {
                keepOut(player);
            }
        }
    }

    /** Bans {@code player} for the game's seconds and keeps the end on record. */
    void keepOut(Player player) {
        Instant until = Instant.now().plusSeconds(ban.seconds());
        player.getPersistentDataContainer().set(key, PersistentDataType.LONG, until.toEpochMilli());
        context.log().info(context.file().name() + " keeps " + player.getName() + " out for " + words(ban.seconds())
                + " of real time (banned until " + until + ")");
        player.ban(reason(context.file().name(), ban.seconds()), Duration.ofSeconds(ban.seconds()), context.plugin().getName(), true);
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onJoin(PlayerJoinEvent event) {
        Player player = event.getPlayer();
        PersistentDataContainer data = player.getPersistentDataContainer();
        if (!data.has(key)) {
            return;
        }
        if (!player.getScoreboardTags().contains(ban.tag())) {
            data.remove(key);
            return;
        }
        UUID uuid = player.getUniqueId();
        Bukkit.getScheduler().runTask(context.plugin(), () -> letBack(uuid));
    }

    /** Lets a player who came back after their ban in again, by the game's own function. */
    void letBack(UUID uuid) {
        Player player = Bukkit.getPlayer(uuid);
        if (player == null) {
            return;
        }
        player.getPersistentDataContainer().remove(key);
        if (player.getScoreboardTags().contains(ban.tag())) {
            context.log().info(context.file().name() + " lets " + player.getName() + " back after their real-time ban");
            context.commands().runAs(uuid, ban.back());
        }
    }

    /** The ban's reason: {@code You are out of <game> for <time>.} */
    static String reason(String game, int seconds) {
        return "You are out of " + game + " for " + words(seconds) + ". Come back after that.";
    }

    /**
     * A time in the words the game says it ({@code keptOutWords} of the hearts mechanic): under a minute in seconds
     * ("5 seconds"), else in minutes rounded up ("a minute", "60 minutes").
     */
    static String words(int seconds) {
        if (seconds < 60) {
            return seconds == 1 ? "a second" : seconds + " seconds";
        }
        int minutes = (seconds + 59) / 60;
        return minutes == 1 ? "a minute" : minutes + " minutes";
    }
}
