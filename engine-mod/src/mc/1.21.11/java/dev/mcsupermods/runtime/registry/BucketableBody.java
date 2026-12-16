package dev.mcsupermods.runtime.registry;

import java.util.Optional;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.animal.Bucketable;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;

/**
 * Version seam (ADR 0038 D2, ADR 0109 D1, ADR 0158 D8): vanilla's bucket contract, which every runtime mob body
 * implements, and its static helpers. 1.21.11: {@code net.minecraft.world.entity.animal.Bucketable}, the same methods
 * without 26.x's default {@code canBePickedUpWithBucket} (checked with {@code javap}, 2026-12-16).
 */
public interface BucketableBody extends Bucketable {
    /** Vanilla's default bucket data of {@code mob} (name, health, persistence and the other mob flags) into {@code stack}. */
    static void saveDefaultDataToBucketTag(Mob mob, ItemStack stack) {
        Bucketable.saveDefaultDataToBucketTag(mob, stack);
    }

    /** Vanilla's default bucket data from {@code tag} back onto {@code mob}. */
    static void loadDefaultDataFromBucketTag(Mob mob, CompoundTag tag) {
        Bucketable.loadDefaultDataFromBucketTag(mob, tag);
    }

    /** Vanilla's pickup of {@code body} with a water bucket in {@code hand}. */
    @SuppressWarnings("unchecked")
    static <T extends LivingEntity & Bucketable> Optional<InteractionResult> bucketMobPickup(Player player, InteractionHand hand,
            LivingEntity body) {
        return Bucketable.bucketMobPickup(player, hand, (T) body);
    }
}
