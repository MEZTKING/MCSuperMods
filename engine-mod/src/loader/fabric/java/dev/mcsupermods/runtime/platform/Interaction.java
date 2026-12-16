package dev.mcsupermods.runtime.platform;

import net.fabricmc.fabric.api.event.player.UseBlockCallback;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.BlockHitResult;

/**
 * Loader seam Interaction (ADR 0159 D3), Fabric: a player using a block or an item, before the game's own use, through
 * Fabric API's {@code UseBlockCallback} and {@code UseItemCallback}. A listener returns {@link InteractionResult#PASS}
 * to let the next listener and the game go on, any other result to end the use with it.
 */
public final class Interaction {
    private Interaction() {}

    /** A use of a block (right click on it), on both sides. */
    @FunctionalInterface
    public interface UseBlock {
        InteractionResult use(Player player, Level level, InteractionHand hand, BlockHitResult hit);
    }

    /** A use of the held item (right click in the air or before a block use passed it on), on both sides. */
    @FunctionalInterface
    public interface UseItem {
        InteractionResult use(Player player, Level level, InteractionHand hand);
    }

    /** Before a block is used. */
    public static void useBlock(UseBlock listener) {
        UseBlockCallback.EVENT.register(listener::use);
    }

    /** Before an item is used. */
    public static void useItem(UseItem listener) {
        UseItemCallback.EVENT.register(listener::use);
    }
}
