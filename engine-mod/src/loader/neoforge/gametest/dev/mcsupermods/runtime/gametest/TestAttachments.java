package dev.mcsupermods.runtime.gametest;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): where the loader saves the data it attaches to an entity. NeoForge:
 * its data attachments, under {@code neoforge:attachments}.
 */
final class TestAttachments {
    private TestAttachments() {}

    /** The field of a saved entity that holds the loader's attachments, by attachment type id. */
    static String savedField() {
        return "neoforge:attachments";
    }
}
