package dev.mcsupermods.runtime.loader;

import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Fields of a definition that the runtime decodes but does not apply yet, named so {@code MsmRegistrar} logs one debug
 * line per definition that uses one. Pure: it reads a definition's raw JSON. The client batch (ADR 0142) used it while
 * its briefs B1003 to B1007 applied their fields one by one; every one of them is applied now, so nothing is left and
 * {@link #fields} answers an empty list. The class stays as the seam for a later batch's fields.
 */
public final class NotYetApplied {
    private NotYetApplied() {}

    /** Component keys per definition kind whose presence is not applied yet. */
    private static final Map<String, List<String>> COMPONENTS = Map.of(); // nothing is left

    /**
     * The new fields {@code json} of {@code kind} uses that are not applied yet, as paths such as
     * {@code components.msm:container.screen}; empty when it uses none.
     */
    public static List<String> fields(String kind, JsonObject json) {
        List<String> out = new ArrayList<>();
        Optional<JsonObject> components = object(json, "components");
        for (String key : COMPONENTS.getOrDefault(kind, List.of())) {
            if (components.isPresent() && components.get().has(key)) {
                out.add("components." + key);
            }
        }
        switch (kind) {
            // A later batch adds a case per kind with fields that are not applied yet; none is left today.
            default -> {
                // No kind has a field left to apply.
            }
        }
        return List.copyOf(out);
    }

    private static Optional<JsonObject> object(JsonObject parent, String key) {
        return parent.get(key) instanceof JsonObject o ? Optional.of(o) : Optional.empty();
    }
}
