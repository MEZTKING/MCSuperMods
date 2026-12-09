package dev.mcsupermods.paper.scripts;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.util.function.Supplier;
import org.bukkit.NamespacedKey;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataHolder;
import org.bukkit.persistence.PersistentDataType;
import org.mozilla.javascript.Context;

/**
 * {@code DataStore}: the saved data of one script namespace on one holder, an entity or player ({@code Entity.data}) or
 * the world ({@code msm.storage}), in Paper's persistent data containers (ADR 0144 D3, B1096 PR8). One entry a
 * namespace under the plugin's key {@code <plugin>:script_data.<namespace>}: the UTF-8 bytes of one JSON object holding
 * that namespace's keys, as a {@code BYTE_ARRAY} (a string value over 65,535 bytes is lost when the server saves).
 *
 * <p>The limits are the Fabric runtime's and the host checks them itself: a key of at most {@value #MAX_KEY_LENGTH}
 * characters; a namespace's JSON text of at most {@value #ENTITY_LIMIT_BYTES} bytes on an entity or player and
 * {@value #WORLD_LIMIT_BYTES} in {@code msm.storage}. A value that is not JSON is a {@code TypeError}, a broken limit a
 * {@code RangeError}, and in both cases the stored data stay as they were. Saved bytes that are not a JSON object read
 * as empty and are logged once.
 */
final class ScriptStore {
    static final int MAX_KEY_LENGTH = 64;
    static final int ENTITY_LIMIT_BYTES = 16 * 1024;
    static final int WORLD_LIMIT_BYTES = 1024 * 1024;

    private static final Gson GSON = new GsonBuilder().disableHtmlEscaping().serializeNulls().create();

    private ScriptStore() {}

    /** One namespace's store on one holder; {@code label} names it in limit errors. */
    record Target(Supplier<PersistentDataHolder> holder, String namespace, int limitBytes, String label) {}

    static final ScriptType TYPE = ScriptType.of("DataStore")
            .method("get", 1, 1, Target.class, (api, t, args) -> {
                JsonElement value = read(api, t).get(key(args));
                if (value == null) {
                    return null;
                }
                Object script = ScriptJson.toScript(Context.getCurrentContext(), api.scope(), value);
                return script == null ? ScriptValues.NULL : script;
            })
            .method("set", 2, 2, Target.class, (api, t, args) -> {
                String key = key(args);
                JsonElement value = ScriptJson.fromScript(args[1]);
                JsonObject next = read(api, t);
                next.add(key, value);
                byte[] bytes = GSON.toJson(next).getBytes(StandardCharsets.UTF_8);
                if (bytes.length > t.limitBytes()) {
                    throw ScriptValues.rangeError(t.label() + " of namespace " + t.namespace() + " would hold " + bytes.length
                            + " bytes, over its limit of " + t.limitBytes() + "; the old value stays");
                }
                PersistentDataHolder holder = t.holder().get();
                if (holder != null) {
                    holder.getPersistentDataContainer().set(api.host().storeKey(t.namespace()), PersistentDataType.BYTE_ARRAY, bytes);
                }
                return null;
            });

    /** The key argument; a {@code RangeError} when it is longer than {@value #MAX_KEY_LENGTH} characters. */
    private static String key(Object[] args) {
        String key = ScriptValues.string(args, 0, "key");
        if (key.length() > MAX_KEY_LENGTH) {
            throw ScriptValues.rangeError("key '" + key.substring(0, 16) + "...' has " + key.length() + " characters, more than "
                    + MAX_KEY_LENGTH);
        }
        return key;
    }

    /** A fresh copy of the namespace's object (empty when nothing is saved). */
    private static JsonObject read(ScriptApi api, Target t) {
        PersistentDataHolder holder = t.holder().get();
        if (holder == null) {
            return new JsonObject();
        }
        NamespacedKey key = api.host().storeKey(t.namespace());
        PersistentDataContainer container = holder.getPersistentDataContainer();
        byte[] bytes = container.has(key, PersistentDataType.BYTE_ARRAY) ? container.get(key, PersistentDataType.BYTE_ARRAY) : null;
        if (bytes == null) {
            return new JsonObject();
        }
        try {
            JsonElement json = JsonParser.parseString(new String(bytes, StandardCharsets.UTF_8));
            if (json.isJsonObject()) {
                return json.getAsJsonObject();
            }
        } catch (RuntimeException e) {
            // Falls through: read as empty.
        }
        api.host().log().error("saved script data of namespace " + t.namespace() + " is not a JSON object and reads as empty");
        return new JsonObject();
    }
}
