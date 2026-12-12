// Copied by MCSuperMods from its runtime (msm_runtime 1.5.36; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.registry.display;

import msm_test.msm.components.ClientComponents;
import java.util.List;
import net.minecraft.core.Direction;
import org.joml.Matrix4f;

/**
 * Where a display draws its items and its model (ADR 0142 D4), as pure matrices in block units with the block's
 * smallest corner at the origin. No client class: the renderer ({@code client.blockentity.MsmDisplayRenderer}) multiplies
 * its pose by these, and JUnit checks them.
 *
 * <ul>
 *   <li>A display is written for the default orientation (facing north, axis {@code y}) and turns with the block's
 *       {@code facing} or {@code axis} about the block's centre, exactly as {@code msm:shape} boxes turn
 *       ({@code MsmBlock.facingTurn} and {@code pillarTurn}): east is a quarter turn about y from north, down a quarter
 *       turn about x.</li>
 *   <li>An item is drawn centred at its {@code offset} (the Block Studio's **What it shows** picture places it there,
 *       B1011), turned by {@code spin} turns a second about the vertical axis, then by {@code rotation} (degrees about x,
 *       then y, then z), laid face up for {@code how: flat}, and scaled by {@code scale}.</li>
 *   <li>The model stands on the block's bottom centre with its geometry's front (Bedrock's north side) to the north, as
 *       a mob of the same geometry facing north would: Java model space ({@code GeoMeshReader}, feet at y 24) through
 *       vanilla's living-entity flip {@code scale(-1, -1, 1)}.</li>
 * </ul>
 */
public final class DisplayPose {
    private DisplayPose() {}

    /** Model pixels per block. */
    private static final float PIXELS = 16f;
    /** The feet of a Java model ({@code GeoMeshReader.MODEL_HEIGHT}) in blocks, with vanilla's 0.001 lift. */
    private static final float MODEL_FEET = 24f / PIXELS + 0.001f;

    /** The turn of a horizontal or directional block about its centre; north is none. */
    public static Matrix4f turn(Direction facing) {
        Matrix4f m = new Matrix4f().translate(0.5f, 0.5f, 0.5f);
        switch (facing) {
            case NORTH -> {
                // the written orientation
            }
            case EAST -> m.rotateY((float) Math.toRadians(-90));
            case SOUTH -> m.rotateY((float) Math.toRadians(180));
            case WEST -> m.rotateY((float) Math.toRadians(90));
            case DOWN -> m.rotateX((float) Math.toRadians(-90));
            case UP -> m.rotateX((float) Math.toRadians(90));
        }
        return m.translate(-0.5f, -0.5f, -0.5f);
    }

    /** The turn of a pillar about its centre; axis {@code y} is none. */
    public static Matrix4f turn(Direction.Axis axis) {
        Matrix4f m = new Matrix4f().translate(0.5f, 0.5f, 0.5f);
        switch (axis) {
            case Y -> {
                // the written orientation
            }
            case Z -> m.rotateX((float) Math.toRadians(-90));
            case X -> m.rotateY((float) Math.toRadians(-90)).rotateX((float) Math.toRadians(-90));
        }
        return m.translate(-0.5f, -0.5f, -0.5f);
    }

    /** The spin angle in degrees after {@code ticks} game ticks at {@code turnsPerSecond}, in [0, 360). */
    public static float spinDegrees(float turnsPerSecond, double ticks) {
        double degrees = ticks / 20.0 * turnsPerSecond * 360.0 % 360.0;
        return (float) (degrees < 0 ? degrees + 360.0 : degrees);
    }

    /** One shown item's pose inside the block's (already turned) space, after {@code ticks} game ticks. */
    public static Matrix4f item(ClientComponents.DisplayItem item, double ticks) {
        List<Float> offset = item.offset();
        List<Float> rotation = item.rotation();
        Matrix4f m = new Matrix4f().translate(offset.get(0), offset.get(1), offset.get(2));
        if (item.spin() != 0f) {
            m.rotateY((float) Math.toRadians(spinDegrees(item.spin(), ticks)));
        }
        m.rotateX((float) Math.toRadians(rotation.get(0)))
                .rotateY((float) Math.toRadians(rotation.get(1)))
                .rotateZ((float) Math.toRadians(rotation.get(2)));
        if (item.how() == ClientComponents.DisplayHow.FLAT) {
            m.rotateX((float) Math.toRadians(-90)); // the item's face (towards +z) turned to face up
        }
        return m.scale(item.scale());
    }

    /** The model's pose inside the block's (already turned) space: Java model space to block units. */
    public static Matrix4f model() {
        return new Matrix4f().translate(0.5f, 0f, 0.5f).scale(-1f, -1f, 1f).translate(0f, -MODEL_FEET, 0f);
    }
}
