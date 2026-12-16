package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.components.ItemComponents;
import java.util.Map;

/**
 * Version seam (ADR 0038 D2, ADR 0044 D3, ADR 0158 D8): the nine floats vanilla passes to {@code Item.Properties.spear}
 * per tier: attack duration (seconds), kinetic damage multiplier, kinetic delay (seconds), dismount max duration and min
 * speed, knockback max duration and min speed, damage max duration and min relative speed. A custom material uses
 * iron's. 1.21.11: read from {@code Items.<clinit>} of the 1.21.11 jar (2026-12-16); its dismount min speeds are lower than 26.x's for every tier but wood.
 */
public final class SpearConstants {
    private SpearConstants() {}

    /** The constants of each tier, in {@code Item.Properties.spear}'s order. */
    public static final Map<ItemComponents.ToolTier, float[]> BY_TIER = Map.of(
            ItemComponents.ToolTier.WOOD, new float[] {0.65f, 0.7f, 0.75f, 5.0f, 14.0f, 10.0f, 5.1f, 15.0f, 4.6f},
            ItemComponents.ToolTier.STONE, new float[] {0.75f, 0.82f, 0.7f, 4.5f, 10.0f, 9.0f, 5.1f, 13.75f, 4.6f},
            ItemComponents.ToolTier.COPPER, new float[] {0.85f, 0.82f, 0.65f, 4.0f, 9.0f, 8.25f, 5.1f, 12.5f, 4.6f},
            ItemComponents.ToolTier.IRON, new float[] {0.95f, 0.95f, 0.6f, 2.5f, 8.0f, 6.75f, 5.1f, 11.25f, 4.6f},
            ItemComponents.ToolTier.GOLD, new float[] {0.95f, 0.7f, 0.7f, 3.5f, 10.0f, 8.5f, 5.1f, 13.75f, 4.6f},
            ItemComponents.ToolTier.DIAMOND, new float[] {1.05f, 1.075f, 0.5f, 3.0f, 7.5f, 6.5f, 5.1f, 10.0f, 4.6f},
            ItemComponents.ToolTier.NETHERITE, new float[] {1.15f, 1.2f, 0.4f, 2.5f, 7.0f, 5.5f, 5.1f, 8.75f, 4.6f});
}
