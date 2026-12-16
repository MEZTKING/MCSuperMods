package dev.mcsupermods.runtime.net;

import net.fabricmc.fabric.api.networking.v1.PayloadTypeRegistry;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;

/**
 * Version seam (ADR 0038 D2, ADR 0089, ADR 0158 D8): Fabric's registries of play payload types, renamed between versions.
 * 1.21.11 (Fabric API 0.141.7+1.21.11): {@code PayloadTypeRegistry.playS2C()} and {@code playC2S()} (checked with {@code javap},
 * 2026-12-16).
 */
public final class PayloadTypes {
    private PayloadTypes() {}

    /** Registers a payload the server sends to clients. */
    public static <T extends CustomPacketPayload> void clientbound(CustomPacketPayload.Type<T> type,
            StreamCodec<? super RegistryFriendlyByteBuf, T> codec) {
        PayloadTypeRegistry.playS2C().register(type, codec);
    }

    /** Registers a payload a client sends to the server. */
    public static <T extends CustomPacketPayload> void serverbound(CustomPacketPayload.Type<T> type,
            StreamCodec<? super RegistryFriendlyByteBuf, T> codec) {
        PayloadTypeRegistry.playC2S().register(type, codec);
    }
}
