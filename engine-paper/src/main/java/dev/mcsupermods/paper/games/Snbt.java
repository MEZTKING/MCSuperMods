package dev.mcsupermods.paper.games;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import dev.mcsupermods.paper.games.GameFile.Stack;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * A stack of the Paper settings file as the item argument of a command, {@code <item>[<component>=<SNBT>,...]}, which
 * {@code ItemFactory.createItemStack} reads as {@code /give} does: the same text the data pack's own {@code give} uses for
 * the item (its components written as SNBT).
 */
public final class Snbt {
    private static final Pattern PLAIN_KEY = Pattern.compile("[A-Za-z0-9_.+-]+");

    private Snbt() {}

    /** {@code minecraft:golden_apple[minecraft:rarity="epic"]}, or the bare id without components. */
    public static String itemArgument(Stack stack) {
        if (stack.components().isEmpty() || !stack.components().get().isJsonObject()
                || stack.components().get().getAsJsonObject().isEmpty()) {
            return stack.item();
        }
        StringBuilder out = new StringBuilder(stack.item()).append('[');
        boolean first = true;
        for (Map.Entry<String, JsonElement> component : stack.components().get().getAsJsonObject().entrySet()) {
            if (!first) {
                out.append(',');
            }
            first = false;
            out.append(component.getKey()).append('=').append(of(component.getValue()));
        }
        return out.append(']').toString();
    }

    /** JSON as SNBT: objects and lists as they are, text quoted, numbers and true/false bare. */
    public static String of(JsonElement json) {
        if (json == null || json.isJsonNull()) {
            return "{}";
        }
        if (json.isJsonObject()) {
            JsonObject object = json.getAsJsonObject();
            StringBuilder out = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<String, JsonElement> entry : object.entrySet()) {
                if (!first) {
                    out.append(',');
                }
                first = false;
                out.append(PLAIN_KEY.matcher(entry.getKey()).matches() ? entry.getKey() : quote(entry.getKey()))
                        .append(':').append(of(entry.getValue()));
            }
            return out.append('}').toString();
        }
        if (json.isJsonArray()) {
            StringBuilder out = new StringBuilder("[");
            for (int i = 0; i < json.getAsJsonArray().size(); i++) {
                if (i > 0) {
                    out.append(',');
                }
                out.append(of(json.getAsJsonArray().get(i)));
            }
            return out.append(']').toString();
        }
        JsonPrimitive primitive = json.getAsJsonPrimitive();
        if (primitive.isBoolean()) {
            return primitive.getAsBoolean() ? "true" : "false";
        }
        if (primitive.isNumber()) {
            return primitive.getAsNumber().toString();
        }
        return quote(primitive.getAsString());
    }

    private static String quote(String text) {
        return '"' + text.replace("\\", "\\\\").replace("\"", "\\\"") + '"';
    }

    /** An item id's path in words: {@code minecraft:iron_ingot} gives {@code Iron Ingot}. */
    public static String words(String item) {
        String path = item.substring(item.indexOf(':') + 1);
        path = path.substring(path.lastIndexOf('/') + 1);
        StringBuilder out = new StringBuilder();
        for (String word : path.split("_")) {
            if (word.isEmpty()) {
                continue;
            }
            if (!out.isEmpty()) {
                out.append(' ');
            }
            out.append(Character.toUpperCase(word.charAt(0))).append(word.substring(1));
        }
        return out.toString();
    }
}
