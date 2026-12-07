package dev.mcsupermods.runtime.client.fluid;

import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.registry.fluid.FluidDefinition;
import java.util.Optional;
import net.minecraft.client.renderer.fog.FogData;
import org.junit.jupiter.api.Test;

/** A fluid's own fog written over vanilla's (ADR 0142 D5). */
class FluidFogTableTest {
    private static FogData vanilla() {
        FogData data = new FogData();
        data.color.set(0.03f, 0.03f, 0.3f, 1f);
        data.environmentalStart = -8f;
        data.environmentalEnd = 24f;
        data.skyEnd = 24f;
        data.cloudEnd = 24f;
        data.renderDistanceStart = 100f;
        data.renderDistanceEnd = 128f;
        return data;
    }

    @Test
    void colourAndDistancesReplaceVanillas() {
        FogData data = vanilla();
        FluidFogTable.apply(FluidFogTable.Fog.of(new ClientComponents.Fog(0xFF8000, Optional.of(1f), Optional.of(3f)),
                FluidDefinition.Behaviour.WATER), data);
        assertEquals(1f, data.color.x());
        assertEquals(128 / 255f, data.color.y(), 1e-6);
        assertEquals(0f, data.color.z());
        assertEquals(1f, data.color.w());
        assertEquals(1f, data.environmentalStart);
        assertEquals(3f, data.environmentalEnd);
        assertEquals(3f, data.skyEnd);
        assertEquals(3f, data.cloudEnd);
        assertEquals(100f, data.renderDistanceStart);
        assertEquals(128f, data.renderDistanceEnd);
    }

    @Test
    void distancesLeftOutKeepVanillasForWaterAndLava() {
        for (FluidDefinition.Behaviour behaviour : new FluidDefinition.Behaviour[] {FluidDefinition.Behaviour.WATER,
                FluidDefinition.Behaviour.LAVA}) {
            FogData data = vanilla();
            FluidFogTable.apply(FluidFogTable.Fog.of(new ClientComponents.Fog(0x00FF00, Optional.empty(), Optional.empty()), behaviour), data);
            assertEquals(1f, data.color.y());
            assertEquals(-8f, data.environmentalStart);
            assertEquals(24f, data.environmentalEnd);
        }
    }

    @Test
    void aFluidLikeNeitherGetsWatersDistances() {
        FogData data = vanilla();
        data.environmentalStart = 500f;
        data.environmentalEnd = 600f;
        FluidFogTable.apply(FluidFogTable.Fog.of(new ClientComponents.Fog(0, Optional.empty(), Optional.of(10f)),
                FluidDefinition.Behaviour.NONE), data);
        assertEquals(FluidFogTable.NONE_START, data.environmentalStart);
        assertEquals(10f, data.environmentalEnd);
    }
}
