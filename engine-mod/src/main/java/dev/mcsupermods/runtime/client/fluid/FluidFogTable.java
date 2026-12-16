package dev.mcsupermods.runtime.client.fluid;

import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.registry.fluid.FluidDefinition;
import dev.mcsupermods.runtime.registry.fluid.MsmFluids;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import net.minecraft.client.renderer.fog.FogData;
import net.minecraft.world.level.material.Fluid;

/**
 * The fog of each project fluid with {@code fog} (ADR 0142 D5), by fluid (still and flowing alike), read by the one
 * client Mixin {@code client.fog.FogRendererMixin} while the camera is inside the fluid ({@link FluidFog}). Built once
 * by {@link FluidClient#init()} from the registered fluids; the same on both versions.
 *
 * <p>The colour always replaces vanilla's. A distance the definition leaves out keeps what vanilla chose: a project
 * fluid that behaves like water or lava is already given water's or lava's fog by its fluid tag (B1000 CS12), with
 * vanilla's own adjustments (water's slow clearing, fire resistance in lava). A fluid that behaves like neither gets
 * water's distances as measured at the start of a dive ({@link #NONE_START}, {@link #NONE_END}; B1000 CS12), since
 * vanilla gives it the open air's.
 */
public final class FluidFogTable {
    /** Start of water's fog as B1000 measured it right after diving in, for a fluid that behaves like neither. */
    public static final float NONE_START = -8f;
    /** End of water's fog as B1000 measured it right after diving in, for a fluid that behaves like neither. */
    public static final float NONE_END = 24f;

    /**
     * One fluid's fog.
     *
     * @param red   0 to 1
     * @param green 0 to 1
     * @param blue  0 to 1
     * @param start blocks from the camera; empty keeps vanilla's
     * @param end   blocks from the camera; empty keeps vanilla's
     */
    public record Fog(float red, float green, float blue, Optional<Float> start, Optional<Float> end) {
        /** The fog of a definition's {@code fog} for a fluid that behaves like {@code behaviour}. */
        public static Fog of(ClientComponents.Fog fog, FluidDefinition.Behaviour behaviour) {
            int rgb = fog.colour();
            boolean none = behaviour == FluidDefinition.Behaviour.NONE;
            Optional<Float> start = fog.start().or(() -> none ? Optional.of(NONE_START) : Optional.empty());
            Optional<Float> end = fog.end().or(() -> none ? Optional.of(NONE_END) : Optional.empty());
            return new Fog(((rgb >> 16) & 0xFF) / 255f, ((rgb >> 8) & 0xFF) / 255f, (rgb & 0xFF) / 255f, start, end);
        }
    }

    private static volatile Map<Fluid, Fog> table = Map.of();
    private static final AtomicLong APPLIED = new AtomicLong();

    private FluidFogTable() {}

    /** Builds the table from the registered fluids; called once from {@link FluidClient#init()}. */
    static void build(List<MsmFluids.Entry> fluids) {
        Map<Fluid, Fog> out = new IdentityHashMap<>();
        for (MsmFluids.Entry entry : fluids) {
            entry.definition().fog().ifPresent(fog -> {
                Fog resolved = Fog.of(fog, entry.definition().behavesLike());
                out.put(entry.fluids().still(), resolved);
                out.put(entry.fluids().flowing(), resolved);
                out.put(entry.fluids().source(), resolved);
            });
        }
        table = out;
    }

    /** No project fluid has a fog of its own (the Mixin then does nothing). */
    public static boolean isEmpty() {
        return table.isEmpty();
    }

    /** The fog of {@code fluid}, empty for a vanilla fluid or a project fluid without {@code fog}. */
    public static Optional<Fog> fogFor(Fluid fluid) {
        return Optional.ofNullable(table.get(fluid));
    }

    /**
     * Writes the distances the definition gives into vanilla's {@code data} and counts the fog as applied; the colour is
     * the fog Mixin's to write, since each version keeps it in its own place (ADR 0158 D8).
     */
    public static void apply(Fog fog, FogData data) {
        fog.start().ifPresent(start -> data.environmentalStart = start);
        fog.end().ifPresent(end -> {
            data.environmentalEnd = end;
            data.skyEnd = end;
            data.cloudEnd = end;
        });
        APPLIED.incrementAndGet();
    }

    /** How many times a fog was applied since start (client GameTests). */
    public static long applied() {
        return APPLIED.get();
    }
}
