package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.components.ItemComponents;
import java.util.List;
import java.util.Optional;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponents;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.tags.TagKey;
import net.minecraft.world.damagesource.DamageType;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.component.BlocksAttacks;

/**
 * Version seam (ADR 0038 D2, ADR 0044 D3, ADR 0158 D8): {@code msm:shield}'s {@code blocks_attacks} component. 1.21.11:
 * {@code bypassed_by} is the tag key itself (checked with {@code javap}, 2026-12-16), so the component is set at once,
 * as vanilla's shield sets it; the game reads the tag when a hit is blocked, and an unknown tag bypasses nothing.
 */
public final class BlocksAttacksComponent {
    private BlocksAttacksComponent() {}

    /** Sets {@code blocks_attacks} from {@code spec}; {@code describe} names the definition in a warning. */
    public static Item.Properties apply(Item.Properties props, String describe, ItemComponents.Shield spec, TagKey<DamageType> bypass,
            Holder<SoundEvent> blockSound, Holder<SoundEvent> breakSound) {
        return props.component(DataComponents.BLOCKS_ATTACKS, new BlocksAttacks(spec.blockDelaySeconds(), spec.disableCooldownScale(),
                List.of(new BlocksAttacks.DamageReduction(90.0f, Optional.empty(), 0.0f, spec.damageReduction())),
                new BlocksAttacks.ItemDamageFunction(3.0f, 1.0f, 1.0f), Optional.of(bypass), Optional.of(blockSound),
                Optional.of(breakSound)));
    }
}
