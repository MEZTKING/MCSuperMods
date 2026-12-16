package dev.mcsupermods.runtime.gametest;

import java.util.ArrayList;
import java.util.List;
import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.PlayerList;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.EntityHitResult;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1405): the loader's events a test fires by hand where a mock player cannot
 * reach the code that fires them. Fabric: the invokers of Fabric API's events.
 */
final class TestEvents {
    private TestEvents() {}

    /** The loader's after-death event for {@code entity}, as vanilla's death fires it. */
    static void died(LivingEntity entity, DamageSource source) {
        ServerLivingEntityEvents.AFTER_DEATH.invoker().afterDeath(entity, source);
    }

    /** The loader's use-entity event, which fires from the network handler a mock player cannot drive. */
    static InteractionResult useEntity(Player player, Level level, InteractionHand hand, Entity entity, EntityHitResult hit) {
        return UseEntityCallback.EVENT.invoker().interact(player, level, hand, entity, hit);
    }

    /** A chat message from {@code sender} as the loader's chat event sees it: Fabric's fires in the broadcast. */
    static void chat(PlayerList players, ServerPlayer sender, String text) {
        players.broadcastChatMessage(PlayerChatMessage.system(text), sender, ChatType.bind(ChatType.CHAT, sender));
    }

    /**
     * The block updates the loader sends after a cancelled break at {@code pos} (absolute): Fabric API's
     * {@code PlayerBlockBreakEvents.CANCELED} listener resends the 3 by 3 by 3 cube around it, x then y then z.
     */
    static List<String> cancelledBreakUpdates(BlockPos pos) {
        List<String> out = new ArrayList<>();
        BlockPos corner = pos.offset(-1, -1, -1);
        for (int x = 0; x < 3; x++) {
            for (int y = 0; y < 3; y++) {
                for (int z = 0; z < 3; z++) {
                    out.add("block " + corner.offset(x, y, z).toShortString());
                }
            }
        }
        return out;
    }
}
