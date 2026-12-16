package dev.msmspike.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(targets = "net.minecraft.world.entity.Entity")
public abstract class EntityFluidMixin {
    @Inject(method = "isInWater()Z", at = @At("HEAD"))
    private void msmspike$h0(CallbackInfoReturnable<?> ci) { MixinHits.hit("EntityFluidMixin.0"); }
    @Inject(method = "isInLava()Z", at = @At("HEAD"))
    private void msmspike$h1(CallbackInfoReturnable<?> ci) { MixinHits.hit("EntityFluidMixin.1"); }
    @Inject(method = "isUnderWater()Z", at = @At("HEAD"))
    private void msmspike$h2(CallbackInfoReturnable<?> ci) { MixinHits.hit("EntityFluidMixin.2"); }
}
