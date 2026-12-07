// Copied by MCSuperMods from its runtime (msm_runtime 1.5.26; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.registry.display;

import java.util.Arrays;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.NonNullList;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.ProblemReporter;
import net.minecraft.world.Container;
import net.minecraft.world.ContainerHelper;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.storage.TagValueOutput;

/**
 * What a container's or machine's block entity sends of its shown slots (ADR 0142 D4, audit section 2.3; B1000 CS8):
 * one per block entity whose block shows items, {@code null} otherwise.
 *
 * <ul>
 *   <li>{@link #updateTag} is the block entity's update tag: the shown slots, and only those, in
 *       {@code ContainerHelper}'s {@code Items} shape, so the client's own {@code loadAdditional} reads them into its
 *       copy and every other slot stays empty there. Vanilla sends it with the chunk and in the update packet.</li>
 *   <li>{@link #changed} is called after the block entity's contents may have changed (its {@code setChanged}, a
 *       machine's tick): when a shown slot holds another item, other components or became empty or filled since the last
 *       send, it asks the level to send the block update; vanilla's chunk holder sends the update packet with the next
 *       broadcast, so a block sends at most once a tick however often it changes. A count change alone sends nothing
 *       (the display draws one item whatever the count). The last-sent copies start empty, so a block loaded with items
 *       sends them once at its first change, beside the chunk's own copy.</li>
 * </ul>
 */
public final class DisplaySync {
    private final int[] slots;
    private final ItemStack[] sent;

    private DisplaySync(int[] slots) {
        this.slots = slots;
        this.sent = new ItemStack[slots.length];
        Arrays.fill(sent, ItemStack.EMPTY);
    }

    /** The sync of a block entity of {@code state}'s block, or {@code null} when that block shows no items. */
    public static DisplaySync of(BlockState state) {
        return of(state.getBlock());
    }

    /** The sync of a block entity of {@code block}, or {@code null} when it shows no items. */
    public static DisplaySync of(Block block) {
        return BlockDisplays.of(block).map(BlockDisplays.Entry::slots).filter(s -> s.length > 0).map(DisplaySync::new).orElse(null);
    }

    /** The shown slots. */
    public int[] slots() {
        return slots.clone();
    }

    /** Sends the block update when a shown slot of {@code container} (the block entity itself) changed since the last send. */
    public void changed(BlockEntity blockEntity, Container container) {
        if (!(blockEntity.getLevel() instanceof ServerLevel level) || blockEntity.isRemoved()) {
            return;
        }
        boolean differs = false;
        for (int i = 0; i < slots.length; i++) {
            ItemStack now = slots[i] < container.getContainerSize() ? container.getItem(slots[i]) : ItemStack.EMPTY;
            if (!ItemStack.isSameItemSameComponents(sent[i], now)) {
                differs = true;
                sent[i] = now.copy();
            }
        }
        if (differs) {
            BlockState state = blockEntity.getBlockState();
            level.sendBlockUpdated(blockEntity.getBlockPos(), state, state, Block.UPDATE_CLIENTS);
        }
    }

    /** The update tag: the shown slots of {@code container} in the {@code Items} shape, nothing else. */
    public CompoundTag updateTag(Container container, HolderLookup.Provider registries) {
        NonNullList<ItemStack> shown = NonNullList.withSize(container.getContainerSize(), ItemStack.EMPTY);
        for (int slot : slots) {
            if (slot < shown.size()) {
                shown.set(slot, container.getItem(slot));
            }
        }
        TagValueOutput output = TagValueOutput.createWithContext(ProblemReporter.DISCARDING, registries);
        ContainerHelper.saveAllItems(output, shown, true);
        return output.buildResult();
    }
}
