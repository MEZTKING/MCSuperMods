package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.client.mob.AimPose;
import dev.mcsupermods.runtime.client.vanilla.MsmVanillaModel;
import dev.mcsupermods.runtime.client.vanilla.MsmVanillaRenderState;
import dev.mcsupermods.runtime.client.vanilla.MsmVanillaRenderer;
import dev.mcsupermods.runtime.registry.GeoControllers;
import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.mob.MobVariants;
import java.util.List;
import java.util.Locale;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.item.properties.conditional.IsUsingItem;
import net.minecraft.client.renderer.item.properties.numeric.UseDuration;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.util.Mth;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;

/**
 * Client GameTest for held items, the aim pose and model variants (ADR 0142 D6, D7; B1006), run by
 * {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: see {@code MsmParticleClientGameTest}). On a stone pad at
 * y 99, four test mobs drawn by the runtime's own renderer ({@code renderer: vanilla}, without AI so they keep still and
 * face the player): {@code hi_archer} holding its bow from {@code msm:held_items}, {@code hi_aimer} with an {@code aim}
 * animation, and two {@code vm_golem}s set to the variants {@code horned} (a geometry of its own with a red horn, size
 * 1.5) and {@code lost} (a geometry file that does not exist).
 *
 * <p>Checked on the client: the bow reached the archer's right hand in the render state (vanilla's {@code ItemInHandLayer}
 * draws it; screenshot {@code msm_held_bow_<mc>}); after both archers start using their bows on the server, the client
 * sees the use, the bow's own {@code using_item} and {@code use_duration} properties follow it (the pulled bow), the
 * archer aims and its arms take the fixed pose of {@link AimPose} while the aimer's {@code aim} animation turns its arm
 * instead ({@code msm_aiming_bow_<mc>}); the horned golem draws its own model with the horn (a red pixel count in
 * {@code msm_variant_model_<mc>}) at the synched scale, and the lost one falls back to the mob's model. With GeckoLib
 * (26.3), the GeckoLib renderer of {@code hi_geo} carries GeckoLib's held-item layer, and while drawing their bows
 * {@code hi_geo} takes the fixed pose on its hand bones and {@code hi_geo_aimer} loops its {@code aim} animation (B1020;
 * {@code msm_geo_aiming_<mc>}). No screenshot is committed; the
 * pixel counts are of MSM's own test pictures.
 */
public class MsmMobClientBatchClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final double EPSILON = 1.0e-4;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static String version() {
        return FabricLoader.getInstance().getModContainer("minecraft").orElseThrow().getMetadata().getVersion().getFriendlyString()
                .replaceAll("[^A-Za-z0-9.]+", "_");
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        String mc = version();
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
            int[] ids = build(server);
            stand(context, world, 9.5, Y, 13.5, 180f, 10f);
            context.waitFor(mc2 -> mc2.level != null && mc2.level.getEntity(ids[3]) != null, 100);
            context.waitTicks(20);
            heldBow(context, ids, mc);
            aiming(context, server, ids, mc);
            variants(context, ids, mc);
            if (FabricLoader.getInstance().isModLoaded("geckolib")) {
                geckolib(context, server, mc);
            }
        }
    }

    private static Mob spawn(ServerLevel level, String path, double x, double z) {
        EntityType<?> type = BuiltInRegistries.ENTITY_TYPE.getValue(id(path));
        check(BuiltInRegistries.ENTITY_TYPE.containsKey(id(path)), "entity " + id(path) + " is not registered");
        // SPAWN_ITEM_USE runs finalizeSpawn, which gives msm:held_items.
        Mob mob = (Mob) type.spawn(level, BlockPos.containing(x, Y, z), EntitySpawnReason.SPAWN_ITEM_USE);
        check(mob != null, path + " did not spawn");
        mob.snapTo(x, Y, z, 0f, 0f);
        mob.setYHeadRot(0f);
        mob.setYBodyRot(0f);
        mob.setNoAi(true);
        mob.setPersistenceRequired();
        return mob;
    }

    /** The pad and the four mobs; returns their ids (archer, aimer, horned, lost). */
    private static int[] build(TestServerContext server) {
        return server.computeOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = -2; x <= 20; x++) {
                for (int z = -2; z <= 18; z++) {
                    level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                    for (int y = Y; y <= Y + 8; y++) {
                        level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                    }
                }
            }
            Mob archer = spawn(level, "hi_archer", 5.5, 6.5);
            check(archer.getMainHandItem().is(Items.BOW), "hi_archer holds " + archer.getMainHandItem() + " on the server");
            Mob aimer = spawn(level, "hi_aimer", 8.5, 6.5);
            Mob horned = spawn(level, "vm_golem", 11.5, 6.5);
            check(MobVariants.set((MsmMob) horned, "horned"), "no variant horned");
            Mob lost = spawn(level, "vm_golem", 14.5, 6.5);
            check(MobVariants.set((MsmMob) lost, "lost"), "no variant lost");
            return new int[] {archer.getId(), aimer.getId(), horned.getId(), lost.getId()};
        });
    }

    private static void stand(ClientGameTestContext context, TestSingleplayerContext world, double x, double y, double z, float yaw,
            float pitch) {
        TestServerContext server = world.getServer();
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            p.getAbilities().flying = true;
            p.onUpdateAbilities();
        });
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %.2f %.2f %.1f %.1f", x, y, z, yaw, pitch));
        context.waitTicks(10);
        context.getInput().lookAt(yaw, pitch);
        world.getConnection().waitForChunksRender();
        context.waitTicks(10);
        context.runOnClient(client -> client.gui.toastManager().clear());
    }

    private static MsmVanillaRenderer renderer(Minecraft mc, Mob mob) {
        EntityRenderer<?, ?> renderer = mc.getEntityRenderDispatcher().getRenderer(mob);
        check(renderer instanceof MsmVanillaRenderer, mob.getType() + " is drawn by " + renderer.getClass().getSimpleName());
        return (MsmVanillaRenderer) renderer;
    }

    private static MsmVanillaRenderState state(Minecraft mc, Mob mob) {
        MsmVanillaRenderer renderer = renderer(mc, mob);
        MsmVanillaRenderState state = renderer.createRenderState();
        renderer.extractRenderState(mob, state, 0f);
        return state;
    }

    private static Mob mob(Minecraft mc, int id) {
        check(mc.level.getEntity(id) instanceof Mob, "entity " + id + " is not on the client");
        return (Mob) mc.level.getEntity(id);
    }

    /** The bow from {@code msm:held_items} reached the client and the armed render state holds it in the right hand. */
    private static void heldBow(ClientGameTestContext context, int[] ids, String version) {
        context.runOnClient(mc -> {
            Mob archer = mob(mc, ids[0]);
            check(archer.getMainHandItem().is(Items.BOW), "the client's archer holds " + archer.getMainHandItem());
            MsmVanillaRenderState state = state(mc, archer);
            check(state.rightHandItemStack.is(Items.BOW), "the right hand's stack in the render state is " + state.rightHandItemStack);
            check(!state.rightHandItemState.isEmpty(), "the right hand's item render state is empty");
            check(state.leftHandItemState.isEmpty(), "the empty left hand has an item to draw");
            check(!state.aiming, "the archer aims before using its bow");
            check(state.model.hand(net.minecraft.world.entity.HumanoidArm.RIGHT) != null, "no right hand chain in the model");
        });
        context.takeScreenshot("msm_held_bow_" + version);
    }

    /** Both archers use their bows: the pulled bow's properties, the fixed pose and the aim animation. */
    private static void aiming(ClientGameTestContext context, TestServerContext server, int[] ids, String version) {
        server.runOnServer(s -> {
            for (int i = 0; i < 2; i++) {
                Mob mob = (Mob) s.overworld().getEntity(ids[i]);
                check(mob != null, "an archer is gone on the server");
                mob.startUsingItem(InteractionHand.MAIN_HAND);
                check(mob.isUsingItem(), "the server's archer did not start using its bow");
            }
        });
        context.waitTicks(12);
        context.runOnClient(mc -> {
            Mob archer = mob(mc, ids[0]);
            check(archer.isUsingItem(), "the client does not see the archer using its bow");
            boolean using = new IsUsingItem().get(archer.getMainHandItem(), mc.level, archer, 0, ItemDisplayContext.THIRD_PERSON_RIGHT_HAND);
            float duration = new UseDuration(false).get(archer.getMainHandItem(), mc.level, archer, 0);
            check(using, "the bow's using_item property is false for the aiming archer");
            check(duration >= 5f, "the bow's use_duration property is " + duration + " after 12 ticks");

            MsmVanillaRenderState state = state(mc, archer);
            check(state.aiming, "the archer using its bow does not aim");
            MsmVanillaModel model = state.model;
            model.setupAnim(state);
            float pitch = state.xRot * Mth.DEG_TO_RAD;
            float yaw = state.yRot * Mth.DEG_TO_RAD;
            ModelPart right = model.bone("right_arm");
            ModelPart left = model.bone("left_arm");
            float[] r = AimPose.right(pitch, yaw);
            float[] l = AimPose.left(pitch, yaw);
            check(Math.abs(right.xRot - r[0]) < EPSILON && Math.abs(right.yRot - r[1]) < EPSILON && Math.abs(right.zRot - r[2]) < EPSILON,
                    "the right arm is at " + right.xRot + ", " + right.yRot + ", " + right.zRot + ", not the fixed aim pose");
            check(Math.abs(left.xRot - l[0]) < EPSILON && Math.abs(left.yRot - l[1]) < EPSILON && Math.abs(left.zRot - l[2]) < EPSILON,
                    "the left arm is at " + left.xRot + ", " + left.yRot + ", " + left.zRot + ", not the fixed aim pose");

            Mob aimer = mob(mc, ids[1]);
            MsmVanillaRenderState aimState = state(mc, aimer);
            check(aimState.aiming, "the aimer using its bow does not aim");
            check(aimState.model.animations().aim() != null, "the aimer's model has no aim animation");
            aimState.model.setupAnim(aimState);
            float aimX = aimState.model.bone("right_arm").xRot;
            check(Math.abs(aimX - AimPose.right(aimState.xRot * Mth.DEG_TO_RAD, 0f)[0]) > 0.1f && Math.abs(aimX) > 0.1f,
                    "the aimer's right arm (" + aimX + ") is not turned by its aim animation");
            check(Math.abs(aimState.model.bone("left_arm").xRot) < EPSILON, "the aim animation does not move the left arm, yet it moved");
        });
        context.takeScreenshot("msm_aiming_bow_" + version);
        server.runOnServer(s -> {
            for (int i = 0; i < 2; i++) {
                Mob mob = (Mob) s.overworld().getEntity(ids[i]);
                if (mob != null) {
                    mob.stopUsingItem();
                }
            }
        });
    }

    private static int count(java.nio.file.Path path, java.util.function.IntPredicate rgb) {
        try (java.io.InputStream in = java.nio.file.Files.newInputStream(path);
                com.mojang.blaze3d.platform.NativeImage image = com.mojang.blaze3d.platform.NativeImage.read(in)) {
            int n = 0;
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    if (rgb.test(image.getPixel(x, y) & 0xFFFFFF)) {
                        n++;
                    }
                }
            }
            return n;
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    /**
     * The horn's red ({@code textures/entity/vm_horned.png}, 0xC81414, only on the horn's UVs), as shaded; the variant's
     * orange body (0xE67E22) has green above a quarter of its red and does not count.
     */
    private static boolean red(int rgb) {
        int r = (rgb >> 16) & 255;
        int g = (rgb >> 8) & 255;
        int b = rgb & 255;
        return r > 90 && g * 4 < r && b * 4 < r;
    }

    /** The variant with its own geometry draws its own model at its own size; a missing file draws the mob's. */
    private static void variants(ClientGameTestContext context, int[] ids, String version) {
        context.runOnClient(mc -> {
            Mob horned = mob(mc, ids[2]);
            Mob lost = mob(mc, ids[3]);
            MsmVanillaRenderer renderer = renderer(mc, horned);
            MsmVanillaRenderState hornedState = state(mc, horned);
            check(hornedState.model != renderer.baseModel(), "the horned variant draws the mob's model");
            check(hornedState.model.bone("horn") != null, "the horned variant's model has no horn");
            check(renderer.baseModel().bone("horn") == null, "the mob's own model has a horn");
            check(Math.abs(horned.getScale() - 1.5f) < EPSILON, "the client's horned golem is at scale " + horned.getScale());
            check(Math.abs(horned.getBbHeight() - 2.925f) < 1.0e-3, "the client's horned golem is " + horned.getBbHeight() + " high");
            check(state(mc, lost).model == renderer.baseModel(), "a variant whose geometry is missing does not draw the mob's model");
        });
        java.nio.file.Path shot = context.takeScreenshot("msm_variant_model_" + version);
        int horn = count(shot, MsmMobClientBatchClientGameTest::red);
        check(horn > 20, "the horned variant's horn was not drawn: " + horn + " red pixels");
    }

    /**
     * GeckoLib (26.3): {@code hi_geo} (no {@code aim} animation) and {@code hi_geo_aimer} (the {@code aim} animation of
     * {@code hi_aim}) in front of the player; the held-item layer, then both draw their bows: the first takes the fixed
     * pose on its hand bones, the second loops {@code aim} through the controller {@code msm_aim} ({@code
     * msm_geo_aiming_<mc>}).
     */
    private static void geckolib(ClientGameTestContext context, TestServerContext server, String version) {
        int[] geo = server.computeOnServer(s -> new int[] {spawn(s.overworld(), "hi_geo", 7.5, 10.5).getId(),
                spawn(s.overworld(), "hi_geo_aimer", 11.5, 10.5).getId()});
        context.waitFor(mc -> mc.level.getEntity(geo[1]) != null, 100);
        context.waitTicks(20);
        context.runOnClient(Geo::checkLayer);
        context.runOnClient(mc -> Geo.checkNotAiming(mob(mc, geo[0])));
        server.runOnServer(s -> {
            for (int id : geo) {
                Mob mob = (Mob) s.overworld().getEntity(id);
                check(mob != null, "a GeckoLib archer is gone on the server");
                mob.startUsingItem(InteractionHand.MAIN_HAND);
                check(mob.isUsingItem(), "the server's GeckoLib archer did not start using its bow");
            }
        });
        context.waitTicks(12);
        context.runOnClient(mc -> {
            Geo.checkFixedPose(mob(mc, geo[0]));
            Geo.checkAimClip(mob(mc, geo[1]));
        });
        context.takeScreenshot("msm_geo_aiming_" + version);
        server.runOnServer(s -> {
            for (int id : geo) {
                if (s.overworld().getEntity(id) instanceof Mob mob) {
                    mob.stopUsingItem();
                }
            }
        });
    }

    /** Named only when GeckoLib is loaded, so the GeckoLib classes load only then. */
    private static final class Geo {
        private Geo() {}

        static void checkLayer(Minecraft mc) {
            Mob geo = mc.level.getEntitiesOfClass(Mob.class, mc.player.getBoundingBox().inflate(32),
                    m -> m.getType() == BuiltInRegistries.ENTITY_TYPE.getValue(id("hi_geo"))).stream().findFirst().orElse(null);
            check(geo != null, "hi_geo is not on the client");
            EntityRenderer<?, ?> renderer = mc.getEntityRenderDispatcher().getRenderer(geo);
            check(renderer instanceof com.geckolib.renderer.GeoEntityRenderer<?, ?>, "hi_geo is drawn by " + renderer.getClass().getSimpleName());
            List<?> layers = ((com.geckolib.renderer.GeoEntityRenderer<?, ?>) renderer).getRenderLayers();
            check(layers.stream().anyMatch(l -> l instanceof com.geckolib.renderer.layer.builtin.ItemInHandGeoLayer<?, ?, ?>),
                    "hi_geo's GeckoLib renderer has no held-item layer: " + layers);
            check(geo.getMainHandItem().is(Items.BOW), "hi_geo holds " + geo.getMainHandItem());
        }

        /** The GeckoLib renderer's state for {@code mob}, extracted as for a frame (the controllers run). */
        @SuppressWarnings({"unchecked", "rawtypes"})
        private static com.geckolib.renderer.base.GeoRenderState extract(Minecraft mc, Mob mob) {
            EntityRenderer<?, ?> renderer = mc.getEntityRenderDispatcher().getRenderer(mob);
            check(renderer instanceof com.geckolib.renderer.GeoEntityRenderer<?, ?>, mob.getType() + " is drawn by " + renderer.getClass().getSimpleName());
            com.geckolib.renderer.GeoEntityRenderer raw = (com.geckolib.renderer.GeoEntityRenderer) renderer;
            // GeckoLib's no-argument createRenderState gives nothing; this one creates and extracts, as the dispatcher does.
            return (com.geckolib.renderer.base.GeoRenderState) raw.createRenderState(mob, 0f);
        }

        /**
         * The bone snapshots of one render pass: the controllers' animation (as {@code AnimationProcessor} makes them),
         * then the renderer's own bone adjustments ({@code adjustModelBonesForRender}), without drawing; {@code check}
         * reads them. GeckoLib keeps a pass's snapshots on the baked model's bones, which every mob of the model shares,
         * so they are cleaned up afterwards as a drawn pass does.
         */
        @SuppressWarnings({"unchecked", "rawtypes"})
        private static void pass(Minecraft mc, Mob mob, com.geckolib.renderer.base.GeoRenderState state,
                java.util.function.Consumer<com.geckolib.renderer.base.BoneSnapshots> check) {
            com.geckolib.renderer.GeoEntityRenderer raw = (com.geckolib.renderer.GeoEntityRenderer) mc.getEntityRenderDispatcher().getRenderer(mob);
            com.geckolib.renderer.base.RenderPassInfo info = com.geckolib.renderer.base.RenderPassInfo.create(raw, state,
                    new com.mojang.blaze3d.vertex.PoseStack(), null, false);
            List<com.geckolib.animation.state.BoneSnapshot> made = new java.util.ArrayList<>();
            com.geckolib.renderer.base.BoneSnapshots snapshots = com.geckolib.renderer.base.BoneSnapshots.createForModel(info.model(), made);
            try {
                com.geckolib.animation.state.ControllerState[] controllers = state.getOrDefaultGeckolibData(
                        com.geckolib.constant.DataTickets.ANIMATION_CONTROLLER_STATES, new com.geckolib.animation.state.ControllerState[0]);
                for (com.geckolib.animation.state.ControllerState controller : controllers) {
                    if (controller.animationPoint() != null) {
                        com.geckolib.animation.AnimationProcessor.createBoneSnapshots(controller, snapshots);
                    }
                }
                raw.adjustModelBonesForRender(info, snapshots);
                check.accept(snapshots);
            } finally {
                made.forEach(com.geckolib.animation.state.BoneSnapshot::cleanup);
            }
        }

        static void checkNotAiming(Mob geo) {
            check(!GeoControllers.aiming(geo), "hi_geo aims before using its bow");
        }

        /** {@code hi_geo} aims without an {@code aim} animation: its hand bones are at the fixed pose of {@link AimPose}. */
        static void checkFixedPose(Mob geo) {
            Minecraft mc = Minecraft.getInstance();
            check(GeoControllers.aiming(geo), "the client's hi_geo using its bow does not aim");
            com.geckolib.renderer.base.GeoRenderState state = extract(mc, geo);
            check(!state.getOrDefaultGeckolibData(GeoControllers.AIM_CLIP, true), "hi_geo has no aim animation, yet the aim clip is on");
            check(state instanceof net.minecraft.client.renderer.entity.state.LivingEntityRenderState, "hi_geo's render state is not a living one");
            var living = (net.minecraft.client.renderer.entity.state.LivingEntityRenderState) state;
            float pitch = living.xRot * Mth.DEG_TO_RAD;
            float yaw = living.yRot * Mth.DEG_TO_RAD;
            pass(mc, geo, state, snapshots -> {
                checkBone(snapshots, "right_arm", AimPose.right(pitch, yaw));
                checkBone(snapshots, "left_arm", AimPose.left(pitch, yaw));
            });
        }

        /**
         * The bone's whole rotation (its rest rotation plus the snapshot) equals {@code pose} given in Java model space, which
         * GeckoLib holds with x and y negated.
         */
        private static void checkBone(com.geckolib.renderer.base.BoneSnapshots snapshots, String name, float[] pose) {
            com.geckolib.animation.state.BoneSnapshot snapshot = snapshots.get(name).orElse(null);
            check(snapshot != null, "hi_geo's model has no bone " + name);
            com.geckolib.cache.model.GeoBone bone = snapshot.getBone();
            float x = bone.baseRotX() + snapshot.getRotX();
            float y = bone.baseRotY() + snapshot.getRotY();
            float z = bone.baseRotZ() + snapshot.getRotZ();
            check(Math.abs(x + pose[0]) < EPSILON && Math.abs(y + pose[1]) < EPSILON && Math.abs(z - pose[2]) < EPSILON,
                    "hi_geo's " + name + " is at " + x + ", " + y + ", " + z + " (GeckoLib signs), not the fixed aim pose " + pose[0] + ", "
                            + pose[1] + ", " + pose[2]);
        }

        /**
         * {@code hi_geo_aimer} aims with an {@code aim} animation: {@code msm_aim} loops it and it turns the right arm by
         * {@code hi_aim}'s 45 degrees about x (negated in GeckoLib's signs, as the fixed pose's x is), not the fixed pose;
         * the left arm, which the animation leaves alone, stays at rest.
         */
        @SuppressWarnings("unchecked")
        static void checkAimClip(Mob aimer) {
            Minecraft mc = Minecraft.getInstance();
            check(GeoControllers.aiming(aimer), "the client's hi_geo_aimer using its bow does not aim");
            com.geckolib.renderer.base.GeoRenderState state = extract(mc, aimer);
            check(state.getOrDefaultGeckolibData(GeoControllers.AIM_CLIP, false), "hi_geo_aimer has an aim animation, yet the aim clip is off");
            var manager = ((com.geckolib.animatable.GeoEntity) aimer).getAnimatableInstanceCache().getManagerForId(aimer.getId());
            com.geckolib.animation.AnimationController<?> controller = manager.getAnimationControllers().get(GeoControllers.AIM_CONTROLLER);
            check(controller != null, "hi_geo_aimer has no controller " + GeoControllers.AIM_CONTROLLER);
            com.geckolib.animation.RawAnimation playing = controller.getCurrentRawAnimation();
            check(playing != null && playing.getAnimationStages().stream().anyMatch(st -> st.animationName().equals(GeoControllers.AIM)),
                    "msm_aim plays " + playing + ", not aim");
            pass(mc, aimer, state, snapshots -> {
                com.geckolib.animation.state.BoneSnapshot right = snapshots.get("right_arm").orElseThrow();
                float expected = -45f * Mth.DEG_TO_RAD;
                check(Math.abs(right.getRotX() - expected) < 0.01f,
                        "hi_geo_aimer's right arm is at " + right.getRotX() + " about x, not the aim animation's " + expected);
                com.geckolib.animation.state.BoneSnapshot left = snapshots.get("left_arm").orElseThrow();
                check(Math.abs(left.getRotX()) < EPSILON && Math.abs(left.getRotY()) < EPSILON,
                        "hi_geo_aimer's left arm moved (" + left.getRotX() + ", " + left.getRotY() + ") although the aim animation leaves it");
            });
        }
    }
}
