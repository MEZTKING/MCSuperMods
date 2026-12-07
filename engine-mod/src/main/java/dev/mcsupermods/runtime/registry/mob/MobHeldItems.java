package dev.mcsupermods.runtime.registry.mob;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.mojang.serialization.DataResult;
import com.mojang.serialization.JsonOps;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.registry.MsmMob;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.core.HolderLookup;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.RegistryOps;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.item.ItemStack;

/**
 * Items in a mob's hands at spawn, ADR 0142 D6 ({@code msm:held_items}). {@link #equip} runs from
 * {@code MobDriver.finalizeSpawn} (a natural, egg, spawner or command spawn; never when a saved mob loads, which keeps
 * what it holds): each named item goes into vanilla's main-hand or off-hand equipment slot and both hands take the
 * component's {@code drop_chance} as vanilla's per-slot drop chance, so vanilla's death loot drops them (a chance of 1
 * always, 0 never; vanilla wears an item that can wear out as it drops, and on 26.4, not 26.3, one worn all the way
 * through, about one time in 40, drops nothing). A mob with held items is right-handed (vanilla makes about one mob in twenty left-handed at spawn), so
 * {@code hands.right} always shows the main-hand item, as the format says. {@code /item replace entity} keeps working.
 *
 * <p>Items are vanilla's item stack form ({@code id}, {@code count}, {@code components}) decoded with
 * {@link ItemStack#CODEC} over the level's registries; an unknown item or a component that does not decode leaves that
 * hand empty and logs one error per definition and hand.
 */
public final class MobHeldItems {
    /** Definition and hand pairs already reported, so a broken item is logged once a game. */
    private static final Set<String> REPORTED = ConcurrentHashMap.newKeySet();

    private MobHeldItems() {}

    /** Gives {@code mob} its {@code msm:held_items}; nothing without the component. */
    public static void equip(MsmMob mob, EntityDefinition definition, HolderLookup.Provider registries) {
        if (definition == null) {
            return;
        }
        Optional<ClientComponents.HeldItems> held = definition.components().heldItems();
        if (held.isEmpty()) {
            return;
        }
        Mob body = mob.asMob();
        ClientComponents.HeldItems items = held.get();
        items.mainHand().flatMap(spec -> stack(mob.definitionId(), "main_hand", spec, registries))
                .ifPresent(stack -> body.setItemSlot(EquipmentSlot.MAINHAND, stack));
        items.offHand().flatMap(spec -> stack(mob.definitionId(), "off_hand", spec, registries))
                .ifPresent(stack -> body.setItemSlot(EquipmentSlot.OFFHAND, stack));
        body.setDropChance(EquipmentSlot.MAINHAND, items.dropChance());
        body.setDropChance(EquipmentSlot.OFFHAND, items.dropChance());
        body.setLeftHanded(false);
    }

    /** The stack of one {@code ItemStackSpec}, or empty (logged once) when it does not decode. */
    static Optional<ItemStack> stack(Identifier owner, String hand, ClientComponents.ItemStackSpec spec,
            HolderLookup.Provider registries) {
        JsonObject json = new JsonObject();
        json.addProperty("id", spec.id().toString());
        json.addProperty("count", spec.count());
        if (!spec.components().isEmpty()) {
            JsonObject components = new JsonObject();
            for (Map.Entry<Identifier, JsonElement> entry : spec.components().entrySet()) {
                components.add(entry.getKey().toString(), entry.getValue());
            }
            json.add("components", components);
        }
        DataResult<ItemStack> result = ItemStack.CODEC.parse(RegistryOps.create(JsonOps.INSTANCE, registries), json);
        Optional<ItemStack> stack = result.result().filter(s -> !s.isEmpty());
        if (stack.isEmpty() && REPORTED.add(owner + " " + hand)) {
            String why = result.error().map(e -> e.message()).orElse("the item is empty");
            MsmRuntime.LOGGER.error("[{}] {}: msm:held_items {} '{}' does not make an item ({}); that hand stays empty",
                    MsmRuntime.MOD_ID, owner, hand, spec.id(), why);
        }
        return stack;
    }
}
