package dev.msmspike.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(targets = "net.minecraft.world.level.ServerExplosion")
public abstract class ServerExplosionMixin {
    @Inject(method = "explode()I", at = @At("HEAD"))
    private void msmspike$h0(CallbackInfoReturnable<?> ci) { MixinHits.hit("ServerExplosionMixin.0"); }
    @Inject(method = "interactWithBlocks(Ljava/util/List;)V", at = @At("HEAD"))
    private void msmspike$h1(CallbackInfo ci) { MixinHits.hit("ServerExplosionMixin.1"); }
    @Inject(method = "createFire(Ljava/util/List;)V", at = @At("HEAD"))
    private void msmspike$h2(CallbackInfo ci) { MixinHits.hit("ServerExplosionMixin.2"); }
}
