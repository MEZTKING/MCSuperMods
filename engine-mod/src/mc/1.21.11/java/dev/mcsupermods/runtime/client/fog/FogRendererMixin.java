package dev.mcsupermods.runtime.client.fog;

import dev.mcsupermods.runtime.client.fluid.FluidFog;
import dev.mcsupermods.runtime.client.fluid.FluidFogTable;
import java.util.Optional;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.fog.FogData;
import net.minecraft.client.renderer.fog.FogRenderer;
import org.joml.Vector4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArgs;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import org.spongepowered.asm.mixin.injection.invoke.arg.Args;

/**
 * A project fluid's own fog on 1.21.11 (ADR 0142 D5, ADR 0158 D8): the version seam of 26.x's
 * {@code FogRendererMixin}, under the same name in the same package, so the client Mixin config lists one class on
 * every version. 1.21.11's {@code FogRenderer.setupFog} (checked with {@code javap}, 2026-12-16) returns the fog's
 * colour as a {@code Vector4f} and writes the distances itself through its private
 * {@code updateBuffer(ByteBuffer, int, Vector4f, float x6)}, whose six floats are, as {@code setupFog} passes them
 * (decompiled, B1395b), the environmental start and end, the render distance start and end, the sky end and the cloud
 * end. So, while the camera is inside a project fluid whose definition has {@code fog}
 * ({@link FluidFog}, {@link FluidFogTable}):
 *
 * <ul>
 *   <li>the distances and the colour handed to {@code updateBuffer} become the definition's ({@link #msm$ownFluidFog});
 *   <li>the colour {@code setupFog} returns (the sky's clear colour) becomes the definition's
 *       ({@link #msm$ownFogColour}).
 * </ul>
 *
 * <p>Outside such a fluid nothing is changed. Client only, through {@code msm_runtime.client.mixins.json}. The fog's
 * pixels are checked by {@code MsmFogClientGameTest} on 1.21.11 too (B1395b: replacing the returned colour needs a
 * cancellable injection).
 */
@Mixin(FogRenderer.class)
abstract class FogRendererMixin {
    @ModifyArgs(method = "setupFog", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/client/renderer/fog/FogRenderer;updateBuffer(Ljava/nio/ByteBuffer;ILorg/joml/Vector4f;FFFFFF)V"))
    private void msm$ownFluidFog(Args args) {
        msm$cameraFog().ifPresent(fog -> {
            FogData data = new FogData();
            data.environmentalStart = args.<Float>get(3);
            data.environmentalEnd = args.<Float>get(4);
            data.renderDistanceStart = args.<Float>get(5);
            data.renderDistanceEnd = args.<Float>get(6);
            data.skyEnd = args.<Float>get(7);
            data.cloudEnd = args.<Float>get(8);
            FluidFogTable.apply(fog, data);
            args.set(2, new Vector4f(fog.red(), fog.green(), fog.blue(), 1f));
            args.set(3, data.environmentalStart);
            args.set(4, data.environmentalEnd);
            args.set(7, data.skyEnd);
            args.set(8, data.cloudEnd);
        });
    }

    @Inject(method = "setupFog", at = @At("RETURN"), cancellable = true)
    private void msm$ownFogColour(CallbackInfoReturnable<Vector4f> cir) {
        Vector4f colour = cir.getReturnValue();
        if (colour != null) {
            msm$cameraFog().ifPresent(fog -> cir.setReturnValue(new Vector4f(fog.red(), fog.green(), fog.blue(), 1f)));
        }
    }

    /** The fog of the project fluid the camera is in, if it has one. */
    private static Optional<FluidFogTable.Fog> msm$cameraFog() {
        if (FluidFogTable.isEmpty()) {
            return Optional.empty();
        }
        return FluidFog.cameraFluid(Minecraft.getInstance().gameRenderer.getMainCamera()).flatMap(FluidFogTable::fogFor);
    }
}
