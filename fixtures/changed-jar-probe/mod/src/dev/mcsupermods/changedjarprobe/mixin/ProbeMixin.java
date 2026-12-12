package dev.mcsupermods.changedjarprobe.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * The B1341 probe mod's Mixin (MSM's own): at the head of {@code MinecraftServer.tickServer} it sets a system property
 * that {@code ChangedJarProbeTest} reads, so a run shows that the Mixin configuration and the class, copied into a
 * changed jar as stored, were applied. The target is named by a string, so the class compiles against the Mixin
 * library alone; Minecraft's names are Mojang's on both targets, so no refmap is needed.
 */
@Mixin(targets = "net.minecraft.server.MinecraftServer")
abstract class ProbeMixin {
    /** Set to {@code applied} by the first server tick. */
    private static final String MIXIN_PROPERTY = "msm.changed_jar_probe.mixin";

    @Inject(method = "tickServer", at = @At("HEAD"))
    private void msmChangedJarProbe$tick(CallbackInfo ci) {
        System.setProperty(MIXIN_PROPERTY, "applied");
    }
}
