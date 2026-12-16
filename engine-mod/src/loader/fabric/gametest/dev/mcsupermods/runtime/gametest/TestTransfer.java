package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.transfer.v1.item.ItemStorage;
import net.fabricmc.fabric.api.transfer.v1.item.ItemVariant;
import net.fabricmc.fabric.api.transfer.v1.storage.Storage;
import net.fabricmc.fabric.api.transfer.v1.transaction.Transaction;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.Item;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1405): items moved into a block through the loader's item transfer, as
 * other mods' pipes move them. Fabric: the transfer API's sided item storage in one transaction.
 */
final class TestTransfer {
    private TestTransfer() {}

    /**
     * Inserts up to {@code count} of {@code item} into the block at {@code pos} from {@code side}, kept only when
     * {@code commit}; the number inserted, or null when the loader finds no item storage there.
     */
    static Long insert(ServerLevel level, BlockPos pos, Direction side, Item item, int count, boolean commit) {
        Storage<ItemVariant> storage = ItemStorage.SIDED.find(level, pos, side);
        if (storage == null) {
            return null;
        }
        try (Transaction tx = Transaction.openOuter()) {
            long inserted = storage.insert(ItemVariant.of(item), count, tx);
            if (commit) {
                tx.commit();
            }
            return inserted;
        }
    }
}
