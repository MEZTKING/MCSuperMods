package dev.mcsupermods.runtime.client.screen;

import dev.mcsupermods.runtime.MsmRuntime;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.client.Minecraft;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.resources.Resource;

/**
 * The pictures of a project screen (ADR 0142 D2): a picture id {@code ns:path} is the resource pack file
 * {@code assets/ns/textures/path.png}, and its size is read from the PNG's header when a screen opens (no cache, so a
 * resource pack reload is seen at the next open). A missing or unreadable picture is logged once per id; the screen then
 * draws the background over its own size (the missing-texture pattern) and leaves the bar out.
 */
public final class ScreenPictures {
    private static final long PNG_SIGNATURE = 0x89504E470D0A1A0AL;
    private static final int IHDR = 0x49484452;
    private static final Set<Identifier> WARNED = ConcurrentHashMap.newKeySet();

    private ScreenPictures() {}

    /** The texture id of the picture {@code picture}: {@code ns:textures/path.png}. */
    public static Identifier texture(Identifier picture) {
        return picture.withPath(p -> "textures/" + p + ".png");
    }

    /** The width and height in a PNG's header, or empty when {@code in} does not start as a PNG does. Pure. */
    public static Optional<int[]> pngSize(InputStream in) throws IOException {
        DataInputStream data = new DataInputStream(in);
        if (data.readLong() != PNG_SIGNATURE) {
            return Optional.empty();
        }
        data.readInt(); // the IHDR chunk's length
        if (data.readInt() != IHDR) {
            return Optional.empty();
        }
        int width = data.readInt();
        int height = data.readInt();
        return width > 0 && height > 0 ? Optional.of(new int[] {width, height}) : Optional.empty();
    }

    /** The size of the picture {@code picture} in the client's resource packs, or empty when it is missing or not a PNG. */
    public static Optional<int[]> size(Identifier picture) {
        Identifier texture = texture(picture);
        Optional<Resource> resource = Minecraft.getInstance().getResourceManager().getResource(texture);
        Optional<int[]> size = Optional.empty();
        if (resource.isPresent()) {
            try (InputStream in = resource.get().open()) {
                size = pngSize(in);
            } catch (IOException e) {
                size = Optional.empty();
            }
        }
        if (size.isEmpty() && WARNED.add(picture)) {
            MsmRuntime.LOGGER.warn("[{}] the screen picture {} ({}) is missing or not a PNG", MsmRuntime.MOD_ID, picture, texture);
        }
        return size;
    }
}
