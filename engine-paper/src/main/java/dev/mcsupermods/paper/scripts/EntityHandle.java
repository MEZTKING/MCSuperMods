package dev.mcsupermods.paper.scripts;

import java.util.UUID;
import org.bukkit.Bukkit;
import org.bukkit.entity.Entity;

/**
 * An entity held by its id (B1096 PR14): a script that keeps an entity over a wait gets the entity of that id as it is
 * now, so a player who came back or a mob whose chunk was loaded again is found, and one that is gone reads as not
 * alive ({@code isValid() && !isDead()}) through the last object the host saw.
 */
final class EntityHandle implements LiveTarget {
    private final UUID id;
    private Entity last;

    EntityHandle(Entity entity) {
        this.id = entity.getUniqueId();
        this.last = entity;
    }

    @Override
    public Entity resolve() {
        if (!last.isValid()) {
            Entity now = Bukkit.getEntity(id);
            if (now != null) {
                last = now;
            }
        }
        return last;
    }
}
