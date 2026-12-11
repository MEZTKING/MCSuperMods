package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.mob.MobVariants;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.ProblemReporter;
import net.minecraft.world.entity.AgeableMob;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.AttributeModifier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.level.storage.TagValueInput;
import net.minecraft.world.level.storage.TagValueOutput;

/**
 * Variants that change the model and size on the server (ADR 0142 D7 as amended after B1000 CS17; B1006) on
 * {@code msm/msm_test/entity/vm_golem.json} (0.6 by 1.95, as a zombie) and {@code vm_farm.json} (an animal with
 * {@code baby_scale} 0.4, 0.6 by 0.9): a variant's {@code scale} as a permanent {@code minecraft:scale} modifier with the
 * hitbox following on the next tick (CS17's numbers), back to 1 without the modifier, kept through save and load, babies
 * multiplied by their age scale; the geometry and animations accessors both renderers read; and the hook
 * {@link MobVariants#set(MsmMob, String)} for B1008.
 */
public class MsmVariantModelGameTest {
    private static final BlockPos AT = new BlockPos(1, 1, 1);
    private static final double EPSILON = 1.0e-4;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    @SuppressWarnings("unchecked")
    private static <T extends Mob> EntityType<T> type(String path) {
        return (EntityType<T>) BuiltInRegistries.ENTITY_TYPE.getValue(id(path));
    }

    /** A spawn that runs {@code finalizeSpawn}, as a spawn egg does ({@code GameTestHelper.spawn} does not). */
    private static Mob spawnFinalized(GameTestHelper helper, String path, BlockPos at) {
        Mob mob = type(path).spawn(helper.getLevel(), helper.absolutePos(at), EntitySpawnReason.SPAWN_ITEM_USE);
        helper.assertTrue(mob != null, "no " + path + " spawned");
        // As GameTestHelper.spawn does: a spawn-egg mob is not kept, so vanilla's Mob.checkDespawn discards it at once
        // when the nearest player is over 128 blocks away, and the mock players of other tests stay in the level wherever
        // their tests left them (the Windows release run of 2026-12-11: three tests' mobs were discarded after one tick,
        // so they never drew a bow or refreshed their hitbox).
        mob.setPersistenceRequired();
        return mob;
    }

    private static MobVariants variants(Mob mob) {
        return ((MsmMob) mob).driver().variants();
    }

    private static void near(GameTestHelper helper, double actual, double expected, String what) {
        helper.assertTrue(Math.abs(actual - expected) < EPSILON, what + " is " + actual + ", expected " + expected);
    }

    private static AttributeModifier modifier(Mob mob) {
        return mob.getAttribute(Attributes.SCALE).getModifier(MobVariants.SCALE_MODIFIER);
    }

    @GameTest
    public void scaledVariantGrowsTheHitboxOnTheNextTick(GameTestHelper helper) {
        Mob big = spawnFinalized(helper, "vm_golem", AT);
        Mob horned = spawnFinalized(helper, "vm_golem", AT.east(4));
        Mob plain = spawnFinalized(helper, "vm_golem", AT.south(4));
        helper.assertTrue(MobVariants.set((MsmMob) big, "big"), "set_variant big");
        helper.assertTrue(MobVariants.set((MsmMob) horned, "horned"), "set_variant horned");
        helper.assertTrue(MobVariants.set((MsmMob) plain, "plain"), "set_variant plain");
        helper.assertFalse(MobVariants.set((MsmMob) plain, "purple"), "an unknown id is refused");
        helper.assertValueEqual(variants(plain).id().orElse("none"), "plain", "an unknown id changes nothing");
        near(helper, big.getAttributeValue(Attributes.SCALE), 2.0, "big's scale attribute at once");
        near(helper, horned.getAttributeValue(Attributes.SCALE), 1.5, "horned's scale attribute");
        near(helper, plain.getAttributeValue(Attributes.SCALE), 1.0, "plain's scale attribute");
        helper.assertTrue(modifier(plain) == null, "a variant of scale 1 sets no modifier");
        helper.assertTrue(big.getAttribute(Attributes.SCALE).getPermanentModifiers().contains(modifier(big)),
                "the scale modifier is permanent (saved with the mob)");
        float plainEye = plain.getEyeHeight();
        helper.runAfterDelay(2, () -> {
            // B1000 CS17: a zombie-sized mob of 0.6 by 1.95 at scale 2 is 1.2 by 3.9, its eye height doubled.
            near(helper, big.getBbWidth(), 1.2, "big's width");
            near(helper, big.getBbHeight(), 3.9, "big's height");
            near(helper, big.getEyeHeight(), plainEye * 2, "big's eye height");
            near(helper, horned.getBbWidth(), 0.9, "horned's width");
            near(helper, horned.getBbHeight(), 2.925, "horned's height");
            near(helper, plain.getBbWidth(), 0.6, "plain's width");
            helper.assertTrue(MobVariants.set((MsmMob) big, "plain"), "set_variant plain on big");
            helper.assertTrue(modifier(big) == null, "back to scale 1 removes the modifier");
            near(helper, big.getAttributeValue(Attributes.SCALE), 1.0, "big's scale after plain");
        });
        helper.runAfterDelay(4, () -> {
            near(helper, big.getBbHeight(), 1.95, "the height after going back to plain");
            for (Mob mob : new Mob[] {big, horned, plain}) {
                mob.discard();
            }
            helper.succeed();
        });
    }

    @GameTest
    public void variantScaleSurvivesSaveAndLoad(GameTestHelper helper) {
        ServerLevel level = helper.getLevel();
        Mob mob = spawnFinalized(helper, "vm_golem", AT);
        helper.assertTrue(MobVariants.set((MsmMob) mob, "big"), "set_variant big");
        TagValueOutput out = TagValueOutput.createWithContext(ProblemReporter.DISCARDING, level.registryAccess());
        mob.saveWithoutId(out);
        CompoundTag tag = out.buildResult();
        Mob copy = type("vm_golem").create(level, EntitySpawnReason.LOAD);
        copy.load(TagValueInput.create(ProblemReporter.DISCARDING, level.registryAccess(), tag));
        helper.assertValueEqual(variants(copy).id().orElse("none"), "big", "variant after load");
        near(helper, copy.getAttributeValue(Attributes.SCALE), 2.0, "the scale after load");
        helper.assertValueEqual(copy.getAttribute(Attributes.SCALE).getModifiers().size(), 1, "scale modifiers after load");
        mob.discard();
        helper.succeed();
    }

    @GameTest
    public void babiesMultiplyTheVariantScale(GameTestHelper helper) {
        Mob baby = spawnFinalized(helper, "vm_farm", AT);
        ((AgeableMob) baby).setBaby(true);
        helper.assertTrue(MobVariants.set((MsmMob) baby, "small"), "set_variant small");
        helper.runAfterDelay(2, () -> {
            // B1000 CS17 on tb_farm (baby_scale 0.4): 0.24 by 0.36, then 0.48 by 0.72 at scale 2.
            near(helper, baby.getBbWidth(), 0.24, "the baby's width at scale 1");
            near(helper, baby.getBbHeight(), 0.36, "the baby's height at scale 1");
            MobVariants.set((MsmMob) baby, "big");
        });
        helper.runAfterDelay(4, () -> {
            near(helper, baby.getBbWidth(), 0.48, "the baby's width at scale 2");
            near(helper, baby.getBbHeight(), 0.72, "the baby's height at scale 2");
            baby.discard();
            helper.succeed();
        });
    }

    @GameTest
    public void variantModelFilesAreReadForBothRenderers(GameTestHelper helper) {
        Mob mob = spawnFinalized(helper, "vm_golem", AT);
        MobVariants.set((MsmMob) mob, "horned");
        helper.assertValueEqual(variants(mob).geometry().map(Identifier::toString).orElse("none"), "msm_test:entity/vm_horned",
                "horned's geometry");
        helper.assertTrue(variants(mob).animations().isEmpty(), "horned has no animations of its own");
        MobVariants.set((MsmMob) mob, "aiming");
        helper.assertTrue(variants(mob).geometry().isEmpty(), "aiming has no geometry of its own");
        helper.assertValueEqual(variants(mob).animations().map(Identifier::toString).orElse("none"), "msm_test:entity/hi_aim",
                "aiming's animations");
        MobVariants.set((MsmMob) mob, "plain");
        helper.assertTrue(variants(mob).geometry().isEmpty() && variants(mob).animations().isEmpty(), "plain uses the mob's model");
        mob.discard();
        helper.succeed();
    }
}
