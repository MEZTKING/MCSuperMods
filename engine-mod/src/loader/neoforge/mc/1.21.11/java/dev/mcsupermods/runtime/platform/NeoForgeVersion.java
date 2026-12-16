package dev.mcsupermods.runtime.platform;

import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.state.BlockState;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.living.LivingDamageEvent;
import net.neoforged.neoforge.event.level.BlockEvent;

/**
 * The few NeoForge and game calls the shared NeoForge seams make that differ by version (ADR 0159 D2; B1417), so
 * {@code Networking}, {@code EntityEvents} and {@code ScriptEventHooks} stay one file for every version. NeoForge only:
 * no shared code calls it, and Fabric has no counterpart.
 *
 * 1.21.11 (checked with {@code javap}, 2026-12-16): a block's chunk is {@code new ChunkPos(pos)}; the damage a hit dealt
 * is {@code LivingDamageEvent.Post.getNewDamage()}; breaking a block is {@code BlockEvent.BreakEvent}.
 */
public final class NeoForgeVersion {
    private NeoForgeVersion() {}

    /**
     * Whether a hit's damage event comes before the totem check, so a hit a totem saves must be reported at the totem.
     * 1.21.11: NeoForge posts {@code LivingDamageEvent.Post} inside the damage, while a lethal hit leaves the entity
     * dying, and the totem of undying saves it afterwards.
     */
    public static final boolean DAMAGE_EVENT_BEFORE_TOTEM = true;

    /** The chunk {@code pos} is in. */
    public static ChunkPos chunkOf(BlockPos pos) {
        return new ChunkPos(pos);
    }

    /** The damage a hit dealt after armour, effects and absorption. */
    public static float inflictedDamage(LivingDamageEvent.Post event) {
        return event.getNewDamage();
    }

    /** Asks {@code listener} before a player breaks a block; the break is cancelled when it answers false. */
    public static void beforeBreak(BeforeBreak listener) {
        NeoForge.EVENT_BUS.addListener(BlockEvent.BreakEvent.class, event -> {
            if (event.getLevel() instanceof Level level && !listener.allow(level, event.getPlayer(), event.getPos(), event.getState())) {
                event.setCanceled(true);
            }
        });
    }

    /** A listener of {@link #beforeBreak}. */
    @FunctionalInterface
    public interface BeforeBreak {
        /** Whether {@code player} may break {@code state} at {@code pos}. */
        boolean allow(Level level, Player player, BlockPos pos, BlockState state);
    }
}
