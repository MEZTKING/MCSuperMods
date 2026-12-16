package dev.mcsupermods.runtime.platform;

import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.entity.event.v1.effect.ServerMobEffectEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerEntityEvents;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;

/**
 * Loader seam EntityEvents (ADR 0159 D3), Fabric: a living entity's death and damage, an entity loaded into a level and
 * a mob effect removed, through Fabric API's {@code ServerLivingEntityEvents}, {@code ServerEntityEvents} and
 * {@code ServerMobEffectEvents}. A move to another level is the version seam {@code events.LevelChangeEvents}.
 */
public final class EntityEvents {
    private EntityEvents() {}

    /** A living entity died. */
    @FunctionalInterface
    public interface Died {
        void died(LivingEntity entity, DamageSource source);
    }

    /** A living entity was damaged: {@code taken} after armour and the like, {@code blocked} by a shield. */
    @FunctionalInterface
    public interface Damaged {
        void damaged(LivingEntity entity, DamageSource source, float baseDamage, float taken, boolean blocked);
    }

    /** An entity was loaded into a level (spawned, or read from a chunk). */
    @FunctionalInterface
    public interface Loaded {
        void loaded(Entity entity, ServerLevel level);
    }

    /** A mob effect left a living entity (it ended, or was removed). */
    @FunctionalInterface
    public interface EffectRemoved {
        void removed(MobEffectInstance instance, LivingEntity entity);
    }

    /** After a living entity died. */
    public static void died(Died listener) {
        ServerLivingEntityEvents.AFTER_DEATH.register(listener::died);
    }

    /** After a living entity was damaged. */
    public static void damaged(Damaged listener) {
        ServerLivingEntityEvents.AFTER_DAMAGE.register(listener::damaged);
    }

    /** After an entity was loaded into a server level. */
    public static void loaded(Loaded listener) {
        ServerEntityEvents.ENTITY_LOAD.register(listener::loaded);
    }

    /** After a mob effect was removed from a living entity. */
    public static void effectRemoved(EffectRemoved listener) {
        ServerMobEffectEvents.AFTER_REMOVE.register((instance, entity, context) -> listener.removed(instance, entity));
    }
}
