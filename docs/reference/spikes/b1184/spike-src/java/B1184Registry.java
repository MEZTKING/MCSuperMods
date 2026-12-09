package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;
import java.util.TreeSet;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.Holder;
import net.minecraft.core.HolderSet;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.ResourceKey;
import net.minecraft.tags.GameEventTags;
import net.minecraft.world.level.gameevent.GameEvent;
import net.minecraft.world.level.gameevent.vibrations.VibrationSystem;

/**
 * R46: the game event registry of the target, read at run time: every event's notification radius, its frequency by
 * the game's public lookup ({@code VibrationSystem.getGameEventFrequency}), its tags; every tag of the game event
 * registry with its members; the block, item and entity type tags whose names speak of vibrations, dampening or
 * occluding; the resonance events by frequency; and the redstone strength the game's public
 * {@code getRedstoneStrengthForDistance} gives by distance for ranges 8 and 16.
 */
public class B1184Registry {
    @GameTest(maxTicks = 200)
    public void registry(GameTestHelper helper) {
        JsonObject root = new JsonObject();
        root.addProperty("target", B1184Probe.target());
        Registry<GameEvent> events = BuiltInRegistries.GAME_EVENT;
        List<String> tagNames = new ArrayList<>();
        TreeMap<String, TreeSet<String>> tags = new TreeMap<>();
        events.getTags().forEach(named -> {
            String name = named.key().location().toString();
            TreeSet<String> members = new TreeSet<>();
            named.stream().forEach(h -> members.add(B1184Probe.id(h)));
            tags.put(name, members);
            tagNames.add(name);
        });
        JsonArray list = new JsonArray();
        TreeMap<String, Holder.Reference<GameEvent>> sorted = new TreeMap<>();
        events.listElements().forEach(h -> sorted.put(B1184Probe.id(h), h));
        for (var e : sorted.entrySet()) {
            Holder.Reference<GameEvent> h = e.getValue();
            JsonObject o = new JsonObject();
            o.addProperty("name", e.getKey());
            o.addProperty("radius", h.value().notificationRadius());
            o.addProperty("frequency", VibrationSystem.getGameEventFrequency(h));
            o.addProperty("vibrations", h.is(GameEventTags.VIBRATIONS));
            o.addProperty("ignoreSneaking", h.is(GameEventTags.IGNORE_VIBRATIONS_SNEAKING));
            o.addProperty("warden", h.is(GameEventTags.WARDEN_CAN_LISTEN));
            o.addProperty("shrieker", h.is(GameEventTags.SHRIEKER_CAN_LISTEN));
            o.addProperty("allay", h.is(GameEventTags.ALLAY_CAN_LISTEN));
            JsonArray in = new JsonArray();
            h.tags().map(k -> k.location().toString()).sorted().forEach(in::add);
            o.add("tags", in);
            list.add(o);
        }
        root.add("events", list);
        JsonObject eventTags = new JsonObject();
        tags.forEach((k, v) -> {
            JsonArray a = new JsonArray();
            v.forEach(a::add);
            eventTags.add(k, a);
        });
        root.add("eventTags", eventTags);
        root.add("blockTags", tagsLike(BuiltInRegistries.BLOCK));
        root.add("itemTags", tagsLike(BuiltInRegistries.ITEM));
        root.add("entityTypeTags", tagsLike(BuiltInRegistries.ENTITY_TYPE));
        JsonObject resonance = new JsonObject();
        for (int f = 1; f <= 15; f++) {
            ResourceKey<GameEvent> k = VibrationSystem.getResonanceEventByFrequency(f);
            resonance.addProperty(String.valueOf(f), k.identifier().getPath());
        }
        root.add("resonanceByFrequency", resonance);
        JsonArray resonanceList = new JsonArray();
        for (ResourceKey<GameEvent> k : VibrationSystem.RESONANCE_EVENTS) resonanceList.add(k.identifier().getPath());
        root.add("resonanceEvents", resonanceList);
        JsonObject strength = new JsonObject();
        for (int range : new int[] {8, 16}) {
            JsonArray a = new JsonArray();
            for (int q = 0; q <= range * 4 + 4; q++) {
                float d = q / 4f;
                JsonArray one = new JsonArray();
                one.add(d);
                one.add(VibrationSystem.getRedstoneStrengthForDistance(d, range));
                a.add(one);
            }
            strength.add(String.valueOf(range), a);
        }
        root.add("strengthByDistance", strength);
        B1184Probe.write("registry.json", root);
        helper.succeed();
    }

    /** The tags of a registry whose names speak of vibrations, sneaking, dampening, occluding or sculk, with members. */
    static <T> JsonObject tagsLike(Registry<T> registry) {
        TreeMap<String, TreeSet<String>> out = new TreeMap<>();
        registry.getTags().forEach((HolderSet.Named<T> named) -> {
            String name = named.key().location().toString();
            String n = name.toLowerCase(java.util.Locale.ROOT);
            if (!(n.contains("vibration") || n.contains("dampen") || n.contains("occlude") || n.contains("sculk")
                    || n.contains("sneak") || n.contains("wool"))) {
                return;
            }
            TreeSet<String> members = new TreeSet<>();
            named.stream().forEach(h -> members.add(B1184Probe.id(h)));
            out.put(name, members);
        });
        JsonObject o = new JsonObject();
        out.forEach((k, v) -> {
            JsonArray a = new JsonArray();
            v.forEach(a::add);
            o.add(k, a);
        });
        return o;
    }
}
