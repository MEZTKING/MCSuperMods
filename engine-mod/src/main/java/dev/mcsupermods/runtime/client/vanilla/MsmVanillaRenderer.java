package dev.mcsupermods.runtime.client.vanilla;

import com.mojang.blaze3d.vertex.PoseStack;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.mob.HandChain;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.model.GeoAnimationClip;
import dev.mcsupermods.runtime.model.GeoAnimationReader;
import dev.mcsupermods.runtime.model.GeoMesh;
import dev.mcsupermods.runtime.model.GeoMeshReader;
import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.mob.MobAnimations;
import java.io.IOException;
import java.io.Reader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.WeakHashMap;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.entity.MobRenderer;
import net.minecraft.client.renderer.entity.layers.ItemInHandLayer;
import net.minecraft.client.renderer.entity.state.ArmedEntityRenderState;
import net.minecraft.client.renderer.state.level.CameraRenderState;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.server.packs.resources.ResourceManager;
import net.minecraft.world.entity.AnimationState;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.TamableAnimal;
import net.minecraft.world.item.BowItem;
import net.minecraft.world.item.CrossbowItem;
import net.minecraft.world.item.ItemStack;

/**
 * The vanilla renderer of a runtime mob type without GeckoLib (ADR 0072 D1, D2): {@code renderer: vanilla}, or
 * {@code auto} when GeckoLib is not loaded. The provider reads the geo and animation files named by
 * {@code msm:animated_model} from GeckoLib's paths ({@code assets/<ns>/geckolib/models/<path>.geo.json},
 * {@code assets/<ns>/geckolib/animations/<path>.animation.json}) through {@code Context.getResourceManager()}, so a
 * resource reload rebuilds it. A missing or broken model draws nothing (shadow and name tag stay vanilla's) and each
 * problem is logged once per game; nothing here throws into the render loop.
 *
 * <p>Triggered animations follow {@code DATA_ANIM} ({@link MobAnimations}): when the synched value changes, the
 * animation at its index starts (others of the same controller stop, as GeckoLib's triggered controller plays one at a
 * time). The value seen when a mob first renders only records the counter, so an old animation does not replay when
 * a mob comes into view. One value per tick reaches the client (plan limit M3).
 *
 * <p>Hands and variants (ADR 0142 D6, D7 as amended after B1000 CS13, CS16): with {@code hands} the render state is
 * filled as vanilla's {@link ArmedEntityRenderState} and vanilla's {@link ItemInHandLayer} draws both hands' items at the
 * hand bones (the model is an {@code ArmedModel}); a pulled bow and a charging crossbow draw by themselves through the
 * item's own {@code using_item} and {@code use_duration} properties. While the mob uses a bow or crossbow it aims
 * ({@link MsmVanillaRenderState#aiming}). Each variant with its own {@code geometry} or {@code animations} gets its own
 * baked model, picked per frame from the synched variant; a variant file that is missing or broken falls back to the
 * mob's model with one warning. A variant's {@code scale} is the {@code minecraft:scale} attribute, which vanilla's
 * renderer already applies.
 */
public class MsmVanillaRenderer extends MobRenderer<Mob, MsmVanillaRenderState, MsmVanillaModel> {
    /** Problems already logged this game (resource reloads rebuild renderers and would repeat them). */
    private static final Set<String> LOGGED = ConcurrentHashMap.newKeySet();

    private final EntityComponents.AnimatedModel def;
    private final Identifier texture;
    /** The mob's own model ({@link #model} is swapped per frame for a variant's). */
    private final MsmVanillaModel base;
    /** The model of each variant index with its own geometry or animations; others draw {@link #base}. */
    private final Map<Integer, MsmVanillaModel> variantModels;
    /** {@code msm:animated_model.hands} is set: the armed state is extracted and the hand layer added. */
    private final boolean armed;
    /** Client-only animation records of the mobs this renderer drew (weak: dropped with the entity). */
    private final Map<Mob, Tracker> trackers = new WeakHashMap<>();

    /** Per-mob triggered animation state on the client. */
    private static final class Tracker {
        int lastValue;
        AnimationState[] states;
    }

    MsmVanillaRenderer(EntityRendererProvider.Context context, EntityComponents.AnimatedModel def, MsmVanillaModel model,
            Map<Integer, MsmVanillaModel> variantModels) {
        super(context, model, 0.5f * def.scale());
        this.def = def;
        this.texture = textureLocation(def.texture());
        this.base = model;
        this.variantModels = Map.copyOf(variantModels);
        this.armed = def.hands().isPresent();
        if (armed) {
            addLayer(new ItemInHandLayer<>(this));
        }
    }

    /** The renderer provider of one entity type. */
    public static EntityRendererProvider<Mob> provider(Identifier typeId, EntityDefinition definition) {
        return context -> {
            ResourceManager resources = context.getResourceManager();
            MsmVanillaModel model = load(resources, typeId, definition);
            return new MsmVanillaRenderer(context, definition.components().animatedModel(), model,
                    loadVariants(resources, typeId, definition, model));
        };
    }

    /** The model drawn for {@code state}: the variant's own, else the mob's (also for a state not yet extracted). */
    public MsmVanillaModel modelFor(MsmVanillaRenderState state) {
        return state.model != null ? state.model : base;
    }

    /** The mob's own model, without a variant's geometry. */
    public MsmVanillaModel baseModel() {
        return base;
    }

    /** {@code ns:entity/x} to {@code ns:textures/entity/x.png}, as {@code MsmGeoModel}. */
    static Identifier textureLocation(Identifier id) {
        return id.withPath(p -> "textures/" + p + ".png");
    }

    /** {@code ns:entity/x} to {@code ns:geckolib/models/entity/x.geo.json}. */
    static Identifier modelLocation(Identifier id) {
        return id.withPath(p -> "geckolib/models/" + p + ".geo.json");
    }

    /** {@code ns:entity/x} to {@code ns:geckolib/animations/entity/x.animation.json}. */
    static Identifier animationLocation(Identifier id) {
        return id.withPath(p -> "geckolib/animations/" + p + ".animation.json");
    }

    // Loading

    /** Builds the model of a type; never throws: on any failure the model draws nothing and the reason is logged once. */
    static MsmVanillaModel load(ResourceManager resources, Identifier typeId, EntityDefinition definition) {
        EntityComponents.AnimatedModel def = definition.components().animatedModel();
        try {
            MsmVanillaModel model = build(resources, typeId, definition, def.model(), def.animations(), "the mob");
            return model != null ? model : MsmVanillaModel.empty();
        } catch (RuntimeException e) {
            warn(typeId + ": the vanilla renderer could not build the model (" + e + "); the mob is drawn as nothing");
            return MsmVanillaModel.empty();
        }
    }

    /**
     * The models of the variants with their own {@code geometry} or {@code animations} (ADR 0142 D7), by variant index.
     * A variant without either draws the mob's model; variants naming the same files share one model; a variant whose
     * files are missing or broken draws the mob's model (logged once).
     */
    static Map<Integer, MsmVanillaModel> loadVariants(ResourceManager resources, Identifier typeId, EntityDefinition definition,
            MsmVanillaModel base) {
        Optional<EntityComponents.Variants> variants = definition.components().variants();
        if (variants.isEmpty()) {
            return Map.of();
        }
        EntityComponents.AnimatedModel def = definition.components().animatedModel();
        Map<Integer, MsmVanillaModel> out = new LinkedHashMap<>();
        Map<List<Object>, MsmVanillaModel> shared = new HashMap<>();
        List<EntityComponents.Variant> list = variants.get().variants();
        for (int i = 0; i < list.size(); i++) {
            EntityComponents.Variant variant = list.get(i);
            if (variant.geometry().isEmpty() && variant.animations().isEmpty()) {
                continue;
            }
            Identifier geometry = variant.geometry().orElse(def.model());
            Optional<Identifier> animations = variant.animations().or(def::animations);
            String who = "variant '" + variant.id() + "'";
            MsmVanillaModel model = shared.computeIfAbsent(List.of(geometry, animations), k -> {
                try {
                    MsmVanillaModel built = build(resources, typeId, definition, geometry, animations, who);
                    return built != null ? built : base;
                } catch (RuntimeException e) {
                    warn(typeId + ": the vanilla renderer could not build " + who + "'s model (" + e + "); it draws the mob's");
                    return base;
                }
            });
            out.put(i, model);
        }
        return out;
    }

    /**
     * Builds one model from a geometry and an animations id; {@code null} when the geometry file is missing or cannot be
     * read (logged once, naming {@code who}).
     */
    private static MsmVanillaModel build(ResourceManager resources, Identifier typeId, EntityDefinition definition,
            Identifier geometry, Optional<Identifier> animationsId, String who) {
        EntityComponents.AnimatedModel def = definition.components().animatedModel();
        String fallback = who.equals("the mob") ? "the mob is drawn as nothing" : "it draws the mob's model";
        Identifier modelFile = modelLocation(geometry);
        Optional<Resource> modelResource = resources.getResource(modelFile);
        if (modelResource.isEmpty()) {
            warn(typeId + ": model file " + modelFile + " not found; " + fallback);
            return null;
        }
        GeoMesh mesh;
        try (Reader reader = modelResource.get().openAsReader()) {
            mesh = GeoMeshReader.read(reader);
        } catch (IOException e) {
            warn(typeId + ": model file " + modelFile + " could not be read (" + e.getMessage() + "); " + fallback);
            return null;
        }
        for (String problem : mesh.problems()) {
            warn(typeId + ": " + modelFile + ": " + problem);
        }
        GeoModelBaker.Baked baked = GeoModelBaker.bake(mesh);

        ModelPart saddle = null;
        Optional<String> saddleBone = definition.components().rideable().flatMap(EntityComponents.Rideable::saddleBone);
        if (saddleBone.isPresent()) {
            saddle = baked.bones().get(saddleBone.get());
            if (saddle == null) {
                warn(typeId + ": saddle_bone '" + saddleBone.get() + "' is not a bone of " + modelFile);
            }
        }

        GeoAnimationReader.Result clips = readAnimations(resources, typeId, animationsId, geometry);
        List<GeoAnimationBaker.Baked> triggered = new ArrayList<>();
        for (MobAnimations.Triggered t : triggerable(definition)) {
            triggered.add(clip(clips, baked, typeId, t.animation()));
        }
        // ADR 0142 D6: an animation named "aim" plays while the mob aims; without one the fixed pose is used.
        GeoAnimationBaker.Baked aim = clips.clip(AIM) != null ? clip(clips, baked, typeId, AIM) : null;
        MsmVanillaModel.Animations animations = new MsmVanillaModel.Animations(
                clip(clips, baked, typeId, def.idle().orElse(null)), clip(clips, baked, typeId, def.walk().orElse(null)),
                clip(clips, baked, typeId, def.sit().orElse(null)), clip(clips, baked, typeId, def.fly().orElse(null)),
                clip(clips, baked, typeId, def.swim().orElse(null)), triggered, aim);
        Map<String, Optional<String>> parents = new HashMap<>();
        for (GeoMesh.Bone bone : mesh.bones()) {
            parents.putIfAbsent(bone.name(), bone.parent());
        }
        Optional<ClientComponents.HandBones> hands = def.hands();
        HandChain right = hand(baked, parents, hands.flatMap(ClientComponents.HandBones::right), typeId, modelFile);
        HandChain left = hand(baked, parents, hands.flatMap(ClientComponents.HandBones::left), typeId, modelFile);
        return new MsmVanillaModel(baked.root(), baked.bones(), saddle, animations, right, left);
    }

    /** The name of the animation played while aiming (ADR 0142 D6). */
    public static final String AIM = "aim";

    /** The chain of a {@code hands} bone, or {@code null} without a name or when the geometry lacks the bone (logged once). */
    private static HandChain hand(GeoModelBaker.Baked baked, Map<String, Optional<String>> parents, Optional<String> name,
            Identifier typeId, Identifier modelFile) {
        if (name.isEmpty()) {
            return null;
        }
        Optional<HandChain> chain = HandChain.of(baked.root(), baked.bones(), n -> parents.getOrDefault(n, Optional.empty()),
                name.get());
        if (chain.isEmpty()) {
            warn(typeId + ": hand bone '" + name.get() + "' is not a bone of " + modelFile + "; that hand draws no item");
        }
        return chain.orElse(null);
    }

    /**
     * The animations file's clips; empty without a file. Without {@code animations} the model id is tried (as
     * GeckoLib does) and a missing file is not a problem.
     */
    private static GeoAnimationReader.Result readAnimations(ResourceManager resources, Identifier typeId,
            Optional<Identifier> animations, Identifier geometry) {
        Identifier file = animationLocation(animations.orElse(geometry));
        Optional<Resource> resource = resources.getResource(file);
        if (resource.isEmpty()) {
            if (animations.isPresent()) {
                warn(typeId + ": animation file " + file + " not found; nothing is animated");
            }
            return new GeoAnimationReader.Result(List.of(), List.of());
        }
        GeoAnimationReader.Result result;
        try (Reader reader = resource.get().openAsReader()) {
            result = GeoAnimationReader.read(reader);
        } catch (IOException e) {
            warn(typeId + ": animation file " + file + " could not be read (" + e.getMessage() + "); nothing is animated");
            return new GeoAnimationReader.Result(List.of(), List.of());
        }
        for (String problem : result.problems()) {
            warn(typeId + ": " + file + ": " + problem);
        }
        return result;
    }

    /** One named clip baked against the model, or {@code null} for no name or a name the file lacks (logged once). */
    private static GeoAnimationBaker.Baked clip(GeoAnimationReader.Result clips, GeoModelBaker.Baked model,
            Identifier typeId, String name) {
        if (name == null) {
            return null;
        }
        GeoAnimationClip clip = clips.clip(name);
        if (clip == null) {
            warn(typeId + ": animation '" + name + "' is not in the animation file");
            return null;
        }
        GeoAnimationBaker.Baked baked = GeoAnimationBaker.bake(clip, model.bones());
        if (!baked.missing().isEmpty()) {
            warn(typeId + ": animation '" + name + "' names bones the model does not have: "
                    + String.join(", ", baked.missing()));
        }
        return baked;
    }

    /** The triggerable animations in {@code DATA_ANIM} index order, the same list {@link MobAnimations#triggerable()} builds. */
    static List<MobAnimations.Triggered> triggerable(EntityDefinition definition) {
        List<MobAnimations.Triggered> out = new ArrayList<>();
        for (Map.Entry<String, Set<String>> entry : definition.triggerableAnimations().entrySet()) {
            for (String name : entry.getValue()) {
                out.add(new MobAnimations.Triggered(entry.getKey(), name));
            }
        }
        return out;
    }

    private static void warn(String message) {
        if (LOGGED.add(message)) {
            MsmRuntime.LOGGER.warn("[{}] {}", MsmRuntime.MOD_ID, message);
        }
    }

    // Rendering

    @Override
    public MsmVanillaRenderState createRenderState() {
        return new MsmVanillaRenderState();
    }

    @Override
    public Identifier getTextureLocation(MsmVanillaRenderState state) {
        return state.texture != null ? state.texture : texture;
    }

    @Override
    public void extractRenderState(Mob entity, MsmVanillaRenderState state, float partialTick) {
        super.extractRenderState(entity, state, partialTick);
        state.texture = texture;
        state.sitting = entity instanceof TamableAnimal tamable && tamable.isInSittingPose();
        double dx = entity.getX() - entity.xo;
        double dy = entity.getY() - entity.yo;
        double dz = entity.getZ() - entity.zo;
        boolean moving = dx * dx + dy * dy + dz * dz > MOVING_SQUARED;
        state.swimming = moving && entity.isInWater();
        state.flying = false;
        state.saddled = false;
        state.triggered = NO_STATES;
        state.model = base;
        state.aiming = false;
        if (armed) {
            ArmedEntityRenderState.extractArmedEntityRenderState(entity, state, itemModelResolver, partialTick);
        }
        if (!(entity instanceof MsmMob mob)) {
            return;
        }
        try {
            mob.driver().variants().texture().ifPresent(id -> state.texture = textureLocation(id));
            if (!variantModels.isEmpty()) {
                state.model = variantModels.getOrDefault(mob.driver().variants().variant(), base);
            }
            if (armed) {
                state.aiming = aiming(entity);
                // A model without the arm's hand bone draws no item there (vanilla's layer would draw it at the root).
                for (HumanoidArm arm : HumanoidArm.values()) {
                    if (state.model.hand(arm) == null) {
                        clearHand(state, arm);
                    }
                }
            }
            state.flying = moving && !entity.onGround() && !entity.isInWater()
                    && mob.driver().movement().mode().flies();
            state.saddled = mob.driver().riding().saddleBoneVisible();
            state.triggered = triggered(entity, mob, state.model);
            // ADR 0109 D3, D5 as amended after B524: one synched flag each. Roosting is vanilla's upside-down flip; playing
            // dead is vanilla's fallen-over death pose (the death time at its end), without the red hurt tint.
            if (entity.getEntityData().get(mob.roostingData())) {
                state.isUpsideDown = true;
            }
            if (entity.getEntityData().get(mob.playingDeadData())) {
                state.deathTime = Math.max(state.deathTime, PLAY_DEAD_DEATH_TIME);
            }
        } catch (RuntimeException e) {
            warn(entity.getType() + ": the vanilla renderer could not read the mob's state (" + e + ")");
        }
    }

    /**
     * Charging a launcher (ADR 0142 D6): the mob uses an item ({@code startUsingItem}, synched by vanilla) and that item
     * is a bow or crossbow.
     */
    static boolean aiming(Mob entity) {
        if (!entity.isUsingItem()) {
            return false;
        }
        ItemStack used = entity.getUseItem();
        return used.getItem() instanceof BowItem || used.getItem() instanceof CrossbowItem;
    }

    private static void clearHand(MsmVanillaRenderState state, HumanoidArm arm) {
        if (arm == HumanoidArm.RIGHT) {
            state.rightHandItemState.clear();
            state.rightHandItemStack = ItemStack.EMPTY;
        } else {
            state.leftHandItemState.clear();
            state.leftHandItemStack = ItemStack.EMPTY;
        }
    }

    /**
     * Draws with the frame's model: the variant's own when it has one (ADR 0142 D7). The model is swapped for this call
     * only, so the hand layer ({@code getParentModel()}) walks the same model that is drawn.
     */
    @Override
    public void submit(MsmVanillaRenderState state, PoseStack poseStack, SubmitNodeCollector collector, CameraRenderState camera) {
        this.model = modelFor(state);
        try {
            super.submit(state, poseStack, collector, camera);
        } finally {
            this.model = base;
        }
    }

    /** The death time that draws a mob playing dead lying on its side (vanilla's fall-over ends at 20 ticks). */
    static final float PLAY_DEAD_DEATH_TIME = 20.0f;

    /** Below this squared distance per tick a mob counts as standing (for {@code fly} and {@code swim}). */
    static final double MOVING_SQUARED = 1.0E-6;

    private static final AnimationState[] NO_STATES = new AnimationState[0];

    /** Updates the mob's triggered animation states from {@code DATA_ANIM} and returns them. */
    private AnimationState[] triggered(Mob entity, MsmMob mob, MsmVanillaModel drawn) {
        List<MobAnimations.Triggered> list = mob.driver().animations().triggerable();
        if (list.isEmpty()) {
            return NO_STATES;
        }
        int value = entity.getEntityData().get(mob.animData());
        Tracker tracker = trackers.get(entity);
        if (tracker == null) {
            tracker = new Tracker();
            tracker.lastValue = value;
            tracker.states = new AnimationState[list.size()];
            for (int i = 0; i < tracker.states.length; i++) {
                tracker.states[i] = new AnimationState();
            }
            trackers.put(entity, tracker);
            return tracker.states;
        }
        if (value != tracker.lastValue) {
            tracker.lastValue = value;
            int index = MobAnimations.index(value);
            if (index < tracker.states.length) {
                String controller = list.get(index).controller();
                for (int i = 0; i < tracker.states.length; i++) {
                    if (i != index && list.get(i).controller().equals(controller)) {
                        tracker.states[i].stop();
                    }
                }
                tracker.states[index].start(entity.tickCount);
            }
        }
        List<GeoAnimationBaker.Baked> clips = drawn.animations().triggered();
        for (int i = 0; i < tracker.states.length && i < clips.size(); i++) {
            GeoAnimationBaker.Baked clip = clips.get(i);
            AnimationState s = tracker.states[i];
            if (clip != null && s.isStarted() && clip.ended(s.getTimeInMillis(entity.tickCount))) {
                s.stop();
            }
        }
        return tracker.states;
    }

    /** {@code msm:animated_model.scale} times the baby scale ({@code ageScale}, the definition's {@code baby_scale}). */
    @Override
    protected void scale(MsmVanillaRenderState state, PoseStack poseStack) {
        float s = def.scale() * state.ageScale;
        poseStack.scale(s, s, s);
    }
}
