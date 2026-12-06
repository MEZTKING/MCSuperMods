package dev.mcsupermods.paper.games;

import dev.mcsupermods.paper.bootstrap.MsmLog;
import java.util.OptionalInt;
import org.bukkit.Bukkit;
import org.bukkit.NamespacedKey;
import org.bukkit.World;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;
import org.bukkit.scoreboard.Objective;
import org.bukkit.scoreboard.Score;
import org.bukkit.scoreboard.Scoreboard;

/**
 * What the extras of one game share: the plugin, the log, the game's settings file, the round's state and the function
 * runner. Scores and tags are read from the server's main scoreboard, where the data pack keeps them.
 */
public final class GameContext {
    private final Plugin plugin;
    private final MsmLog log;
    private final GameFile file;
    private final RoundWatch watch;
    private final GameCommands commands;
    private final NamespacedKey dimension;

    public GameContext(Plugin plugin, MsmLog log, GameFile file, GameCommands commands) {
        this.plugin = plugin;
        this.log = log;
        this.file = file;
        this.commands = commands;
        this.dimension = NamespacedKey.fromString(file.dimension());
        this.watch = new RoundWatch(file.round(), this::readState);
    }

    public Plugin plugin() {
        return plugin;
    }

    public MsmLog log() {
        return log;
    }

    public GameFile file() {
        return file;
    }

    public RoundWatch watch() {
        return watch;
    }

    public GameCommands commands() {
        return commands;
    }

    /** The world of the game's places, or null while it is not loaded. */
    public World world() {
        return dimension == null ? null : Bukkit.getWorld(dimension);
    }

    /** Whether {@code world} is the game's. */
    public boolean isGameWorld(World world) {
        return world != null && world.getKey().equals(dimension);
    }

    /** Whether the entity carries the round's tag {@code name} ({@code in}, {@code player}, ...). */
    public boolean tagged(Entity entity, String name) {
        return entity.getScoreboardTags().contains(file.round().tag(name));
    }

    /** Whether the player is in the round being played. */
    public boolean inPlay(Player player) {
        return watch.playing() && tagged(player, "in");
    }

    /** A score of {@code entry} on {@code objective}, if both are there and it is set. */
    public static OptionalInt score(String objective, String entry) {
        Scoreboard board = Bukkit.getScoreboardManager().getMainScoreboard();
        Objective found = board.getObjective(objective);
        if (found == null) {
            return OptionalInt.empty();
        }
        Score score = found.getScore(entry);
        return score.isScoreSet() ? OptionalInt.of(score.getScore()) : OptionalInt.empty();
    }

    /** Sets a score, creating nothing: false when the objective is not there. */
    public static boolean setScore(String objective, String entry, int value) {
        Objective found = Bukkit.getScoreboardManager().getMainScoreboard().getObjective(objective);
        if (found == null) {
            return false;
        }
        found.getScore(entry).setScore(value);
        return true;
    }

    private int readState() {
        return score(file.round().objective(), file.round().state()).orElse(file.round().waiting());
    }
}
