package dev.msmspike.mixin;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public final class MixinHits {
    public static final Set<String> HITS = ConcurrentHashMap.newKeySet();

    public static void hit(String id) {
        if (HITS.add(id)) org.slf4j.LoggerFactory.getLogger("msmspike").info("[B1400] mixin hit {}", id);
    }
}
