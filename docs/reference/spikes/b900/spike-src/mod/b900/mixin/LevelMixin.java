package b900.mixin;

import b900.B900Spike;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.state.BlockState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** B900 spike: every block state set in the traced box, and the block entity phase. */
@Mixin(Level.class)
public abstract class LevelMixin {
    @Inject(method = "setBlock(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;II)Z", at = @At("RETURN"))
    private void b900$set(BlockPos pos, BlockState st, int flags, int left, CallbackInfoReturnable<Boolean> cir) {
        if (B900Spike.REC && cir.getReturnValueZ() && (Object) this instanceof ServerLevel l) {
            B900Spike.onSet(pos, l.getBlockState(pos));
        }
    }

    @Inject(method = "tickBlockEntities", at = @At("HEAD"))
    private void b900$be(CallbackInfo ci) {
        B900Spike.phase("block_entities");
    }
}
