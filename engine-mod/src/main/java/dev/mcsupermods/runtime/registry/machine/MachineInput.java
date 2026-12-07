package dev.mcsupermods.runtime.registry.machine;

import java.util.List;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.RecipeInput;

/** The input of a machine recipe (ADR 0075 D2, ADR 0142 D3): the input slots' stacks in order, with their counts. */
public record MachineInput(List<ItemStack> items) implements RecipeInput {
    public MachineInput {
        items = List.copyOf(items);
    }

    /** The input of a machine with one input slot. */
    public MachineInput(ItemStack item) {
        this(List.of(item));
    }

    @Override
    public ItemStack getItem(int index) {
        if (index < 0 || index >= items.size()) {
            throw new IllegalArgumentException("a machine input has " + items.size() + " slot(s), not " + index);
        }
        return items.get(index);
    }

    @Override
    public int size() {
        return items.size();
    }
}
