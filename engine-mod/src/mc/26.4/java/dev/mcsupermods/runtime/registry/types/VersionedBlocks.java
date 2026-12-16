package dev.mcsupermods.runtime.registry.types;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.tags.TagKey;
import net.minecraft.util.RandomSource;
import net.minecraft.world.attribute.BedRule;
import net.minecraft.world.attribute.EnvironmentAttribute;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.item.DyeColor;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.block.AttachedStemBlock;
import net.minecraft.world.level.block.BambooStalkBlock;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.BigDripleafBlock;
import net.minecraft.world.level.block.BigDripleafStemBlock;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.BonemealSource;
import net.minecraft.world.level.block.GlowLichenBlock;
import net.minecraft.world.level.block.GrowingPlantBodyBlock;
import net.minecraft.world.level.block.GrowingPlantHeadBlock;
import net.minecraft.world.level.block.KelpBlock;
import net.minecraft.world.level.block.KelpPlantBlock;
import net.minecraft.world.level.block.SeaPickleBlock;
import net.minecraft.world.level.block.SmallDripleafBlock;
import net.minecraft.world.level.block.StemBlock;
import net.minecraft.world.level.block.TallFlowerBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.shapes.VoxelShape;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the vanilla block classes the block families extend, with the members whose
 * signatures differ between versions turned into version-free hooks, so the shared subclasses override only the hooks.
 * Each family class extends the base named after its vanilla class.
 *
 * <ul>
 *   <li>Bone meal ({@code BonemealableBlock}): {@code canBonemeal}, {@code bonemealSucceeds} and {@code bonemeal}
 *       (named alike on each base) default to vanilla's and carry a {@link Bonemeal}. 26.x: vanilla's methods take a
 *       {@code BonemealSource} (a player or a mob), which the {@link Bonemeal} holds.
 *   <li>Beds: {@link Bed} takes whether the bed uses the straw bed rule. 26.x: {@code getBedEnvironmentAttribute()}
 *       answers {@code gameplay/straw_bed_rule} for it, else vanilla's {@code gameplay/bed_rule}.
 *   <li>Stems: {@link Stem} and {@link AttachedStem} take the soil tags. 26.x: vanilla's constructors take the tags.
 * </ul>
 */
public final class VersionedBlocks {
    private VersionedBlocks() {}

    /** One use of bone meal: vanilla's source (a player's interaction or a mob). */
    public record Bonemeal(BonemealSource source) {}

    /** Vanilla's {@link BambooStalkBlock}. */
    public abstract static class Bamboo extends BambooStalkBlock {
        protected Bamboo(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code BambooStalkBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link BigDripleafBlock}. */
    public abstract static class BigDripleaf extends BigDripleafBlock {
        protected BigDripleaf(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code BigDripleafBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link BigDripleafStemBlock}. */
    public abstract static class DripleafStem extends BigDripleafStemBlock {
        protected DripleafStem(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code BigDripleafStemBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link SmallDripleafBlock}. */
    public abstract static class SmallDripleaf extends SmallDripleafBlock {
        protected SmallDripleaf(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code SmallDripleafBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link GrowingPlantHeadBlock}. */
    public abstract static class GrowingPlantHead extends GrowingPlantHeadBlock {
        protected GrowingPlantHead(Properties props, Direction growthDirection, VoxelShape shape, boolean scheduleFluidTicks, double growPerTickProbability) {
            super(props, growthDirection, shape, scheduleFluidTicks, growPerTickProbability);
        }

        /** Whether bone meal works here; vanilla's {@code GrowingPlantHeadBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link GrowingPlantBodyBlock}. */
    public abstract static class GrowingPlantBody extends GrowingPlantBodyBlock {
        protected GrowingPlantBody(Properties props, Direction growthDirection, VoxelShape shape, boolean scheduleFluidTicks) {
            super(props, growthDirection, shape, scheduleFluidTicks);
        }

        /** Whether bone meal works here; vanilla's {@code GrowingPlantBodyBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link KelpBlock}. */
    public abstract static class Kelp extends KelpBlock {
        protected Kelp(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code KelpBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link KelpPlantBlock}. */
    public abstract static class KelpPlant extends KelpPlantBlock {
        protected KelpPlant(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code KelpPlantBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link GlowLichenBlock}. */
    public abstract static class GlowLichen extends GlowLichenBlock {
        protected GlowLichen(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code GlowLichenBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link SeaPickleBlock}. */
    public abstract static class SeaPickle extends SeaPickleBlock {
        protected SeaPickle(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code SeaPickleBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link TallFlowerBlock}. */
    public abstract static class TallFlower extends TallFlowerBlock {
        protected TallFlower(Properties props) {
            super(props);
        }

        /** Whether bone meal works here; vanilla's {@code TallFlowerBlock} by default. */
        protected boolean canBonemeal(LevelReader level, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isValidBonemealTarget(level, pos, state, bonemeal.source());
        }

        /** Whether this use of bone meal grows the plant; vanilla's by default. */
        protected boolean bonemealSucceeds(Level level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            return super.isBonemealSuccess(level, random, pos, state, bonemeal.source());
        }

        /** Grows the plant; vanilla's by default. */
        protected void bonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, Bonemeal bonemeal) {
            super.performBonemeal(level, random, pos, state, bonemeal.source());
        }

        @Override
        public final boolean isValidBonemealTarget(LevelReader level, BlockPos pos, BlockState state, BonemealSource source) {
            return canBonemeal(level, pos, state, new Bonemeal(source));
        }

        @Override
        public final boolean isBonemealSuccess(Level level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            return bonemealSucceeds(level, random, pos, state, new Bonemeal(source));
        }

        @Override
        public final void performBonemeal(ServerLevel level, RandomSource random, BlockPos pos, BlockState state, BonemealSource source) {
            bonemeal(level, random, pos, state, new Bonemeal(source));
        }
    }

    /** Vanilla's {@link BedBlock} with vanilla's bed rule or, for {@code strawRule}, the straw bed rule. */
    public abstract static class Bed extends BedBlock {
        private final boolean strawRule;

        protected Bed(Identifier id, DyeColor colour, boolean strawRule, Properties props) {
            super(colour, props);
            this.strawRule = strawRule;
        }

        /** {@code gameplay/straw_bed_rule} for {@code rule: "straw_bed"}, else vanilla's bed rule. */
        @Override
        protected EnvironmentAttribute<BedRule> getBedEnvironmentAttribute() {
            return strawRule ? EnvironmentAttributes.STRAW_BED_RULE : super.getBedEnvironmentAttribute();
        }
    }

    /** Vanilla's {@link StemBlock}, standing on blocks of {@code soil}, its fruit on blocks of {@code fruitSoil}. */
    public abstract static class Stem extends StemBlock {
        protected Stem(ResourceKey<Block> fruit, ResourceKey<Block> attached, ResourceKey<Item> seed, TagKey<Block> soil,
                TagKey<Block> fruitSoil, Properties props) {
            super(fruit, attached, seed, soil, fruitSoil, props);
        }
    }

    /** Vanilla's {@link AttachedStemBlock}, standing on blocks of {@code soil}. */
    public abstract static class AttachedStem extends AttachedStemBlock {
        protected AttachedStem(ResourceKey<Block> stem, ResourceKey<Block> fruit, ResourceKey<Item> seed, TagKey<Block> soil, Properties props) {
            super(stem, fruit, seed, soil, props);
        }
    }
}
