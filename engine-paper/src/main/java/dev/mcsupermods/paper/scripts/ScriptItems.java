package dev.mcsupermods.paper.scripts;

import java.util.Map;
import org.bukkit.Material;
import org.bukkit.Registry;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.PlayerInventory;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;

/**
 * Items for the script host: item ids, {@code ItemSpec} arguments, equipment slot names and {@code Inventory}. An item
 * with data components ({@code { id, components }}) is the Fabric runtime's: here it is a {@code TypeError} naming it
 * (the Rules compiler never writes one).
 */
final class ScriptItems {
    private ScriptItems() {}

    /** An item and how many of it; the count may be over the item's stack size. */
    record Spec(Material item, int count) {}

    /** The equipment slot names of the API. */
    static final Map<String, EquipmentSlot> EQUIPMENT = Map.of(
            "mainhand", EquipmentSlot.HAND, "offhand", EquipmentSlot.OFF_HAND, "head", EquipmentSlot.HEAD,
            "chest", EquipmentSlot.CHEST, "legs", EquipmentSlot.LEGS, "feet", EquipmentSlot.FEET);

    /** {@code Inventory}: over a player; slots 0 to 35, then the armour and the off hand, as the game orders them. */
    static final ScriptType INVENTORY = ScriptType.of("Inventory")
            .method("count", 1, 1, org.bukkit.entity.Player.class, (api, p, args) -> {
                Material item = item(ScriptValues.string(args, 0, "item"));
                long total = 0;
                for (ItemStack stack : p.getInventory().getContents()) {
                    if (stack != null && stack.getType() == item) {
                        total += stack.getAmount();
                    }
                }
                return (double) total;
            })
            .method("remove", 1, 2, org.bukkit.entity.Player.class, (api, p, args) -> {
                Material item = item(ScriptValues.string(args, 0, "item"));
                long want = ScriptValues.present(args, 1) ? (long) Math.max(0, Math.floor(ScriptValues.number(args, 1, "count")))
                        : Long.MAX_VALUE;
                PlayerInventory inventory = p.getInventory();
                ItemStack[] contents = inventory.getContents();
                long removed = 0;
                for (int slot = 0; slot < contents.length && removed < want; slot++) {
                    ItemStack stack = contents[slot];
                    if (stack == null || stack.getType() != item) {
                        continue;
                    }
                    int take = (int) Math.min(stack.getAmount(), want - removed);
                    if (take >= stack.getAmount()) {
                        inventory.setItem(slot, null);
                    } else {
                        ItemStack rest = stack.clone();
                        rest.setAmount(stack.getAmount() - take);
                        inventory.setItem(slot, rest);
                    }
                    removed += take;
                }
                return (double) removed;
            });

    /** An equipment slot name; any other value is a {@code RangeError}. */
    static EquipmentSlot equipmentSlot(Object[] args, int i) {
        Object v = i < args.length ? args[i] : null;
        EquipmentSlot slot = v instanceof CharSequence s ? EQUIPMENT.get(s.toString()) : null;
        if (slot == null) {
            String shown = v instanceof CharSequence s ? "'" + s + "'" : v == null ? "undefined" : Context.toString(v);
            throw ScriptValues.rangeError("slot " + shown + " is not one of mainhand, offhand, head, chest, legs, feet");
        }
        return slot;
    }

    /** An item by id; an unknown or invalid id is a {@code TypeError}. */
    static Material item(String id) {
        Material material = Registry.MATERIAL.get(ScriptValues.id(id, "item"));
        if (material == null || !material.isItem() || material.isAir()) {
            throw ScriptRuntime.typeError("unknown item '" + id + "'");
        }
        return material;
    }

    /** The {@code ItemSpec} argument {@code i}: an item id, or {@code { id, count? }}; the count is at least 1. */
    static Spec spec(Object[] args, int i) {
        if (!ScriptValues.present(args, i)) {
            throw ScriptRuntime.typeError("item is missing");
        }
        Object v = args[i];
        if (v instanceof CharSequence) {
            return new Spec(item(v.toString()), 1);
        }
        if (!(v instanceof Scriptable spec) || v instanceof HostObject) {
            throw ScriptRuntime.typeError("item must be an item id or { id, count? }");
        }
        Object idValue = ScriptValues.member(spec, "id");
        if (idValue == null) {
            throw ScriptRuntime.typeError("item.id is missing");
        }
        if (ScriptValues.member(spec, "components") != null) {
            throw ScriptRuntime.typeError("item.components needs MSM's Fabric mod; a Paper server takes an item id and a count");
        }
        int count = (int) Math.max(1, Math.min(Integer.MAX_VALUE, Math.floor(ScriptValues.numberMember(spec, "count", 1))));
        return new Spec(item(Context.toString(idValue)), count);
    }
}
