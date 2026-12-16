package dev.mcsupermods.runtime.net;

import dev.mcsupermods.runtime.platform.Networking;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;

/**
 * The runtime's play payload types, NeoForge (ADR 0089; ADR 0159 D3; B1408): NeoForge registers a type with its codec
 * (and the server's handler) in {@code RegisterPayloadHandlersEvent}, through the loader seam {@link Networking}.
 */
public final class PayloadTypes {
    private PayloadTypes() {}

    /** A payload the server sends to clients. */
    public static <T extends CustomPacketPayload> void clientbound(CustomPacketPayload.Type<T> type,
            StreamCodec<? super RegistryFriendlyByteBuf, T> codec) {
        Networking.clientbound(type, codec);
    }

    /** A payload clients send to the server. */
    public static <T extends CustomPacketPayload> void serverbound(CustomPacketPayload.Type<T> type,
            StreamCodec<? super RegistryFriendlyByteBuf, T> codec) {
        Networking.serverbound(type, codec);
    }
}
