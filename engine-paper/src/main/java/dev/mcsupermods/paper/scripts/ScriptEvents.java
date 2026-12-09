package dev.mcsupermods.paper.scripts;

import com.google.gson.JsonObject;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.bukkit.World;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;

/**
 * The 23 Script API events the Paper runtime fires (ADR 0144 D3; {@code docs/reference/spikes/b1096/results/event-map.json}
 * is the table {@link ScriptListeners} is built from) and the object type of each, with the members of the Rules profile.
 * One {@link Data} carries an event's values; a type reads the ones it has.
 */
public final class ScriptEvents {
    private ScriptEvents() {}

    public static final String BLOCK_INTERACT = "block.interact";
    public static final String BLOCK_BREAK = "block.break";
    public static final String BLOCK_PLACE = "block.place";
    public static final String ITEM_USE = "item.use";
    public static final String ENTITY_INTERACT = "entity.interact";
    public static final String ENTITY_HURT = "entity.hurt";
    public static final String ENTITY_DEATH = "entity.death";
    public static final String PLAYER_JOIN = "player.join";
    public static final String PLAYER_LEAVE = "player.leave";
    public static final String PLAYER_RESPAWN = "player.respawn";
    public static final String PLAYER_CHAT = "player.chat";
    public static final String PLAYER_CHANGE_DIMENSION = "player.changeDimension";
    public static final String PLAYER_TICK = "player.tick";
    public static final String ITEM_CRAFTED = "item.crafted";
    public static final String ITEM_PICKED_UP = "item.picked_up";
    public static final String PLAYER_ATE = "player.ate";
    public static final String PLAYER_SLEPT = "player.slept";
    public static final String PLAYER_WOKE = "player.woke";
    public static final String PLAYER_ADVANCEMENT = "player.advancement";
    public static final String COMMAND = "command";
    public static final String SERVER_STARTED = "server.started";
    public static final String SERVER_TICK = "server.tick";
    public static final String WORLD_EXPLOSION = "world.explosion";

    /** The values of one event; a field an event does not have stays null. {@code cancel()} and {@code keepBlocks()} set the flags. */
    public static final class Data {
        final World world;
        Player player;
        Entity entity;
        Entity attacker;
        Entity killer;
        Entity source;
        BlockRef block;
        /** {@code block.place}: the id of the block that was placed. */
        String blockId;
        ScriptPos pos;
        ItemRef item;
        String hand;
        String message;
        String advancement;
        String id;
        JsonObject args;
        long tick;
        boolean cancelled;
        boolean keepBlocks;

        public Data(World world) {
            this.world = world;
        }

        /** Whether a handler called {@code cancel()}. */
        public boolean cancelled() {
            return cancelled;
        }

        /** Whether a handler called {@code keepBlocks()}. */
        public boolean keepBlocks() {
            return keepBlocks;
        }
    }

    /** An event of the table: its object type, whether it has {@code cancel()} and the Paper event behind it. */
    public record Spec(String name, ScriptType type, boolean cancellable, String source) {}

    static final ScriptType GAME_EVENT = ScriptType.of("GameEvent")
            .constant("world", Data.class, (api, e) -> api.world(e.world));

    private static ScriptType event(String name) {
        return ScriptType.extending(name, GAME_EVENT);
    }

    private static ScriptType cancellable(ScriptType type) {
        return type.method("cancel", 0, 0, Data.class, (api, e, args) -> {
            e.cancelled = true;
            return null;
        });
    }

    private static ScriptType ofPlayer(String name) {
        return event(name).constant("player", Data.class, (api, e) -> api.entity(e.player));
    }

    static final ScriptType BLOCK_INTERACT_TYPE = cancellable(ofPlayer("BlockInteractEvent")
            .constant("block", Data.class, (api, e) -> api.block(e.block))
            .constant("hand", Data.class, (api, e) -> e.hand));

    static final ScriptType BLOCK_BREAK_TYPE = cancellable(ofPlayer("BlockBreakEvent")
            .constant("block", Data.class, (api, e) -> api.block(e.block)));

    static final ScriptType BLOCK_PLACE_TYPE = cancellable(ofPlayer("BlockPlaceEvent")
            .constant("block", Data.class, (api, e) -> e.blockId)
            .constant("pos", Data.class, (api, e) -> api.pos(e.pos)));

    static final ScriptType ITEM_USE_TYPE = cancellable(ofPlayer("ItemUseEvent")
            .constant("item", Data.class, (api, e) -> api.item(e.item)));

    static final ScriptType ENTITY_INTERACT_TYPE = cancellable(ofPlayer("EntityInteractEvent")
            .constant("entity", Data.class, (api, e) -> api.entity(e.entity))
            .constant("hand", Data.class, (api, e) -> e.hand));

    static final ScriptType ENTITY_HURT_TYPE = cancellable(event("EntityHurtEvent")
            .constant("entity", Data.class, (api, e) -> api.entity(e.entity))
            .constant("attacker", Data.class, (api, e) -> e.attacker == null ? null : api.entity(e.attacker)));

    static final ScriptType ENTITY_DEATH_TYPE = event("EntityDeathEvent")
            .constant("entity", Data.class, (api, e) -> api.entity(e.entity))
            .constant("attacker", Data.class, (api, e) -> e.attacker == null ? null : api.entity(e.attacker))
            .constant("killer", Data.class, (api, e) -> e.killer == null ? null : api.entity(e.killer));

    static final ScriptType PLAYER_JOIN_TYPE = ofPlayer("PlayerJoinEvent");
    static final ScriptType PLAYER_LEAVE_TYPE = ofPlayer("PlayerLeaveEvent");
    static final ScriptType PLAYER_RESPAWN_TYPE = ofPlayer("PlayerRespawnEvent");
    static final ScriptType PLAYER_CHANGE_DIMENSION_TYPE = ofPlayer("PlayerChangeDimensionEvent");
    static final ScriptType PLAYER_TICK_TYPE = ofPlayer("PlayerTickEvent");
    /** {@code PlayerAteEvent}: the player and one of what was eaten or drunk, as it was before, as Fabric's (B1106b). */
    static final ScriptType PLAYER_ATE_TYPE = ofPlayer("PlayerAteEvent")
            .constant("item", Data.class, (api, e) -> api.item(e.item));
    static final ScriptType PLAYER_SLEPT_TYPE = ofPlayer("PlayerSleptEvent");
    static final ScriptType PLAYER_WOKE_TYPE = ofPlayer("PlayerWokeEvent");

    static final ScriptType PLAYER_CHAT_TYPE = cancellable(ofPlayer("PlayerChatEvent")
            .constant("message", Data.class, (api, e) -> e.message));

    static final ScriptType PLAYER_ADVANCEMENT_TYPE = ofPlayer("PlayerAdvancementEvent")
            .constant("advancement", Data.class, (api, e) -> e.advancement);

    static final ScriptType ITEM_CRAFTED_TYPE = ofPlayer("ItemCraftedEvent")
            .constant("item", Data.class, (api, e) -> api.item(e.item));

    static final ScriptType ITEM_PICKED_UP_TYPE = ofPlayer("ItemPickedUpEvent")
            .constant("item", Data.class, (api, e) -> api.item(e.item));

    static final ScriptType SERVER_STARTED_TYPE = event("ServerStartedEvent");

    static final ScriptType SERVER_TICK_TYPE = event("ServerTickEvent")
            .constant("tick", Data.class, (api, e) -> (double) e.tick);

    static final ScriptType COMMAND_TYPE = event("CommandEvent")
            .constant("id", Data.class, (api, e) -> e.id)
            .constant("source", Data.class, (api, e) -> e.source == null ? null : api.entity(e.source))
            .constant("args", Data.class, (api, e) -> api.json(e.args == null ? new JsonObject() : e.args));

    static final ScriptType EXPLOSION_TYPE = cancellable(event("ExplosionEvent")
            .constant("pos", Data.class, (api, e) -> api.pos(e.pos))
            .constant("source", Data.class, (api, e) -> e.source == null ? null : api.entity(e.source))
            .method("keepBlocks", 0, 0, Data.class, (api, e, args) -> {
                e.keepBlocks = true;
                return null;
            }));

    /** {@code ActionEvent}: what a {@code run_script} action of a project command's event hands its handler. */
    static final ScriptType ACTION_TYPE = event("ActionEvent")
            .constant("pos", Data.class, (api, e) -> api.pos(e.pos))
            .constant("block", Data.class, (api, e) -> e.block == null ? null : api.block(e.block))
            .constant("player", Data.class, (api, e) -> e.player == null ? null : api.entity(e.player))
            .constant("args", Data.class, (api, e) -> e.args == null ? null : api.json(e.args));

    /** The events by name, in the order of {@code script-api-v1.json}. */
    public static final Map<String, Spec> EVENTS = table(List.of(
            new Spec(BLOCK_INTERACT, BLOCK_INTERACT_TYPE, true, "PlayerInteractEvent, RIGHT_CLICK_BLOCK"),
            new Spec(BLOCK_BREAK, BLOCK_BREAK_TYPE, true, "BlockBreakEvent"),
            new Spec(ITEM_USE, ITEM_USE_TYPE, true, "PlayerInteractEvent, RIGHT_CLICK_AIR and RIGHT_CLICK_BLOCK with a non-block item"),
            new Spec(ENTITY_INTERACT, ENTITY_INTERACT_TYPE, true, "PlayerInteractEntityEvent"),
            new Spec(ENTITY_HURT, ENTITY_HURT_TYPE, true, "EntityDamageEvent"),
            new Spec(ENTITY_DEATH, ENTITY_DEATH_TYPE, false, "EntityDeathEvent"),
            new Spec(PLAYER_JOIN, PLAYER_JOIN_TYPE, false, "PlayerJoinEvent"),
            new Spec(SERVER_STARTED, SERVER_STARTED_TYPE, false, "ServerLoadEvent, STARTUP"),
            new Spec(SERVER_TICK, SERVER_TICK_TYPE, false, "ServerTickEndEvent"),
            new Spec(PLAYER_TICK, PLAYER_TICK_TYPE, false, "ServerTickEndEvent, once an online player"),
            new Spec(PLAYER_RESPAWN, PLAYER_RESPAWN_TYPE, false, "PlayerPostRespawnEvent"),
            new Spec(PLAYER_LEAVE, PLAYER_LEAVE_TYPE, false, "PlayerQuitEvent"),
            new Spec(PLAYER_CHANGE_DIMENSION, PLAYER_CHANGE_DIMENSION_TYPE, false, "PlayerChangedWorldEvent"),
            new Spec(PLAYER_CHAT, PLAYER_CHAT_TYPE, true, "AsyncChatEvent"),
            new Spec(BLOCK_PLACE, BLOCK_PLACE_TYPE, true, "BlockPlaceEvent"),
            new Spec(WORLD_EXPLOSION, EXPLOSION_TYPE, true, "ExplosionPrimeEvent, EntityExplodeEvent, BlockExplodeEvent"),
            new Spec(COMMAND, COMMAND_TYPE, false, "the runtime's own commands"),
            new Spec(ITEM_CRAFTED, ITEM_CRAFTED_TYPE, false, "CraftItemEvent"),
            new Spec(ITEM_PICKED_UP, ITEM_PICKED_UP_TYPE, false, "EntityPickupItemEvent"),
            new Spec(PLAYER_ATE, PLAYER_ATE_TYPE, false, "PlayerItemConsumeEvent"),
            new Spec(PLAYER_SLEPT, PLAYER_SLEPT_TYPE, false, "PlayerBedEnterEvent, result OK"),
            new Spec(PLAYER_WOKE, PLAYER_WOKE_TYPE, false, "PlayerBedLeaveEvent"),
            new Spec(PLAYER_ADVANCEMENT, PLAYER_ADVANCEMENT_TYPE, false, "PlayerAdvancementDoneEvent")));

    private static Map<String, Spec> table(List<Spec> specs) {
        Map<String, Spec> map = new LinkedHashMap<>();
        specs.forEach(s -> map.put(s.name(), s));
        return Collections.unmodifiableMap(map);
    }
}
