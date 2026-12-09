package b1156;

import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.level.block.sounds.BlockSoundSet;
import net.minecraft.world.level.block.state.BlockState;

/** 26.4-snapshot-7: block sounds are the data registry minecraft:block_sound_set; a state names its set by key. */
final class Sounds {
    static String sid(Optional<Holder<SoundEvent>> h) {
        return h.map(x -> x.value().location().toString()).orElse("");
    }

    static Map<String, String[]> table(MinecraftServer server) {
        Map<String, String[]> t = new TreeMap<>();
        Registry<BlockSoundSet> reg = server.registryAccess().lookupOrThrow(Registries.BLOCK_SOUND_SET);
        for (Map.Entry<ResourceKey<BlockSoundSet>, BlockSoundSet> e : reg.entrySet()) {
            BlockSoundSet s = e.getValue();
            t.put(e.getKey().identifier().toString(), new String[] {sid(s.breakSound()), sid(s.stepSound()), sid(s.placeSound()), sid(s.hitSound()),
                    sid(s.fallSound()), Float.toString(s.volume()), Float.toString(s.pitch())});
        }
        return t;
    }

    static String name(BlockState s, ServerLevel level, BlockPos p) {
        Optional<ResourceKey<BlockSoundSet>> k = s.getSounds();
        return k.map(x -> x.identifier().toString()).orElse("(none)");
    }
}
