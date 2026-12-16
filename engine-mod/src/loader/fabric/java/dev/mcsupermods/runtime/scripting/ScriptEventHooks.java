package dev.mcsupermods.runtime.scripting;

import net.fabricmc.fabric.api.entity.FakePlayer;
import net.fabricmc.fabric.api.entity.event.v1.EntitySleepEvents;
import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.entity.event.v1.ServerPlayerEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.event.player.PlayerBlockBreakEvents;
import net.fabricmc.fabric.api.event.player.UseBlockCallback;
import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.fabricmc.fabric.api.message.v1.ServerMessageEvents;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.minecraft.server.level.ServerPlayer;

/**
 * Loader seam of {@code scripting/} (ADR 0159 D2, D3), Fabric: the loader's events that feed script events, from
 * {@link ScriptBridges} and {@link MoreEvents}, through Fabric API. It lives in {@code scripting/}, which names nothing of
 * the runtime outside itself ({@code ScriptingClosureTest}), so an ejected Java project copies it with the script engine;
 * the runtime's shared seams ({@code platform/}) carry the same events for the rest of the runtime.
 */
final class ScriptEventHooks {
    private ScriptEventHooks() {}

    /** {@link ScriptBridges}'s events, in the order the host needs them: its lifecycle first, then the game's events. */
    static void bridges() {
        ServerLifecycleEvents.SERVER_STARTING.register(ScriptHost::start);
        ServerLifecycleEvents.SERVER_STARTED.register(ScriptBridges::serverStarted);
        ServerLifecycleEvents.END_DATA_PACK_RELOAD.register((server, resources, success) -> ScriptBridges.dataPacksReloaded(server, success));
        ServerLifecycleEvents.SERVER_STOPPED.register(server -> ScriptHost.stop());
        ServerTickEvents.END_SERVER_TICK.register(ScriptBridges::serverTicked);
        UseBlockCallback.EVENT.register(ScriptBridges::useBlock);
        PlayerBlockBreakEvents.BEFORE.register((level, player, pos, state, blockEntity) -> ScriptBridges.breakBlock(level, player, pos, state));
        UseItemCallback.EVENT.register(ScriptBridges::useItem);
        UseEntityCallback.EVENT.register((player, level, hand, entity, hit) -> ScriptBridges.useEntity(player, level, hand, entity));
        ServerLivingEntityEvents.ALLOW_DAMAGE.register(ScriptBridges::allowDamage);
        ServerLivingEntityEvents.ALLOW_DEATH.register(ScriptBridges::allowDeath);
        ServerLivingEntityEvents.AFTER_DEATH.register(ScriptBridges::afterDeath);
        ServerPlayConnectionEvents.JOIN.register((handler, sender, server) -> ScriptBridges.playerJoined(handler.player));
        ServerPlayerEvents.AFTER_RESPAWN.register(ScriptBridges::afterRespawn);
        ServerPlayerEvents.LEAVE.register(ScriptBridges::playerLeft);
        VersionedCalls.afterPlayerChangedLevel(ScriptBridges::changedDimension);
        VersionedCalls.afterEntityChangedLevel((from, to, origin, destination) -> EntityHandle.moved(from, to));
        ServerMessageEvents.ALLOW_CHAT_MESSAGE.register(ScriptBridges::allowChat);
        ServerLivingEntityEvents.AFTER_DAMAGE.register(ScriptBridges::afterDamage);
    }

    /** {@link MoreEvents}'s sleep events: {@code player.slept} and {@code player.woke}. */
    static void sleep() {
        EntitySleepEvents.START_SLEEPING.register((entity, pos) -> MoreEvents.bed(entity, pos, ScriptEvents.PLAYER_SLEPT_EVENT));
        EntitySleepEvents.STOP_SLEEPING.register((entity, pos) -> MoreEvents.bed(entity, pos, ScriptEvents.PLAYER_WOKE_EVENT));
    }

    /** Whether {@code player} is the loader's stand-in player (Fabric's {@code FakePlayer}), whose connection drops packets. */
    static boolean isFakePlayer(ServerPlayer player) {
        return player instanceof FakePlayer;
    }
}
