package dev.mcsupermods.runtime.client.fog;

import dev.mcsupermods.runtime.client.fluid.FluidFog;
import dev.mcsupermods.runtime.client.fluid.FluidFogTable;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.fog.FogData;
import net.minecraft.client.renderer.fog.FogRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * A project fluid's own fog (ADR 0142 D5 and D11 as amended after the spike B1000, CS10, CS11, CS22): at the return of
 * {@code FogRenderer.setupFog}, while the camera is inside a project fluid whose definition has {@code fog}, the
 * returned {@code FogData}'s colour and distances ({@code color}, {@code environmentalStart},
 * {@code environmentalEnd}, {@code skyEnd}, {@code cloudEnd}) become the definition's ({@link FluidFogTable}). Nothing
 * else is read or written; outside such a fluid the method's result is untouched.
 *
 * <p>Why a Mixin (DESIGN section 10 "Mixin policy"): Fabric API has no fog event or registry on either version (B1000
 * read every module); 26.3's fog environments are a private static list reachable only by reflection, 26.4's list is
 * immutable and its {@code FogType} a closed enum, so no fog of the project's own can be added through vanilla either.
 * {@code GameRenderer} uploads what {@code setupFog} returns on both versions, so changing the returned data is enough.
 * The handler takes no target arguments, so this one class matches 26.3's five-argument and 26.4's six-argument
 * method. Client only: the config {@code msm_runtime.client.mixins.json} is listed with {@code environment: client},
 * so a dedicated server loads none of it. This package holds nothing else (a class in a Mixin package cannot be
 * referenced): the helpers are {@link FluidFog} (the version seam) and {@link FluidFogTable} in {@code client/fluid/}.
 * Covered by {@code MsmFogClientGameTest} on both versions (the fog colour's pixels under a project fluid; it fails
 * without this Mixin).
 *
 * <p>A version seam since ADR 0158 D8: 1.21.11's {@code setupFog} returns the colour, not a {@code FogData}, so each
 * version's overlay has its own {@code FogRendererMixin} under the one name the client Mixin config lists. 26.3 and 26.4
 * share this file.
 */
@Mixin(FogRenderer.class)
abstract class FogRendererMixin {
    @Inject(method = "setupFog", at = @At("RETURN"))
    private void msm$ownFluidFog(CallbackInfoReturnable<FogData> cir) {
        FogData data = cir.getReturnValue();
        if (data == null || FluidFogTable.isEmpty()) {
            return;
        }
        FluidFog.cameraFluid(Minecraft.getInstance().gameRenderer.mainCamera())
                .flatMap(FluidFogTable::fogFor)
                .ifPresent(fog -> {
                    data.color.set(fog.red(), fog.green(), fog.blue(), 1f);
                    FluidFogTable.apply(fog, data);
                });
    }
}
