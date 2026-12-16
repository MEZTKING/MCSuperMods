package dev.mcsupermods.runtime.gametest;

import com.mojang.blaze3d.platform.NativeImage;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collection;
import java.util.List;
import java.util.function.IntPredicate;

/**
 * Helpers of the client batch's GameTests (ADR 0142 D15 as amended after B1000): pixels of a screenshot counted by colour
 * (no screenshot is compared or committed: they show Mojang's textures), and the active Mixin configs read from the
 * Mixin transformer, since {@code Mixins.getConfigs()} is empty after start-up (B1000 CS22).
 */
final class ClientBatchPixels {
    private ClientBatchPixels() {}

    /** Pixels of the screenshot at {@code path} whose 0xRRGGBB colour passes {@code rgb}. */
    static int count(Path path, IntPredicate rgb) {
        try (InputStream in = Files.newInputStream(path); NativeImage image = NativeImage.read(in)) {
            int n = 0;
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    if (rgb.test(image.getPixel(x, y) & 0xFFFFFF)) {
                        n++;
                    }
                }
            }
            return n;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Pixels of the screenshot at {@code path}. */
    static int size(Path path) {
        try (InputStream in = Files.newInputStream(path); NativeImage image = NativeImage.read(in)) {
            return image.getWidth() * image.getHeight();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Whether {@code p} is within {@code tolerance} of {@code r}, {@code g}, {@code b} on each channel. */
    static boolean near(int p, int r, int g, int b, int tolerance) {
        return Math.abs(((p >> 16) & 255) - r) <= tolerance && Math.abs(((p >> 8) & 255) - g) <= tolerance
                && Math.abs((p & 255) - b) <= tolerance;
    }

    /** Vanilla's portal purple: strong blue, some red, little green. */
    static boolean purple(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return b > 120 && r > 60 && g * 2 < r && b > r;
    }

    /** The test overlay's green. */
    static boolean green(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return g > 120 && r * 2 < g && b * 2 < g;
    }

    /** The names of the Mixin configs the running game applies (both the applied and the pending lists). */
    static List<String> mixinConfigs() {
        return List.copyOf(mixinConfigTargets().keySet());
    }

    /**
     * The Mixin configs the running game applies (both lists), each with the classes its Mixins target on this side: a
     * config whose Mixins are all client ones targets nothing on a server.
     */
    static java.util.Map<String, java.util.Set<String>> mixinConfigTargets() {
        try {
            Object transformer = org.spongepowered.asm.mixin.MixinEnvironment.getCurrentEnvironment().getActiveTransformer();
            java.lang.reflect.Field processorField = transformer.getClass().getDeclaredField("processor");
            processorField.setAccessible(true);
            Object processor = processorField.get(transformer);
            java.util.Map<String, java.util.Set<String>> configs = new java.util.LinkedHashMap<>();
            for (String field : new String[] {"configs", "pendingConfigs"}) {
                java.lang.reflect.Field f = processor.getClass().getDeclaredField(field);
                f.setAccessible(true);
                for (Object config : (Collection<?>) f.get(processor)) {
                    org.spongepowered.asm.mixin.extensibility.IMixinConfig mixinConfig = (org.spongepowered.asm.mixin.extensibility.IMixinConfig) config;
                    configs.put(mixinConfig.getName(), java.util.Set.copyOf(mixinConfig.getTargets()));
                }
            }
            return configs;
        } catch (ReflectiveOperationException | RuntimeException e) {
            throw new AssertionError("the Mixin configs cannot be read: " + e, e);
        }
    }
}
