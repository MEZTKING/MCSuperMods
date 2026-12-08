package b900.mixin;

import b900.B900Spike;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.ticks.LevelTicks;
import net.minecraft.world.ticks.ScheduledTick;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** B900 spike (B1076: and fluid ticks): every block tick scheduled in the box, with its delay and priority. */
@Mixin(LevelTicks.class)
public abstract class LevelTicksMixin {
    @Inject(method = "schedule", at = @At("HEAD"))
    private void b900$schedule(ScheduledTick<?> t, CallbackInfo ci) {
        if (B900Spike.REC && t.type() instanceof Block b && B900Spike.SERVER != null) {
            long now = B900Spike.SERVER.overworld().getGameTime();
            B900Spike.ev("sched", t.pos(), B900Spike.blockId(b) + " d=" + (t.triggerTick() - now) + " p=" + t.priority().getValue());
        } else if (B900Spike.REC && t.type() instanceof net.minecraft.world.level.material.Fluid f && B900Spike.SERVER != null) {
            // B1076: fluid ticks too (R36)
            long now = B900Spike.SERVER.overworld().getGameTime();
            B900Spike.ev("sched", t.pos(), "fluid " + net.minecraft.core.registries.BuiltInRegistries.FLUID.getKey(f) + " d=" + (t.triggerTick() - now) + " p=" + t.priority().getValue());
        }
    }
}
