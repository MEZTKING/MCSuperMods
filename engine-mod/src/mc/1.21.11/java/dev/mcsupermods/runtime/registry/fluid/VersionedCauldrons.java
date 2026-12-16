package dev.mcsupermods.runtime.registry.fluid;

import com.mojang.serialization.MapCodec;
import it.unimi.dsi.fastutil.objects.Object2ObjectOpenHashMap;
import java.util.function.Predicate;
import net.minecraft.core.BlockPos;
import net.minecraft.core.cauldron.CauldronInteraction;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.AbstractCauldronBlock;
import net.minecraft.world.level.block.LayeredCauldronBlock;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam (ADR 0038 D2, ADR 0110, ADR 0158 D8): vanilla's cauldron classes a project cauldron
 * ({@link MsmCauldronBlock}) extends, and vanilla's bucket helpers. 1.21.11 (checked with {@code javap}, 2026-12-16): a
 * cauldron takes a {@link CauldronInteraction.InteractionMap}, empty here so vanilla's own interactions never run on a
 * project cauldron (made directly, not through {@code newInteractionMap}, so vanilla's named maps are not changed), and
 * answering every item as {@code newInteractionMap}'s maps do ({@code TRY_WITH_EMPTY_HAND}), since
 * {@code AbstractCauldronBlock.useItemOn} calls what the map gives without a check;
 * {@code AbstractCauldronBlock} declares {@code codec()}, answered with a codec of the block itself; the helpers are
 * {@link CauldronInteraction}'s.
 */
public final class VersionedCauldrons {
    private VersionedCauldrons() {}

    /** The interaction map every project cauldron gets: empty, each item passing to the empty hand. */
    private static final CauldronInteraction.InteractionMap NO_INTERACTIONS = noInteractions();

    private static CauldronInteraction.InteractionMap noInteractions() {
        Object2ObjectOpenHashMap<Item, CauldronInteraction> map = new Object2ObjectOpenHashMap<>();
        map.defaultReturnValue((state, level, pos, player, hand, stack) -> InteractionResult.TRY_WITH_EMPTY_HAND);
        return new CauldronInteraction.InteractionMap("msm_runtime_none", map);
    }

    /** Vanilla's layered cauldron with no precipitation and no interactions of its own. */
    public abstract static class Layered extends LayeredCauldronBlock {
        protected Layered(Properties properties) {
            super(Biome.Precipitation.NONE, NO_INTERACTIONS, properties);
        }
    }

    /** Vanilla's cauldron base with no interactions of its own. */
    public abstract static class Full extends AbstractCauldronBlock {
        protected Full(Properties properties) {
            super(properties, NO_INTERACTIONS);
        }

        @Override
        protected MapCodec<? extends AbstractCauldronBlock> codec() {
            return MapCodec.unit(this);
        }
    }

    /** Vanilla's filling of a bucket from a cauldron. */
    public static InteractionResult fillBucket(BlockState state, Level level, BlockPos pos, Player player, InteractionHand hand,
            ItemStack stack, ItemStack filled, Predicate<BlockState> full, SoundEvent sound) {
        return CauldronInteraction.fillBucket(state, level, pos, player, hand, stack, filled, full, sound);
    }

    /** Vanilla's emptying of a bucket into a cauldron, which becomes {@code into}. */
    public static InteractionResult emptyBucket(Level level, BlockPos pos, Player player, InteractionHand hand, ItemStack stack,
            BlockState into, SoundEvent sound) {
        return CauldronInteraction.emptyBucket(level, pos, player, hand, stack, into, sound);
    }
}
