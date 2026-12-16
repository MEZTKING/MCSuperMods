package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.item.component.BlocksAttacks;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2; B1211): the damage a {@code blocks_attacks} component blocks.
 * 1.21.11, as 26.3 (checked with {@code javap}, 2026-12-16): {@code resolveBlockedDamage} returns it.
 */
final class BlockedDamage {
    private BlockedDamage() {}

    static float of(BlocksAttacks blocks, DamageSource source, float damage, double angle) {
        return blocks.resolveBlockedDamage(source, damage, angle);
    }
}
