package b900.mixin;

import b900.B900Spike;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.BaseCommandBlock;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** B900 spike: a command block running its command. */
@Mixin(BaseCommandBlock.class)
public abstract class CommandBlockMixin {
    @Inject(method = "performCommand", at = @At("HEAD"))
    private void b900$cmd(ServerLevel l, CallbackInfoReturnable<Boolean> cir) {
        if (B900Spike.REC) {
            B900Spike.ev("cmd", null, ((BaseCommandBlock) (Object) this).getCommand());
        }
    }
}
