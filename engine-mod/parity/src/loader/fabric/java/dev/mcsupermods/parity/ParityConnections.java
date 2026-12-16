package dev.mcsupermods.parity;

import net.minecraft.network.Connection;
import net.minecraft.server.level.ServerPlayer;

/**
 * Loader seam of the parity GameTests (ADR 0159 D4; B1413): a {@link ParityEars} player's connection, made ready for the
 * loader's own networking before the player is placed. Fabric: nothing to do, as Fabric API sends and takes its
 * payloads on any play connection.
 */
final class ParityConnections {
    private ParityConnections() {}

    /** Makes {@code connection}, an embedded test connection, ready for the loader's payloads. */
    static void prepare(Connection connection) {}

    /** Makes the connection of {@code player}, a mock player already in the level, ready for the loader's payloads. */
    static void prepare(ServerPlayer player) {}
}
