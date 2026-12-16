package dev.mcsupermods.runtime.gametest;

import io.netty.channel.embedded.EmbeddedChannel;
import java.lang.reflect.Field;
import java.util.HashMap;
import java.util.Map;
import net.minecraft.network.Connection;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;
import net.neoforged.neoforge.network.ConfigSync;
import net.neoforged.neoforge.network.registration.ChannelAttributes;
import net.neoforged.neoforge.network.registration.NetworkRegistry;

/**
 * The NeoForge GameTest mod's mock players, given NeoForge's network as B1413's {@code ParityConnections} gives the parity
 * players theirs. A mock player ({@code GameTestHelper.makeMockServerPlayerInLevel}) joins over an embedded connection that
 * never went through the configuration phase, so it has negotiated no payload channel, and NeoForge refuses to send it a
 * modded payload: {@code neoforge:advanced_open_screen} (the runtime's screens), or GeckoLib's animation trigger to every
 * mock player still in the level near a GeckoLib mob (mock players stay in the level for the whole run). As such a player
 * joins, NeoForge's own call for a mock connection marks every registered channel as negotiated, and the connection gets
 * the empty config sync entry a client with no synced configs has, which NeoForge's config sync expects of a connection
 * so marked. Only in the GameTest mod and only for an embedded connection with no payload setup: what a server sends a
 * real player is unchanged.
 */
final class TestConnections {
    private TestConnections() {}

    /** Prepares every mock player as it joins, before any other mod's join listener sends it a payload. */
    static void listen() {
        NeoForge.EVENT_BUS.addListener(EventPriority.HIGHEST, false, PlayerEvent.PlayerLoggedInEvent.class, event -> {
            // The event's player is Player on 26.3 and ServerPlayer on 26.4: the pattern compiles on both.
            if (event.getEntity() instanceof ServerPlayer player) {
                Connection connection = player.connection.getConnection();
                if (connection.channel() instanceof EmbeddedChannel && ChannelAttributes.getPayloadSetup(connection) == null) {
                    prepare(connection);
                }
            }
        });
    }

    private static void prepare(Connection connection) {
        NetworkRegistry.configureMockConnection(connection);
        try {
            Field lockField = ConfigSync.class.getDeclaredField("lock");
            Field mapField = ConfigSync.class.getDeclaredField("configsToSync");
            lockField.setAccessible(true);
            mapField.setAccessible(true);
            Object lock = lockField.get(null);
            @SuppressWarnings("unchecked")
            Map<Connection, Map<String, byte[]>> configsToSync = (Map<Connection, Map<String, byte[]>>) mapField.get(null);
            synchronized (lock) {
                configsToSync.putIfAbsent(connection, new HashMap<>());
            }
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("NeoForge's config sync could not take the mock connection", e);
        }
    }
}
