package dev.mcsupermods.paper.scripts;

/**
 * Thrown when a script names a Script API member or event the Paper runtime does not have: one outside the Rules
 * profile (ADR 0144 D3). An {@link Error}, as {@link ScriptTimeout} is, so a script's own {@code try}/{@code catch}
 * cannot swallow it; the host catches it, writes one error line naming the member and the book, and stops running that
 * book.
 */
public final class OutsideProfile extends Error {
    private final String member;

    public OutsideProfile(String member) {
        super(member + " is not part of the Script API on a Paper server", null, false, false);
        this.member = member;
    }

    /** The member as the Script API names it, for example {@code Entity.kill}, or {@code event 'key.pressed'}. */
    public String member() {
        return member;
    }
}
