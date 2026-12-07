package dev.mcsupermods.runtime.loader;

import static dev.mcsupermods.runtime.loader.MsmCodecs.ID;
import static dev.mcsupermods.runtime.loader.MsmCodecs.intRange;
import static dev.mcsupermods.runtime.loader.MsmCodecs.listOfLength;
import static dev.mcsupermods.runtime.loader.MsmCodecs.optional;
import static dev.mcsupermods.runtime.loader.MsmCodecs.required;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.mojang.datafixers.util.Either;
import com.mojang.serialization.Codec;
import com.mojang.serialization.DataResult;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import dev.mcsupermods.runtime.components.ClientComponents;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import net.minecraft.resources.Identifier;

/**
 * A screen definition, {@code msm/<namespace>/screen/<path>.json} ({@code ::msm::definition::Screen}, ADR 0142 D2): the
 * layout, background, labels and bars of a container's or machine's screen of its own, named by the {@code screen} field
 * of {@code msm:container} or {@code msm:machine}. Sizes and places are GUI pixels from the background's top-left
 * corner. Closed throughout: an unknown key, a value out of range or an unknown role, bar source or direction is an
 * error and the screen is not registered. Pure: no registry is touched, so JUnit runs it over the conformance corpus.
 *
 * <p>The scanner keeps the loaded screens ({@link #loaded}); {@code registry.screen.MsmScreenMenu} opens them on the
 * server and {@code client.screen.MsmScreen} draws them.
 *
 * @param size the background's size; default 176 by 166 (a chest's)
 * @param background the background picture, {@code ns:gui/container/x} for {@code assets/ns/textures/gui/container/x.png}
 * @param title where the title is drawn; default 8, 6 in vanilla's grey
 * @param playerInventory where the player's inventory is drawn; {@link Inventory#DEFAULT} under the slots, as vanilla
 * @param slots one to 54 slots of the block entity
 * @param bars a machine's bars, zero to four
 * @param labels zero to eight lines of text
 */
public record ScreenDefinition(Size size, Identifier background, Title title, Inventory playerInventory, List<Slot> slots, List<Bar> bars,
        List<Label> labels) {
    /** The scanner's kind folder. */
    public static final String KIND = "screen";
    /** Vanilla's label grey, {@code #404040}. */
    public static final int LABEL_GREY = 0x404040;
    /** The most slots of a screen (the largest vanilla chest's 54). */
    public static final int MAX_SLOTS = 54;
    public static final List<String> KEYS = List.of("format", "size", "background", "title", "player_inventory", "slots", "bars", "labels");

    /**
     * The place codec in a holder of its own, so a nested record's Codec never reads it through this
     * record's class initialisation: touching {@code Title} before {@code ScreenDefinition} once built
     * {@code CODEC} around a null {@code Title.CODEC} (B1004's finding).
     */
    private static final class Places {
        static final Codec<Integer> PLACE = intRange(0, 256);

        private Places() {
        }
    }

    /** The background's size, 64 to 256 each way ({@code ScreenSize}). */
    public record Size(int width, int height) {
        /** A chest's, the default. */
        public static final Size DEFAULT = new Size(176, 166);
        public static final List<String> KEYS = List.of("width", "height");
        public static final Codec<Size> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("width", intRange(64, 256)).forGetter(Size::width),
                required("height", intRange(64, 256)).forGetter(Size::height)).apply(i, Size::new)), KEYS);
    }

    /** Where the title is drawn ({@code ScreenTitle}); {@code colour} RGB, default {@link #LABEL_GREY}. */
    public record Title(int x, int y, int colour) {
        public static final Title DEFAULT = new Title(8, 6, LABEL_GREY);
        public static final List<String> KEYS = List.of("x", "y", "colour");
        public static final Codec<Title> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("x", Places.PLACE).forGetter(Title::x),
                required("y", Places.PLACE).forGetter(Title::y),
                optional("colour", ClientComponents.RGB, LABEL_GREY).forGetter(Title::colour)).apply(i, Title::new)), KEYS);
    }

    /**
     * Where the player's 27 inventory slots are drawn ({@code ScreenInventory | false}): the first slot's item area; the
     * hotbar follows 58 pixels below.
     *
     * @param shown false when {@code player_inventory} is {@code false}
     * @param place the first slot's top-left as written; empty: under the slots as vanilla lays it out ({@link #at})
     */
    public record Inventory(boolean shown, Optional<Place> place) {
        public static final Inventory DEFAULT = new Inventory(true, Optional.empty());
        public static final Inventory HIDDEN = new Inventory(false, Optional.empty());

        /** The first inventory slot's top-left in a screen of {@code size}: as written, else 8 and 82 above the bottom. */
        public Place at(Size size) {
            return place.orElse(new Place(8, size.height() - 82));
        }

        /** {@code ScreenInventory | false}: {@code true} is an error. */
        static final Codec<Inventory> CODEC = Codec.either(Codec.BOOL, Place.CODEC).comapFlatMap(
                either -> either.map(
                        b -> b ? DataResult.error(() -> "true is not allowed (an object with x and y, or false)") : DataResult.success(HIDDEN),
                        p -> DataResult.success(new Inventory(true, Optional.of(p)))),
                inventory -> inventory.shown() ? Either.right(inventory.at(Size.DEFAULT)) : Either.left(false));
    }

    /** A place in GUI pixels, 0 to 256 each way ({@code ScreenInventory}). */
    public record Place(int x, int y) {
        public static final List<String> KEYS = List.of("x", "y");
        public static final Codec<Place> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("x", Places.PLACE).forGetter(Place::x),
                required("y", Places.PLACE).forGetter(Place::y)).apply(i, Place::new)), KEYS);
    }

    /** What a slot is for ({@code ScreenSlotRole}). */
    public enum SlotRole {
        STORAGE("storage"),
        INPUT("input"),
        FUEL("fuel"),
        OUTPUT("output");

        public static final Codec<SlotRole> CODEC = MsmCodecs.named("role", values(), SlotRole::id);
        private final String id;

        SlotRole(String id) {
            this.id = id;
        }

        public String id() {
            return id;
        }
    }

    /** One slot ({@code ScreenSlot}): the block entity's slot {@code index}, 0 to 53, drawn with its item area at x, y. */
    public record Slot(SlotRole role, int index, int x, int y) {
        public static final List<String> KEYS = List.of("role", "index", "x", "y");
        public static final Codec<Slot> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("role", SlotRole.CODEC).forGetter(Slot::role),
                required("index", intRange(0, MAX_SLOTS - 1)).forGetter(Slot::index),
                required("x", Places.PLACE).forGetter(Slot::x),
                required("y", Places.PLACE).forGetter(Slot::y)).apply(i, Slot::new)), KEYS);
    }

    /** What a bar shows ({@code ScreenBarSource}). */
    public enum BarSource {
        PROGRESS("progress"),
        FUEL("fuel");

        public static final Codec<BarSource> CODEC = MsmCodecs.named("source", values(), BarSource::id);
        private final String id;

        BarSource(String id) {
            this.id = id;
        }

        public String id() {
            return id;
        }

        /** The way it fills without {@code direction}: right for progress, up for fuel. */
        public BarDirection defaultDirection() {
            return this == PROGRESS ? BarDirection.RIGHT : BarDirection.UP;
        }
    }

    /** Which way a bar fills ({@code ScreenBarDirection}). */
    public enum BarDirection {
        RIGHT("right"),
        LEFT("left"),
        UP("up"),
        DOWN("down");

        public static final Codec<BarDirection> CODEC = MsmCodecs.named("direction", values(), BarDirection::id);
        private final String id;

        BarDirection(String id) {
            this.id = id;
        }

        public String id() {
            return id;
        }
    }

    /**
     * A machine's bar ({@code ScreenBar}): the full picture, drawn cut by the value.
     *
     * @param directionSetting as written; {@link #direction} applies the source's default
     */
    public record Bar(BarSource source, int x, int y, Identifier picture, Optional<BarDirection> directionSetting) {
        public static final List<String> KEYS = List.of("source", "x", "y", "picture", "direction");
        public static final Codec<Bar> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("source", BarSource.CODEC).forGetter(Bar::source),
                required("x", Places.PLACE).forGetter(Bar::x),
                required("y", Places.PLACE).forGetter(Bar::y),
                required("picture", ID).forGetter(Bar::picture),
                optional("direction", BarDirection.CODEC).forGetter(Bar::directionSetting)).apply(i, Bar::new)), KEYS);

        public BarDirection direction() {
            return directionSetting.orElse(source.defaultDirection());
        }
    }

    /** A line of text ({@code ScreenLabel}): a language key or plain text; {@code colour} RGB, default {@link #LABEL_GREY}. */
    public record Label(String text, int x, int y, int colour) {
        public static final List<String> KEYS = List.of("text", "x", "y", "colour");
        public static final Codec<Label> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
                required("text", ClientComponents.NON_EMPTY).forGetter(Label::text),
                required("x", Places.PLACE).forGetter(Label::x),
                required("y", Places.PLACE).forGetter(Label::y),
                optional("colour", ClientComponents.RGB, LABEL_GREY).forGetter(Label::colour)).apply(i, Label::new)), KEYS);
    }

    /** The whole file; {@code format} is checked before ({@link #parse}) and only allowed here. */
    public static final Codec<ScreenDefinition> CODEC = MsmCodecs.closed(RecordCodecBuilder.create(i -> i.group(
            optional("size", Size.CODEC, Size.DEFAULT).forGetter(ScreenDefinition::size),
            required("background", ID).forGetter(ScreenDefinition::background),
            optional("title", Title.CODEC, Title.DEFAULT).forGetter(ScreenDefinition::title),
            optional("player_inventory", Inventory.CODEC, Inventory.DEFAULT).forGetter(ScreenDefinition::playerInventory),
            required("slots", listOfLength(Slot.CODEC, 1, MAX_SLOTS)).forGetter(ScreenDefinition::slots),
            optional("bars", listOfLength(Bar.CODEC, 0, 4), List.of()).forGetter(ScreenDefinition::bars),
            optional("labels", listOfLength(Label.CODEC, 0, 8), List.of()).forGetter(ScreenDefinition::labels))
            .apply(i, ScreenDefinition::new)), KEYS);

    private static volatile Map<Identifier, ScreenDefinition> loaded = Map.of();

    /**
     * The screen definitions among {@code definitions} that parse, by id in scan order; problems are added to
     * {@code errors} and {@code warnings}, each starting with the file it concerns.
     */
    public static Map<Identifier, ScreenDefinition> parseAll(List<RawDefinition> definitions, List<String> errors, List<String> warnings) {
        Map<Identifier, ScreenDefinition> out = new LinkedHashMap<>();
        for (RawDefinition raw : definitions) {
            if (!raw.kind().equals(KIND)) {
                continue;
            }
            ParseResult<ScreenDefinition> result = parse(raw.json());
            result.errors().forEach(e -> errors.add(raw.describe() + ": " + e));
            result.warnings().forEach(w -> warnings.add(raw.describe() + ": " + w));
            result.definition().ifPresent(def -> out.put(raw.id(), def));
        }
        return Collections.unmodifiableMap(out);
    }

    /** Parses one screen file. */
    public static ParseResult<ScreenDefinition> parse(JsonElement json) {
        if (!(json instanceof JsonObject object)) {
            return new ParseResult<>(Optional.empty(), List.of("top level must be an object"), List.of());
        }
        String formatError = CommandParser.checkFormat(object);
        if (formatError != null) {
            return new ParseResult<>(Optional.empty(), List.of(formatError), List.of());
        }
        DataResult<ScreenDefinition> decoded = CODEC.parse(StrictJsonOps.INSTANCE, object);
        if (decoded.error().isPresent()) {
            return new ParseResult<>(Optional.empty(), List.of(decoded.error().get().message()), List.of());
        }
        return new ParseResult<>(Optional.of(decoded.getOrThrow()), List.of(), List.of());
    }

    /** Keeps the screens parsed at start-up ({@code MsmRegistrar}), for the menus and screens of B1003 and B1004. */
    public static void remember(Map<Identifier, ScreenDefinition> screens) {
        loaded = Collections.unmodifiableMap(new LinkedHashMap<>(screens));
    }

    /** The screens parsed at start-up, by id; empty before. */
    public static Map<Identifier, ScreenDefinition> loaded() {
        return loaded;
    }
}
