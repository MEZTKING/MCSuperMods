package b900.mixin;

import b900.B900Spike;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.BlockEventData;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.chunk.LevelChunk;
import net.minecraft.world.level.material.Fluid;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** B900 spike: phase markers at the head of the level's tick methods, scheduled ticks run and block events. */
@Mixin(ServerLevel.class)
public abstract class ServerLevelMixin {
    @Inject(method = "tick", at = @At("HEAD"))
    private void b900$tick(java.util.function.BooleanSupplier b, CallbackInfo ci) {
        B900Spike.phase("level");
    }

    @Inject(method = "tick", at = @At("RETURN"))
    private void b900$tickEnd(java.util.function.BooleanSupplier b, CallbackInfo ci) {
        B900Spike.phase("level_end");
    }

    @Inject(method = "tickTime", at = @At("HEAD"))
    private void b900$time(CallbackInfo ci) {
        B900Spike.phase("time");
    }

    @Inject(method = "tickBlock", at = @At("HEAD"))
    private void b900$block(BlockPos pos, Block block, CallbackInfo ci) {
        B900Spike.phase("block_ticks");
        if (B900Spike.REC) {
            B900Spike.ev("tick", pos, B900Spike.blockId(block));
        }
    }

    @Inject(method = "tickFluid", at = @At("HEAD"))
    private void b900$fluid(BlockPos pos, Fluid f, CallbackInfo ci) {
        B900Spike.phase("fluid_ticks");
    }

    @Inject(method = "tickChunk", at = @At("HEAD"))
    private void b900$chunk(LevelChunk c, int n, CallbackInfo ci) {
        B900Spike.phase("chunks");
    }

    @Inject(method = "runBlockEvents", at = @At("HEAD"))
    private void b900$bevs(CallbackInfo ci) {
        B900Spike.phase("block_events");
    }

    @Inject(method = "doBlockEvent", at = @At("HEAD"))
    private void b900$brun(BlockEventData d, CallbackInfoReturnable<Boolean> cir) {
        if (B900Spike.REC) {
            B900Spike.ev("brun", d.pos(), B900Spike.blockId(d.block()) + " " + d.paramA() + " " + d.paramB());
        }
    }

    @Inject(method = "blockEvent", at = @At("HEAD"))
    private void b900$bev(BlockPos pos, Block block, int a, int b, CallbackInfo ci) {
        if (B900Spike.REC) {
            B900Spike.ev("bev", pos, B900Spike.blockId(block) + " " + a + " " + b);
        }
    }

    @Inject(method = "tickNonPassenger", at = @At("HEAD"))
    private void b900$entity(Entity e, CallbackInfo ci) {
        B900Spike.phase("entities");
    }

    @Inject(method = "tickCustomSpawners", at = @At("HEAD"))
    private void b900$spawners(boolean b, CallbackInfo ci) {
        B900Spike.phase("spawners");
    }
}
