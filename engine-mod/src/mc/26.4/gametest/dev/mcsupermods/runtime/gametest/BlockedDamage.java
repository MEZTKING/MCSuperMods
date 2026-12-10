package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.item.component.BlocksAttacks;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2; B1211): the damage a {@code blocks_attacks} component blocks.
 * 26.4 (the release): {@code resolveBlockedDamage} returns it as an {@code Optional}, empty when it blocks nothing.
 */
final class BlockedDamage {
    private BlockedDamage() {}

    static float of(BlocksAttacks blocks, DamageSource source, float damage, double angle) {
        return blocks.resolveBlockedDamage(source, damage, angle).orElse(0f);
    }
}
