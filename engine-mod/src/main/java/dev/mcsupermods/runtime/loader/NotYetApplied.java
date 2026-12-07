package dev.mcsupermods.runtime.loader;

import com.google.gson.JsonElement;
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
 * fog, emitters and the portal overlay.
 */
public final class NotYetApplied {
    private NotYetApplied() {}

    /** Component keys per definition kind whose presence is not applied yet. */
    private static final Map<String, List<String>> COMPONENTS = Map.of(
            "block", List.of("msm:display"),
            "item", List.of("msm:held_particles"),
            "entity", List.of("msm:held_items", "msm:particles"));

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
            case "entity" -> {
                components.flatMap(c -> object(c, "msm:animated_model")).filter(m -> m.has("hands"))
                        .ifPresent(m -> out.add("components.msm:animated_model.hands"));
                components.flatMap(c -> object(c, "msm:variants")).ifPresent(v -> {
                    JsonElement list = v.get("variants");
                    if (list != null && list.isJsonArray()) {
                        for (JsonElement variant : list.getAsJsonArray()) {
                            if (variant instanceof JsonObject o && (o.has("geometry") || o.has("animations") || o.has("scale"))) {
                                out.add("components.msm:variants.variants[].geometry/animations/scale");
                                break;
                            }
                        }
                    }
                });
            }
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
