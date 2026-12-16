package dev.mcsupermods.runtime.platform;

import java.util.Collection;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.core.BlockPos;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.ChunkPos;
import net.neoforged.neoforge.client.network.ClientPacketDistributor;
import net.neoforged.neoforge.network.PacketDistributor;

/**
 * Loader seam Networking (ADR 0159 D3; B1408), NeoForge: receiving and sending the runtime's play payloads through
 * NeoForge's networking. NeoForge takes a payload type with its codec and its server handler together, in
 * {@code RegisterPayloadHandlersEvent} ({@link #clientbound}, {@link #serverbound}, called by the version seam
 * {@code net.PayloadTypes}); the server's handler for a type is the one {@link #receiveOnServer} gives, looked up when a
 * payload comes, on the server thread. Every type is optional, so a client without the runtime may still join, as on
 * Fabric. The client's side is {@link Client}, a class of its own, so a dedicated server never loads the client classes.
 * It names nothing of the runtime, so an ejected Java project could copy it with the classes that call it.
 */
public final class Networking {
    private Networking() {}

    private static final Map<CustomPacketPayload.Type<?>, BiConsumer<ServerPlayer, ?>> SERVER_HANDLERS = new ConcurrentHashMap<>();

    /** Registers {@code type}, sent by the server to clients, with its codec. */
    public static <T extends CustomPacketPayload> void clientbound(CustomPacketPayload.Type<T> type,
            StreamCodec<? super RegistryFriendlyByteBuf, T> codec) {
        ModEvents.payloads().add(event -> event.registrar("1").optional().playToClient(type, codec));
    }

    /** Registers {@code type}, sent by clients to the server, with its codec and the handler {@link #receiveOnServer} gives. */
    public static <T extends CustomPacketPayload> void serverbound(CustomPacketPayload.Type<T> type,
            StreamCodec<? super RegistryFriendlyByteBuf, T> codec) {
        ModEvents.payloads().add(event -> event.registrar("1").optional().playToServer(type, codec, (payload, context) -> {
            if (context.player() instanceof ServerPlayer player) {
                handle(type, player, payload);
            }
        }));
    }

    @SuppressWarnings("unchecked")
    private static <T extends CustomPacketPayload> void handle(CustomPacketPayload.Type<T> type, ServerPlayer player, T payload) {
        BiConsumer<ServerPlayer, T> handler = (BiConsumer<ServerPlayer, T>) SERVER_HANDLERS.get(type);
        if (handler != null) {
            handler.accept(player, payload);
        }
    }

    /** Hands each {@code type} payload a client sends to {@code handler} on the server thread, with its sender. */
    public static <T extends CustomPacketPayload> void receiveOnServer(CustomPacketPayload.Type<T> type, BiConsumer<ServerPlayer, T> handler) {
        SERVER_HANDLERS.put(type, handler);
    }

    /** Whether {@code player}'s client takes {@code type} payloads. */
    public static boolean canSend(ServerPlayer player, CustomPacketPayload.Type<?> type) {
        return player.connection != null && player.connection.hasChannel(type);
    }

    /** Sends {@code payload} to {@code player}. */
    public static void send(ServerPlayer player, CustomPacketPayload payload) {
        PacketDistributor.sendToPlayer(player, payload);
    }

    /** The players whose clients have the chunk of {@code pos} in {@code level} loaded. */
    public static Collection<ServerPlayer> tracking(ServerLevel level, BlockPos pos) {
        return level.getChunkSource().chunkMap.getPlayers(ChunkPos.containing(pos), false);
    }

    /** The client's side. */
    public static final class Client {
        private Client() {}

        /** Hands each {@code type} payload the server sends to {@code handler} (on the client's main thread). */
        public static <T extends CustomPacketPayload> void receive(CustomPacketPayload.Type<T> type, Consumer<T> handler) {
            ClientEvents.payloadHandlers().add(event -> event.register(type, (payload, context) -> handler.accept(payload)));
        }

        /** Whether the server takes {@code type} payloads (false without a connection). */
        public static boolean canSend(CustomPacketPayload.Type<?> type) {
            ClientPacketListener connection = Minecraft.getInstance().getConnection();
            return connection != null && connection.hasChannel(type);
        }

        /** Sends {@code payload} to the server. */
        public static void send(CustomPacketPayload payload) {
            ClientPacketDistributor.sendToServer(payload);
        }
    }
}
