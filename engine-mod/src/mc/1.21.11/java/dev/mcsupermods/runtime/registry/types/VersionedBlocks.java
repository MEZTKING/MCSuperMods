package dev.mcsupermods.runtime.registry.types;

import com.mojang.serialization.MapCodec;
import dev.mcsupermods.runtime.MsmRuntime;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.tags.TagKey;
import net.minecraft.util.RandomSource;
import net.minecraft.world.item.DyeColor;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.block.AttachedStemBlock;
import net.minecraft.world.level.block.BambooStalkBlock;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.BigDripleafBlock;
import net.minecraft.world.level.block.BigDripleafStemBlock;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.GlowLichenBlock;
import net.minecraft.world.level.block.GrowingPlantBodyBlock;
import net.minecraft.world.level.block.GrowingPlantHeadBlock;
import net.minecraft.world.level.block.KelpBlock;
import net.minecraft.world.level.block.KelpPlantBlock;
import net.minecraft.world.level.block.SeaPickleBlock;
import net.minecraft.world.level.block.SmallDripleafBlock;
import net.minecraft.world.level.block.StemBlock;
import net.minecraft.world.level.block.TallFlowerBlock;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.shapes.VoxelShape;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the vanilla block classes the block families extend, with the members whose
 * signatures differ between versions turned into version-free hooks, so the shared subclasses override only the hooks.
 * Each family class extends the base named after its vanilla class.
 *
 * <ul>
 *   <li>Bone meal ({@code BonemealableBlock}): {@code canBonemeal}, {@code bonemealSucceeds} and {@code bonemeal}
 *       (named alike on each base) default to vanilla's and carry a {@link Bonemeal}. 1.21.11: vanilla's methods take
 *       no source (checked with {@code javap}, 2026-12-16), so the {@link Bonemeal} holds nothing;
 *       {@code GrowingPlantHeadBlock} and {@code GrowingPlantBodyBlock} also declare an abstract {@code codec()},
 *       answered with a codec of the block itself.
 *   <li>Beds: {@link Bed} takes whether the bed uses the straw bed rule. 1.21.11: beds have no environment attribute of
 *       their own and there is no straw bed rule (checked with {@code javap}, 2026-12-16), so a bed with the rule
 *       {@code straw_bed} uses vanilla's bed rule and says so in one warning. A 1.21.11 bed is an {@code EntityBlock}
 *       whose {@code BedBlockEntity} only draws vanilla's coloured bed and is valid in vanilla's beds alone (26.x beds
 *       have no block entity); a project bed makes none, so it is drawn by its own model as on 26.x.
 *   <li>Stems: {@link Stem} and {@link AttachedStem} take the soil tags. 1.21.11: vanilla's constructors take no tags
 *       (checked with {@code javap}, 2026-12-16); the stem and its attached form stand on blocks of {@code soil}
 *       through {@code mayPlaceOn}, and the fruit grows where 1.21.11's own stem rule allows ({@code fruit_soil} is not
 *       read).
 * </ul>
 */
public final class VersionedBlocks {
    private VersionedBlocks() {}

    /** One use of bone meal; 1.21.11 tells no source apart. */
    public static final class Bonemeal {
        static final Bonemeal ANY = new Bonemeal();

        private Bonemeal() {}
    }

    /** Vanilla's {@link BambooStalkBlock}. */
    public abstract static class Bamboo extends BambooStalkBlock {
        protected Bamboo(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code BambooStalkBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link BigDripleafBlock}. */
    public abstract static class BigDripleaf extends BigDripleafBlock {
        protected BigDripleaf(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code BigDripleafBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link BigDripleafStemBlock}. */
    public abstract static class DripleafStem extends BigDripleafStemBlock {
        protected DripleafStem(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code BigDripleafStemBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link SmallDripleafBlock}. */
    public abstract static class SmallDripleaf extends SmallDripleafBlock {
        protected SmallDripleaf(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code SmallDripleafBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link GrowingPlantHeadBlock}. */
    public abstract static class GrowingPlantHead extends GrowingPlantHeadBlock {
        protected GrowingPlantHead(Properties props, Direction growthDirection, VoxelShape shape, boolean scheduleFluidTicks, double growPerTickProbability) {
            super(props, growthDirection, shape, scheduleFluidTicks, growPerTickProbability);
        }

        /** Whether bone meal works here; vanilla's {@code GrowingPlantHeadBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        protected MapCodec<? extends GrowingPlantHeadBlock> codec() {
            return MapCodec.unit(this);
        }
    }

    /** Vanilla's {@link GrowingPlantBodyBlock}. */
    public abstract static class GrowingPlantBody extends GrowingPlantBodyBlock {
        protected GrowingPlantBody(Properties props, Direction growthDirection, VoxelShape shape, boolean scheduleFluidTicks) {
            super(props, growthDirection, shape, scheduleFluidTicks);
        }

        /** Whether bone meal works here; vanilla's {@code GrowingPlantBodyBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        protected MapCodec<? extends GrowingPlantBodyBlock> codec() {
            return MapCodec.unit(this);
        }
    }

    /** Vanilla's {@link KelpBlock}. */
    public abstract static class Kelp extends KelpBlock {
        protected Kelp(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code KelpBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link KelpPlantBlock}. */
    public abstract static class KelpPlant extends KelpPlantBlock {
        protected KelpPlant(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code KelpPlantBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link GlowLichenBlock}. */
    public abstract static class GlowLichen extends GlowLichenBlock {
        protected GlowLichen(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code GlowLichenBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link SeaPickleBlock}. */
    public abstract static class SeaPickle extends SeaPickleBlock {
        protected SeaPickle(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code SeaPickleBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link TallFlowerBlock}. */
    public abstract static class TallFlower extends TallFlowerBlock {
        protected TallFlower(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code TallFlowerBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state);
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state);
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state);
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state) {
            return canBonemeal(level, pos, state, Bonemeal.ANY);
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state) {
            return bonemealSucceeds(level, random, pos, state, Bonemeal.ANY);
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
            bonemeal(level, random, pos, state, Bonemeal.ANY);
        }
    }

    /** Vanilla's {@link BedBlock} without its block entity; the straw bed rule is not on 1.21.11 (one warning). */
    public abstract static class Bed extends BedBlock {
        private static boolean strawWarned;

        protected Bed(Identifier id, DyeColor colour, boolean strawRule, Properties props) {
            super(colour, props);
            if (strawRule && !strawWarned) {
                strawWarned = true;
                MsmRuntime.LOGGER.warn("[{}] {}: rule straw_bed is not in Minecraft 1.21.11 (it came with 26.x); the bed uses vanilla's "
                        + "bed rule", MsmRuntime.MOD_ID, id);
            }
        }

        /** None: vanilla's {@code BedBlockEntity} would draw a vanilla bed over the project's model. */
        @Override
        public BlockEntity newBlockEntity(BlockPos pos, BlockState state) {
            return null;
        }
    }

    /** Vanilla's {@link StemBlock}, standing on blocks of {@code soil}. */
    public abstract static class Stem extends StemBlock {
        private final TagKey<Block> soil;

        protected Stem(ResourceKey<Block> fruit, ResourceKey<Block> attached, ResourceKey<Item> seed, TagKey<Block> soil,
                TagKey<Block> fruitSoil, Properties props) {
            super(fruit, attached, seed, props);
            this.soil = soil;
        }

        @Override
        protected boolean mayPlaceOn(BlockState state, BlockGetter level, BlockPos pos) {
            return state.is(soil);
        }
    }

    /** Vanilla's {@link AttachedStemBlock}, standing on blocks of {@code soil}. */
    public abstract static class AttachedStem extends AttachedStemBlock {
        private final TagKey<Block> soil;

        protected AttachedStem(ResourceKey<Block> stem, ResourceKey<Block> fruit, ResourceKey<Item> seed, TagKey<Block> soil, Properties props) {
            super(stem, fruit, seed, props);
            this.soil = soil;
        }

        @Override
        protected boolean mayPlaceOn(BlockState state, BlockGetter level, BlockPos pos) {
            return state.is(soil);
        }
    }
}
