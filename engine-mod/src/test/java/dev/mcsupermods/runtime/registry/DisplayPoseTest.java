package dev.mcsupermods.runtime.registry;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.registry.display.DisplayPose;
import java.util.List;
import net.minecraft.core.Direction;
import org.joml.Matrix4f;
import org.joml.Vector3f;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * {@link DisplayPose} (ADR 0142 D4, B1005): a display turns with its block exactly as {@code msm:shape} boxes do
 * ({@code MsmBlock.facingTurn} and {@code pillarTurn}), spins at its {@code spin} turns a second, and lays a flat item face
 * up; the model stands on the block's bottom centre.
 */
class DisplayPoseTest {
    private static final double[] BOX = {1, 2, 3, 5, 9, 14};
    private static final float EPS = 1e-4f;

    /** {@code MsmBlock} is a block class: the game's registries must be bootstrapped before it loads. */
    @BeforeAll
    static void bootstrap() {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
    }

    /** The box (pixels) through {@code m} (blocks), as min and max corners in pixels. */
    private static double[] through(Matrix4f m, double[] box) {
        double[] out = {Double.MAX_VALUE, Double.MAX_VALUE, Double.MAX_VALUE, -Double.MAX_VALUE, -Double.MAX_VALUE, -Double.MAX_VALUE};
        for (int corner = 0; corner < 8; corner++) {
            Vector3f p = m.transformPosition(
                    (float) box[(corner & 1) == 0 ? 0 : 3] / 16f,
                    (float) box[(corner & 2) == 0 ? 1 : 4] / 16f,
                    (float) box[(corner & 4) == 0 ? 2 : 5] / 16f, new Vector3f());
            float[] c = {p.x * 16f, p.y * 16f, p.z * 16f};
            for (int i = 0; i < 3; i++) {
                out[i] = Math.min(out[i], Math.round(c[i] * 1000f) / 1000.0);
                out[i + 3] = Math.max(out[i + 3], Math.round(c[i] * 1000f) / 1000.0);
            }
        }
        return out;
    }

    @Test
    void facingTurnsAsShapeBoxes() {
        for (Direction facing : Direction.values()) {
            assertArrayEquals(MsmBlock.facingTurn(facing).apply(BOX), through(DisplayPose.turn(facing), BOX), 1e-3, facing.toString());
        }
    }

    @Test
    void axisTurnsAsShapeBoxes() {
        for (Direction.Axis axis : Direction.Axis.values()) {
            assertArrayEquals(MsmBlock.pillarTurn(axis).apply(BOX), through(DisplayPose.turn(axis), BOX), 1e-3, axis.toString());
        }
    }

    @Test
    void spinIsTurnsASecond() {
        assertEquals(0f, DisplayPose.spinDegrees(1f, 0), EPS);
        assertEquals(180f, DisplayPose.spinDegrees(1f, 10), EPS);
        assertEquals(90f, DisplayPose.spinDegrees(0.25f, 20), EPS);
        assertEquals(270f, DisplayPose.spinDegrees(-0.25f, 20), EPS);
    }

    private static ClientComponents.DisplayItem item(float spin, ClientComponents.DisplayHow how, float... rotation) {
        List<Float> r = rotation.length == 0 ? List.of(0f, 0f, 0f) : List.of(rotation[0], rotation[1], rotation[2]);
        return new ClientComponents.DisplayItem(0, List.of(0.5f, 1.25f, 0.25f), r, 0.5f, spin, how);
    }

    @Test
    void anItemIsCentredAtItsOffsetAndScaled() {
        Matrix4f m = DisplayPose.item(item(0f, ClientComponents.DisplayHow.ITEM), 0);
        Vector3f centre = m.transformPosition(0, 0, 0, new Vector3f());
        assertEquals(new Vector3f(0.5f, 1.25f, 0.25f).distance(centre), 0f, EPS);
        Vector3f side = m.transformDirection(1, 0, 0, new Vector3f());
        assertEquals(0.5f, side.length(), EPS); // the item's side is scale blocks
    }

    @Test
    void aFlatItemFacesUp() {
        Matrix4f m = DisplayPose.item(item(0f, ClientComponents.DisplayHow.FLAT), 0);
        Vector3f face = m.transformDirection(0, 0, 1, new Vector3f()).normalize();
        assertEquals(1f, face.y, EPS);
    }

    @Test
    void spinTurnsAboutTheVerticalBeforeTheRotation() {
        // Half a turn after 10 ticks at 1 turn a second: the item's front (+z) faces -z.
        Matrix4f m = DisplayPose.item(item(1f, ClientComponents.DisplayHow.ITEM), 10);
        Vector3f front = m.transformDirection(0, 0, 1, new Vector3f()).normalize();
        assertEquals(-1f, front.z, EPS);
        // rotation [0, 90, 0] alone turns the front to +x.
        Matrix4f turned = DisplayPose.item(item(0f, ClientComponents.DisplayHow.ITEM, 0f, 90f, 0f), 0);
        assertEquals(1f, turned.transformDirection(0, 0, 1, new Vector3f()).normalize().x, EPS);
    }

    @Test
    void theModelStandsOnTheBlocksBottomCentre() {
        // Java model space in blocks (a ModelPart's pixels over 16): the feet at y 1.5, up is -y (as a mob's model).
        Vector3f feet = DisplayPose.model().transformPosition(0, 1.5f, 0, new Vector3f());
        assertEquals(0.5f, feet.x, EPS);
        assertEquals(0.001f, feet.y, EPS); // vanilla's lift
        assertEquals(0.5f, feet.z, EPS);
        Vector3f head = DisplayPose.model().transformPosition(0, 0.5f, 0, new Vector3f());
        assertEquals(1.001f, head.y, EPS); // 16 pixels above the feet is one block up
    }
}
