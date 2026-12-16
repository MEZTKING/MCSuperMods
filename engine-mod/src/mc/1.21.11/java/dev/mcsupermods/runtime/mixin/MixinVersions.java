package dev.mcsupermods.runtime.mixin;

/**
 * Version seam (ADR 0038 D2): which version-only Mixins this Minecraft version applies. Plain booleans, no Minecraft
 * types, because {@link MsmMixinPlugin} asks before the game is loaded.
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same. {@code EntityFluidMixin} stays off: as on
 * 26.3, 1.21.11's {@code Entity} keeps its fluid heights by fluid tag ({@code fluidHeight},
 * {@code updateFluidHeightAndDoFluidPushing(TagKey, double)}, checked with {@code javap}, 2026-12-16), so a project
 * fluid in {@code #minecraft:water} or {@code #minecraft:lava} is swum in through its tag alone.
 */
final class MixinVersions {
    private MixinVersions() {}

    /** Whether {@code EntityFluidMixin} (ADR 0099 amendment) applies: 26.3 does not need it. */
    static boolean entityFluid() {
        return false;
    }
}
