package dev.mcsupermods.runtime.gametest.b1000.mixin;

import dev.mcsupermods.runtime.gametest.b1000.B1000Client;
import dev.mcsupermods.runtime.gametest.b1000.B1000FogEnvironment;
import dev.mcsupermods.runtime.gametest.b1000.B1000Spike;
import net.minecraft.client.renderer.fog.FogData;
import net.minecraft.client.renderer.fog.FogRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * B1000 spike (CS22): a client-only Mixin probe. It only reads the fog vanilla chose (CS12's numbers) and counts calls,
 * and, while {@code B1000Client.mixinOverride} is set, gives the camera's project fluid its own colour and
 * distances (the 26.4 route, CS11), so a GameTest can tell whether a client-only config loads on each version and stays out of a dedicated server. The
 * handler takes no target arguments, so one class matches both versions' {@code setupFog} (26.4 adds a boolean).
 */
@Mixin(FogRenderer.class)
public abstract class B1000FogRendererMixin {
    @Inject(method = "setupFog", at = @At("RETURN"))
    private void b1000$afterSetupFog(CallbackInfoReturnable<FogData> cir) {
        B1000Spike.fogMixinCalls++;
        FogData data = cir.getReturnValue();
        if (B1000Client.mixinOverride && B1000FogEnvironment.cameraInFluid()) {
            // The route for a fluid's own fog where no environment can be added: change what setupFog returns.
            // GameRenderer uploads the returned data (updateBuffer) after this returns, on both versions.
            data.color.set(B1000FogEnvironment.red, B1000FogEnvironment.green, B1000FogEnvironment.blue, 1f);
            data.environmentalStart = B1000FogEnvironment.start;
            data.environmentalEnd = B1000FogEnvironment.end;
            data.skyEnd = B1000FogEnvironment.end;
            data.cloudEnd = B1000FogEnvironment.end;
            B1000Client.mixinOverrides++;
        }
        B1000Client.lastFog(data);
    }
}
