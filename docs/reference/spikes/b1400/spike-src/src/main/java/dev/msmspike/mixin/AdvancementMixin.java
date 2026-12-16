package dev.msmspike.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(targets = "net.minecraft.server.PlayerAdvancements")
public abstract class AdvancementMixin {
    @Inject(method = "award(Lnet/minecraft/advancements/AdvancementHolder;Ljava/lang/String;)Z", at = @At("HEAD"))
    private void msmspike$h0(CallbackInfoReturnable<?> ci) { MixinHits.hit("AdvancementMixin.0"); }
    @Inject(method = "award(Lnet/minecraft/advancements/AdvancementHolder;Ljava/lang/String;)Z", at = @At("RETURN"))
    private void msmspike$h1(CallbackInfoReturnable<?> ci) { MixinHits.hit("AdvancementMixin.1"); }
}
