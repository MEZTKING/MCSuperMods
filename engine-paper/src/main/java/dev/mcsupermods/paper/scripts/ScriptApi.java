package dev.mcsupermods.paper.scripts;

import com.google.gson.JsonElement;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.bukkit.Bukkit;
import org.bukkit.World;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.persistence.PersistentDataHolder;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

/**
 * The Script API as the Paper runtime has it: the Rules profile (ADR 0144 D3), built from Java as the Fabric runtime
 * builds the whole API. The {@code msm} tree each script receives and the object types of the event objects; one
 * instance per {@link ScriptHost} (it holds the shared, sealed standard-object scope). {@link #describe()} returns the
 * installed member tree, which {@code RulesProfileContractTest} compares with
 * {@code packages/plugins/rules/api/rules-script-profile.json} and {@code script-api-v1.json}.
 */
public final class ScriptApi {
    static final ScriptType MSM_LOG = ScriptType.of("msm.log")
            .method("error", 1, 1, ScriptHost.Module.class, (api, m, args) -> api.host.logError(m, args));

    static final ScriptType MSM_EVENTS = ScriptType.of("msm.events")
            .method("on", 2, 3, ScriptHost.Module.class, (api, m, args) ->
                    api.host.on(m, ScriptValues.string(args, 0, "event name"), ScriptValues.function(args, 1, "handler"),
                            ScriptValues.options(args, 2, "options")));

    static final ScriptType MSM_ACTIONS = ScriptType.of("msm.actions")
            .method("define", 2, 2, ScriptHost.Module.class, (api, m, args) ->
                    api.host.define(m, ScriptValues.string(args, 0, "handler id"), ScriptValues.function(args, 1, "handler")));

    static final ScriptType MSM = ScriptType.of("msm")
            .namespace("log", MSM_LOG)
            .namespace("events", MSM_EVENTS)
            .namespace("actions", MSM_ACTIONS)
            .method("schedule", 2, 2, ScriptHost.Module.class, (api, m, args) ->
                    api.host.schedule(m, ScriptValues.number(args, 0, "ticks"), ScriptValues.function(args, 1, "fn")))
            .constant("storage", ScriptHost.Module.class, (api, m) -> api.store(
                    () -> Bukkit.getWorlds().isEmpty() ? null : Bukkit.getWorlds().get(0), m.namespace(),
                    ScriptStore.WORLD_LIMIT_BYTES, "msm.storage"))
            .namespace("bossBars", ScriptBossBars.NAMESPACE)
            .method("players", 0, 0, ScriptHost.Module.class, (api, m, args) ->
                    api.array(Bukkit.getOnlinePlayers().stream().map(api::entity).toArray()));

    static final ScriptType RAY_HIT = ScriptType.of("RayHit")
            .constant("pos", ScriptPos.class, (api, p) -> api.pos(p));

    /** The object types, in the order of {@code script-api-v1.json}. */
    static final List<ScriptType> TYPES = List.of(ScriptPos.TYPE, ScriptWorld.TYPE, ScriptEntity.TYPE, ScriptPlayer.TYPE,
            BlockRef.TYPE, ItemRef.TYPE, ScriptStore.TYPE, ScriptEvents.GAME_EVENT, ScriptEvents.BLOCK_INTERACT_TYPE,
            ScriptEvents.BLOCK_BREAK_TYPE, ScriptEvents.ITEM_USE_TYPE, ScriptEvents.ENTITY_INTERACT_TYPE, ScriptEvents.ENTITY_HURT_TYPE,
            ScriptEvents.ENTITY_DEATH_TYPE, ScriptEvents.PLAYER_JOIN_TYPE, ScriptEvents.SERVER_STARTED_TYPE,
            ScriptEvents.SERVER_TICK_TYPE, ScriptEvents.ACTION_TYPE, ScriptItems.INVENTORY, ScriptBossBars.TYPE, RAY_HIT,
            ScriptEvents.PLAYER_TICK_TYPE, ScriptEvents.PLAYER_RESPAWN_TYPE, ScriptEvents.PLAYER_LEAVE_TYPE,
            ScriptEvents.PLAYER_CHANGE_DIMENSION_TYPE, ScriptEvents.PLAYER_CHAT_TYPE, ScriptEvents.BLOCK_PLACE_TYPE,
            ScriptEvents.EXPLOSION_TYPE, ScriptEvents.COMMAND_TYPE, ScriptEvents.ITEM_CRAFTED_TYPE, ScriptEvents.ITEM_PICKED_UP_TYPE,
            ScriptEvents.PLAYER_ATE_TYPE, ScriptEvents.PLAYER_SLEPT_TYPE, ScriptEvents.PLAYER_WOKE_TYPE,
            ScriptEvents.PLAYER_ADVANCEMENT_TYPE);

    private final ScriptHost host;
    private final ScriptableObject scope;

    ScriptApi(ScriptHost host, ScriptableObject scope) {
        this.host = host;
        this.scope = scope;
    }

    /** The shared, sealed scope with the safe standard objects; host objects use it as their parent scope. */
    ScriptableObject scope() {
        return scope;
    }

    ScriptHost host() {
        return host;
    }

    /** The {@code msm} object of one script ({@code msm.log} names that script). */
    Scriptable msm(ScriptHost.Module module) {
        return new HostObject(this, MSM, module);
    }

    Scriptable pos(ScriptPos pos) {
        return new HostObject(this, ScriptPos.TYPE, pos);
    }

    Scriptable world(World world) {
        return new HostObject(this, ScriptWorld.TYPE, world);
    }

    /** An entity, held by id; a player gets the {@code Player} type. */
    Scriptable entity(Entity entity) {
        return new HostObject(this, entity instanceof Player ? ScriptPlayer.TYPE : ScriptEntity.TYPE, new EntityHandle(entity));
    }

    Scriptable inventory(Player player) {
        return new HostObject(this, ScriptItems.INVENTORY, new EntityHandle(player));
    }

    Scriptable rayHit(ScriptPos pos) {
        return new HostObject(this, RAY_HIT, pos);
    }

    Scriptable bossBar(ScriptBossBars.Bar bar) {
        return new HostObject(this, ScriptBossBars.TYPE, bar);
    }

    Scriptable block(BlockRef block) {
        return new HostObject(this, BlockRef.TYPE, block);
    }

    /** An item, or null ({@code undefined}) for none. */
    Scriptable item(ItemRef item) {
        return item == null ? null : new HostObject(this, ItemRef.TYPE, item);
    }

    /** A fresh script value for a JSON value (an object becomes a new plain script object). */
    Object json(JsonElement json) {
        return ScriptJson.toScript(Context.getCurrentContext(), scope, json);
    }

    /**
     * {@code Entity.data}: the store of the namespace of the script that runs now, since one entity object is shared by
     * the handlers of every script an event reaches.
     */
    Scriptable entityData(Entity entity) {
        EntityHandle handle = new EntityHandle(entity);
        return store(handle::resolve, host.runningNamespace(), ScriptStore.ENTITY_LIMIT_BYTES, "entity.data");
    }

    private Scriptable store(Supplier<PersistentDataHolder> holder, String namespace, int limit, String label) {
        return new HostObject(this, ScriptStore.TYPE, new ScriptStore.Target(holder, namespace, limit, label));
    }

    Scriptable event(ScriptType type, ScriptEvents.Data data) {
        return new HostObject(this, type, data);
    }

    Scriptable array(Object[] values) {
        return Context.getCurrentContext().newArray(scope, values);
    }

    // ---- description (contract test) -----------------------------------------------------------------------

    /** A type: the type it extends (or null) and its own members by name. */
    public record TypeDescription(String extendsType, Map<String, MemberDescription> members) {}

    /**
     * A member: {@code kind} as in the JSON ({@code property}, {@code method}, {@code namespace}); for methods the
     * required and the total parameter count; for namespaces the nested members.
     */
    public record MemberDescription(String kind, int minParams, int maxParams, TypeDescription namespace) {}

    /** An event: its object type, whether it has {@code cancel()} and the Paper event behind it. */
    public record EventDescription(String type, boolean cancellable, String source) {}

    /** The whole installed API: object types, globals ({@code msm}), events and global free functions ({@code require}). */
    public record Description(Map<String, TypeDescription> types, Map<String, TypeDescription> globals,
            Map<String, EventDescription> events, Map<String, MemberDescription> functions) {}

    /** The global free functions every script scope has: {@code require(id)} (relative ids or {@code msm:runtime}). */
    static final Map<String, MemberDescription> FUNCTIONS = Map.of("require", new MemberDescription("method", 1, 1, null));

    /** The member tree the host installs; needs no running server. */
    public static Description describe() {
        Map<String, TypeDescription> types = new LinkedHashMap<>();
        for (ScriptType t : TYPES) {
            types.put(t.name(), t.describe());
        }
        Map<String, EventDescription> events = new LinkedHashMap<>();
        ScriptEvents.EVENTS.forEach((name, spec) ->
                events.put(name, new EventDescription(spec.type().name(), spec.cancellable(), spec.source())));
        return new Description(Collections.unmodifiableMap(types), Map.of("msm", MSM.describe()),
                Collections.unmodifiableMap(events), FUNCTIONS);
    }
}
