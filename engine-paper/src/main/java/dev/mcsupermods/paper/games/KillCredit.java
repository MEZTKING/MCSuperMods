package dev.mcsupermods.paper.games;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import io.papermc.paper.registry.tag.TagKey;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Enumeration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import org.bukkit.Bukkit;
import org.bukkit.NamespacedKey;
import org.bukkit.Statistic;
import org.bukkit.advancement.Advancement;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.scoreboard.Objective;
import org.bukkit.scoreboard.Scoreboard;
import org.bukkit.scoreboard.Team;

/**
 * What a death that {@link NoDeathScreen} turned into a respawn still counts, as the game counts a real one. A cancelled
 * death runs none of the game's own death bookkeeping, so the runtime does it, in the game's order (the victim's side
 * first, B720 K3):
 *
 * <ul>
 *   <li>the scoreboard criteria a death and a kill move, each by one, as vanilla moves them: {@code deathCount},
 *       {@code killedByTeam.<colour>} and the {@code deaths} and {@code killed_by} statistics' objectives for the victim
 *       ({@code time_since_death} back to 0); {@code playerKillCount}, {@code totalKillCount}, {@code teamkill.<colour>} and
 *       the {@code player_kills} and {@code killed} statistics' objectives for a killing player;</li>
 *   <li>the mod's own advancements on {@code minecraft:entity_killed_player} (the victim's) and
 *       {@code minecraft:player_killed_entity} (the killer's), read from the jar's pack, whose conditions this runtime can
 *       check: none, the entity's type ({@code minecraft:entity_properties} with {@code minecraft:entity_type}) and the
 *       killing blow's damage type tags (the kill pair and the shot or blow of the games, B725, B747). A criterion with any
 *       other condition is not awarded, and that is said once in the log.</li>
 * </ul>
 *
 * The statistics screen itself does not count such a death (the API would set the objectives to its totals instead of
 * adding one).
 */
public final class KillCredit {
    private static final String KILLER_TRIGGER = "minecraft:player_killed_entity";
    private static final String VICTIM_TRIGGER = "minecraft:entity_killed_player";

    /**
     * One advancement criterion a kill can complete.
     *
     * @param advancement the advancement
     * @param name        the criterion's name
     * @param killerSide  true for {@code player_killed_entity} (awarded to the killer, its entity the victim), false for
     *                    {@code entity_killed_player} (awarded to the victim, its entity the killer)
     * @param entityType  the type the other entity must have, if the criterion says one
     * @param blowTags    the killing blow's damage type tags and whether each must hold
     */
    public record Criterion(String advancement, String name, boolean killerSide, Optional<String> entityType,
            Map<String, Boolean> blowTags) {
        public Criterion {
            blowTags = Map.copyOf(blowTags);
        }

        /** Whether this criterion holds for a kill whose other entity is of {@code type} and whose blow carries {@code tags}. */
        public boolean matches(String type, java.util.function.Predicate<String> hasTag) {
            if (entityType.isPresent() && !entityType.get().equals(type)) {
                return false;
            }
            for (Map.Entry<String, Boolean> tag : blowTags.entrySet()) {
                if (hasTag.test(tag.getKey()) != tag.getValue()) {
                    return false;
                }
            }
            return true;
        }
    }

    private final List<Criterion> criteria;

    public KillCredit(List<Criterion> criteria) {
        this.criteria = List.copyOf(criteria);
    }

    public List<Criterion> criteria() {
        return criteria;
    }

    /** Reads the kill criteria of the mod's advancements in the jar's pack folder {@code pack}. */
    public static KillCredit scan(ZipFile jar, String pack, MsmLog log) {
        List<Criterion> found = new ArrayList<>();
        String prefix = pack + "/data/";
        Enumeration<? extends ZipEntry> entries = jar.entries();
        while (entries.hasMoreElements()) {
            ZipEntry entry = entries.nextElement();
            String name = entry.getName();
            if (!name.startsWith(prefix) || !name.endsWith(".json")) {
                continue;
            }
            String rest = name.substring(prefix.length());
            int slash = rest.indexOf('/');
            if (slash < 0 || !rest.startsWith("advancement/", slash + 1)) {
                continue;
            }
            String id = rest.substring(0, slash) + ":" + rest.substring(slash + 1 + "advancement/".length(), rest.length() - ".json".length());
            try (InputStream in = jar.getInputStream(entry)) {
                List<String> skipped = new ArrayList<>();
                found.addAll(criteriaOf(id, new String(in.readAllBytes(), StandardCharsets.UTF_8), skipped));
                skipped.forEach(log::warn);
            } catch (IOException e) {
                log.warn("the advancement " + id + " could not be read (" + MsmLog.words(e) + ")");
            }
        }
        return new KillCredit(found);
    }

    /** The kill criteria of one advancement's JSON; a criterion this runtime cannot check is named in {@code skipped}. */
    public static List<Criterion> criteriaOf(String id, String text, List<String> skipped) {
        List<Criterion> out = new ArrayList<>();
        JsonObject root;
        try {
            JsonElement json = JsonParser.parseString(text);
            if (!json.isJsonObject() || !json.getAsJsonObject().has("criteria") || !json.getAsJsonObject().get("criteria").isJsonObject()) {
                return out;
            }
            root = json.getAsJsonObject().getAsJsonObject("criteria");
        } catch (JsonParseException e) {
            return out;
        }
        for (Map.Entry<String, JsonElement> entry : root.entrySet()) {
            if (!entry.getValue().isJsonObject()) {
                continue;
            }
            JsonObject criterion = entry.getValue().getAsJsonObject();
            String trigger = criterion.has("trigger") && criterion.get("trigger").isJsonPrimitive() ? criterion.get("trigger").getAsString() : "";
            if (!trigger.equals(KILLER_TRIGGER) && !trigger.equals(VICTIM_TRIGGER)) {
                continue;
            }
            try {
                out.add(parse(id, entry.getKey(), trigger.equals(KILLER_TRIGGER), criterion.get("conditions")));
            } catch (IllegalArgumentException e) {
                skipped.add("no_death_screen: the advancement " + id + " (" + entry.getKey() + ") is not awarded for a death turned into a "
                        + "respawn, because its condition " + e.getMessage() + " cannot be checked on Paper");
            }
        }
        return out;
    }

    private static Criterion parse(String id, String name, boolean killerSide, JsonElement conditions) {
        Optional<String> type = Optional.empty();
        Map<String, Boolean> tags = new java.util.LinkedHashMap<>();
        if (conditions != null && !conditions.isJsonNull()) {
            if (!conditions.isJsonObject()) {
                throw new IllegalArgumentException("'conditions'");
            }
            for (Map.Entry<String, JsonElement> condition : conditions.getAsJsonObject().entrySet()) {
                switch (condition.getKey()) {
                    case "entity" -> type = entityType(condition.getValue());
                    case "killing_blow" -> tags.putAll(blowTags(condition.getValue()));
                    default -> throw new IllegalArgumentException("'" + condition.getKey() + "'");
                }
            }
        }
        return new Criterion(id, name, killerSide, type, tags);
    }

    /** An entity condition: one {@code entity_properties} of {@code this} with only {@code minecraft:entity_type}, or a list of them. */
    private static Optional<String> entityType(JsonElement json) {
        List<JsonElement> list = new ArrayList<>();
        if (json.isJsonArray()) {
            json.getAsJsonArray().forEach(list::add);
        } else {
            list.add(json);
        }
        Optional<String> type = Optional.empty();
        for (JsonElement element : list) {
            if (!element.isJsonObject()) {
                throw new IllegalArgumentException("'entity'");
            }
            JsonObject object = element.getAsJsonObject();
            String kind = object.has("condition") ? object.get("condition").getAsString()
                    : object.has("type") ? object.get("type").getAsString() : "";
            JsonElement predicate = object.get("predicate");
            boolean self = !object.has("entity") || "this".equals(object.get("entity").getAsString());
            if (!kind.equals("minecraft:entity_properties") || !self || predicate == null || !predicate.isJsonObject()) {
                throw new IllegalArgumentException("'entity'");
            }
            for (Map.Entry<String, JsonElement> key : predicate.getAsJsonObject().entrySet()) {
                boolean typeKey = key.getKey().equals("minecraft:entity_type") || key.getKey().equals("type");
                if (!typeKey || !key.getValue().isJsonPrimitive() || key.getValue().getAsString().startsWith("#")) {
                    throw new IllegalArgumentException("'entity." + key.getKey() + "'");
                }
                String value = key.getValue().getAsString();
                type = Optional.of(value.contains(":") ? value : "minecraft:" + value);
            }
        }
        return type;
    }

    /** A killing blow condition with only {@code tags}: {@code [{ id, expected }]}. */
    private static Map<String, Boolean> blowTags(JsonElement json) {
        if (!json.isJsonObject() || json.getAsJsonObject().size() != 1 || !json.getAsJsonObject().has("tags")
                || !json.getAsJsonObject().get("tags").isJsonArray()) {
            throw new IllegalArgumentException("'killing_blow'");
        }
        Map<String, Boolean> out = new java.util.LinkedHashMap<>();
        JsonArray tags = json.getAsJsonObject().getAsJsonArray("tags");
        for (JsonElement tag : tags) {
            if (!tag.isJsonObject() || !tag.getAsJsonObject().has("id")) {
                throw new IllegalArgumentException("'killing_blow.tags'");
            }
            String id = tag.getAsJsonObject().get("id").getAsString();
            boolean expected = !tag.getAsJsonObject().has("expected") || tag.getAsJsonObject().get("expected").getAsBoolean();
            out.put(id.startsWith("#") ? id.substring(1) : id, expected);
        }
        return out;
    }

    /** Counts {@code victim}'s death by {@code source} as the game counts a real one. */
    public void credit(Player victim, Entity killer, DamageSource source) {
        Scoreboard board = Bukkit.getScoreboardManager().getMainScoreboard();
        // The victim's side first (B720 K3).
        addTo(board, victim.getName(), "deathCount", "minecraft.custom:minecraft.deaths");
        victim.setStatistic(Statistic.TIME_SINCE_DEATH, 0);
        Team killerTeam = killer instanceof Player p ? board.getEntryTeam(p.getName()) : null;
        Team victimTeam = board.getEntryTeam(victim.getName());
        if (killer != null) {
            addTo(board, victim.getName(), "minecraft.killed_by:" + killer.getType().getKey().asString());
            if (killerTeam != null && colour(killerTeam) != null) {
                addTo(board, victim.getName(), "killedByTeam." + colour(killerTeam));
            }
            award(victim, false, killer.getType().getKey().asString(), source);
        }
        if (killer instanceof Player player && !player.equals(victim)) {
            addTo(board, player.getName(), "playerKillCount", "totalKillCount", "minecraft.custom:minecraft.player_kills",
                    "minecraft.killed:minecraft.player");
            if (victimTeam != null && colour(victimTeam) != null) {
                addTo(board, player.getName(), "teamkill." + colour(victimTeam));
            }
            award(player, true, "minecraft:player", source);
        }
    }

    private void award(Player who, boolean killerSide, String otherType, DamageSource source) {
        for (Criterion criterion : criteria) {
            if (criterion.killerSide() != killerSide || !criterion.matches(otherType, tag -> hasTag(source, tag))) {
                continue;
            }
            Advancement advancement = Bukkit.getAdvancement(NamespacedKey.fromString(criterion.advancement()));
            if (advancement != null) {
                who.getAdvancementProgress(advancement).awardCriteria(criterion.name());
            }
        }
    }

    /** Whether {@code source}'s damage type is in the damage type tag {@code tag}. */
    static boolean hasTag(DamageSource source, String tag) {
        if (source == null) {
            return false;
        }
        Collection<DamageType> values = RegistryAccess.registryAccess().getRegistry(RegistryKey.DAMAGE_TYPE)
                .getTagValues(TagKey.create(RegistryKey.DAMAGE_TYPE, Key.key(tag)));
        return values.contains(source.getDamageType());
    }

    /** Adds one to {@code entry} on every objective whose criteria is one of {@code criteria}, as vanilla's award does. */
    private static void addTo(Scoreboard board, String entry, String... criteria) {
        List<String> names = List.of(criteria);
        for (Objective objective : board.getObjectives()) {
            if (names.contains(objective.getTrackedCriteria().getName())) {
                var score = objective.getScore(entry);
                score.setScore((score.isScoreSet() ? score.getScore() : 0) + 1);
            }
        }
    }

    /** A team's colour as the team criteria name it ({@code red}, {@code dark_blue}), or null when it has none. */
    static String colour(Team team) {
        TextColor color;
        try {
            color = team.color();
        } catch (IllegalStateException e) {
            return null;
        }
        if (!(color instanceof NamedTextColor named)) {
            return null;
        }
        return NamedTextColor.NAMES.key(named);
    }
}
