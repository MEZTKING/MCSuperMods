package dev.mcsupermods.paper.scripts;

import java.util.Locale;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.entity.Entity;
import org.bukkit.scoreboard.Criteria;
import org.bukkit.scoreboard.Objective;
import org.bukkit.scoreboard.Scoreboard;
import org.mozilla.javascript.ScriptRuntime;

/**
 * {@code runCommand} and {@code runFunction} (B1096 PR11): a world's command runs as the console,
 * {@code execute in <dimension> positioned <x y z> run ...}, an entity's as {@code execute as <uuid> at @s run ...} from
 * the console, never through a made-up command sender. Commands run with the console's rights; their answers go to the
 * server log.
 *
 * <p>The number a command answers with is read back through the scoreboard: the line is run as
 * {@code execute ... store result score <holder> msm_paper.result run <command>} with the score set to 0 before it, and
 * the score is the result (a failed command stores nothing and reads 0, as on the Fabric runtime). Inside a running
 * command the server runs a dispatched command only once that command returns (B1096 PR4), so there the result reads 0.
 */
final class ScriptCommands {
    /** The objective the results are read from; made on first use, on the main scoreboard. */
    static final String RESULT_OBJECTIVE = "msm_paper.result";

    private ScriptCommands() {}

    /** The fake player that holds a plugin's last result: {@code #<mod id>}. */
    static String holder(ScriptHost host) {
        return "#" + host.mod().toLowerCase(Locale.ROOT);
    }

    /** {@code World.runCommand(command, at?)}: at {@code at}, or the world's spawn point. */
    static int inWorld(ScriptHost host, World world, ScriptPos at, String command) {
        return run(host, worldPrefix(world, at), command);
    }

    /** {@code Entity.runCommand(command)}: as and at the entity; 0 when it is gone. */
    static int asEntity(ScriptHost host, Entity entity, String command) {
        return entity.isValid() ? run(host, entityPrefix(entity), command) : 0;
    }

    /** {@code World.runFunction(id, at?)}: true when the line was handed to the server. */
    static boolean functionInWorld(World world, ScriptPos at, String id) {
        return Bukkit.dispatchCommand(Bukkit.getConsoleSender(), worldPrefix(world, at) + " run function " + functionId(id));
    }

    /** {@code Entity.runFunction(id)}: true when the line was handed to the server. */
    static boolean functionAsEntity(Entity entity, String id) {
        String function = functionId(id);
        return entity.isValid() && Bukkit.dispatchCommand(Bukkit.getConsoleSender(), entityPrefix(entity) + " run function " + function);
    }

    private static String functionId(String id) {
        return ScriptValues.id(id, "function id").toString();
    }

    static String worldPrefix(World world, ScriptPos at) {
        ScriptPos pos = at;
        if (pos == null) {
            Location spawn = world.getSpawnLocation();
            pos = new ScriptPos(spawn.getBlockX(), spawn.getBlockY(), spawn.getBlockZ());
        }
        return "execute in " + world.getKey() + " positioned " + pos.command();
    }

    static String entityPrefix(Entity entity) {
        return "execute as " + entity.getUniqueId() + " at @s";
    }

    private static int run(ScriptHost host, String prefix, String command) {
        String text = command.startsWith("/") ? command.substring(1) : command;
        if (text.isBlank()) {
            throw ScriptRuntime.typeError("command is empty");
        }
        Scoreboard board = Bukkit.getScoreboardManager().getMainScoreboard();
        Objective objective = board.getObjective(RESULT_OBJECTIVE);
        if (objective == null) {
            objective = board.registerNewObjective(RESULT_OBJECTIVE, Criteria.DUMMY, net.kyori.adventure.text.Component.text("msm_paper"));
        }
        String holder = holder(host);
        objective.getScore(holder).setScore(0);
        Bukkit.dispatchCommand(Bukkit.getConsoleSender(),
                prefix + " store result score " + holder + " " + RESULT_OBJECTIVE + " run " + text);
        return objective.getScore(holder).getScore();
    }
}
