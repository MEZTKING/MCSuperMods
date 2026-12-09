package dev.mcsupermods.paper.scripts;

import org.bukkit.inventory.ItemStack;

/** {@code ItemRef}: an item stack at the time it was read; a snapshot. */
record ItemRef(String id) {
    static final ScriptType TYPE = ScriptType.of("ItemRef")
            .constant("id", ItemRef.class, (api, i) -> i.id);

    /** The stack's item, or null for an empty stack. */
    static ItemRef of(ItemStack stack) {
        return stack == null || stack.isEmpty() ? null : new ItemRef(stack.getType().getKey().toString());
    }
}
