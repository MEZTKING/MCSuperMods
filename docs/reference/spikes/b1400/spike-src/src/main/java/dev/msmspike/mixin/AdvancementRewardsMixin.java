package dev.msmspike.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(targets = "net.minecraft.advancements.AdvancementRewards")
public abstract class AdvancementRewardsMixin {
    @Inject(method = "grant(Lnet/minecraft/server/level/ServerPlayer;)V", at = @At("HEAD"))
    private void msmspike$h0(CallbackInfo ci) { MixinHits.hit("AdvancementRewardsMixin.0"); }
}
