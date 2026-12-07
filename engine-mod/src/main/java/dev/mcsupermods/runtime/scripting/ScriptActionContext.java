package dev.mcsupermods.runtime.scripting;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.Vec3;

/**
 * Where a {@code run_script} action runs (ADR 0032 D4): what {@code ActionEvent} shows the handler. The runtime's event
 * context is one; an ejected project's generated events make one with {@link #of}.
 */
public interface ScriptActionContext {
    /** The server level. */
    ServerLevel level();

    /** The block whose definition fired the event, or null ({@code ActionEvent.pos} and {@code block}). */
    BlockPos block();

    /** Where effects happen ({@code ActionEvent.pos} when there is no block). */
    Vec3 origin();

    /** The player involved, or null. */
    Player player();

    /** The entity of the event (the mob of an entity definition, a holder, a thrower, a stepper), or null. */
    Entity entity();

    /** The other living entity of the event, or null. */
    LivingEntity other();

    /** A context of these values. */
    static ScriptActionContext of(ServerLevel level, BlockPos block, Vec3 origin, Player player, Entity entity, LivingEntity other) {
        return new Of(level, block, origin, player, entity, other);
    }

    /** The context {@link #of} makes. */
    record Of(ServerLevel level, BlockPos block, Vec3 origin, Player player, Entity entity, LivingEntity other)
            implements ScriptActionContext {}
}
