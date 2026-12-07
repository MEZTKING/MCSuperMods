package dev.mcsupermods.runtime.gametest.b1000;

import net.minecraft.core.BlockPos;
import net.minecraft.core.HolderLookup;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.game.ClientGamePacketListener;
import net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.storage.ValueInput;
import net.minecraft.world.level.storage.ValueOutput;

/**
 * B1000 spike (CS8): one shown item, saved, sent in the update tag and the update packet; {@link #show} marks it
 * changed and asks the level to send the block update.
 */
public class B1000DisplayBlockEntity extends BlockEntity {
    private ItemStack item = ItemStack.EMPTY;
    /** A server-only value that must never reach the client (the "not shown" slot). */
    private int secret = 7;
    /** Update tags made by {@link #getUpdateTag}, for the test. */
    public int updateTags;

    public B1000DisplayBlockEntity(BlockPos pos, BlockState state) {
        super(B1000Spike.DISPLAY_BE, pos, state);
    }

    public ItemStack item() {
        return item;
    }

    public void show(ItemStack stack) {
        this.item = stack.copy();
        setChanged();
        if (level != null) {
            level.sendBlockUpdated(worldPosition, getBlockState(), getBlockState(), 3);
        }
    }

    @Override
    protected void loadAdditional(ValueInput input) {
        super.loadAdditional(input);
        item = input.read("item", ItemStack.OPTIONAL_CODEC).orElse(ItemStack.EMPTY);
        secret = input.getIntOr("secret", 7);
    }

    @Override
    protected void saveAdditional(ValueOutput output) {
        super.saveAdditional(output);
        output.store("item", ItemStack.OPTIONAL_CODEC, item);
        output.putInt("secret", secret);
    }

    /** Only the shown item, never {@code secret}. */
    @Override
    public CompoundTag getUpdateTag(HolderLookup.Provider registries) {
        updateTags++;
        CompoundTag tag = new CompoundTag();
        tag.store("item", ItemStack.OPTIONAL_CODEC, registries.createSerializationContext(net.minecraft.nbt.NbtOps.INSTANCE), item);
        return tag;
    }

    @Override
    public Packet<ClientGamePacketListener> getUpdatePacket() {
        return ClientboundBlockEntityDataPacket.create(this);
    }
}
