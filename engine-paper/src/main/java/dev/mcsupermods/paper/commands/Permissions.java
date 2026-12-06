package dev.mcsupermods.paper.commands;

import io.papermc.paper.command.brigadier.CommandSourceStack;
import java.util.function.Predicate;
import org.bukkit.command.BlockCommandSender;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;

/**
 * The explicit check that stands in for an {@code msm:command}'s permission level (0..4): Paper's API has no permission
 * level for a source (B780 P8), so the level becomes a permission node, {@code <mod id>.command.<label>}, which operators
 * have by default and a permissions plugin can grant.
 *
 * <ul>
 *   <li>Level 0: no check (anyone).</li>
 *   <li>A player typing the command needs the node (operators have it).</li>
 *   <li>Up to level 2, everything that is not a player passes: the console, command blocks, and functions (on Paper a
 *       function's sender is the console, B780 P8), as vanilla runs functions and command blocks at level 2.</li>
 *   <li>Levels 3 and 4: command blocks and command block minecarts are refused, as vanilla runs them at level 2; the
 *       console, the remote console and functions pass.</li>
 * </ul>
 */
public final class Permissions {
    private Permissions() {}

    /** The permission node of a command: {@code <mod id>.command.<label>}. */
    public static String node(String mod, String label) {
        return mod + ".command." + label;
    }

    /** The {@code requires} of a command at {@code level}, or null for none. */
    public static Predicate<CommandSourceStack> requirement(int level, String node) {
        if (level <= 0) {
            return null;
        }
        return source -> allows(source.getSender(), level, node);
    }

    /** Whether {@code sender} may run a command at {@code level} guarded by {@code node}. */
    public static boolean allows(CommandSender sender, int level, String node) {
        if (level <= 0) {
            return true;
        }
        if (sender instanceof Player player) {
            return player.hasPermission(node);
        }
        if (level <= 2) {
            return true;
        }
        return !(sender instanceof BlockCommandSender) && !(sender instanceof Entity);
    }
}
