package dev.mcsupermods.runtime.platform;

import com.mojang.serialization.Codec;
import net.fabricmc.fabric.api.attachment.v1.AttachmentRegistry;
import net.fabricmc.fabric.api.attachment.v1.AttachmentTarget;
import net.fabricmc.fabric.api.attachment.v1.AttachmentType;
import net.minecraft.resources.Identifier;

/**
 * Loader seam Attachments (ADR 0159 D3, and the calls B1400 found the import rule cannot see, S2), Fabric: data the
 * runtime keeps on an entity, a level or the server, saved with the world, through Fabric API's data attachments. A
 * holder is anything Fabric attaches data to (its {@code AttachmentTarget}: an entity, a level, the server's global
 * attachments); the runtime passes it as an {@code Object}, since the loaders name it differently.
 */
public final class Attachments {
    private Attachments() {}

    /** A registered attachment type holding values of {@code T}. */
    public static final class Type<T> {
        private final AttachmentType<T> type;

        private Type(AttachmentType<T> type) {
            this.type = type;
        }

        /** The type's id. */
        public Identifier identifier() {
            return type.identifier();
        }
    }

    /**
     * Registers a persistent attachment type: saved with its holder in {@code codec}'s form, never synced to clients;
     * {@code copyOnDeath} keeps it on a player who respawns and on a mob that converts.
     */
    public static <T> Type<T> persistent(Identifier id, Codec<T> codec, boolean copyOnDeath) {
        return new Type<>(AttachmentRegistry.create(id, builder -> {
            builder.persistent(codec);
            if (copyOnDeath) {
                builder.copyOnDeath();
            }
        }));
    }

    /** The value of {@code type} on {@code holder}, or {@code fallback}. */
    public static <T> T getOrElse(Object holder, Type<T> type, T fallback) {
        return target(holder).getAttachedOrElse(type.type, fallback);
    }

    /** Sets the value of {@code type} on {@code holder}. */
    public static <T> void set(Object holder, Type<T> type, T value) {
        target(holder).setAttached(type.type, value);
    }

    /** Removes {@code type} from {@code holder}, so nothing is saved for it. */
    public static void remove(Object holder, Type<?> type) {
        target(holder).removeAttached(type.type);
    }

    private static AttachmentTarget target(Object holder) {
        return (AttachmentTarget) holder;
    }
}
