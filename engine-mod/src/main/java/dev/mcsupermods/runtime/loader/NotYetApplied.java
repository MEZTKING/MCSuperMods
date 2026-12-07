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
 * {@code geometry}, {@code animations} and {@code scale} are applied).
 */
public final class NotYetApplied {
    private NotYetApplied() {}

    /** Component keys per definition kind whose presence is not applied yet. */
    private static final Map<String, List<String>> COMPONENTS = Map.of(
            "block", List.of("msm:display"),
            "item", List.of("msm:held_particles"),
            "entity", List.of("msm:particles")); // B1006 applies msm:held_items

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
            case "block" -> {
                components.flatMap(c -> object(c, "msm:container")).filter(c -> c.has("screen"))
                        .ifPresent(c -> out.add("components.msm:container.screen"));
                components.flatMap(c -> object(c, "msm:machine")).ifPresent(m -> {
                    if (m.has("screen")) {
                        out.add("components.msm:machine.screen");
                    }
                    if (m.has("slots")) {
                        out.add("components.msm:machine.slots");
                    }
                });
                object(json, "travel").filter(t -> t.get("overlay") instanceof JsonObject).ifPresent(t -> out.add("travel.overlay"));
            }
            case "item" -> components.flatMap(c -> object(c, "msm:throwable")).filter(t -> t.has("trail"))
                    .ifPresent(t -> out.add("components.msm:throwable.trail"));
            // B1006 applies the entity's hands, held items and variant models; only its emitters wait (B1007).
            case "fluid" -> {
                if (json.has("fog")) {
                    out.add("fog");
                }
            }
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
