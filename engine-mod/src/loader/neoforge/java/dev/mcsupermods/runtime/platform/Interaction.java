package dev.mcsupermods.runtime.platform;

import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.BlockHitResult;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;

/**
 * Loader seam Interaction (ADR 0159 D3; B1408), NeoForge: a player using a block or an item, before the game's own use,
 * through NeoForge's right-click events on both sides. A listener returns {@link InteractionResult#PASS} to let the next
 * listener and the game go on, any other result to end the use with it (the event cancelled with that result, so later
 * listeners never see it, as with Fabric's callbacks).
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
        NeoForge.EVENT_BUS.addListener(PlayerInteractEvent.RightClickBlock.class, event -> {
            InteractionResult result = listener.use(event.getEntity(), event.getLevel(), event.getHand(), event.getHitVec());
            if (result != InteractionResult.PASS) {
                event.setCanceled(true);
                event.setCancellationResult(result);
            }
        });
    }

    /** Before an item is used. */
    public static void useItem(UseItem listener) {
        NeoForge.EVENT_BUS.addListener(PlayerInteractEvent.RightClickItem.class, event -> {
            InteractionResult result = listener.use(event.getEntity(), event.getLevel(), event.getHand());
            if (result != InteractionResult.PASS) {
                event.setCanceled(true);
                event.setCancellationResult(result);
            }
        });
    }
}
