package b900.mixin;

import b900.B900Spike;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** B900 spike: the server's own phases. */
@Mixin(MinecraftServer.class)
public abstract class ServerMixin {
    @Inject(method = "tickChildren", at = @At("HEAD"))
    private void b900$children(java.util.function.BooleanSupplier b, CallbackInfo ci) {
        B900Spike.phase("children");
    }

    @Inject(method = "tickConnection", at = @At("HEAD"))
    private void b900$net(CallbackInfo ci) {
        B900Spike.phase("network");
    }
}
