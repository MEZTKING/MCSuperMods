package dev.mcsupermods.runtime.gametest;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.Item;
import net.neoforged.neoforge.capabilities.Capabilities;
import net.neoforged.neoforge.transfer.ResourceHandler;
import net.neoforged.neoforge.transfer.item.ItemResource;
import net.neoforged.neoforge.transfer.transaction.Transaction;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): items moved into a block through the loader's item transfer, as
 * other mods' pipes move them. NeoForge: the block's item capability, one transaction.
 */
final class TestTransfer {
    private TestTransfer() {}

    /**
     * Inserts up to {@code count} of {@code item} into the block at {@code pos} from {@code side}, kept only when
     * {@code commit}; the number inserted, or null when the loader finds no item storage there.
     */
    static Long insert(ServerLevel level, BlockPos pos, Direction side, Item item, int count, boolean commit) {
        ResourceHandler<ItemResource> handler = level.getCapability(Capabilities.Item.BLOCK, pos, side);
        if (handler == null) {
            return null;
        }
        try (Transaction tx = Transaction.openRoot()) {
            long inserted = handler.insert(ItemResource.of(item), count, tx);
            if (commit) {
                tx.commit();
            }
            return inserted;
        }
    }
}
