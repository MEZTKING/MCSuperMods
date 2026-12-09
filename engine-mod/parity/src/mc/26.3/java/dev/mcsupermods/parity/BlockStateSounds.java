package dev.mcsupermods.parity;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.IdentityHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.server.MinecraftServer;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.level.block.SoundType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam of {@link BlockStateSweepParityTest} (ADR 0147 A2): the block sound types of 26.3. A sound type is one of
 * the public static {@link SoundType} constants, named by the constant in lower case (the names of
 * {@code BlockFacts.soundTypes}); a state's type is matched by identity against them.
 */
final class BlockStateSounds {
    private BlockStateSounds() {}

    private static Map<SoundType, String> names;

    /** The constants by identity, each with its name. */
    private static synchronized Map<SoundType, String> names() {
        if (names == null) {
            Map<SoundType, String> found = new IdentityHashMap<>();
            for (Field field : SoundType.class.getFields()) {
                if (!Modifier.isStatic(field.getModifiers()) || field.getType() != SoundType.class) continue;
                try {
                    // Two names for one constant would keep the first in sorted order, whatever order the fields come in.
                    found.merge((SoundType) field.get(null), field.getName().toLowerCase(Locale.ROOT),
                            (a, b) -> a.compareTo(b) <= 0 ? a : b);
                } catch (IllegalAccessException e) {
                    throw new IllegalStateException(field.getName() + ": " + e, e);
                }
            }
            names = found;
        }
        return names;
    }

    /**
     * Every sound type by name, sorted: its five events (namespaced sound event ids, all present on this version, the
     * silent ones as {@code minecraft:intentionally_empty}), volume and pitch.
     */
    static Map<String, Sound> table(MinecraftServer server) {
        Map<String, Sound> table = new TreeMap<>();
        for (Map.Entry<SoundType, String> entry : names().entrySet()) {
            SoundType type = entry.getKey();
            table.put(entry.getValue(), new Sound(id(type.getBreakSound()), id(type.getStepSound()),
                    id(type.getPlaceSound()), id(type.getHitSound()), id(type.getFallSound()), type.getVolume(),
                    type.getPitch()));
        }
        return table;
    }

    /** The name of the state's sound type; never null on this version (water's is {@code empty}). */
    static String name(BlockState state) {
        String name = names().get(state.getSoundType());
        if (name == null) {
            throw new IllegalStateException(state + " has a sound type that is no public SoundType constant");
        }
        return name;
    }

    private static String id(SoundEvent event) {
        return event.location().toString();
    }

    /** One sound type: an event is null when the type has none. */
    record Sound(String breakSound, String step, String place, String hit, String fall, float volume, float pitch) {}
}
