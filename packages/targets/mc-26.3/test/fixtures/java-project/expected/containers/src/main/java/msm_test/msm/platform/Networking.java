// Copied by MCSuperMods from its runtime (msm_runtime 1.5.42; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.platform;

import java.util.Collection;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayNetworking;
import net.fabricmc.fabric.api.networking.v1.PlayerLookup;
import net.fabricmc.fabric.api.networking.v1.ServerPlayNetworking;
import net.minecraft.core.BlockPos;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;

/**
 * Loader seam Networking (ADR 0159 D3), Fabric: receiving and sending the runtime's play payloads through Fabric API's
 * networking. A payload type is registered by the version seam {@code net.PayloadTypes}; the client's side is
 * {@link Client}, a class of its own, so a dedicated server never loads Fabric's client networking. It names nothing of
 * the runtime, so an ejected Java project copies it with the classes that call it.
 */
public final class Networking {
    private Networking() {}

    /** Hands each {@code type} payload a client sends to {@code handler} on the server thread, with its sender. */
    public static <T extends CustomPacketPayload> void receiveOnServer(CustomPacketPayload.Type<T> type, BiConsumer<ServerPlayer, T> handler) {
        ServerPlayNetworking.registerGlobalReceiver(type, (payload, context) -> handler.accept(context.player(), payload));
    }

    /** Whether {@code player}'s client takes {@code type} payloads. */
    public static boolean canSend(ServerPlayer player, CustomPacketPayload.Type<?> type) {
        return ServerPlayNetworking.canSend(player, type);
    }

    /** Sends {@code payload} to {@code player}. */
    public static void send(ServerPlayer player, CustomPacketPayload payload) {
        ServerPlayNetworking.send(player, payload);
    }

    /** The players whose clients have the chunk of {@code pos} in {@code level} loaded. */
    public static Collection<ServerPlayer> tracking(ServerLevel level, BlockPos pos) {
        return PlayerLookup.tracking(level, pos);
    }

    /** The client's side. */
    public static final class Client {
        private Client() {}

        /** Hands each {@code type} payload the server sends to {@code handler} (on the render thread). */
        public static <T extends CustomPacketPayload> void receive(CustomPacketPayload.Type<T> type, Consumer<T> handler) {
            ClientPlayNetworking.registerGlobalReceiver(type, (payload, context) -> handler.accept(payload));
        }

        /** Whether the server takes {@code type} payloads (false without a connection). */
        public static boolean canSend(CustomPacketPayload.Type<?> type) {
            return ClientPlayNetworking.canSend(type);
        }

        /** Sends {@code payload} to the server. */
        public static void send(CustomPacketPayload payload) {
            ClientPlayNetworking.send(payload);
        }
    }
}
