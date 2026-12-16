package dev.mcsupermods.runtime.platform;

import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.EntityJoinLevelEvent;
import net.neoforged.neoforge.event.entity.living.LivingDamageEvent;
import net.neoforged.neoforge.event.entity.living.LivingDeathEvent;
import net.neoforged.neoforge.event.entity.living.MobEffectEvent;

/**
 * Loader seam EntityEvents (ADR 0159 D3; B1408), NeoForge: a living entity's death and damage, an entity loaded into a
 * level and a mob effect removed, through NeoForge's living, entity and effect events on the server. Fabric's events come
 * after the fact, so these listen last ({@link EventPriority#LOWEST}) and only to what no other listener cancelled. A
 * hit is reported as Fabric's {@code AFTER_DAMAGE} reports it: only when the entity still lives after it (a killing blow
 * is reported by the death), with the damage after armour and the like, and {@code blocked} when a shield took some.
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
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, LivingDeathEvent.class, event -> {
            if (event.getEntity().level() instanceof ServerLevel) {
                listener.died(event.getEntity(), event.getSource());
            }
        });
    }

    /** After a living entity was damaged. */
    public static void damaged(Damaged listener) {
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, LivingDamageEvent.Post.class, event -> {
            LivingEntity entity = event.getEntity();
            if (entity.level() instanceof ServerLevel && !entity.isDeadOrDying()) {
                listener.damaged(entity, event.getSource(), event.getOriginalDamage(), NeoForgeVersion.inflictedDamage(event),
                        event.getBlockedDamage() > 0);
            }
        });
    }

    /** After an entity was loaded into a server level. */
    public static void loaded(Loaded listener) {
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, EntityJoinLevelEvent.class, event -> {
            if (event.getLevel() instanceof ServerLevel level) {
                listener.loaded(event.getEntity(), level);
            }
        });
    }

    /** After a mob effect was removed from a living entity (removed, or run out). */
    public static void effectRemoved(EffectRemoved listener) {
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, MobEffectEvent.Remove.class, event -> {
            if (event.getEffectInstance() != null && event.getEntity().level() instanceof ServerLevel) {
                listener.removed(event.getEffectInstance(), event.getEntity());
            }
        });
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, MobEffectEvent.Expired.class, event -> {
            if (event.getEffectInstance() != null && event.getEntity().level() instanceof ServerLevel) {
                listener.removed(event.getEffectInstance(), event.getEntity());
            }
        });
    }
}
