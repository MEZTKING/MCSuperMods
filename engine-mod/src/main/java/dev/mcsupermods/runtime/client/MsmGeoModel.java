package dev.mcsupermods.runtime.client;

import com.geckolib.animatable.GeoEntity;
import com.geckolib.cache.GeckoLibResources;
import com.geckolib.cache.animation.BakedAnimations;
import com.geckolib.constant.dataticket.DataTicket;
import com.geckolib.model.GeoModel;
import com.geckolib.renderer.base.GeoRenderState;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.registry.GeoControllers;
import dev.mcsupermods.runtime.registry.MsmMob;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.Mob;

/**
 * Resource ids for one geo entity type. GeckoLib keys loaded files by their path with
 * {@code geckolib/models/} or {@code geckolib/animations/} and the {@code .geo.json} or
 * {@code .animation.json} suffix stripped ({@code GeckoLibResources.stripPrefixAndSuffix}), so
 * {@code assets/ns/geckolib/models/entity/x.geo.json} is {@code ns:entity/x}: the definition's ids
 * are the lookup keys as they are. Textures are full paths: {@code ns:entity/x} becomes
 * {@code ns:textures/entity/x.png}. Without {@code animations} the model id is used, which names no
 * animation file, so nothing plays. One class for every geo body ({@code MsmGeoEntity}, {@code MsmGeoAnimal},
 * {@code MsmGeoMonster}; ADR 0070 D2).
 *
 * <p>Per-entity facts go into the render state as GeckoLib data tickets in {@link #addAdditionalStateData}, which
 * GeckoLib calls once per frame while extracting the render state: the variant texture ({@link #TEXTURE}; ADR 0071 D4),
 * the saddle bone to hide ({@link #HIDDEN_BONE}; D3) and the baby scale ({@link #AGE_SCALE}), read by
 * {@link #getTextureResource} and {@code GeckolibRenderers.MsmGeoRenderer}.
 *
 * <p>Variants with a model of their own (ADR 0142 D7): the variant's {@code geometry} goes into the render state as
 * {@link #MODEL} and {@link #getModelResource} reads it; {@link #getAnimationResource} answers per animatable with the
 * variant's {@code animations}, else the mob's. Both ids are in the same form as {@code msm:animated_model}'s. A variant's
 * {@code scale} is the {@code minecraft:scale} attribute, which GeckoLib already draws.
 *
 * <p>Aiming (ADR 0142 D6; B1020): while the mob draws a bow or crossbow ({@link GeoControllers#aiming}) the state carries
 * {@link #AIMING}, and {@link GeoControllers#AIM_CLIP} when the animation file it plays from has an {@code aim} animation,
 * which the controller {@code msm_aim} then loops; without one the renderer puts the hand bones in the fixed aim pose.
 * The file is looked up in GeckoLib's baked animation cache directly, because {@code getBakedAnimation} logs an error for
 * every missing name.
 */
final class MsmGeoModel<T extends Mob & GeoEntity> extends GeoModel<T> {
    /** The texture file to draw this frame (variant or default), as a full {@code textures/...png} path. */
    static final DataTicket<Identifier> TEXTURE = DataTicket.create("msm_runtime_texture", Identifier.class);
    /** The bone hidden this frame ({@code saddle_bone} while unsaddled); absent when nothing is hidden. */
    static final DataTicket<String> HIDDEN_BONE = DataTicket.create("msm_runtime_hidden_bone", String.class);
    /** {@code getAgeScale()}: {@code baby_scale} for a baby, else 1. */
    static final DataTicket<Float> AGE_SCALE = DataTicket.create("msm_runtime_age_scale", Float.class);
    /** The geometry to draw this frame: the variant's own (ADR 0142 D7); absent for the mob's. */
    static final DataTicket<Identifier> MODEL = DataTicket.create("msm_runtime_model", Identifier.class);
    /** The mob draws a bow or crossbow this frame (ADR 0142 D6). */
    static final DataTicket<Boolean> AIMING = DataTicket.create("msm_runtime_aiming", Boolean.class);

    private final Identifier model;
    private final Identifier animations;
    private final Identifier texture;
    /** Texture id to file path, filled on the render thread (a handful of variants per type). */
    private final Map<Identifier, Identifier> paths = new HashMap<>();

    MsmGeoModel(EntityComponents.AnimatedModel def) {
        this.model = def.model();
        this.animations = def.animations().orElse(def.model());
        this.texture = path(def.texture());
    }

    /** {@code ns:entity/x} to {@code ns:textures/entity/x.png}. */
    static Identifier path(Identifier id) {
        return id.withPath(p -> "textures/" + p + ".png");
    }

    @Override
    public Identifier getModelResource(GeoRenderState renderState) {
        return renderState.getOrDefaultGeckolibData(MODEL, model);
    }

    @Override
    public Identifier getTextureResource(GeoRenderState renderState) {
        return renderState.getOrDefaultGeckolibData(TEXTURE, texture);
    }

    @Override
    public Identifier getAnimationResource(T animatable) {
        if (animatable instanceof MsmMob mob) {
            Optional<EntityComponents.Variant> variant = mob.driver().variants().current();
            if (variant.isPresent()) {
                // The variant's own animations; with only its own geometry, the mob's animations (ADR 0142 D7).
                return variant.get().animations().orElse(animations);
            }
        }
        return animations;
    }

    @Override
    public void addAdditionalStateData(T animatable, Object relatedObject, GeoRenderState renderState) {
        super.addAdditionalStateData(animatable, relatedObject, renderState);
        if (!(animatable instanceof MsmMob mob)) {
            return;
        }
        renderState.addGeckolibData(TEXTURE, paths.computeIfAbsent(GeoControllers.texture(mob), MsmGeoModel::path));
        GeoControllers.hiddenBone(mob).ifPresent(bone -> renderState.addGeckolibData(HIDDEN_BONE, bone));
        mob.driver().variants().current().flatMap(EntityComponents.Variant::geometry)
                .ifPresent(geometry -> renderState.addGeckolibData(MODEL, geometry));
        renderState.addGeckolibData(AGE_SCALE, GeoControllers.ageScale(mob));
        boolean aiming = GeoControllers.aiming(animatable);
        renderState.addGeckolibData(AIMING, aiming);
        renderState.addGeckolibData(GeoControllers.AIM_CLIP, aiming && hasAnimation(getAnimationResource(animatable), GeoControllers.AIM));
    }

    /** Whether GeckoLib's loaded animation file {@code file} has the animation {@code name}, without logging. */
    static boolean hasAnimation(Identifier file, String name) {
        BakedAnimations baked = GeckoLibResources.getBakedAnimations().cache().get(file);
        return baked != null && baked.animations().containsKey(name);
    }
}
