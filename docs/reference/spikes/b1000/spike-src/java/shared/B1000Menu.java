package dev.mcsupermods.runtime.gametest.b1000;

import net.minecraft.world.Container;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerData;
import net.minecraft.world.inventory.SimpleContainerData;
import net.minecraft.world.item.ItemStack;

/**
 * B1000 spike (CS1, CS3, CS6): a menu of the extended menu type with {@code slots} block slots in a row (roles by
 * index: input, input, fuel, output, then storage), the player's inventory, and {@link #DATA} data values (more
 * than the furnace's four, to see what reaches the client).
 */
public class B1000Menu extends AbstractContainerMenu {
    public static final int DATA = 8;
    public static final String[] ROLES = {"input", "input", "fuel", "output"};

    public final B1000Spike.Opening opening;
    public final Container container;
    public final ContainerData data;

    public B1000Menu(int syncId, Inventory inventory, B1000Spike.Opening opening, Container container, ContainerData data) {
        super(B1000Spike.MENU, syncId);
        this.opening = opening;
        this.container = container;
        this.data = data;
        for (int i = 0; i < opening.slots(); i++) {
            String role = i < ROLES.length ? ROLES[i] : "storage";
            addSlot(B1000Seams.slot(container, i, 8 + 18 * i, 18, role));
        }
        for (int row = 0; row < 3; row++) {
            for (int col = 0; col < 9; col++) {
                addSlot(B1000Seams.slot(inventory, col + row * 9 + 9, 8 + col * 18, 84 + row * 18, "inventory"));
            }
        }
        for (int col = 0; col < 9; col++) {
            addSlot(B1000Seams.slot(inventory, col, 8 + col * 18, 142, "hotbar"));
        }
        addDataSlots(data);
    }

    /** The client's menu, made by the extended menu type from the opening data alone. */
    public static B1000Menu client(int syncId, Inventory inventory, B1000Spike.Opening opening) {
        return new B1000Menu(syncId, inventory, opening, new SimpleContainer(opening.slots()), new SimpleContainerData(DATA));
    }

    @Override
    public ItemStack quickMoveStack(Player player, int index) {
        return ItemStack.EMPTY;
    }

    @Override
    public boolean stillValid(Player player) {
        return true;
    }
}
