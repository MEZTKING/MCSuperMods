package dev.mcsupermods.runtime.registry;

import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStackTemplate;
import net.minecraft.world.item.component.UseRemainder;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the item stacks that vanilla keeps as templates on 26.x and as plain stacks
 * on older versions. 26.x: {@link ItemStackTemplate}.
 */
public final class ItemStackTemplates {
    private ItemStackTemplates() {}

    /** A {@code use_remainder} of one {@code item}. */
    public static UseRemainder useRemainder(Item item) {
        return new UseRemainder(new ItemStackTemplate(item));
    }
}
