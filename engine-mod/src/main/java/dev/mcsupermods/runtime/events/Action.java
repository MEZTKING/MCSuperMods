package dev.mcsupermods.runtime.events;

import static dev.mcsupermods.runtime.loader.MsmCodecs.ID;
import static dev.mcsupermods.runtime.loader.MsmCodecs.floatAtLeast;
import static dev.mcsupermods.runtime.loader.MsmCodecs.floatRange;
import static dev.mcsupermods.runtime.loader.MsmCodecs.intAtLeast;
import static dev.mcsupermods.runtime.loader.MsmCodecs.intRange;
import static dev.mcsupermods.runtime.loader.MsmCodecs.optional;
import static dev.mcsupermods.runtime.loader.MsmCodecs.required;

import com.mojang.datafixers.util.Either;
import com.mojang.serialization.Codec;
import com.mojang.serialization.DataResult;
import com.mojang.serialization.MapCodec;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import dev.mcsupermods.runtime.loader.MsmCodecs;
import java.util.List;
import java.util.Optional;
import net.minecraft.resources.Identifier;
import net.minecraft.world.phys.Vec3;

/**
 * One action of an event (ADR 0025 D4), selected by {@code type}. Mirrors {@code action.mcdoc}.
 */
public sealed interface Action {
    Type type();

    /** The action kinds; an unknown kind is a load-time error for its event. */
    enum Type {
        RUN_FUNCTION("run_function", RunFunction.CODEC),
        SPAWN_PARTICLE("spawn_particle", SpawnParticle.CODEC),
        SET_BLOCK_STATE("set_block_state", SetBlockState.CODEC),
        GIVE_ITEM("give_item", GiveItem.CODEC),
        PLAY_SOUND("play_sound", PlaySound.CODEC),
        TRIGGER_EVENT("trigger_event", TriggerEvent.CODEC),
        PLAY_ANIMATION("play_animation", PlayAnimation.CODEC),
        RUN_SCRIPT("run_script", RunScript.CODEC),
        APPLY_EFFECT("apply_effect", ApplyEffect.CODEC),
        LAUNCH("launch", Launch.CODEC),
        DAMAGE("damage", Damage.CODEC),
        HEAL("heal", Heal.CODEC),
        LIGHT_PORTAL("light_portal", LightPortal.CODEC),
        EXPLODE("explode", Explode.CODEC),
        SHOW_HUD("show_hud", ShowHud.CODEC),
        HIDE_HUD("hide_hud", HideHud.CODEC),
        SET_HUD("set_hud", SetHud.CODEC),
        OPEN_DIALOG("open_dialog", OpenDialog.CODEC),
        SET_VARIANT("set_variant", SetVariant.CODEC),
        PLAY_BLOCK_ANIMATION("play_block_animation", PlayBlockAnimation.CODEC);

        public final String serialName;
        final MapCodec<? extends Action> codec;

        Type(String serialName, MapCodec<? extends Action> codec) {
            this.serialName = serialName;
            this.codec = codec;
        }

        public static final Codec<Type> CODEC = MsmCodecs.named("action type", values(), t -> t.serialName);
    }

    Codec<Action> CODEC = Type.CODEC.dispatch("type", Action::type, t -> t.codec);

    /** Runs a data pack function at the event position, as the player when there is one, with permission level 2. */
    record RunFunction(Identifier function) implements Action {
        static final MapCodec<RunFunction> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("function", ID).forGetter(RunFunction::function)).apply(i, RunFunction::new));

        @Override
        public Type type() {
            return Type.RUN_FUNCTION;
        }
    }

    /**
     * Server-side particles at the event position (ADR 0080 D5): {@code particle} is an id or a vanilla options object
     * ({@link ParticleSpecs.Spec}), {@code count} 1 to {@value ParticleSpecs#MAX_COUNT}; {@code motion} gives each
     * particle exactly that velocity (one count-0 packet per particle; {@code speed} is then not used) and {@code force}
     * sends it as {@code /particle ... force}. {@link ParticleSpecs#send} states how {@code spread} and {@code speed} are
     * drawn.
     */
    record SpawnParticle(ParticleSpecs.Spec spec, int count, float spread, float speed, Optional<Vec3> motion, boolean force)
            implements Action {
        private static final Codec<Double> FINITE = Codec.DOUBLE.validate(d -> Double.isFinite(d)
                ? DataResult.success(d)
                : DataResult.error(() -> "not a finite number: " + d));
        /** {@code [x, y, z]} in blocks per tick. */
        static final Codec<Vec3> MOTION = MsmCodecs.listOfLength(FINITE, 3, 3)
                .xmap(l -> new Vec3(l.get(0), l.get(1), l.get(2)), v -> List.of(v.x, v.y, v.z));
        static final MapCodec<SpawnParticle> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("particle", ParticleSpecs.Spec.CODEC).forGetter(SpawnParticle::spec),
                optional("count", intRange(1, ParticleSpecs.MAX_COUNT), 1).forGetter(SpawnParticle::count),
                optional("spread", floatAtLeast(0), 0.0f).forGetter(SpawnParticle::spread),
                optional("speed", floatAtLeast(0), 0.0f).forGetter(SpawnParticle::speed),
                optional("motion", MOTION).forGetter(SpawnParticle::motion),
                optional("force", Codec.BOOL, false).forGetter(SpawnParticle::force)).apply(i, SpawnParticle::new));

        /** A plain particle type id without {@code motion} or {@code force}. */
        public SpawnParticle(Identifier particle, int count, float spread, float speed) {
            this(ParticleSpecs.Spec.of(particle), count, spread, speed, Optional.empty(), false);
        }

        /** The particle type id: the id as written, or the options object's {@code type}. */
        public Identifier particle() {
            return spec.type();
        }

        @Override
        public Type type() {
            return Type.SPAWN_PARTICLE;
        }
    }

    /** Places a block state at an offset from the event block (the block below the player for item events). */
    record SetBlockState(String state, int dx, int dy, int dz) implements Action {
        private static final Codec<List<Integer>> OFFSET = MsmCodecs.INT.listOf(3, 3);
        static final MapCodec<SetBlockState> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("state", Codec.STRING).forGetter(SetBlockState::state),
                optional("offset", OFFSET, List.of(0, 0, 0)).forGetter(SetBlockState::offset)).apply(i,
                (state, offset) -> new SetBlockState(state, offset.get(0), offset.get(1), offset.get(2))));

        public List<Integer> offset() {
            return List.of(dx, dy, dz);
        }

        @Override
        public Type type() {
            return Type.SET_BLOCK_STATE;
        }
    }

    /** Gives the player an item stack; no-op without a player. */
    record GiveItem(Identifier item, int count) implements Action {
        static final MapCodec<GiveItem> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("item", ID).forGetter(GiveItem::item),
                optional("count", intAtLeast(1), 1).forGetter(GiveItem::count)).apply(i, GiveItem::new));

        @Override
        public Type type() {
            return Type.GIVE_ITEM;
        }
    }

    /** Plays a sound event at the event position. */
    record PlaySound(Identifier sound, float volume, float pitch) implements Action {
        static final MapCodec<PlaySound> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("sound", ID).forGetter(PlaySound::sound),
                optional("volume", floatAtLeast(0), 1.0f).forGetter(PlaySound::volume),
                optional("pitch", floatAtLeast(0), 1.0f).forGetter(PlaySound::pitch)).apply(i, PlaySound::new));

        @Override
        public Type type() {
            return Type.PLAY_SOUND;
        }
    }

    /** Runs another event of the same definition; chains nest at most {@link EventRunner#MAX_DEPTH} deep. */
    record TriggerEvent(Identifier event) implements Action {
        static final MapCodec<TriggerEvent> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("event", ID).forGetter(TriggerEvent::event)).apply(i, TriggerEvent::new));

        @Override
        public Type type() {
            return Type.TRIGGER_EVENT;
        }
    }

    /**
     * Triggers a GeckoLib animation on the event's entity (ADR 0028 D4). Only entity definitions keep
     * it: in a block or item definition it is dropped at load with a warning.
     */
    record PlayAnimation(String animation, String controller) implements Action {
        static final MapCodec<PlayAnimation> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("animation", Codec.STRING).forGetter(PlayAnimation::animation),
                optional("controller", Codec.STRING, "msm_triggered").forGetter(PlayAnimation::controller)).apply(i, PlayAnimation::new));

        @Override
        public Type type() {
            return Type.PLAY_ANIMATION;
        }
    }

    /**
     * Calls the script handler that {@code msm.actions.define(handler, fn)} defined (ADR 0032 D4) with the event
     * context; an undefined handler is logged once per handler id.
     */
    record RunScript(Identifier handler) implements Action {
        static final MapCodec<RunScript> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("handler", ID).forGetter(RunScript::handler)).apply(i, RunScript::new));

        @Override
        public Type type() {
            return Type.RUN_SCRIPT;
        }
    }

    /**
     * Who an {@code apply_effect}, {@code launch}, {@code damage}, {@code heal} or {@code open_dialog} action affects
     * ({@code EffectTarget}).
     */
    enum EffectTarget {
        /**
         * The event's player; without a player, the entity of the event ({@link EventContext#entity()}): the entity
         * itself in an entity definition, the holder in an effect definition, the thrower in a throwable's hit event,
         * the stepping mob or item in a block's {@code msm:on_step} event (ADR 0058 D1).
         */
        SELF,
        /** The other entity of the event ({@link EventContext#other()}). */
        OTHER;

        public String serialName() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }

        public static final Codec<EffectTarget> CODEC = MsmCodecs.named("effect target", values(), EffectTarget::serialName);
    }

    /** Where a {@code launch} action pushes ({@code LaunchDirection}). */
    enum LaunchDirection {
        /** Where the target looks, up and down included. */
        LOOK,
        /** Where the target looks, flat along the ground. */
        HORIZONTAL,
        /** Straight up. */
        UP;

        public String serialName() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }

        public static final Codec<LaunchDirection> CODEC = MsmCodecs.named("launch direction", values(), LaunchDirection::serialName);
    }

    /**
     * Pushes an entity (ADR 0052): {@code strength} blocks per tick along {@code direction}, plus {@code up} blocks per
     * tick upwards; {@code add} adds to the current motion instead of replacing it.
     */
    record Launch(float strength, LaunchDirection direction, float up, boolean add, EffectTarget target) implements Action {
        static final MapCodec<Launch> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("strength", floatRange(0, 10)).forGetter(Launch::strength),
                optional("direction", LaunchDirection.CODEC, LaunchDirection.LOOK).forGetter(Launch::direction),
                optional("up", floatRange(-10, 10), 0f).forGetter(Launch::up),
                optional("add", Codec.BOOL, false).forGetter(Launch::add),
                optional("target", EffectTarget.CODEC, EffectTarget.SELF).forGetter(Launch::target)).apply(i, Launch::new));

        @Override
        public Type type() {
            return Type.LAUNCH;
        }
    }

    /**
     * Gives a vanilla mob effect (ADR 0044 D2) for {@code seconds} at level {@code amplifier + 1}; without a living
     * entity to affect it does nothing.
     */
    record ApplyEffect(Identifier effect, float seconds, int amplifier, EffectTarget target) implements Action {
        static final MapCodec<ApplyEffect> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("effect", ID).forGetter(ApplyEffect::effect),
                required("seconds", floatAtLeast(0)).forGetter(ApplyEffect::seconds),
                optional("amplifier", intRange(0, 255), 0).forGetter(ApplyEffect::amplifier),
                optional("target", EffectTarget.CODEC, EffectTarget.SELF).forGetter(ApplyEffect::target)).apply(i, ApplyEffect::new));

        /** The duration in ticks (20 per second, rounded). */
        public int ticks() {
            return Math.round(seconds * 20);
        }

        @Override
        public Type type() {
            return Type.APPLY_EFFECT;
        }
    }

    /**
     * Hurts the target with magic damage (ADR 0055 D4), {@code amount} in half hearts; without a living target it does
     * nothing.
     */
    record Damage(float amount, EffectTarget target) implements Action {
        static final MapCodec<Damage> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("amount", floatAtLeast(0)).forGetter(Damage::amount),
                optional("target", EffectTarget.CODEC, EffectTarget.SELF).forGetter(Damage::target)).apply(i, Damage::new));

        @Override
        public Type type() {
            return Type.DAMAGE;
        }
    }

    /** Heals the target by {@code amount} half hearts (ADR 0055 D4); without a living target it does nothing. */
    record Heal(float amount, EffectTarget target) implements Action {
        static final MapCodec<Heal> CODEC = RecordCodecBuilder.mapCodec(i -> i.group(
                required("amount", floatAtLeast(0)).forGetter(Heal::amount),
                optional("target", EffectTarget.CODEC, EffectTarget.SELF).forGetter(Heal::target)).apply(i, Heal::new));

        @Override
        public Type type() {
            return Type.HEAL;
        }
    }

    /**
     * Lights the portal block {@code portal} (ADR 0077 D3 (b)) in an empty frame at the event's block (else its base) or
     * one of its six neighbours; nothing happens when no empty frame is there. Closed: an unknown key is an error. A
     * {@code portal} that is not a registered portal block is a load error and the action does nothing.
     */
    record LightPortal(Identifier portal) implements Action {
        static final MapCodec<LightPortal> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("portal", ID).forGetter(LightPortal::portal)).apply(i, LightPortal::new)), List.of("type", "portal"));

        @Override
        public Type type() {
            return Type.LIGHT_PORTAL;
        }
    }

    /** Where an {@code explode} action makes its explosion ({@code ExplodeAt}, ADR 0090 D6). */
    enum ExplodeAt {
        /** The event's own position ({@link EventContext#origin()}). */
        SELF,
        /** The other entity of the event ({@link EventContext#other()}); nothing happens without one. */
        OTHER;

        public String serialName() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }

        public static final Codec<ExplodeAt> CODEC = MsmCodecs.named("explode position", values(), ExplodeAt::serialName);
    }

    /**
     * Makes an explosion (ADR 0090 D6) of {@code power} (0 to {@value Explosions#MAX_POWER}; TNT is 4), setting fires with
     * {@code fire} and breaking blocks only with {@code breaks_blocks}, at the event's position or the other entity
     * ({@link Explosions#explode(Explode, EventContext)}). Closed: an unknown key is an error.
     */
    record Explode(float power, boolean fire, boolean breaksBlocks, ExplodeAt at) implements Action {
        static final MapCodec<Explode> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("power", floatRange(0, Explosions.MAX_POWER)).forGetter(Explode::power),
                optional("fire", Codec.BOOL, false).forGetter(Explode::fire),
                optional("breaks_blocks", Codec.BOOL, false).forGetter(Explode::breaksBlocks),
                optional("at", ExplodeAt.CODEC, ExplodeAt.SELF).forGetter(Explode::at)).apply(i, Explode::new)),
                List.of("type", "power", "fire", "breaks_blocks", "at"));

        @Override
        public Type type() {
            return Type.EXPLODE;
        }
    }

    /**
     * Shows a HUD element to the event's player (ADR 0089 D6), also one with {@code starts_hidden}; without a player it
     * does nothing and logs once. Closed: an unknown key is an error.
     */
    record ShowHud(Identifier hud) implements Action {
        /**
         * A HUD element id ({@code msm:hud}, ADR 0089 D6), shared by the three HUD actions: a non-empty valid id. Whether
         * the element exists is checked at start ({@code HudServer}, a warning) and when the action runs (one error per
         * id).
         */
        static final Codec<Identifier> HUD_ID = Codec.STRING.comapFlatMap(s -> {
            Identifier id = s.isEmpty() ? null : Identifier.tryParse(s);
            return id == null ? DataResult.error(() -> "invalid HUD element id '" + s + "'") : DataResult.success(id);
        }, Identifier::toString);

        static final MapCodec<ShowHud> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("hud", HUD_ID).forGetter(ShowHud::hud)).apply(i, ShowHud::new)), List.of("type", "hud"));

        @Override
        public Type type() {
            return Type.SHOW_HUD;
        }
    }

    /**
     * Hides a HUD element from the event's player until it is shown again (ADR 0089 D6); without a player it does
     * nothing and logs once. Closed: an unknown key is an error.
     */
    record HideHud(Identifier hud) implements Action {
        static final MapCodec<HideHud> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("hud", ShowHud.HUD_ID).forGetter(HideHud::hud)).apply(i, HideHud::new)), List.of("type", "hud"));

        @Override
        public Type type() {
            return Type.HIDE_HUD;
        }
    }

    /**
     * Sets what a HUD element shows to the event's player (ADR 0089 D6): a number, or a text of at most
     * {@value #MAX_HUD_TEXT} characters. For an element of a synced source, the next computed value that differs
     * replaces it; a {@code player} source is always read on the client. Without a player it does nothing and logs once.
     * Closed: an unknown key is an error.
     *
     * @param value a number (left) or a text (right)
     */
    record SetHud(Identifier hud, Either<Double, String> value) implements Action {
        /** The longest text value ({@code HudPayload.MAX_TEXT}). */
        public static final int MAX_HUD_TEXT = 256;

        private static final Codec<Double> NUMBER = Codec.DOUBLE.validate(d -> Double.isFinite(d)
                ? DataResult.success(d)
                : DataResult.error(() -> "not a finite number: " + d));
        private static final Codec<String> TEXT = Codec.STRING.validate(t -> t.length() <= MAX_HUD_TEXT
                ? DataResult.success(t)
                : DataResult.error(() -> "text of " + t.length() + " characters (at most " + MAX_HUD_TEXT + ")"));
        static final MapCodec<SetHud> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("hud", ShowHud.HUD_ID).forGetter(SetHud::hud),
                required("value", Codec.either(NUMBER, TEXT)).forGetter(SetHud::value)).apply(i, SetHud::new)),
                List.of("type", "hud", "value"));

        @Override
        public Type type() {
            return Type.SET_HUD;
        }
    }

    /**
     * Opens the dialog {@code dialog} (ADR 0111 D4), vanilla or of a data pack, for the event's player ({@code self}) or
     * the other entity of the event ({@code other}), as {@code /dialog show} does. A target that is not a player does
     * nothing; an id that is no dialog of the game is logged once when the action runs. Closed: an unknown key is an
     * error.
     */
    record OpenDialog(Identifier dialog, EffectTarget target) implements Action {
        static final MapCodec<OpenDialog> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("dialog", ID).forGetter(OpenDialog::dialog),
                optional("target", EffectTarget.CODEC, EffectTarget.SELF).forGetter(OpenDialog::target)).apply(i, OpenDialog::new)),
                List.of("type", "dialog", "target"));

        @Override
        public Type type() {
            return Type.OPEN_DIALOG;
        }
    }

    /** A non-empty string (the variant id and the animation name of the two ADR 0142 D12 actions). */
    private static Codec<String> nonEmpty(String what) {
        return Codec.STRING.validate(t -> t.isEmpty() ? DataResult.error(() -> what + " is empty") : DataResult.success(t));
    }

    /**
     * Changes the event's mob ({@link EventContext#entity()}) to one of its {@code msm:variants} (ADR 0142 D7, D12): the
     * variant {@code variant}, or one picked at random by weight when absent, with its texture, model and size, saved
     * with the mob. An event without a project mob with variants, or an id none of its variants has, does nothing and
     * is logged once. Closed: an unknown key is an error.
     */
    record SetVariant(Optional<String> variant) implements Action {
        static final MapCodec<SetVariant> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                optional("variant", nonEmpty("variant")).forGetter(SetVariant::variant)).apply(i, SetVariant::new)),
                List.of("type", "variant"));

        @Override
        public Type type() {
            return Type.SET_VARIANT;
        }
    }

    /** Where a {@code play_block_animation} action plays ({@code BlockAnimationAt}): only the event block. */
    enum BlockAnimationAt {
        /** The event's block ({@link EventContext#block()}). */
        SELF;

        public String serialName() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }

        public static final Codec<BlockAnimationAt> CODEC = MsmCodecs.named("block animation position", values(),
                BlockAnimationAt::serialName);
    }

    /**
     * Plays the animation {@code animation} of the event block's {@code msm:display} model once (ADR 0142 D4, D12), for the
     * players tracking the block ({@code BlockDisplays.playAnimation}). An event without a block, or a block without a
     * display model, does nothing and is logged once. Closed: an unknown key is an error.
     */
    record PlayBlockAnimation(String animation, BlockAnimationAt at) implements Action {
        static final MapCodec<PlayBlockAnimation> CODEC = MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("animation", nonEmpty("animation")).forGetter(PlayBlockAnimation::animation),
                optional("at", BlockAnimationAt.CODEC, BlockAnimationAt.SELF).forGetter(PlayBlockAnimation::at))
                .apply(i, PlayBlockAnimation::new)), List.of("type", "animation", "at"));

        @Override
        public Type type() {
            return Type.PLAY_BLOCK_ANIMATION;
        }
    }
}
