package dev.mcsupermods.paper.actions;

import com.google.gson.JsonObject;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;

/**
 * Where and for whom a command's event runs, as the Fabric runtime's {@code MsmCommands.context}: {@code origin} the
 * place of the command's source, {@code self} the entity that ran it (null for the console and a command block) and
 * {@code args} the command's arguments as a script reads them. From it: the player when {@code self} is one, the
 * entity when it is not, the other entity ({@code self} again, when it lives) and the block the source stands in.
 */
public record ActionSource(Location origin, Entity self, JsonObject args) {
    public ActionSource {
        origin = origin.clone();
        if (origin.getWorld() == null) {
            origin.setWorld(Bukkit.getWorlds().get(0));
        }
        args = args == null ? new JsonObject() : args;
    }

    @Override
    public Location origin() {
        return origin.clone();
    }

    public World world() {
        return origin.getWorld();
    }

    /** The player that ran the command, or null. */
    public Player player() {
        return self instanceof Player player ? player : null;
    }

    /** The entity that ran the command when it is not a player, or null. */
    public Entity entity() {
        return self instanceof Player ? null : self;
    }

    /** The event's other entity: the one that ran the command, when it lives; else null. */
    public LivingEntity other() {
        return self instanceof LivingEntity living ? living : null;
    }

    /** The block that contains the source's place: {@code set_block_state}'s offsets count from it. */
    public Block base() {
        return origin.getBlock();
    }
}
