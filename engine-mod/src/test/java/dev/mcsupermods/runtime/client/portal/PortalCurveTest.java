package dev.mcsupermods.runtime.client.portal;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/** The portal overlay's strength curve (ADR 0142 D9 as amended after B1000 CS18). */
class PortalCurveTest {
    @Test
    void risesToTheMaximumAndFalls() {
        float s = 0f;
        for (int t = 1; t <= 40; t++) {
            s = PortalCurve.next(s, true);
        }
        assertEquals(0.5f, s, 1e-4);
        for (int t = 0; t < 200; t++) {
            s = PortalCurve.next(s, true);
        }
        assertEquals(PortalCurve.MAX, s, 1e-6);
        s = PortalCurve.next(s, false);
        assertEquals(PortalCurve.MAX - 0.05f, s, 1e-6);
        for (int t = 0; t < 40; t++) {
            s = PortalCurve.next(s, false);
        }
        assertEquals(0f, s);
    }

    @Test
    void theNumbersAreTheFacts() {
        assertEquals(0.0125f, PortalCurve.RISE);
        assertEquals(0.05f, PortalCurve.FALL);
    }

    @Test
    void alphaIsTheShareOfTheMaximum() {
        assertEquals(0f, PortalCurve.alpha(0f));
        assertEquals(1f, PortalCurve.alpha(PortalCurve.MAX));
        assertEquals(0.5f, PortalCurve.alpha(PortalCurve.MAX / 2), 1e-6);
    }
}
