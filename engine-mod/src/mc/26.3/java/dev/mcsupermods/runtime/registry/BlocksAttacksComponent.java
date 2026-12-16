package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.ItemComponents;
import java.util.List;
import java.util.Optional;
import net.minecraft.core.Holder;
import net.minecraft.core.HolderSet;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.Registries;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.tags.TagKey;
import net.minecraft.world.damagesource.DamageType;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.component.BlocksAttacks;

/**
 * Version seam (ADR 0038 D2, ADR 0044 D3, ADR 0158 D8): {@code msm:shield}'s {@code blocks_attacks} component. 26.x:
 * {@code bypassed_by} is a set of the data pack registry {@code damage_type}, so the component is delayed like vanilla's
 * shield and an unknown tag is a warning.
 */
public final class BlocksAttacksComponent {
    private BlocksAttacksComponent() {}

    /** Sets {@code blocks_attacks} from {@code spec}; {@code describe} names the definition in a warning. */
    public static Item.Properties apply(Item.Properties props, String describe, ItemComponents.Shield spec, TagKey<DamageType> bypass,
            Holder<SoundEvent> blockSound, Holder<SoundEvent> breakSound) {
        return props.delayedComponent(DataComponents.BLOCKS_ATTACKS, provider -> {
            Optional<HolderSet<DamageType>> bypassedBy = provider.lookupOrThrow(Registries.DAMAGE_TYPE).get(bypass)
                    .map(set -> (HolderSet<DamageType>) set);
            if (bypassedBy.isEmpty()) {
                MsmRuntime.LOGGER.warn("[{}] {}: msm:shield: unknown damage type tag #{}; nothing bypasses the block",
                        MsmRuntime.MOD_ID, describe, bypass.location());
            }
            return new BlocksAttacks(spec.blockDelaySeconds(), spec.disableCooldownScale(),
                    List.of(new BlocksAttacks.DamageReduction(90.0f, Optional.empty(), 0.0f, spec.damageReduction())),
                    new BlocksAttacks.ItemDamageFunction(3.0f, 1.0f, 1.0f), bypassedBy, Optional.of(blockSound),
                    Optional.of(breakSound));
        });
    }
}
