package dev.mcsupermods.runtime.registry.fluid;

import dev.mcsupermods.runtime.platform.ModEvents;
import java.util.function.Supplier;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Registry;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.material.FluidState;
import net.minecraft.world.level.pathfinder.PathType;
import net.neoforged.neoforge.common.NeoForgeMod;
import net.neoforged.neoforge.fluids.FluidType;
import net.neoforged.neoforge.registries.NeoForgeRegistries;

/**
 * Loader seam LoaderFluids (ADR 0159 D3; ADR 0099 D1; B1408), NeoForge 26.3: the two fluids of a project liquid as
 * subclasses that name the {@code FluidType} NeoForge asks every mod fluid for (its entity code reads swimming, drowning,
 * pushing and boats from the type, where Fabric's reads the fluid tags). A water-like fluid takes NeoForge's water type and
 * a lava-like one its lava type, so entities treat them as vanilla's water and lava, as the fluid tags make them on
 * Fabric; a fluid that behaves like neither takes one inert type of the runtime's own, {@value #INERT}, which nobody
 * swims in, drowns in or is pushed by. Whether a flowing fluid becomes a source stays the shared fluid's own rule
 * ({@code canConvertToSource(ServerLevel)}), not the type's.
 */
final class LoaderFluids {
    private LoaderFluids() {}

    /** The runtime's inert fluid type. */
    static final String INERT = "msm_runtime:inert";

    private static FluidType inert;

    /** The still (source) fluid. */
    static MsmFluid source(FluidDefinition definition, MsmFluid.Pair pair, Supplier<Block> block, Supplier<Item> bucket) {
        Supplier<FluidType> type = type(definition);
        return new MsmFluid(definition, pair, block, bucket) {
            @Override
            public FluidType getFluidType() {
                return type.get();
            }

            @Override
            public boolean canConvertToSource(FluidState state, ServerLevel level, BlockPos pos) {
                return canConvertToSource(level);
            }
        };
    }

    /** The flowing fluid. */
    static MsmFlowingFluid flowing(FluidDefinition definition, MsmFluid.Pair pair, Supplier<Block> block, Supplier<Item> bucket) {
        Supplier<FluidType> type = type(definition);
        return new MsmFlowingFluid(definition, pair, block, bucket) {
            @Override
            public FluidType getFluidType() {
                return type.get();
            }

            @Override
            public boolean canConvertToSource(FluidState state, ServerLevel level, BlockPos pos) {
                return canConvertToSource(level);
            }
        };
    }

    /** The fluid type of a liquid that behaves as {@code definition} says. */
    private static Supplier<FluidType> type(FluidDefinition definition) {
        return switch (definition.behavesLike()) {
            case WATER -> NeoForgeMod.WATER_TYPE::value;
            case LAVA -> NeoForgeMod.LAVA_TYPE::value;
            case NONE -> {
                registerInert();
                yield () -> inert;
            }
        };
    }

    /** Registers the inert type once, in NeoForge's fluid type registry's turn. */
    private static synchronized void registerInert() {
        if (inert != null) {
            return;
        }
        inert = new FluidType(FluidType.Properties.create()
                .descriptionId("fluid_type.msm_runtime.inert")
                .canSwim(false)
                .canDrown(false)
                .canPushEntity(false)
                .canExtinguish(false)
                .canHydrate(false)
                .supportsBoating(false)
                .pathType(PathType.BLOCKED)
                .adjacentPathType(null)
                .motionScale(0.0));
        FluidType type = inert;
        ModEvents.whenRegistering(NeoForgeRegistries.Keys.FLUID_TYPES,
                () -> Registry.register(NeoForgeRegistries.FLUID_TYPES, Identifier.parse(INERT), type));
    }
}
