package dev.msmspike.mixin;

import java.util.List;
import java.util.Set;
import org.objectweb.asm.tree.ClassNode;
import org.spongepowered.asm.mixin.extensibility.IMixinConfigPlugin;
import org.spongepowered.asm.mixin.extensibility.IMixinInfo;

/** Same shape as MsmMixinPlugin: adds the version-only Mixin from getMixins. */
public final class SpikeMixinPlugin implements IMixinConfigPlugin {
    @Override public void onLoad(String mixinPackage) { org.slf4j.LoggerFactory.getLogger("msmspike").info("[B1400] mixin plugin loaded for {}", mixinPackage); }
    @Override public String getRefMapperConfig() { return null; }
    @Override public boolean shouldApplyMixin(String targetClassName, String mixinClassName) { return true; }
    @Override public void acceptTargets(Set<String> myTargets, Set<String> otherTargets) {}
    @Override public List<String> getMixins() { return List.of("EntityFluidMixin"); }
    @Override public void preApply(String t, ClassNode c, String m, IMixinInfo i) {}
    @Override public void postApply(String t, ClassNode c, String m, IMixinInfo i) { org.slf4j.LoggerFactory.getLogger("msmspike").info("[B1400] mixin applied {} -> {}", m, t); }
}
