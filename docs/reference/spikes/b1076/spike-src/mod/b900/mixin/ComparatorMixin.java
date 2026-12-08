package b900.mixin;

import b900.B900Spike;
import net.minecraft.world.level.block.entity.ComparatorBlockEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** B900 spike: a comparator's output (kept in its block entity, not its state). */
@Mixin(ComparatorBlockEntity.class)
public abstract class ComparatorMixin {
    @Inject(method = "setOutputSignal", at = @At("HEAD"))
    private void b900$out(int v, CallbackInfo ci) {
        ComparatorBlockEntity self = (ComparatorBlockEntity) (Object) this;
        if (B900Spike.REC && self.getOutputSignal() != v) {
            B900Spike.ev("out", self.getBlockPos(), v);
        }
    }
}
