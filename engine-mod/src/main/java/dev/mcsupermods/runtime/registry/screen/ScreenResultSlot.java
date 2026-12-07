package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.machine.MsmMachineBlockEntity;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;

/**
 * An {@code output} slot of a screen of our own (ADR 0142 D2): nothing can be put in; taking from it counts the items
 * taken, runs the item's own crafted triggers ({@code ItemStack.onCraftedBy}) and pays the machine's stored experience
 * to the taker, as {@code MsmMachineResultSlot} does for the furnace menu.
 */
public class ScreenResultSlot extends ScreenSlot {
    private final Player taker;
    private int removeCount;

    public ScreenResultSlot(Player taker, Container container, int index, int x, int y) {
        super(container, index, x, y, SlotRole.OUTPUT);
        this.taker = taker;
    }

    @Override
    public boolean mayPlace(ItemStack stack) {
        return false;
    }

    @Override
    public ItemStack remove(int amount) {
        if (hasItem()) {
            removeCount += Math.min(amount, getItem().getCount());
        }
        return super.remove(amount);
    }

    @Override
    public void onTake(Player player, ItemStack stack) {
        checkTakeAchievements(stack);
        super.onTake(player, stack);
    }

    /** {@code amount} items of {@code stack} moved out by a shift-click: counted and their triggers run at once. */
    void quickTaken(ItemStack stack, int amount) {
        onQuickCraft(stack, amount);
    }

    @Override
    protected void onQuickCraft(ItemStack stack, int amount) {
        removeCount += amount;
        checkTakeAchievements(stack);
    }

    @Override
    protected void checkTakeAchievements(ItemStack stack) {
        stack.onCraftedBy(taker, removeCount);
        if (taker instanceof ServerPlayer player && container instanceof MsmMachineBlockEntity machine) {
            machine.payExperience(player);
        }
        removeCount = 0;
    }
}
