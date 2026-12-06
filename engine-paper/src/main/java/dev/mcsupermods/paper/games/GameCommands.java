package dev.mcsupermods.paper.games;

import dev.mcsupermods.paper.bootstrap.MsmLog;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.command.CommandException;
import org.bukkit.command.CommandSender;

/**
 * Runs the game's own functions for the extras (the round engine stays the data pack's): {@code function <id>} as the
 * server, or {@code execute as <uuid> at @s run function <id>} as a player, through a sender with the console's
 * permissions whose feedback is dropped but for failures, which are logged once. Called from an event or a scheduled task,
 * never from inside a command, so the function runs at once (B780 P9).
 */
public final class GameCommands {
    private final MsmLog log;
    private CommandSender quiet;

    public GameCommands(MsmLog log) {
        this.log = log;
    }

    /** The line that runs {@code function} as and at the entity {@code uuid}. */
    public static String asLine(UUID uuid, String function) {
        return "execute as " + uuid + " at @s run function " + function;
    }

    /** Runs {@code function} as and at {@code uuid}. */
    public void runAs(UUID uuid, String function) {
        run(asLine(uuid, function));
    }

    /** Runs {@code function} as the server. */
    public void runFunction(String function) {
        run("function " + function);
    }

    /** Runs a command line; a failure is logged in words. */
    public void run(String line) {
        try {
            if (!Bukkit.dispatchCommand(sender(), line)) {
                log.error("could not run '" + line + "'");
            }
        } catch (CommandException e) {
            log.error("could not run '" + line + "': " + MsmLog.words(e.getCause() == null ? e : e.getCause()));
        }
    }

    private CommandSender sender() {
        if (quiet == null) {
            quiet = Bukkit.getServer().createCommandSender(feedback -> {
                if (isFailure(feedback)) {
                    log.warn("a game function: " + PlainTextComponentSerializer.plainText().serialize(feedback));
                }
            });
        }
        return quiet;
    }

    /** Whether {@code feedback} is a failure: the game sends those in red. */
    static boolean isFailure(Component feedback) {
        if (NamedTextColor.RED.equals(feedback.color())) {
            return true;
        }
        for (Component child : feedback.children()) {
            if (isFailure(child)) {
                return true;
            }
        }
        return false;
    }
}
