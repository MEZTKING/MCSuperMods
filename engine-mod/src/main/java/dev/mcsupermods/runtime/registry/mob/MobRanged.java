package dev.mcsupermods.runtime.registry.mob;

import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.components.Goal;
import dev.mcsupermods.runtime.events.EventContext;
import dev.mcsupermods.runtime.events.EventRunner;
import dev.mcsupermods.runtime.goals.MsmRangedAttackGoal;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.projectile.Projectiles.Kind;
import java.util.Optional;
import java.util.function.Predicate;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.goal.GoalSelector;
import net.minecraft.world.entity.ai.goal.target.HurtByTargetGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.monster.RangedAttackMob;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.Projectile;
import net.minecraft.world.item.BowItem;
import net.minecraft.world.item.CrossbowItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.ChargedProjectiles;

/**
 * Ranged attacks, ADR 0070 D4 and D5 ({@code msm:ranged_attack}). Every body implements {@code RangedAttackMob} and
 * hands {@code performRangedAttack} here; the {@code ranged_attack} goal is {@link MsmRangedAttackGoal}.
 *
 * <p>A shot, aimed at a third of the target's height (as a skeleton aims), raised by the projectile's fall ({@link #drop}):
 * arrows ({@code ArrowItem}: arrow, tipped and spectral arrow) through {@code ProjectileUtil.getMobArrow} with a bow
 * as the weapon and {@code damage} as the base damage; a project item with {@code msm:throwable} as
 * {@code MsmThrownItem} with the mob as thrower (so its damage, gravity and hit events apply; the mob never runs out,
 * so the thrown copy never drops or returns); any other {@code ProjectileItem} through {@code asProjectile} and the
 * item's own {@code shoot}. Then the {@code sound}, the {@code shoot} animation of {@code msm:animated_model} through
 * {@link MobAnimations} (it plays once the name is triggerable) and {@code on_shoot} ({@code self} the mob,
 * {@code other} the target). An item that is none of these shoots nothing and logs one error per item id. The projectile
 * is made and launched by {@link dev.mcsupermods.runtime.registry.projectile.Projectiles}, shared with vehicle weapons.
 *
 * <p>The bow pose (ADR 0142 D6 as amended after B1000 CS14): a mob whose projectile is an arrow and whose main hand holds a
 * bow or crossbow uses that item while it charges ({@code startUsingItem} when the aim starts), as a skeleton does, so the
 * item's own {@code using_item} and {@code use_duration} properties draw the pulled bow or the charging crossbow on every
 * client and the renderer poses the arms. At the end of the charge the runtime fires its own arrow (vanilla's
 * {@code BowItem.releaseUsing} shoots nothing for a mob) and then calls {@code stopUsingItem}, never
 * {@code releaseUsingItem}; a crossbow's loaded arrow is cleared after the shot. A lost aim stops using the item too.
 */
public final class MobRanged {
    /**
     * What a {@code projectile} id shoots: the names of {@link dev.mcsupermods.runtime.registry.projectile.Projectiles.Kind},
     * kept for the mob GameTests ({@link #kind}).
     */
    public enum Projectiles {
        ARROW, THROWABLE, ITEM, NONE
    }

    private final MsmMob mob;
    private final EntityDefinition definition;

    MobRanged(MsmMob mob, EntityDefinition definition) {
        this.mob = mob;
        this.definition = definition;
    }

    /** How {@code id} is shot: an arrow, a project throwable, another vanilla projectile item, or nothing ({@code Projectiles.kind}). */
    public static Projectiles kind(Identifier id) {
        return Projectiles.valueOf(dev.mcsupermods.runtime.registry.projectile.Projectiles.kind(id).name());
    }

    /**
     * A {@code ranged_attack} goal entry of a mob with {@code msm:ranged_attack} (from {@code MobGoals}, inside the
     * {@code Mob} constructor; without the component {@code MobGoals} adds nothing): {@link MsmRangedAttackGoal} at
     * {@code priority} and the target goals of {@code goal}, as {@code melee_attack}: {@code retaliate} adds
     * {@code HurtByTargetGoal} (1), {@code targets} a {@code NearestAttackableTargetGoal} (2) with {@code must_see}.
     */
    public void addGoals(GoalSelector goalSelector, GoalSelector targetSelector, int priority, Goal.RangedAttack goal,
            EntityComponents.RangedAttack attack) {
        PathfinderMob self = mob.asMob();
        goalSelector.addGoal(priority, goal(shooter(), goal, attack));
        if (goal.retaliate()) {
            targetSelector.addGoal(1, new HurtByTargetGoal(self));
        }
        if (!goal.targets().isEmpty()) {
            Predicate<LivingEntity> types = MobGoals.ofTypes(goal.targets());
            targetSelector.addGoal(2, new NearestAttackableTargetGoal<>(self, LivingEntity.class, goal.mustSee(),
                    (target, level) -> types.test(target)));
        }
    }

    @SuppressWarnings("unchecked")
    private <T extends PathfinderMob & RangedAttackMob> T shooter() {
        return (T) mob.asMob(); // every body implements RangedAttackMob (ADR 0070 D2)
    }

    private static <T extends PathfinderMob & RangedAttackMob> MsmRangedAttackGoal<T> goal(T shooter, Goal.RangedAttack goal,
            EntityComponents.RangedAttack attack) {
        boolean arrows = dev.mcsupermods.runtime.registry.projectile.Projectiles.kind(attack.projectile()) == Kind.ARROW;
        return new LauncherGoal<>(shooter, goal.speed(), attack.chargeTicks(), attack.intervalTicks(), attack.range(),
                goal.strafe(), arrows);
    }

    /** A bow or crossbow: the main-hand items the bow pose uses (ADR 0142 D6); project bows and crossbows extend them. */
    public static boolean isLauncher(ItemStack stack) {
        return stack.getItem() instanceof BowItem || stack.getItem() instanceof CrossbowItem;
    }

    /**
     * The {@code ranged_attack} goal with the bow pose (ADR 0142 D6): {@link MsmRangedAttackGoal} unchanged, and around
     * each tick the main-hand launcher is used while the goal charges. Without arrows or without a launcher in the main
     * hand nothing changes.
     */
    static final class LauncherGoal<T extends PathfinderMob & RangedAttackMob> extends MsmRangedAttackGoal<T> {
        private final T shooter;
        private final boolean arrows;
        /** This goal started the current use, so only this goal stops it. */
        private boolean using;

        LauncherGoal(T shooter, double speed, int chargeTicks, int intervalTicks, float range, boolean strafe, boolean arrows) {
            super(shooter, speed, chargeTicks, intervalTicks, range, strafe);
            this.shooter = shooter;
            this.arrows = arrows;
        }

        @Override
        public void tick() {
            boolean wasCharging = isCharging();
            super.tick();
            boolean charging = isCharging();
            if (charging && !wasCharging) {
                startUse();
            } else if (!charging && using) {
                stopUse(); // shot (the arrow is already out) or aim lost
            } else if (charging && using && !shooter.isUsingItem()) {
                using = false; // the item changed hands; vanilla stopped the use
            }
        }

        @Override
        public void stop() {
            super.stop();
            if (using) {
                stopUse();
            }
        }

        private void startUse() {
            if (arrows && !shooter.isUsingItem() && isLauncher(shooter.getMainHandItem())) {
                shooter.startUsingItem(InteractionHand.MAIN_HAND);
                using = shooter.isUsingItem();
            }
        }

        private void stopUse() {
            using = false;
            if (shooter.isUsingItem()) {
                shooter.stopUsingItem();
            }
            clearCrossbow();
        }

        /** A crossbow loads itself while used; after a shot or a lost aim it holds no arrow. */
        private void clearCrossbow() {
            ItemStack held = shooter.getMainHandItem();
            if (held.getItem() instanceof CrossbowItem && held.has(DataComponents.CHARGED_PROJECTILES)) {
                held.set(DataComponents.CHARGED_PROJECTILES, ChargedProjectiles.EMPTY);
            }
        }
    }

    /**
     * How far a projectile falls over {@code horizontal} blocks at {@code speed} blocks per tick, added to the aim: the
     * gravity summed over the ticks of flight, {@code g * t * (t + 1) / 2} with {@code t = horizontal / speed} (drag
     * left out). For a skeleton's arrow (speed 1.6, gravity 0.05) at 15 blocks this is 2.4 blocks, close to vanilla's
     * fixed fifth of the distance (3); unlike the fixed fifth it also holds at short range, other speeds and the
     * gravity of a project throwable, and is 0 for a projectile without gravity.
     */
    static double drop(double horizontal, double speed, double gravity) {
        double ticks = horizontal / speed;
        return gravity * ticks * (ticks + 1) / 2;
    }

    /** {@code RangedAttackMob.performRangedAttack}: one shot at {@code target}; nothing without {@code msm:ranged_attack}. */
    public void performRangedAttack(LivingEntity target, float power) {
        PathfinderMob self = mob.asMob();
        if (definition == null || !(self.level() instanceof ServerLevel level)) {
            return;
        }
        Optional<EntityComponents.RangedAttack> component = definition.components().rangedAttack();
        if (component.isEmpty()) {
            return;
        }
        EntityComponents.RangedAttack attack = component.get();
        Identifier id = attack.projectile();
        Kind kind = dev.mcsupermods.runtime.registry.projectile.Projectiles.kind(id);
        if (kind == Kind.NONE) {
            dev.mcsupermods.runtime.registry.projectile.Projectiles.reportOnce(id, mob.definitionId(), "msm:ranged_attack", "the mob shoots nothing");
            return;
        }
        ItemStack stack = new ItemStack(BuiltInRegistries.ITEM.getValue(id));
        Projectile projectile = dev.mcsupermods.runtime.registry.projectile.Projectiles.forMob(level, self, kind, stack, power, attack.damage());
        double dx = target.getX() - self.getX();
        double dz = target.getZ() - self.getZ();
        double dy = target.getY(1.0 / 3.0) - projectile.getY() + drop(Math.sqrt(dx * dx + dz * dz), attack.speed(), projectile.getGravity());
        dev.mcsupermods.runtime.registry.projectile.Projectiles.launch(level, projectile, kind, stack, dx, dy, dz, attack.speed(), attack.inaccuracy());

        BuiltInRegistries.SOUND_EVENT.getOptional(attack.sound()).ifPresent(sound ->
                self.playSound(sound, 1.0f, 1.0f / (self.getRandom().nextFloat() * 0.4f + 0.8f)));
        definition.components().animatedModel().shoot()
                .ifPresent(name -> mob.playAnimation(EntityDefinition.TRIGGERED_CONTROLLER, name));
        attack.onShoot().ifPresent(event -> EventRunner.fire(mob.definitionId(), definition.events(), event,
                EventContext.forEntity(level, self, target instanceof Player p ? p : null, target)));
    }
}
