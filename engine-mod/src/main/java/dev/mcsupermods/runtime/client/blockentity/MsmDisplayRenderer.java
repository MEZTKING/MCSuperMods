package dev.mcsupermods.runtime.client.blockentity;

import com.mojang.blaze3d.vertex.PoseStack;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.vanilla.GeoAnimationBaker;
import dev.mcsupermods.runtime.client.vanilla.GeoModelBaker;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.model.GeoAnimationClip;
import dev.mcsupermods.runtime.model.GeoAnimationReader;
import dev.mcsupermods.runtime.model.GeoMesh;
import dev.mcsupermods.runtime.model.GeoMeshReader;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import dev.mcsupermods.runtime.registry.display.DisplayPose;
import java.io.IOException;
import java.io.Reader;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.WeakHashMap;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.Model;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderer;
import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.client.renderer.feature.ModelFeatureRenderer;
import net.minecraft.client.renderer.item.ItemModelResolver;
import net.minecraft.client.renderer.item.ItemStackRenderState;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.state.level.CameraRenderState;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.server.packs.resources.ResourceManager;
import net.minecraft.util.LightCoordsUtil;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.phys.Vec3;
import org.joml.Matrix4f;
import org.joml.Vector3f;

/**
 * The one block entity renderer of every display block (ADR 0142 D4 as amended after B1000 CS7 to CS9): one instance per
 * display block, made by vanilla's block entity render dispatcher at each resource reload, so a changed model or
 * animation file is read again.
 *
 * <ul>
 *   <li>Items: each shown slot's item through vanilla's item renderer ({@code ItemModelResolver.updateForTopItem} and
 *       {@code ItemStackRenderState.submit}): {@code item} and {@code flat} in the item frame's {@code fixed} context
 *       ({@code flat} laid face up), {@code block} in {@code none}, at {@link DisplayPose#item}, lit by the light where
 *       the item is. The client copy of the block entity holds the shown slots only (the update tag of
 *       {@code DisplaySync}).</li>
 *   <li>Model: the geometry baked by {@link GeoModelBaker} and drawn with {@code SubmitNodeCollector.submitModel} at
 *       {@link DisplayPose#model}, turned with the block, lit by the light above a solid block (its own is dark). One animation plays from the block's state, by priority
 *       {@code open}, {@code lit}, {@code powered}, then {@code idle} (the Block Studio's and Try it's rule, B1011), and
 *       restarts when the chosen one changes; a block first seen plays its state's animation as if long under way (an
 *       open lid is drawn open, a play-once animation has ended). {@link #trigger} plays a named animation once on top
 *       ({@code BlockDisplays.playAnimation}).</li>
 *   <li>A missing model file, an animation name the file lacks or bones the model lacks are logged once each; the rest
 *       draws.</li>
 * </ul>
 */
public final class MsmDisplayRenderer implements BlockEntityRenderer<BlockEntity, MsmDisplayRenderer.State> {
    /** How long a block first seen has been in its state, in ticks (about 14 hours): its animation is long under way. */
    private static final double LONG_AGO = 1_000_000.0;

    private static final Set<String> LOGGED = ConcurrentHashMap.newKeySet();
    /** Each display block entity's animation clock (client thread only: extraction and the payload handler run there). */
    private static final Map<BlockEntity, Clock> CLOCKS = new WeakHashMap<>();

    /** The render state of one display block. */
    public static class State extends BlockEntityRenderState {
        Matrix4f turn = new Matrix4f();
        double ticks;
        ItemStackRenderState[] items = new ItemStackRenderState[0];
        Matrix4f[] itemPoses = new Matrix4f[0];
        int[] itemLight = new int[0];
        GeoAnimationBaker.Baked main;
        long mainMillis;
        GeoAnimationBaker.Baked triggered;
        long triggeredMillis;
        int modelLight;
    }

    /** The animation clock of one block entity. */
    private static final class Clock {
        String chosen;
        double chosenSince;
        String triggered;
        double triggeredSince;
    }

    private final BlockDisplays.Entry entry;
    private final List<ClientComponents.DisplayItem> shown;
    private final ItemModelResolver itemModels;
    private final Identifier blockId;
    private final Model<State> model;
    private final Identifier texture;
    private final GeoAnimationReader.Result clips;
    private final GeoModelBaker.Baked baked;
    private final Map<String, Optional<GeoAnimationBaker.Baked>> bakedClips = new ConcurrentHashMap<>();
    private final boolean offScreen;

    public MsmDisplayRenderer(BlockEntityRendererProvider.Context context, BlockDisplays.Entry entry) {
        this.entry = entry;
        this.shown = entry.items();
        this.itemModels = context.itemModelResolver();
        this.blockId = entry.blockId();
        Optional<ClientComponents.DisplayModel> spec = entry.display().model();
        ResourceManager resources = Minecraft.getInstance().getResourceManager();
        GeoModelBaker.Baked bakedModel = spec.map(m -> bake(resources, m.geometry())).orElse(null);
        this.baked = bakedModel;
        if (bakedModel != null) {
            ClientComponents.DisplayModel m = spec.get();
            this.texture = m.texture().withPath(p -> "textures/" + p + ".png");
            if (resources.getResource(texture).isEmpty()) {
                warn(blockId + ": display texture " + texture + " not found; the model is drawn with the missing texture");
            }
            this.clips = readAnimations(resources, m.animations(), m.geometry());
            this.model = new Model<>(bakedModel.root(), RenderTypes::entityCutout) {
                @Override
                public void setupAnim(State state) {
                    super.setupAnim(state);
                    resetPose();
                    if (state.main != null) {
                        state.main.animation().apply(state.mainMillis, 1f);
                    }
                    if (state.triggered != null) {
                        state.triggered.animation().apply(state.triggeredMillis, 1f);
                    }
                }
            };
            for (String name : List.of(m.play().open(), m.play().lit(), m.play().powered(), m.play().idle()).stream()
                    .flatMap(Optional::stream).toList()) {
                clip(name); // logs a name the file lacks once, at load
            }
        } else {
            this.texture = null;
            this.clips = null;
            this.model = null;
        }
        boolean outside = bakedModel != null; // a model may be larger than its block
        for (ClientComponents.DisplayItem item : shown) {
            for (int axis = 0; axis < 3; axis++) {
                float o = item.offset().get(axis);
                outside |= o - item.scale() < 0f || o + item.scale() > 1f;
            }
        }
        this.offScreen = outside;
    }

    /** The geometry baked, or {@code null} when its file is missing or cannot be read (logged once). */
    private GeoModelBaker.Baked bake(ResourceManager resources, Identifier geometry) {
        Identifier file = geometry.withPath(p -> "geckolib/models/" + p + ".geo.json");
        Optional<Resource> resource = resources.getResource(file);
        if (resource.isEmpty()) {
            warn(blockId + ": display model file " + file + " not found; only the items are drawn");
            return null;
        }
        GeoMesh mesh;
        try (Reader reader = resource.get().openAsReader()) {
            mesh = GeoMeshReader.read(reader);
        } catch (IOException | RuntimeException e) {
            warn(blockId + ": display model file " + file + " could not be read (" + e.getMessage() + "); only the items are drawn");
            return null;
        }
        for (String problem : mesh.problems()) {
            warn(blockId + ": " + file + ": " + problem);
        }
        return GeoModelBaker.bake(mesh);
    }

    /** The animation file's clips (the geometry's id without {@code animations}, where a missing file is no problem). */
    private GeoAnimationReader.Result readAnimations(ResourceManager resources, Optional<Identifier> animations, Identifier geometry) {
        Identifier file = animations.orElse(geometry).withPath(p -> "geckolib/animations/" + p + ".animation.json");
        Optional<Resource> resource = resources.getResource(file);
        if (resource.isEmpty()) {
            if (animations.isPresent()) {
                warn(blockId + ": display animation file " + file + " not found; nothing is animated");
            }
            return new GeoAnimationReader.Result(List.of(), List.of());
        }
        try (Reader reader = resource.get().openAsReader()) {
            GeoAnimationReader.Result result = GeoAnimationReader.read(reader);
            for (String problem : result.problems()) {
                warn(blockId + ": " + file + ": " + problem);
            }
            return result;
        } catch (IOException | RuntimeException e) {
            warn(blockId + ": display animation file " + file + " could not be read (" + e.getMessage() + "); nothing is animated");
            return new GeoAnimationReader.Result(List.of(), List.of());
        }
    }

    /** The named clip baked against the model; {@code null} for a name the file lacks (logged once). */
    private GeoAnimationBaker.Baked clip(String name) {
        if (name == null || clips == null) {
            return null;
        }
        return bakedClips.computeIfAbsent(name, n -> {
            GeoAnimationClip clip = clips.clip(n);
            if (clip == null) {
                warn(blockId + ": display animation '" + n + "' is not in the animation file");
                return Optional.empty();
            }
            GeoAnimationBaker.Baked b = GeoAnimationBaker.bake(clip, baked.bones());
            if (!b.missing().isEmpty()) {
                warn(blockId + ": display animation '" + n + "' names bones the model does not have: " + String.join(", ", b.missing()));
            }
            return Optional.of(b);
        }).orElse(null);
    }

    private static void warn(String message) {
        if (LOGGED.add(message)) {
            MsmRuntime.LOGGER.warn("[{}] {}", MsmRuntime.MOD_ID, message);
        }
    }

    /**
     * Plays {@code name} once on top of the state's animation at {@code blockEntity} (the {@code block_anim_v1} payload);
     * false when its block shows no model or the model's file lacks the name (logged once).
     */
    public static boolean trigger(BlockEntity blockEntity, String name) {
        Level level = blockEntity.getLevel();
        if (level == null || BlockDisplays.of(blockEntity.getBlockState().getBlock()).flatMap(e -> e.display().model()).isEmpty()) {
            return false;
        }
        Clock clock = CLOCKS.computeIfAbsent(blockEntity, be -> new Clock());
        clock.triggered = name;
        clock.triggeredSince = level.getGameTime();
        return true;
    }

    /** Test hook: the animation {@link #trigger} last started at {@code blockEntity} and not yet over, or {@code null}. */
    public static String triggered(BlockEntity blockEntity) {
        Clock clock = CLOCKS.get(blockEntity);
        return clock == null ? null : clock.triggered;
    }

    /** Test hook: the state animation chosen at {@code blockEntity} when it was last drawn, or {@code null}. */
    public static String chosen(BlockEntity blockEntity) {
        Clock clock = CLOCKS.get(blockEntity);
        return clock == null ? null : clock.chosen;
    }

    @Override
    public State createRenderState() {
        return new State();
    }

    @Override
    public void extractRenderState(BlockEntity blockEntity, State state, float partialTick, Vec3 camera,
            ModelFeatureRenderer.CrumblingOverlay crumbling) {
        BlockEntityRenderState.extractBase(blockEntity, state, crumbling);
        Level level = blockEntity.getLevel();
        BlockState blockState = blockEntity.getBlockState();
        BlockPos pos = blockEntity.getBlockPos();
        state.ticks = (level == null ? 0L : level.getGameTime()) + partialTick;
        state.turn = turn(blockState);
        // A solid block is dark inside; its model, drawn on or above it, takes the light above it (as the items take theirs).
        state.modelLight = level != null && blockState.isSolidRender() ? LightCoordsUtil.getLightCoords(level, pos.above()) : state.lightCoords;
        extractItems(blockEntity, state, level, pos);
        extractAnimation(blockEntity, state, blockState);
    }

    private void extractItems(BlockEntity blockEntity, State state, Level level, BlockPos pos) {
        if (state.items.length != shown.size()) {
            state.items = new ItemStackRenderState[shown.size()];
            state.itemPoses = new Matrix4f[shown.size()];
            state.itemLight = new int[shown.size()];
            for (int i = 0; i < shown.size(); i++) {
                state.items[i] = new ItemStackRenderState();
                state.itemPoses[i] = new Matrix4f();
            }
        }
        Container container = blockEntity instanceof Container c ? c : null;
        for (int i = 0; i < shown.size(); i++) {
            ClientComponents.DisplayItem item = shown.get(i);
            ItemStack stack = container != null && item.slot() < container.getContainerSize() ? container.getItem(item.slot()) : ItemStack.EMPTY;
            ItemDisplayContext context = item.how() == ClientComponents.DisplayHow.BLOCK ? ItemDisplayContext.NONE : ItemDisplayContext.FIXED;
            itemModels.updateForTopItem(state.items[i], stack, context, level, null, (int) pos.asLong() + item.slot());
            if (state.items[i].isEmpty()) {
                continue;
            }
            state.itemPoses[i].set(state.turn).mul(DisplayPose.item(item, state.ticks));
            Vector3f at = state.turn.transformPosition(item.offset().get(0), item.offset().get(1), item.offset().get(2), new Vector3f());
            BlockPos lightAt = BlockPos.containing(pos.getX() + at.x, pos.getY() + at.y, pos.getZ() + at.z);
            state.itemLight[i] = level == null || lightAt.equals(pos) ? state.modelLight : LightCoordsUtil.getLightCoords(level, lightAt);
        }
    }

    private void extractAnimation(BlockEntity blockEntity, State state, BlockState blockState) {
        state.main = null;
        state.triggered = null;
        if (model == null) {
            return;
        }
        String chosen = chosen(entry.display().model().get().play(), blockState);
        Clock clock = CLOCKS.get(blockEntity);
        if (clock == null) {
            clock = new Clock();
            clock.chosen = chosen;
            clock.chosenSince = state.ticks - LONG_AGO;
            CLOCKS.put(blockEntity, clock);
        } else if (clock.chosen == null ? chosen != null : !clock.chosen.equals(chosen)) {
            clock.chosen = chosen;
            clock.chosenSince = state.ticks;
        }
        GeoAnimationBaker.Baked main = clip(chosen);
        if (main != null) {
            long millis = millis(state.ticks - clock.chosenSince);
            if (!main.ended(millis)) {
                state.main = main;
                state.mainMillis = millis;
            }
        }
        if (clock.triggered != null) {
            GeoAnimationBaker.Baked triggered = clip(clock.triggered);
            long millis = millis(state.ticks - clock.triggeredSince);
            if (triggered == null || millis > (long) (triggered.length() * 1000f)) {
                clock.triggered = null; // over: played once for its length, whatever its loop
            } else {
                state.triggered = triggered;
                state.triggeredMillis = millis;
            }
        }
    }

    /** The state's animation: {@code open}, {@code lit}, {@code powered}, then {@code idle}; {@code null} for none. */
    static String chosen(ClientComponents.DisplayPlay play, BlockState state) {
        if (play.open().isPresent() && on(state, BlockStateProperties.OPEN)) {
            return play.open().get();
        }
        if (play.lit().isPresent() && on(state, BlockStateProperties.LIT)) {
            return play.lit().get();
        }
        if (play.powered().isPresent() && on(state, BlockStateProperties.POWERED)) {
            return play.powered().get();
        }
        return play.idle().orElse(null);
    }

    private static boolean on(BlockState state, net.minecraft.world.level.block.state.properties.BooleanProperty property) {
        return state.hasProperty(property) && state.getValue(property);
    }

    private static long millis(double ticks) {
        return (long) (Math.max(0.0, ticks) * 50.0);
    }

    /** The block's turn from its {@code facing}, horizontal {@code facing} or {@code axis}. */
    private static Matrix4f turn(BlockState state) {
        if (state.hasProperty(BlockStateProperties.FACING)) {
            return DisplayPose.turn(state.getValue(BlockStateProperties.FACING));
        }
        if (state.hasProperty(BlockStateProperties.HORIZONTAL_FACING)) {
            return DisplayPose.turn(state.getValue(BlockStateProperties.HORIZONTAL_FACING));
        }
        if (state.hasProperty(BlockStateProperties.AXIS)) {
            return DisplayPose.turn(state.getValue(BlockStateProperties.AXIS));
        }
        return DisplayPose.turn(Direction.NORTH);
    }

    @Override
    public void submit(State state, PoseStack pose, SubmitNodeCollector collector, CameraRenderState camera) {
        if (model != null) {
            pose.pushPose();
            pose.mulPose(state.turn);
            pose.mulPose(DisplayPose.model());
            collector.submitModel(model, state, pose, texture, state.modelLight, OverlayTexture.NO_OVERLAY, 0);
            pose.popPose();
        }
        for (int i = 0; i < state.items.length; i++) {
            if (state.items[i].isEmpty()) {
                continue;
            }
            pose.pushPose();
            pose.mulPose(state.itemPoses[i]);
            state.items[i].submit(pose, collector, state.itemLight[i], OverlayTexture.NO_OVERLAY, 0);
            pose.popPose();
        }
    }

    @Override
    public boolean shouldRenderOffScreen() {
        return offScreen;
    }
}
