package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.SlotFactory;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Predicate;
import net.minecraft.core.component.DataComponents;
import net.minecraft.resources.Identifier;
import net.minecraft.world.Container;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerData;
import net.minecraft.world.inventory.SimpleContainerData;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;

/**
 * The menu of a container's or machine's own screen (ADR 0142 D2), the menu type {@code msm_runtime:screen}: the
 * screen's slots in the order written, then the player's 27 and 9 unless {@code player_inventory} is {@code false}
 * ({@link ScreenLayout}), each made through the {@code SlotFactory} seam with its role, and the furnace's four data
 * values (a machine's {@code MachineData}; zeros for a container). Shift-click follows {@link QuickMoveOrder}; a menu of
 * our own has no recipe book (B1000 CL5). {@code stillValid} is the block entity's (vanilla's distance check).
 *
 * <p>The client builds the same slots from the opening data ({@link ScreenOpening}) and the screen definition it loaded
 * at start-up; the server's rules (recipes, a locked or per-player container) are the server's, and the client's guess
 * is corrected by the server (limit C10).
 */
public class MsmScreenMenu extends AbstractContainerMenu {
    /** The data values: lit time, lit duration, progress, total time (the furnace's order). */
    public static final int DATA_VALUES = 4;

    private final Identifier screenId;
    private final Optional<ScreenDefinition> screen;
    private final Container container;
    private final ContainerData data;
    private final List<SlotRole> roles = new ArrayList<>();
    private final Predicate<ItemStack> takenByInput;

    MsmScreenMenu(int id, Inventory inventory, Container container, Identifier screenId, Optional<ScreenDefinition> screen,
            List<ScreenLayout.MenuSlot> slots, ContainerData data, Predicate<ItemStack> takenByInput) {
        super(MsmScreens.menuType(), id);
        this.screenId = screenId;
        this.screen = screen;
        this.container = container;
        this.data = data;
        this.takenByInput = takenByInput;
        Player player = inventory.player;
        for (ScreenLayout.MenuSlot slot : slots) {
            Slot made;
            if (slot.player()) {
                made = SlotFactory.create(inventory, slot.index(), slot.x(), slot.y(), slot.role());
            } else if (slot.role() == SlotRole.OUTPUT) {
                made = SlotFactory.create((c, index, x, y, role) -> new ScreenResultSlot(player, c, index, x, y), container,
                        slot.index(), slot.x(), slot.y(), slot.role());
            } else {
                made = SlotFactory.create(ScreenSlot::new, container, slot.index(), slot.x(), slot.y(), slot.role());
            }
            addSlot(made);
            roles.add(slot.role());
        }
        checkContainerDataCount(data, DATA_VALUES);
        addDataSlots(data);
        container.startOpen(player);
    }

    /**
     * The client's menu from the opening data: the screen it loaded at start-up, or, when it has none of that id (the
     * jars differ), one storage slot per block slot and the player's slots where vanilla puts them.
     */
    static MsmScreenMenu client(int id, Inventory inventory, ScreenOpening opening) {
        SimpleContainer container = new SimpleContainer(Math.max(1, opening.slots()));
        Optional<ScreenDefinition> screen = Optional.ofNullable(ScreenDefinition.loaded().get(opening.screen()));
        List<ScreenLayout.MenuSlot> slots = new ArrayList<>();
        if (screen.isPresent()) {
            for (ScreenLayout.MenuSlot slot : ScreenLayout.slots(screen.get())) {
                if (slot.player() || slot.index() < container.getContainerSize()) {
                    slots.add(slot);
                }
            }
        } else {
            MsmRuntime.LOGGER.warn("[{}] the server opened the screen {}, which this game did not load; its slots are shown"
                    + " in a row", MsmRuntime.MOD_ID, opening.screen());
            for (int i = 0; i < container.getContainerSize(); i++) {
                slots.add(new ScreenLayout.MenuSlot(SlotRole.STORAGE, i, 8 + (i % 9) * ScreenLayout.SLOT_SIZE, 18 + (i / 9) * ScreenLayout.SLOT_SIZE));
            }
            slots.addAll(ScreenLayout.playerSlots(new ScreenDefinition(ScreenDefinition.Size.DEFAULT, opening.screen(),
                    ScreenDefinition.Title.DEFAULT, ScreenDefinition.Inventory.DEFAULT,
                    List.of(new ScreenDefinition.Slot(ScreenDefinition.SlotRole.STORAGE, 0, 0, 0)), List.of(), List.of())));
        }
        return new MsmScreenMenu(id, inventory, container, opening.screen(), screen, slots, new SimpleContainerData(DATA_VALUES),
                stack -> true);
    }

    /** The screen definition's id. */
    public Identifier screenId() {
        return screenId;
    }

    /** The screen definition; empty on a client that did not load it. */
    public Optional<ScreenDefinition> screen() {
        return screen;
    }

    /** The block's container (on the client a copy the server fills). */
    public Container container() {
        return container;
    }

    /** The role of each menu slot, in order. */
    public List<SlotRole> roles() {
        return List.copyOf(roles);
    }

    /** One of the four data values ({@link #DATA_VALUES}), as the client last received it. */
    public int value(int index) {
        return data.get(index);
    }

    /** The share of the current recipe done, 0 to 1 (a {@code progress} bar). */
    public float progress() {
        int total = data.get(3);
        return total <= 0 ? 0f : Math.clamp((float) data.get(2) / total, 0f, 1f);
    }

    /** The share of the burning fuel left, 0 to 1 (a {@code fuel} bar). */
    public float fuel() {
        int duration = data.get(1);
        return duration <= 0 ? 0f : Math.clamp((float) data.get(0) / duration, 0f, 1f);
    }

    @Override
    public boolean stillValid(Player player) {
        return container.stillValid(player);
    }

    @Override
    public void removed(Player player) {
        super.removed(player);
        container.stopOpen(player);
    }

    /**
     * Moves the stack in slot {@code index} along {@link QuickMoveOrder}: first onto stacks of the same item, then into
     * the first empty slot that takes it. Returns a copy of the stack as it was when anything moved, else empty, which
     * ends vanilla's repeat loop.
     */
    @Override
    public ItemStack quickMoveStack(Player player, int index) {
        if (index < 0 || index >= slots.size()) {
            return ItemStack.EMPTY;
        }
        Slot slot = slots.get(index);
        if (!slot.hasItem()) {
            return ItemStack.EMPTY;
        }
        ItemStack stack = slot.getItem();
        ItemStack original = stack.copy();
        boolean fromBlock = roles.get(index) != SlotRole.PLAYER_INVENTORY && roles.get(index) != SlotRole.PLAYER_HOTBAR;
        boolean taken = !fromBlock && takenByInput.test(stack);
        boolean burns = !fromBlock && stack.has(DataComponents.COOKING_FUEL);
        if (!moveAlong(stack, QuickMoveOrder.targets(roles, index, taken, burns))) {
            return ItemStack.EMPTY;
        }
        if (slot instanceof ScreenResultSlot result) {
            result.quickTaken(original, original.getCount() - stack.getCount());
        }
        if (stack.isEmpty()) {
            slot.set(ItemStack.EMPTY);
        } else {
            slot.setChanged();
        }
        slot.onTake(player, stack);
        return original;
    }

    /** Moves {@code stack} into the slots of {@code order}; true when any of it moved. */
    private boolean moveAlong(ItemStack stack, List<Integer> order) {
        boolean moved = false;
        for (int i : order) {
            if (stack.isEmpty()) {
                return moved;
            }
            Slot target = slots.get(i);
            ItemStack there = target.getItem();
            if (!there.isEmpty() && ItemStack.isSameItemSameComponents(there, stack) && target.mayPlace(stack)) {
                int room = target.getMaxStackSize(there) - there.getCount();
                if (room > 0) {
                    int n = Math.min(room, stack.getCount());
                    there.grow(n);
                    stack.shrink(n);
                    target.setChanged();
                    moved = true;
                }
            }
        }
        if (stack.isEmpty()) {
            return moved;
        }
        for (int i : order) {
            Slot target = slots.get(i);
            if (!target.hasItem() && target.mayPlace(stack)) {
                target.set(stack.split(Math.min(target.getMaxStackSize(stack), stack.getCount())));
                target.setChanged();
                return true;
            }
        }
        return moved;
    }
}
