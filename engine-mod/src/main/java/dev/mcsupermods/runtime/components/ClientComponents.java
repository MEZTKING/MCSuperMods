package dev.mcsupermods.runtime.components;

import static dev.mcsupermods.runtime.loader.MsmCodecs.FLOAT;
import static dev.mcsupermods.runtime.loader.MsmCodecs.ID;
import static dev.mcsupermods.runtime.loader.MsmCodecs.floatAtLeast;
import static dev.mcsupermods.runtime.loader.MsmCodecs.floatRange;
import static dev.mcsupermods.runtime.loader.MsmCodecs.intRange;
import static dev.mcsupermods.runtime.loader.MsmCodecs.listOfLength;
import static dev.mcsupermods.runtime.loader.MsmCodecs.optional;
import static dev.mcsupermods.runtime.loader.MsmCodecs.required;

import com.google.gson.JsonElement;
import com.mojang.serialization.Codec;
import com.mojang.serialization.DataResult;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import dev.mcsupermods.runtime.events.ParticleSpecs;
import dev.mcsupermods.runtime.loader.MsmCodecs;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import net.minecraft.resources.Identifier;

/**
 * The records and closed Codecs of the client batch's new fields (ADR 0142, format of B1001): what a block shows
 * ({@code msm:display}, D4), a fluid's own fog (D5), a mob's hand bones and held items (D6), particle emitters on mobs,
 * held items and thrown items (D8) and a portal's own overlay (D9). They match {@code ::msm::definition} in
 * {@code packages/schemas/mcdoc/msm/definition.mcdoc}; every struct is closed, as there. Pure: no registry is touched.
 *
 * <p>The runtime decodes these fields and does nothing with them yet: {@code loader.NotYetApplied} logs one debug line
 * per definition that uses one, and the briefs of the batch (B1003 to B1007) apply them.
 */
public final class ClientComponents {
    private ClientComponents() {}

    /** mcdoc {@code string @ 1..}. */
    public static final Codec<String> NON_EMPTY = Codec.STRING.validate(s -> s.isEmpty()
            ? DataResult.error(() -> "must not be empty")
            : DataResult.success(s));

    /** An id written as mcdoc {@code string @ 1..}: an element id such as a screen or a geometry, never empty. */
    public static final Codec<Identifier> NON_EMPTY_ID = NON_EMPTY.comapFlatMap(
            s -> {
                Identifier id = Identifier.tryParse(s);
                return id == null ? DataResult.error(() -> "invalid id '" + s + "'") : DataResult.success(id);
            },
            Identifier::toString);

    /** mcdoc {@code [float] @ 3}: {@code [x, y, z]}. */
    public static final Codec<List<Float>> XYZ = listOfLength(FLOAT, 3, 3);

    /** {@code [0, 0, 0]}, the default of every {@code [x, y, z]} here. */
    public static final List<Float> ZERO = List.of(0f, 0f, 0f);

    /** mcdoc {@code int @ 0..16777215}: an RGB colour. */
    public static final Codec<Integer> RGB = intRange(0, 0xFFFFFF);

    // ---------------------------------------------------------------- msm:display (ADR 0142 D4)

    /** How a display draws an item ({@code DisplayHow}). */
    public enum DisplayHow {
        /** As in an item frame (vanilla's fixed item view); the default. */
        ITEM("item"),
        /** A block item as its block. */
        BLOCK("block"),
        /** Flat, as a picture lying on the place. */
        FLAT("flat");

        public static final Codec<DisplayHow> CODEC = MsmCodecs.named("how", values(), DisplayHow::id);
        private final String id;

        DisplayHow(String id) {
            this.id = id;
        }

        public String id() {
            return id;
        }
    }

    /**
     * One item a block shows ({@code DisplayItem}): the contents of one of its slots.
     *
     * @param slot 0 to 53, a slot of the block's {@code msm:container} or {@code msm:machine}
     * @param offset {@code [x, y, z]} in blocks from the block's corner
     * @param rotation {@code [x, y, z]} in degrees; default {@code [0, 0, 0]}
     * @param scale 0.05 to 2; default 0.5 (verify at implementation against vanilla's item frame)
     * @param spin turns per second about the vertical axis, -20 to 20; default 0
     * @param how default {@code item}
     */
    public record DisplayItem(int slot, List<Float> offset, List<Float> rotation, float scale, float spin, DisplayHow how) {
        public static final float DEFAULT_SCALE = 0.5f;
        public static final List<String> KEYS = List.of("slot", "offset", "rotation", "scale", "spin", "how");
        public static final Codec<DisplayItem> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("slot", intRange(0, 53)).forGetter(DisplayItem::slot),
                required("offset", XYZ).forGetter(DisplayItem::offset),
                optional("rotation", XYZ, ZERO).forGetter(DisplayItem::rotation),
                optional("scale", floatRange(0.05f, 2f), DEFAULT_SCALE).forGetter(DisplayItem::scale),
                optional("spin", floatRange(-20f, 20f), 0f).forGetter(DisplayItem::spin),
                optional("how", DisplayHow.CODEC, DisplayHow.ITEM).forGetter(DisplayItem::how)).apply(i, DisplayItem::new)), KEYS);
    }

    /** The animation each block state plays on a display's model ({@code DisplayPlay}), by name. */
    public record DisplayPlay(Optional<String> idle, Optional<String> open, Optional<String> lit, Optional<String> powered) {
        public static final DisplayPlay NONE = new DisplayPlay(Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
        public static final List<String> KEYS = List.of("idle", "open", "lit", "powered");
        public static final Codec<DisplayPlay> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                optional("idle", NON_EMPTY).forGetter(DisplayPlay::idle),
                optional("open", NON_EMPTY).forGetter(DisplayPlay::open),
                optional("lit", NON_EMPTY).forGetter(DisplayPlay::lit),
                optional("powered", NON_EMPTY).forGetter(DisplayPlay::powered)).apply(i, DisplayPlay::new)), KEYS);
    }

    /**
     * An animated model drawn on a block ({@code DisplayModel}).
     *
     * @param geometry an {@code msm:geo_model} element id
     * @param texture the texture, {@code ns:block/x} for {@code assets/ns/textures/block/x.png}
     * @param animations an {@code msm:animation} element id
     * @param play default: no state animations
     */
    public record DisplayModel(Identifier geometry, Identifier texture, Optional<Identifier> animations, DisplayPlay play) {
        public static final List<String> KEYS = List.of("geometry", "texture", "animations", "play");
        public static final Codec<DisplayModel> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("geometry", NON_EMPTY_ID).forGetter(DisplayModel::geometry),
                required("texture", ID).forGetter(DisplayModel::texture),
                optional("animations", NON_EMPTY_ID).forGetter(DisplayModel::animations),
                optional("play", DisplayPlay.CODEC, DisplayPlay.NONE).forGetter(DisplayModel::play)).apply(i, DisplayModel::new)), KEYS);
    }

    /**
     * {@code msm:display} ({@code Display}): items of the block's slots, 1 to 9, and an animated model. At least one of
     * the two is the validators' rule (an empty display draws nothing).
     */
    public record Display(List<DisplayItem> items, Optional<DisplayModel> model) {
        public static final int MAX_ITEMS = 9;
        public static final List<String> KEYS = List.of("items", "model");
        public static final Codec<Display> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                optional("items", listOfLength(DisplayItem.CODEC, 1, MAX_ITEMS), List.of()).forGetter(Display::items),
                optional("model", DisplayModel.CODEC).forGetter(Display::model)).apply(i, Display::new)), KEYS);
    }

    // ---------------------------------------------------------------- msm:fluid fog (ADR 0142 D5)

    /**
     * A fluid's own fog ({@code FluidFog}).
     *
     * @param colour RGB
     * @param start blocks from the camera; absent: water's or lava's by {@code behaves_like}
     * @param end blocks from the camera, 0 or more; absent: water's or lava's by {@code behaves_like}
     */
    public record Fog(int colour, Optional<Float> start, Optional<Float> end) {
        public static final List<String> KEYS = List.of("colour", "start", "end");
        public static final Codec<Fog> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("colour", RGB).forGetter(Fog::colour),
                optional("start", FLOAT).forGetter(Fog::start),
                optional("end", floatAtLeast(0)).forGetter(Fog::end)).apply(i, Fog::new)), KEYS);
    }

    // ---------------------------------------------------------------- held items and hands (ADR 0142 D6)

    /** The bones a mob holds its items at ({@code HandBones}), by name in its geometry. */
    public record HandBones(Optional<String> right, Optional<String> left) {
        public static final List<String> KEYS = List.of("right", "left");
        public static final Codec<HandBones> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                optional("right", NON_EMPTY).forGetter(HandBones::right),
                optional("left", NON_EMPTY).forGetter(HandBones::left)).apply(i, HandBones::new)), KEYS);
    }

    /**
     * An item stack in vanilla's recipe result form ({@code ::msm::recipe::ItemStackTemplate}), kept registry-free: the
     * item id and the components' JSON are resolved when the mob spawns (B1006).
     *
     * @param count 1 to 99; default 1
     * @param components vanilla data component ids to their JSON, as an item's {@code msm:components}
     */
    public record ItemStackSpec(Identifier id, int count, Map<Identifier, JsonElement> components) {
        public static final List<String> KEYS = List.of("id", "count", "components");
        public static final Codec<ItemStackSpec> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("id", ID).forGetter(ItemStackSpec::id),
                optional("count", intRange(1, 99), 1).forGetter(ItemStackSpec::count),
                optional("components", ItemComponents.VANILLA_CODEC, Map.of()).forGetter(ItemStackSpec::components))
                .apply(i, ItemStackSpec::new)), KEYS);
    }

    /**
     * {@code msm:held_items} ({@code HeldItems}): items in a mob's hands when it spawns.
     *
     * @param dropChance 0 to 1, per item when the mob dies; default vanilla's 0.085 (verify at implementation)
     */
    public record HeldItems(Optional<ItemStackSpec> mainHand, Optional<ItemStackSpec> offHand, float dropChance) {
        public static final float DEFAULT_DROP_CHANCE = 0.085f;
        public static final List<String> KEYS = List.of("main_hand", "off_hand", "drop_chance");
        public static final Codec<HeldItems> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                optional("main_hand", ItemStackSpec.CODEC).forGetter(HeldItems::mainHand),
                optional("off_hand", ItemStackSpec.CODEC).forGetter(HeldItems::offHand),
                optional("drop_chance", floatRange(0f, 1f), DEFAULT_DROP_CHANCE).forGetter(HeldItems::dropChance))
                .apply(i, HeldItems::new)), KEYS);
    }

    // ---------------------------------------------------------------- particle emitters (ADR 0142 D8)

    /** When an emitter on a mob spawns ({@code EmitterWhen}); emitters on items and thrown items always do. */
    public enum EmitterWhen {
        ALWAYS("always"),
        MOVING("moving"),
        STILL("still"),
        ANGRY("angry"),
        IN_WATER("in_water"),
        BURNING("burning");

        public static final Codec<EmitterWhen> CODEC = MsmCodecs.named("when", values(), EmitterWhen::id);
        private final String id;

        EmitterWhen(String id) {
            this.id = id;
        }

        public String id() {
            return id;
        }
    }

    /**
     * A particle emitter ({@code Emitter}), spawned on the client each client tick.
     *
     * @param particle a particle type without options, or a vanilla particle options object (ADR 0080 D5)
     * @param rate particles a tick, 0.05 to 20
     * @param offset {@code [x, y, z]} in blocks from the anchor; default {@code [0, 0, 0]}
     * @param spread {@code [x, y, z]} random box around the anchor; default {@code [0, 0, 0]}
     * @param motion {@code [x, y, z]} starting velocity in blocks per tick; default {@code [0, 0, 0]}
     * @param when on a mob; default {@code always}; ignored on items and thrown items
     */
    public record Emitter(ParticleSpecs.Spec particle, float rate, List<Float> offset, List<Float> spread, List<Float> motion,
            EmitterWhen when) {
        public static final List<String> KEYS = List.of("particle", "rate", "offset", "spread", "motion", "when");
        public static final Codec<Emitter> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("particle", ParticleSpecs.Spec.CODEC).forGetter(Emitter::particle),
                required("rate", floatRange(0.05f, 20f)).forGetter(Emitter::rate),
                optional("offset", XYZ, ZERO).forGetter(Emitter::offset),
                optional("spread", XYZ, ZERO).forGetter(Emitter::spread),
                optional("motion", XYZ, ZERO).forGetter(Emitter::motion),
                optional("when", EmitterWhen.CODEC, EmitterWhen.ALWAYS).forGetter(Emitter::when)).apply(i, Emitter::new)), KEYS);
    }

    /** {@code msm:particles} ({@code EntityParticles}): one to four emitters, anchored to a bone or the body centre. */
    public record EntityParticles(List<Emitter> emitters, Optional<String> bone) {
        public static final List<String> KEYS = List.of("emitters", "bone");
        public static final Codec<EntityParticles> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("emitters", listOfLength(Emitter.CODEC, 1, 4)).forGetter(EntityParticles::emitters),
                optional("bone", NON_EMPTY).forGetter(EntityParticles::bone)).apply(i, EntityParticles::new)), KEYS);
    }

    /** {@code msm:held_particles} ({@code HeldParticles}): one or two emitters at the hand of whoever holds the item. */
    public record HeldParticles(List<Emitter> emitters, ItemComponents.HeldHand hand) {
        public static final List<String> KEYS = List.of("emitters", "hand");
        public static final Codec<HeldParticles> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("emitters", listOfLength(Emitter.CODEC, 1, 2)).forGetter(HeldParticles::emitters),
                optional("hand", ItemComponents.HeldHand.CODEC, ItemComponents.HeldHand.EITHER).forGetter(HeldParticles::hand))
                .apply(i, HeldParticles::new)), KEYS);
    }

    // ---------------------------------------------------------------- the portal overlay (ADR 0142 D9)

    /**
     * A portal's own overlay and entry sound ({@code PortalOverlay}); none of vanilla's purple, wobble or whoosh unless
     * asked for.
     *
     * @param picture drawn over the screen; absent draws only {@code tint}
     * @param tint RGB multiplied over the picture; absent means none
     * @param sound played on entering; absent plays none
     * @param wobble default false
     */
    public record PortalOverlay(Optional<Identifier> picture, Optional<Integer> tint, Optional<Identifier> sound, boolean wobble) {
        public static final PortalOverlay EMPTY = new PortalOverlay(Optional.empty(), Optional.empty(), Optional.empty(), false);
        public static final List<String> KEYS = List.of("picture", "tint", "sound", "wobble");
        public static final Codec<PortalOverlay> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                optional("picture", ID).forGetter(PortalOverlay::picture),
                optional("tint", RGB).forGetter(PortalOverlay::tint),
                optional("sound", ID).forGetter(PortalOverlay::sound),
                optional("wobble", Codec.BOOL, false).forGetter(PortalOverlay::wobble)).apply(i, PortalOverlay::new)), KEYS);
    }
}
