package dev.mcsupermods.runtime.platform;

import com.mojang.serialization.Codec;
import net.minecraft.core.Registry;
import net.minecraft.resources.Identifier;
import net.neoforged.neoforge.attachment.AttachmentType;
import net.neoforged.neoforge.attachment.IAttachmentHolder;
import net.neoforged.neoforge.registries.NeoForgeRegistries;

/**
 * Loader seam Attachments (ADR 0159 D3, and the calls B1400 found the import rule cannot see, S2; B1408), NeoForge: data
 * the runtime keeps on an entity, a level or the server, saved with the world, through NeoForge's data attachments. A
 * holder is anything NeoForge attaches data to (its {@code IAttachmentHolder}); the runtime passes it as an
 * {@code Object}. A type is entered in NeoForge's attachment type registry in that registry's {@code RegisterEvent}
 * ({@link ModEvents#whenRegistering}), however early its class is first used. NeoForge saves a value under a field of
 * its own ({@value #FIELD}) in {@code codec}'s form; holders without the value save nothing.
 */
public final class Attachments {
    private Attachments() {}

    private static final String FIELD = "value";

    /** A registered attachment type holding values of {@code T}. */
    public static final class Type<T> {
        private final Identifier id;
        private final AttachmentType<T> type;

        private Type(Identifier id, AttachmentType<T> type) {
            this.id = id;
            this.type = type;
        }

        /** The type's id. */
        public Identifier identifier() {
            return id;
        }
    }

    /**
     * Registers a persistent attachment type: saved with its holder in {@code codec}'s form, never synced to clients;
     * {@code copyOnDeath} keeps it on a player who respawns and on a mob that converts.
     */
    public static <T> Type<T> persistent(Identifier id, Codec<T> codec, boolean copyOnDeath) {
        AttachmentType.Builder<T> builder = AttachmentType.<T>builder(() -> null).serialize(codec.fieldOf(FIELD));
        if (copyOnDeath) {
            builder.copyOnDeath();
        }
        AttachmentType<T> type = builder.build();
        ModEvents.whenRegistering(NeoForgeRegistries.Keys.ATTACHMENT_TYPES,
                () -> Registry.register(NeoForgeRegistries.ATTACHMENT_TYPES, id, type));
        return new Type<>(id, type);
    }

    /** The value of {@code type} on {@code holder}, or {@code fallback}. */
    public static <T> T getOrElse(Object holder, Type<T> type, T fallback) {
        T value = holder(holder).getExistingDataOrNull(type.type);
        return value == null ? fallback : value;
    }

    /** Sets the value of {@code type} on {@code holder}. */
    public static <T> void set(Object holder, Type<T> type, T value) {
        holder(holder).setData(type.type, value);
    }

    /** Removes {@code type} from {@code holder}, so nothing is saved for it. */
    public static void remove(Object holder, Type<?> type) {
        holder(holder).removeData(type.type);
    }

    private static IAttachmentHolder holder(Object holder) {
        return (IAttachmentHolder) holder;
    }
}
