package dev.mcsupermods.runtime.gametest.b1000;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import dev.mcsupermods.runtime.client.vanilla.GeoModelBaker;
import dev.mcsupermods.runtime.model.GeoMeshReader;
import java.io.Reader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.Model;
import net.minecraft.client.model.geom.ModelPart;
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
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.phys.Vec3;

/**
 * B1000 spike (CS7, CS9): draws the shown item spinning above the block through vanilla's item renderer and an
 * animated model (the runtime's {@code GeoModelBaker} over the test golem, its head turning) on the block.
 */
public class B1000DisplayRenderer implements BlockEntityRenderer<B1000DisplayBlockEntity, B1000DisplayRenderer.State> {
    public static volatile boolean drawItem = true;
    public static volatile boolean drawModel = true;
    public static volatile int submitted;

    public static class State extends BlockEntityRenderState {
        public final ItemStackRenderState item = new ItemStackRenderState();
        public float age;
    }

    private static final Identifier TEXTURE = Identifier.fromNamespaceAndPath("msm_test", "textures/entity/golem.png");
    private final ItemModelResolver items;
    private final Model<Float> model;
    private final ModelPart head;

    public B1000DisplayRenderer(BlockEntityRendererProvider.Context context) {
        this.items = context.itemModelResolver();
        GeoModelBaker.Baked baked;
        try (Reader reader = Minecraft.getInstance().getResourceManager()
                .getResourceOrThrow(Identifier.fromNamespaceAndPath("msm_test", "geckolib/models/entity/golem.geo.json")).openAsReader()) {
            baked = GeoModelBaker.bake(GeoMeshReader.read(reader));
        } catch (Exception e) {
            throw new IllegalStateException("B1000: golem model", e);
        }
        this.head = baked.bones().get("head");
        this.model = new Model<>(baked.root(), RenderTypes::entityCutout) {
            @Override
            public void setupAnim(Float age) {
                super.setupAnim(age);
                head.yRot = age * 0.2f;
            }
        };
    }

    @Override
    public State createRenderState() {
        return new State();
    }

    @Override
    public void extractRenderState(B1000DisplayBlockEntity be, State state, float partialTick, Vec3 camera,
            ModelFeatureRenderer.CrumblingOverlay crumbling) {
        BlockEntityRenderState.extractBase(be, state, crumbling);
        items.updateForTopItem(state.item, be.item(), ItemDisplayContext.FIXED, be.getLevel(), null, (int) be.getBlockPos().asLong());
        state.age = (be.getLevel() == null ? 0 : be.getLevel().getGameTime()) + partialTick;
    }

    @Override
    public void submit(State state, PoseStack pose, SubmitNodeCollector collector, CameraRenderState camera) {
        submitted++;
        if (drawModel) {
            pose.pushPose();
            pose.translate(0.5f, 0f, 0.5f);
            pose.scale(-0.5f, -0.5f, 0.5f);
            pose.translate(0f, -1.5f, 0f);
            collector.submitModel(model, state.age, pose, TEXTURE, state.lightCoords, OverlayTexture.NO_OVERLAY, 0);
            pose.popPose();
        }
        if (drawItem && !state.item.isEmpty()) {
            pose.pushPose();
            pose.translate(0.5f, 1.25f, 0.5f);
            pose.rotateDegrees(Axis.YP, state.age * 4f);
            pose.scale(0.6f, 0.6f, 0.6f);
            state.item.submit(pose, collector, state.lightCoords, OverlayTexture.NO_OVERLAY, 0);
            pose.popPose();
        }
    }
}
