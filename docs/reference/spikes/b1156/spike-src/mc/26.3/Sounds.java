package b1156;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.IdentityHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.level.block.SoundType;
import net.minecraft.world.level.block.state.BlockState;

/** 26.3: sound types are SoundType constants; a state's type is matched by identity against the public constants. */
final class Sounds {
    static Map<SoundType, String> NAMES;

    static Map<SoundType, String> names() {
        if (NAMES == null) {
            NAMES = new IdentityHashMap<>();
            try {
                for (Field f : SoundType.class.getFields()) {
                    if (Modifier.isStatic(f.getModifiers()) && f.getType() == SoundType.class) {
                        NAMES.put((SoundType) f.get(null), f.getName().toLowerCase(Locale.ROOT));
                    }
                }
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }
        return NAMES;
    }

    static String sid(SoundEvent e) {
        return e.location().toString();
    }

    static Map<String, String[]> table(MinecraftServer server) {
        Map<String, String[]> t = new TreeMap<>();
        for (Map.Entry<SoundType, String> e : names().entrySet()) {
            SoundType s = e.getKey();
            t.put(e.getValue(), new String[] {sid(s.getBreakSound()), sid(s.getStepSound()), sid(s.getPlaceSound()), sid(s.getHitSound()),
                    sid(s.getFallSound()), Float.toString(s.getVolume()), Float.toString(s.getPitch())});
        }
        return t;
    }

    static String name(BlockState s, ServerLevel level, BlockPos p) {
        SoundType st = s.getSoundType();
        String n = names().get(st);
        return n != null ? n : "?" + sid(st.getBreakSound()) + "|" + st.getVolume() + "|" + st.getPitch();
    }
}
