package dev.mcsupermods.runtime.registry.fluid;

import java.util.function.Supplier;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.Block;

/**
 * Loader seam LoaderFluids (ADR 0159 D3; B1408), Fabric 1.21.11 (B1417, as 26.3): the two fluids of a project liquid as
 * they are, since Fabric needs nothing more of a fluid (NeoForge's seam gives them its fluid type).
 */
final class LoaderFluids {
    private LoaderFluids() {}

    /** The still (source) fluid. */
    static MsmFluid source(FluidDefinition definition, MsmFluid.Pair pair, Supplier<Block> block, Supplier<Item> bucket) {
        return new MsmFluid(definition, pair, block, bucket);
    }

    /** The flowing fluid. */
    static MsmFlowingFluid flowing(FluidDefinition definition, MsmFluid.Pair pair, Supplier<Block> block, Supplier<Item> bucket) {
        return new MsmFlowingFluid(definition, pair, block, bucket);
    }
}
