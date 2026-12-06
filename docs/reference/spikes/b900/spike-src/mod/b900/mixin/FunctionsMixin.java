package b900.mixin;

import b900.B900Spike;
import net.minecraft.server.ServerFunctionManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** B900 spike: the tick function tag's phase. */
@Mixin(ServerFunctionManager.class)
public abstract class FunctionsMixin {
    @Inject(method = "tick", at = @At("HEAD"))
    private void b900$functions(CallbackInfo ci) {
        B900Spike.phase("functions");
    }
}
