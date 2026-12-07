package dev.mcsupermods.runtime.loader;

import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The client batch's new fields (ADR 0142) that the runtime decodes but does not apply yet (B1001: "a definition using a
 * new field loads and is ignored with one debug line"). Pure: it reads a definition's raw JSON and names the fields, so
 * {@code MsmRegistrar} logs one debug line per definition. Each later brief removes the entries it applies: B1003 and
 * B1004 the screens and machine slots, B1005 the displays, B1006 the hands, held items and variant models, B1007 the
 * fog, emitters and the portal overlay (B1006 done: an entity's {@code hands}, {@code msm:held_items} and the variants'
 * {@code geometry}, {@code animations} and {@code scale} are applied; B1007 done: {@code msm:particles},
 * {@code msm:held_particles}, a throwable's {@code trail}, a fluid's {@code fog} and the portal's overlay object; B1005
 * done: a block's {@code msm:display}). Nothing is left; the class stays as the seam for a later batch.
 */
public final class NotYetApplied {
    private NotYetApplied() {}

    /** Component keys per definition kind whose presence is not applied yet. */
    private static final Map<String, List<String>> COMPONENTS = Map.of(); // B1005 applies msm:display, B1006
    // msm:held_items, B1007 msm:held_particles and msm:particles: every client batch component is applied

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
            // B1003 applies screens and machine slots, B1006 the entity's hands, held items and variant models, B1007 the
            // emitters, trails, the fluid's fog and the portal overlay.
            default -> {
                // Other kinds have no client batch fields.
            }
        }
        return List.copyOf(out);
    }

    private static Optional<JsonObject> object(JsonObject parent, String key) {
        return parent.get(key) instanceof JsonObject o ? Optional.of(o) : Optional.empty();
    }
}
