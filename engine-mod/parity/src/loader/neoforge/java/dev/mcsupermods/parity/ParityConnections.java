package dev.mcsupermods.parity;

import java.lang.reflect.Field;
import java.util.HashMap;
import java.util.Map;
import net.minecraft.network.Connection;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.neoforge.network.ConfigSync;
import net.neoforged.neoforge.network.registration.NetworkRegistry;

/**
 * Loader seam of the parity GameTests (ADR 0159 D4; B1413): a {@link ParityEars} player's connection, made ready for the
 * loader's own networking before the player is placed. NeoForge: a connection that never went through the configuration
 * phase has negotiated no payload channel, and NeoForge disconnects a player whose connection sends or takes a modded
 * payload then ("Received a modded payload before channel negotiation"); NeoForge's own call for a mock connection
 * marks every registered channel as negotiated, as a real client's configuration does. A connection so marked is then
 * expected to have been through the configuration phase's config sync too ("configsToSync should contain an entry for
 * player"), so the test player gets the empty entry a client with no synced configs would have.
 */
final class ParityConnections {
    private ParityConnections() {}

    /** Makes {@code connection}, an embedded test connection, ready for the loader's payloads. */
    static void prepare(Connection connection) {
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
            throw new IllegalStateException("NeoForge's config sync could not take the test connection", e);
        }
    }

    /**
     * Makes the connection of {@code player}, a mock player of {@code GameTestHelper} already in the level, ready for the
     * loader's payloads, as {@link #prepare(Connection)} does before a {@link ParityEars} player is placed.
     */
    static void prepare(ServerPlayer player) {
        prepare(player.connection.getConnection());
    }
}
