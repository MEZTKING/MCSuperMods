package dev.mcsupermods.runtime.client;

import com.mojang.blaze3d.platform.NativeImage;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import net.minecraft.client.renderer.block.BlockModelShaper;
import net.minecraft.client.renderer.block.model.BakedQuad;
import net.minecraft.client.renderer.block.model.BlockModelPart;
import net.minecraft.client.renderer.block.model.BlockStateModel;
import net.minecraft.core.Direction;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.server.packs.resources.ResourceManager;
import net.minecraft.util.ARGB;
import net.minecraft.util.RandomSource;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version overlay (ADR 0038 D2, ADR 0163 D4; ADR 0158 F11): the layer a project block is drawn in on 1.21.11. 26.x picks
 * a block's layer from its pictures ({@code ChunkSectionLayer.byTransparency}: translucent when a picture has a pixel
 * that is neither clear nor solid, cutout when one has a clear pixel, solid otherwise); 1.21.11 takes it from a
 * hand-kept map ({@code ItemBlockRenderTypes}) that names only vanilla's blocks, so a see-through project block would
 * draw solid. This class applies 26.x's rule on 1.21.11 to the pictures of every state's model (each picture whole, where
 * 26.x reads the part a face shows) and says which blocks need the cutout or translucent layer; the loader puts them
 * there ({@code client/BlockLayers}). The pictures are read from the resource packs as the game loaded them.
 */
public final class BlockLayerPick {
    private BlockLayerPick() {}

    /** The layers of 1.21.11's chunk sections a block can be drawn in. */
    public enum Layer {
        SOLID,
        CUTOUT,
        TRANSLUCENT
    }

    /** 26.x's rule: translucent before cutout before solid. */
    public static Layer of(boolean transparent, boolean translucent) {
        return translucent ? Layer.TRANSLUCENT : transparent ? Layer.CUTOUT : Layer.SOLID;
    }

    /** The layer of a picture from its pixels' alpha: 0 is clear, 255 solid, anything between see-through. */
    public static Layer ofAlphas(int[] alphas) {
        boolean transparent = false;
        boolean translucent = false;
        for (int alpha : alphas) {
            if (alpha == 0) {
                transparent = true;
            } else if (alpha < 255) {
                translucent = true;
            }
        }
        return of(transparent, translucent);
    }

    /** The heavier of two layers: a block with one translucent picture is translucent. */
    public static Layer heavier(Layer a, Layer b) {
        return a.ordinal() >= b.ordinal() ? a : b;
    }

    /**
     * The layer of each of {@code blocks}, by the pictures of every state's model as {@code shaper} has them baked; a
     * picture that cannot be read counts as solid. Called on the client thread after the models are reloaded.
     */
    public static Map<Block, Layer> pick(Collection<Block> blocks, BlockModelShaper shaper, ResourceManager resources) {
        Map<Identifier, Layer> byPicture = new HashMap<>();
        Map<Block, Layer> out = new LinkedHashMap<>();
        RandomSource random = RandomSource.create(42L);
        for (Block block : blocks) {
            Layer layer = Layer.SOLID;
            for (Identifier picture : pictures(block, shaper, random)) {
                layer = heavier(layer, byPicture.computeIfAbsent(picture, id -> read(resources, id)));
            }
            out.put(block, layer);
        }
        return out;
    }

    /** The names of the pictures the models of {@code block}'s states draw with. */
    private static Set<Identifier> pictures(Block block, BlockModelShaper shaper, RandomSource random) {
        Set<Identifier> out = new LinkedHashSet<>();
        for (BlockState state : block.getStateDefinition().getPossibleStates()) {
            BlockStateModel model = shaper.getBlockModel(state);
            List<BlockModelPart> parts = model.collectParts(random);
            for (BlockModelPart part : parts) {
                for (Direction side : Direction.values()) {
                    part.getQuads(side).forEach(quad -> out.add(name(quad)));
                }
                part.getQuads(null).forEach(quad -> out.add(name(quad)));
            }
        }
        return out;
    }

    private static Identifier name(BakedQuad quad) {
        return quad.sprite().contents().name();
    }

    /** The layer of the picture {@code name} ({@code <ns>:block/x} is {@code <ns>:textures/block/x.png}). */
    private static Layer read(ResourceManager resources, Identifier name) {
        Optional<Resource> resource = resources.getResource(name.withPath(path -> "textures/" + path + ".png"));
        if (resource.isEmpty()) {
            return Layer.SOLID;
        }
        try (InputStream in = resource.get().open(); NativeImage image = NativeImage.read(NativeImage.Format.RGBA, in)) {
            int[] alphas = new int[image.getWidth() * image.getHeight()];
            int i = 0;
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    alphas[i++] = ARGB.alpha(image.getPixel(x, y));
                }
            }
            return ofAlphas(alphas);
        } catch (IOException | RuntimeException e) {
            return Layer.SOLID;
        }
    }
}
