package dev.mcsupermods.runtime.gametest.b1000;

import com.mojang.authlib.GameProfile;
import io.netty.channel.ChannelFutureListener;
import io.netty.channel.embedded.EmbeddedChannel;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.game.ClientboundBundlePacket;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.level.GameType;
import net.minecraft.world.phys.Vec3;

/** B1000 spike: real joined players whose connection keeps every packet (as the runtime's RecordingPlayers). */
final class B1000Players {
    private B1000Players() {}

    static final class Recording extends Connection {
        final List<Packet<?>> sent = new ArrayList<>();

        Recording() {
            super(PacketFlow.SERVERBOUND);
        }

        @Override
        public void send(Packet<?> packet, ChannelFutureListener listener, boolean flush) {
            open(packet);
            super.send(packet, listener, flush);
        }

        private void open(Packet<?> packet) {
            if (packet instanceof ClientboundBundlePacket bundle) {
                bundle.subPackets().forEach(this::open);
            } else {
                sent.add(packet);
            }
        }

        List<Packet<?>> take() {
            List<Packet<?>> out = List.copyOf(sent);
            sent.clear();
            return out;
        }
    }

    record Recorded(ServerPlayer player, Recording connection) implements AutoCloseable {
        @Override
        public void close() {
            player.level().getServer().getPlayerList().remove(player);
        }
    }

    static Recorded join(GameTestHelper helper, String name, Vec3 rel, GameType mode) {
        ServerLevel level = helper.getLevel();
        CommonListenerCookie cookie = CommonListenerCookie.createInitial(new GameProfile(UUID.randomUUID(), name), false);
        ServerPlayer player = new ServerPlayer(level.getServer(), level, cookie.gameProfile(), cookie.clientInformation());
        Recording connection = new Recording();
        new EmbeddedChannel(connection);
        level.getServer().getPlayerList().placeNewPlayer(connection, player, cookie);
        player.setGameMode(mode);
        player.snapTo(helper.absoluteVec(rel));
        connection.take();
        return new Recorded(player, connection);
    }
}
