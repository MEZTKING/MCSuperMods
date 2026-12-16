package dev.mcsupermods.runtime.registry.container;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.Container;
import net.minecraft.world.WorldlyContainer;
import net.minecraft.world.WorldlyContainerHolder;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.neoforged.neoforge.capabilities.Capabilities;
import net.neoforged.neoforge.capabilities.RegisterCapabilitiesEvent;
import net.neoforged.neoforge.transfer.ResourceHandler;
import net.neoforged.neoforge.transfer.item.ItemResource;
import net.neoforged.neoforge.transfer.item.VanillaContainerWrapper;
import net.neoforged.neoforge.transfer.item.WorldlyContainerWrapper;

/**
 * NeoForge only (ADR 0159 D3; B1410): the item capability of the runtime's containers, machines and chests, so other mods'
 * pipes move items in and out as vanilla's hopper does. Fabric's item transfer wraps any container block entity by itself
 * (ADR 0074 F19); NeoForge's has no such fallback and finds no item storage in a block that registers none, which the
 * GameTest {@code MsmContainerGameTest.fabricItemTransferUsesTheHopperFaces} saw. The order is Fabric's: a block that
 * hands out its container ({@link WorldlyContainerHolder}, a double chest's two halves), else the block entity's
 * container; from a side, through the hopper faces of a {@link WorldlyContainer}.
 */
public final class ContainerCapabilities {
    private ContainerCapabilities() {}

    /** Registers the capability for every block of the runtime with a container (the registries are frozen by now). */
    public static void register(RegisterCapabilitiesEvent event) {
        List<Block> blocks = new ArrayList<>();
        for (Block block : BuiltInRegistries.BLOCK) {
            if (block instanceof MsmContainerBlock || block instanceof MsmDoubleChestBlock) {
                blocks.add(block);
            }
        }
        if (!blocks.isEmpty()) {
            event.registerBlock(Capabilities.Item.BLOCK, ContainerCapabilities::handler, blocks.toArray(Block[]::new));
        }
    }

    private static ResourceHandler<ItemResource> handler(Level level, BlockPos pos, BlockState state, BlockEntity entity, Direction side) {
        Container container = state.getBlock() instanceof WorldlyContainerHolder holder ? holder.getContainer(state, level, pos)
                : entity instanceof Container own ? own : null;
        if (container == null) {
            return null;
        }
        return side != null && container instanceof WorldlyContainer worldly ? new WorldlyContainerWrapper(worldly, side)
                : VanillaContainerWrapper.of(container);
    }
}
