package dev.mcsupermods.paper.scripts;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import org.bukkit.Bukkit;
import org.bukkit.Color;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Registry;
import org.bukkit.block.data.BlockData;
import org.bukkit.inventory.ItemStack;

/**
 * A particle's vanilla options object, such as {@code { type: "minecraft:dust", color: [1, 0.5, 0], scale: 1.5 }}, as
 * the data Paper's API takes for that particle, one to one through the API's own data types (B1096 PR7): dust, a dust
 * transition, a block state, an item, a colour, a number. Shared by the script host's {@code World.spawnParticle} and
 * the {@code spawn_particle} action of a command's event, so both read the same options the same way.
 */
public final class ParticleOptions {
    private ParticleOptions() {}

    /** Options the API has no data for, or that cannot be read; the message names the particle and says why. */
    public static final class Unreadable extends IllegalArgumentException {
        private static final long serialVersionUID = 1L;

        Unreadable(String message) {
            super(message);
        }
    }

    /**
     * The data of {@code particle} from {@code options} (an empty object when the definition named only the type);
     * null for a particle that takes none. {@code host} names who asks in the message of a particle whose options the
     * API gives no data type for, such as {@code "a Paper server's script host"}.
     */
    public static Object data(Particle particle, String id, JsonObject options, String host) {
        Class<?> type = particle.getDataType();
        try {
            if (type == Void.class) {
                return null;
            }
            if (type == Particle.DustOptions.class) {
                return new Particle.DustOptions(color(options.get("color")), scale(options));
            }
            if (type == Particle.DustTransition.class) {
                return new Particle.DustTransition(color(options.get("from_color")), color(options.get("to_color")), scale(options));
            }
            if (type == BlockData.class) {
                return Bukkit.createBlockData(blockState(options.get("block_state")));
            }
            if (type == ItemStack.class) {
                JsonElement item = options.get("item");
                String itemId = item != null && item.isJsonObject() ? item.getAsJsonObject().get("id").getAsString() : item.getAsString();
                return new ItemStack(item(itemId));
            }
            if (type == Color.class) {
                return color(options.get("color"));
            }
            if (type == Float.class) {
                return options.get("roll").getAsFloat();
            }
            if (type == Integer.class) {
                return options.get("delay").getAsInt();
            }
        } catch (Unreadable e) {
            throw e;
        } catch (NullPointerException | IllegalStateException | IllegalArgumentException | UnsupportedOperationException
                | ClassCastException e) {
            throw new Unreadable("particle " + id + " has options a Paper server cannot read: "
                    + (e.getMessage() == null ? "a value is missing" : e.getMessage()));
        }
        throw new Unreadable("particle " + id + " needs options " + host + " cannot give it");
    }

    /** An item by id, with the script host's words for one that is unknown or not an id. */
    private static Material item(String id) {
        NamespacedKey key = NamespacedKey.fromString(id);
        if (key == null) {
            throw new Unreadable("item '" + id + "' is not a valid id");
        }
        Material material = Registry.MATERIAL.get(key);
        if (material == null || !material.isItem() || material.isAir()) {
            throw new Unreadable("unknown item '" + id + "'");
        }
        return material;
    }

    private static float scale(JsonObject options) {
        return options.has("scale") ? options.get("scale").getAsFloat() : 1.0f;
    }

    /** A colour as the game writes it: {@code [r, g, b]} from 0 to 1 (a fourth number is the opacity), or one packed number. */
    private static Color color(JsonElement json) {
        if (json != null && json.isJsonArray()) {
            JsonArray a = json.getAsJsonArray();
            int r = channel(a.get(0).getAsDouble());
            int g = channel(a.get(1).getAsDouble());
            int b = channel(a.get(2).getAsDouble());
            return a.size() > 3 ? Color.fromARGB(channel(a.get(3).getAsDouble()), r, g, b) : Color.fromRGB(r, g, b);
        }
        int packed = json.getAsInt();
        return (packed >>> 24) == 0 ? Color.fromRGB(packed & 0xFFFFFF) : Color.fromARGB(packed);
    }

    private static int channel(double v) {
        return (int) Math.clamp(Math.round(v * 255.0), 0, 255);
    }

    /** A block state as a string, or as {@code { Name, Properties }}. */
    private static String blockState(JsonElement json) {
        if (json.isJsonPrimitive()) {
            return json.getAsString();
        }
        JsonObject object = json.getAsJsonObject();
        StringBuilder text = new StringBuilder(object.get("Name").getAsString());
        if (object.has("Properties") && !object.getAsJsonObject("Properties").isEmpty()) {
            StringBuilder properties = new StringBuilder();
            object.getAsJsonObject("Properties").entrySet().forEach(e -> properties.append(properties.isEmpty() ? "" : ",")
                    .append(e.getKey()).append('=').append(e.getValue().getAsString()));
            text.append('[').append(properties).append(']');
        }
        return text.toString();
    }
}
