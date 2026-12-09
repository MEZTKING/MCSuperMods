package dev.mcsupermods.parity;

import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.level.block.sounds.BlockSoundSet;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam of {@link BlockStateSweepParityTest} (ADR 0147 A2): the block sound sets of 26.4. A state names an entry
 * of the {@code minecraft:block_sound_set} registry by key, or none (water, lava and bubble columns); a set is named by
 * its key without {@code minecraft:} (the names of {@code BlockFacts.soundTypes} and {@code soundSetEvents}).
 */
final class BlockStateSounds {
    private BlockStateSounds() {}

    /** Every set of the registry by name, sorted: the events it has (namespaced ids), volume and pitch. */
    static Map<String, Sound> table(MinecraftServer server) {
        Registry<BlockSoundSet> registry = server.registryAccess().lookupOrThrow(Registries.BLOCK_SOUND_SET);
        Map<String, Sound> table = new TreeMap<>();
        for (Map.Entry<ResourceKey<BlockSoundSet>, BlockSoundSet> entry : registry.entrySet()) {
            BlockSoundSet set = entry.getValue();
            table.put(name(entry.getKey().identifier()), new Sound(id(set.breakSound()), id(set.stepSound()),
                    id(set.placeSound()), id(set.hitSound()), id(set.fallSound()), set.volume(), set.pitch()));
        }
        return table;
    }

    /** The name of the state's sound set, or null when it names none. */
    static String name(BlockState state) {
        return state.getSounds().map(key -> name(key.identifier())).orElse(null);
    }

    private static String name(Identifier id) {
        return id.getNamespace().equals("minecraft") ? id.getPath() : id.toString();
    }

    private static String id(Optional<Holder<SoundEvent>> event) {
        return event.map(holder -> holder.value().location().toString()).orElse(null);
    }

    /** One sound set: an event is null when the set leaves it out. */
    record Sound(String breakSound, String step, String place, String hit, String fall, float volume, float pitch) {}
}
