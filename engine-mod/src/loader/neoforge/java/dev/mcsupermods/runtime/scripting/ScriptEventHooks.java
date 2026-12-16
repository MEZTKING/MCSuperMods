package dev.mcsupermods.runtime.scripting;

import dev.mcsupermods.runtime.platform.NeoForgeVersion;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.LivingEntity;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.common.util.FakePlayer;
import net.neoforged.neoforge.event.OnDatapackSyncEvent;
import net.neoforged.neoforge.event.ServerChatEvent;
import net.neoforged.neoforge.event.entity.living.LivingDamageEvent;
import net.neoforged.neoforge.event.entity.living.LivingDeathEvent;
import net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent;
import net.neoforged.neoforge.event.entity.living.LivingUseTotemEvent;
import net.neoforged.neoforge.event.entity.player.CanPlayerSleepEvent;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;
import net.neoforged.neoforge.event.entity.player.PlayerWakeUpEvent;
import net.neoforged.neoforge.event.server.ServerStartedEvent;
import net.neoforged.neoforge.event.server.ServerStartingEvent;
import net.neoforged.neoforge.event.server.ServerStoppedEvent;
import net.neoforged.neoforge.event.tick.ServerTickEvent;

/**
 * Loader seam of {@code scripting/} (ADR 0159 D2, D3; B1408), NeoForge: the loader's events that feed script events, from
 * {@link ScriptBridges} and {@link MoreEvents}, through NeoForge's events on its game bus. It lives in {@code scripting/},
 * which names nothing of the runtime outside itself ({@code ScriptingClosureTest}). Fabric's hooks map one to one but for
 * three: a hit is reported after it (NeoForge's damage event) only while the entity lives, and a killing blow records its
 * damage for the death where Fabric's {@code ALLOW_DEATH} would come: at NeoForge's death event, which comes before the
 * damage event's {@code Post} (B1410), and at its totem event, so a hit a totem saved reports the damage that would have
 * killed, as on Fabric; a player starts sleeping when NeoForge finds no problem with the bed; a chat message is the raw text
 * NeoForge gives.
 */
final class ScriptEventHooks {
    private ScriptEventHooks() {}

    /** {@link ScriptBridges}'s events, in the order the host needs them: its lifecycle first, then the game's events. */
    static void bridges() {
        NeoForge.EVENT_BUS.addListener(ServerStartingEvent.class, event -> ScriptHost.start(event.getServer()));
        NeoForge.EVENT_BUS.addListener(ServerStartedEvent.class, event -> ScriptBridges.serverStarted(event.getServer()));
        NeoForge.EVENT_BUS.addListener(OnDatapackSyncEvent.class, event -> {
            if (event.getPlayer() == null) {
                ScriptBridges.dataPacksReloaded(event.getPlayerList().getServer(), true);
            }
        });
        NeoForge.EVENT_BUS.addListener(ServerStoppedEvent.class, event -> ScriptHost.stop());
        NeoForge.EVENT_BUS.addListener(ServerTickEvent.Post.class, event -> ScriptBridges.serverTicked(event.getServer()));
        NeoForge.EVENT_BUS.addListener(PlayerInteractEvent.RightClickBlock.class, event -> {
            InteractionResult result = ScriptBridges.useBlock(event.getEntity(), event.getLevel(), event.getHand(), event.getHitVec());
            cancel(event, result);
        });
        NeoForgeVersion.beforeBreak(ScriptBridges::breakBlock);
        NeoForge.EVENT_BUS.addListener(PlayerInteractEvent.RightClickItem.class, event -> {
            InteractionResult result = ScriptBridges.useItem(event.getEntity(), event.getLevel(), event.getHand());
            if (result != InteractionResult.PASS) {
                event.setCanceled(true);
                event.setCancellationResult(result);
            }
        });
        NeoForge.EVENT_BUS.addListener(PlayerInteractEvent.EntityInteract.class, event -> {
            InteractionResult result = ScriptBridges.useEntity(event.getEntity(), event.getLevel(), event.getHand(), event.getTarget());
            if (result != InteractionResult.PASS) {
                event.setCanceled(true);
                event.setCancellationResult(result);
            }
        });
        NeoForge.EVENT_BUS.addListener(LivingIncomingDamageEvent.class, event -> {
            if (event.getEntity().level() instanceof ServerLevel
                    && !ScriptBridges.allowDamage(event.getEntity(), event.getSource(), event.getAmount())) {
                event.setCanceled(true);
            }
        });
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, LivingDamageEvent.Post.class, event -> {
            LivingEntity entity = event.getEntity();
            if (entity.level() instanceof ServerLevel && entity.isDeadOrDying()) {
                ScriptBridges.allowDeath(entity, event.getSource(), NeoForgeVersion.inflictedDamage(event));
            }
        });
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, LivingUseTotemEvent.class, event -> {
            if (event.getEntity().level() instanceof ServerLevel) {
                ScriptBridges.allowDeath(event.getEntity(), event.getSource(), 0f);
                if (NeoForgeVersion.DAMAGE_EVENT_BEFORE_TOTEM) {
                    // The damage event came while the entity was dying (1.21.11): the hit the totem saves is reported now.
                    ScriptBridges.afterDamage(event.getEntity(), event.getSource(), 0f, 0f, false);
                }
            }
        });
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, LivingDeathEvent.class, event -> {
            if (event.getEntity().level() instanceof ServerLevel) {
                ScriptBridges.allowDeath(event.getEntity(), event.getSource(), 0f);
                ScriptBridges.afterDeath(event.getEntity(), event.getSource());
            }
        });
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerLoggedInEvent.class, event -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                ScriptBridges.playerJoined(player);
            }
        });
        respawns();
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerLoggedOutEvent.class, event -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                ScriptBridges.playerLeft(player);
            }
        });
        VersionedCalls.afterPlayerChangedLevel(ScriptBridges::changedDimension);
        VersionedCalls.afterEntityChangedLevel((from, to, origin, destination) -> EntityHandle.moved(from, to));
        NeoForge.EVENT_BUS.addListener(ServerChatEvent.class, event -> {
            if (!ScriptBridges.allowChat(PlayerChatMessage.system(event.getRawText()), event.getPlayer(), null)) {
                event.setCanceled(true);
            }
        });
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, LivingDamageEvent.Post.class, event -> {
            LivingEntity entity = event.getEntity();
            if (entity.level() instanceof ServerLevel && !entity.isDeadOrDying()) {
                ScriptBridges.afterDamage(entity, event.getSource(), event.getOriginalDamage(), NeoForgeVersion.inflictedDamage(event),
                        event.getBlockedDamage() > 0);
            }
        });
    }

    private static void cancel(PlayerInteractEvent.RightClickBlock event, InteractionResult result) {
        if (result != InteractionResult.PASS) {
            event.setCanceled(true);
            event.setCancellationResult(result);
        }
    }

    /**
     * The respawn hook, with the old player from NeoForge's clone event (as Fabric's {@code AFTER_RESPAWN} gives it). The
     * clone event is kept by the player's UUID, which the old and new players share, and matched to the respawn event by
     * identity: an entity's equality and hash are its network id, which the player list copies from the old player to the
     * new one after the clone event, so a map keyed by the player never found the event again, the old player was taken
     * for the new one and the boss bars were never handed over (B1413's {@code NEOFORGE_RESPAWN_BAR}).
     */
    private static void respawns() {
        // The events' players are Player on 26.3 and ServerPlayer on 26.4: the patterns compile on both.
        java.util.Map<java.util.UUID, PlayerEvent.Clone> clones = new java.util.HashMap<>();
        NeoForge.EVENT_BUS.addListener(PlayerEvent.Clone.class, event -> clones.put(event.getEntity().getUUID(), event));
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerRespawnEvent.class, event -> {
            if (!(event.getEntity() instanceof ServerPlayer player)) {
                return;
            }
            PlayerEvent.Clone clone = clones.remove(player.getUUID());
            if (clone != null && clone.getEntity() != player) {
                clone = null;
            }
            ServerPlayer old = clone != null && clone.getOriginal() instanceof ServerPlayer original ? original : player;
            boolean alive = clone == null ? event.isEndConquered() : !clone.isWasDeath();
            ScriptBridges.afterRespawn(old, player, alive);
        });
        // A clone with no respawn after it (another mod's copy) is not kept past the player's stay.
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerLoggedOutEvent.class, event -> clones.remove(event.getEntity().getUUID()));
    }

    /** {@link MoreEvents}'s bed events. */
    static void sleep() {
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, CanPlayerSleepEvent.class, event -> {
            if (event.getProblem() == null) {
                MoreEvents.bed(event.getEntity(), event.getPos(), ScriptEvents.PLAYER_SLEPT_EVENT);
            }
        });
        NeoForge.EVENT_BUS.addListener(PlayerWakeUpEvent.class, event -> event.getEntity().getSleepingPos()
                .ifPresent(pos -> MoreEvents.bed(event.getEntity(), pos, ScriptEvents.PLAYER_WOKE_EVENT)));
    }

    /** Whether {@code player} is a loader's stand-in player (a machine or a mod acting as one). */
    static boolean isFakePlayer(ServerPlayer player) {
        return player instanceof FakePlayer;
    }
}
