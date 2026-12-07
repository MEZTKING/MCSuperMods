package dev.mcsupermods.runtime.client.portal;

/**
 * The strength of a portal's own overlay over time (ADR 0142 D9 as amended after the spike B1000, CS18), the curve
 * vanilla's portal overlay follows as measured on both versions by observation: up {@link #RISE} a tick while the player
 * stands in the portal, to at most {@link #MAX}, and down {@link #FALL} a tick after leaving, to 0. The same numbers as
 * {@code ClientFacts.portalOverlay.curve}. Pure.
 */
public final class PortalCurve {
    /** Rise a tick in the portal (1/80; B1000 CS18). */
    public static final float RISE = 0.0125f;
    /** Fall a tick out of it (B1000 CS18). */
    public static final float FALL = 0.05f;
    /** The most the strength reaches (verified by {@code MsmPortalOverlayClientGameTest} against vanilla's own portal). */
    public static final float MAX = 1.0f;

    private PortalCurve() {}

    /** The strength a tick after {@code now}, inside the portal or not. */
    public static float next(float now, boolean inside) {
        return inside ? Math.min(MAX, now + RISE) : Math.max(0f, now - FALL);
    }

    /** How opaque the picture is drawn at strength {@code intensity}: 0 at none, fully at {@link #MAX}. */
    public static float alpha(float intensity) {
        return Math.clamp(intensity / MAX, 0f, 1f);
    }
}
