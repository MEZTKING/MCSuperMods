package dev.mcsupermods.paper.games;

import dev.mcsupermods.paper.games.GameFile.Kit;
import dev.mcsupermods.paper.games.GameFile.KitMenu;
import dev.mcsupermods.paper.games.GameFile.Offer;
import dev.mcsupermods.paper.games.GameFile.Pos;
import dev.mcsupermods.paper.games.GameFile.ShopMenu;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Interaction;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.scoreboard.Objective;
import org.bukkit.scoreboard.Score;
import org.bukkit.scoreboard.Team;

/**
 * {@code chest_menu} on a {@code shop} (way {@code menu}) and on the {@code kit_choice} mechanic (B780 P13): a clicked
 * chest menu in place of the dialog. Every click is cancelled, so nothing is taken out of the menu; a click on an offer or
 * a kit does what the dialog's button does, through the data pack's own trigger and functions:
 *
 * <ul>
 *   <li><b>A shop.</b> Hitting the shop's {@code interaction} opens the menu instead of the dialog: the hit is read from
 *       the interaction at the start of the next tick, the data pack's dialog (opened by its functions in that tick) is
 *       closed on the tick after and the chest menu opened, so the dialog shows for one tick. Using (right-clicking) the
 *       interaction opens the menu at once, the use cancelled; the data pack does nothing on a use. A shop of a team opens only
 *       for that team, in the data pack's words. A click on an offer sets the player's trigger to the offer's value, as the
 *       button does, and runs the game's {@code shop/buy} as the player at once: it pays and gives, or says what is
 *       missing, and its own {@code menu} then shows the dialog again, which the runtime closes in the same tick and
 *       replaces with the chest menu.</li>
 *   <li><b>The kit choice.</b> The data pack opens its dialog when it opens the menu (enabling its trigger at the same
 *       time); each tick, a player whose kit trigger has become enabled gets the chest menu instead (the dialog closed),
 *       and the trigger is disabled again so the next opening is seen. A click on a kit sets the trigger to the kit's
 *       value and runs the game's {@code kit_choice/chose} as the player, as the button and the next tick would.</li>
 * </ul>
 *
 * More than 54 offers are shown on pages of 45 with arrows.
 */
public final class ChestMenus implements Extra {
    /** Slots on a page when the offers need more than one chest. */
    static final int PAGE = 45;
    static final int PREVIOUS = 45;
    static final int NEXT = 53;

    private final GameContext context;
    private final List<ShopMenu> shops;
    private final Optional<KitMenu> kits;
    /** Players whose kit trigger was seen; the first sight only disables it (a dialog does not outlive a session). */
    private final Set<UUID> seen = new HashSet<>();
    private final Map<UUID, Long> justChose = new HashMap<>();
    /** The last hit seen on each shop interaction (its game time), and the shops hit since the last tick, by player. */
    private final Map<UUID, Long> hits = new HashMap<>();
    private final Map<UUID, ShopMenu> pending = new HashMap<>();
    private long tick;

    public ChestMenus(GameContext context, List<ShopMenu> shops, Optional<KitMenu> kits) {
        this.context = context;
        this.shops = List.copyOf(shops);
        this.kits = kits;
    }

    @Override
    public String setting() {
        return "chest_menu";
    }

    /** Whose menu an inventory is, and what it shows. */
    static final class Menu implements InventoryHolder {
        final ChestMenus owner;
        final ShopMenu shop;
        final int page;
        Inventory inventory;

        Menu(ChestMenus owner, ShopMenu shop, int page) {
            this.owner = owner;
            this.shop = shop;
            this.page = page;
        }

        boolean kits() {
            return shop == null;
        }

        @Override
        public Inventory getInventory() {
            return inventory;
        }
    }

    /** The slots of a menu of {@code count} entries: the chest's size, and the entries on page {@code page}. */
    public record Layout(int size, int from, int to, boolean previous, boolean next) {}

    /** The layout of page {@code page} of a menu of {@code count} entries. */
    public static Layout layout(int count, int page) {
        if (count <= 54) {
            return new Layout(Math.max(9, ((count + 8) / 9) * 9), 0, count, false, false);
        }
        int pages = (count + PAGE - 1) / PAGE;
        int p = Math.max(0, Math.min(page, pages - 1));
        return new Layout(54, p * PAGE, Math.min(count, (p + 1) * PAGE), p > 0, p < pages - 1);
    }

    /** The cost of an offer in words: {@code 4 Iron Ingot} or {@code 4 Iron Ingot and 1 Gold Ingot}. */
    public static String costWords(Offer offer) {
        String words = offer.cost().count() + " " + Snbt.words(offer.cost().item());
        if (offer.costB().isPresent()) {
            words += " and " + offer.costB().get().count() + " " + Snbt.words(offer.costB().get().item());
        }
        return words;
    }

    // ---- Shops ----------------------------------------------------------------------------------------------------

    /** The chest-menu shop whose interaction {@code entity} is, if any. */
    Optional<ShopMenu> shopOf(Entity entity) {
        if (!(entity instanceof Interaction) || !context.isGameWorld(entity.getWorld())) {
            return Optional.empty();
        }
        Location at = entity.getLocation();
        for (ShopMenu shop : shops) {
            if (at.getBlockX() == shop.at().x() && at.getBlockY() == shop.at().y() && at.getBlockZ() == shop.at().z()) {
                return Optional.of(shop);
            }
        }
        return Optional.empty();
    }

    /**
     * Hits on the shops' interactions. Paper fires no attack event for an {@code interaction} (it notes the hit and the
     * attack stops there; found on the server, B784), so the hit is read from the interaction itself, at the start of the
     * tick, before the data pack's functions see it: the data pack then opens its dialog as on any server, and on the
     * next tick the runtime closes it and opens the chest menu in its place.
     */
    private void watchHits() {
        World world = context.world();
        if (world == null) {
            return;
        }
        for (ShopMenu shop : shops) {
            Pos at = shop.at();
            if (!world.isChunkLoaded(at.x() >> 4, at.z() >> 4)) {
                continue;
            }
            Location centre = new Location(world, at.x() + 0.5, at.y() + 0.5, at.z() + 0.5);
            for (Interaction interaction : world.getNearbyEntitiesByType(Interaction.class, centre, 1.0)) {
                if (shopOf(interaction).filter(shop::equals).isEmpty()) {
                    continue;
                }
                Interaction.PreviousInteraction hit = interaction.getLastAttack();
                if (hit == null) {
                    continue;
                }
                Long known = hits.put(interaction.getUniqueId(), hit.getTimestamp());
                if (known == null || known != hit.getTimestamp()) {
                    Player player = Bukkit.getPlayer(hit.getPlayer().getUniqueId());
                    if (player != null) {
                        pending.put(player.getUniqueId(), shop);
                    }
                }
            }
        }
    }

    /** Opens the shops hit on the last tick, closing the dialog the data pack opened for them. */
    private void openPending() {
        if (pending.isEmpty()) {
            return;
        }
        Map<UUID, ShopMenu> now = new HashMap<>(pending);
        pending.clear();
        for (Map.Entry<UUID, ShopMenu> entry : now.entrySet()) {
            Player player = Bukkit.getPlayer(entry.getKey());
            if (player != null) {
                player.closeDialog();
                openShop(player, entry.getValue());
            }
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onUse(PlayerInteractEntityEvent event) {
        Optional<ShopMenu> shop = shopOf(event.getRightClicked());
        if (shop.isPresent()) {
            event.setCancelled(true);
            openShop(event.getPlayer(), shop.get());
        }
    }

    /** Opens a shop's menu for {@code player}, or says the shop sells only to its own team. */
    void openShop(Player player, ShopMenu shop) {
        if (shop.team().isPresent()) {
            Team team = Bukkit.getScoreboardManager().getMainScoreboard().getEntryTeam(player.getName());
            if (team == null || !team.getName().equals(shop.team().get())) {
                player.sendMessage(Component.text(shop.name() + " sells only to its own team."));
                return;
            }
        }
        openShopPage(player, shop, 0);
    }

    void openShopPage(Player player, ShopMenu shop, int page) {
        Layout layout = layout(shop.offers().size(), page);
        Menu menu = new Menu(this, shop, page);
        Inventory inventory = Bukkit.createInventory(menu, layout.size(), Component.text(shop.name()));
        menu.inventory = inventory;
        for (int i = layout.from(); i < layout.to(); i++) {
            Offer offer = shop.offers().get(i);
            inventory.setItem(i - layout.from(), offerIcon(offer));
        }
        arrows(inventory, layout);
        player.openInventory(inventory);
        context.log().info(context.file().name() + ": " + player.getName() + " opened the chest menu of " + shop.name());
    }

    private ItemStack offerIcon(Offer offer) {
        ItemStack icon;
        try {
            icon = Bukkit.getItemFactory().createItemStack(Snbt.itemArgument(offer.gives()));
        } catch (IllegalArgumentException e) {
            context.log().warn("the shop item " + offer.gives().item() + " could not be shown (" + e.getMessage() + ")");
            icon = new ItemStack(Material.BARRIER);
        }
        icon.setAmount(Math.max(1, Math.min(offer.gives().count(), icon.getMaxStackSize())));
        ItemMeta meta = icon.getItemMeta();
        if (meta != null) {
            meta.lore(List.of(Component.text("Costs " + costWords(offer)).color(NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false),
                    Component.text("Click to buy " + offer.gives().count()).color(NamedTextColor.YELLOW).decoration(TextDecoration.ITALIC, false)));
            icon.setItemMeta(meta);
        }
        return icon;
    }

    /** Buys {@code offer}: what the dialog's button and the next tick do, at once, then the chest menu again. */
    void buy(Player player, ShopMenu shop, Offer offer, int page) {
        if (!GameContext.setScore(shop.trigger(), player.getName(), offer.value())) {
            context.log().warn("the shop trigger " + shop.trigger() + " is not there; is the game's data pack on?");
            return;
        }
        context.commands().runAs(player.getUniqueId(), context.file().functionFolder() + "shop/buy");
        // The game's `menu` showed its dialog again after paying: closed in the same tick, the chest menu reopened.
        player.closeDialog();
        UUID uuid = player.getUniqueId();
        Bukkit.getScheduler().runTask(context.plugin(), () -> {
            Player again = Bukkit.getPlayer(uuid);
            if (again != null) {
                openShopPage(again, shop, page);
            }
        });
    }

    // ---- The kit choice --------------------------------------------------------------------------------------------

    @Override
    public void tick(long now) {
        tick = now;
        if (!shops.isEmpty()) {
            openPending();
            watchHits();
            if (now % 1200 == 0) {
                hits.keySet().removeIf(uuid -> Bukkit.getEntity(uuid) == null);
            }
        }
        if (kits.isEmpty()) {
            return;
        }
        Objective trigger = Bukkit.getScoreboardManager().getMainScoreboard().getObjective(kits.get().trigger());
        if (trigger == null) {
            return;
        }
        for (Player player : Bukkit.getOnlinePlayers()) {
            Score score = trigger.getScore(player.getName());
            if (!score.isScoreSet() || !score.isTriggerable()) {
                seen.add(player.getUniqueId());
                continue;
            }
            score.setTriggerable(false);
            UUID uuid = player.getUniqueId();
            Long chose = justChose.remove(uuid);
            if (!seen.add(uuid) && (chose == null || now - chose > 2)) {
                // The data pack opened its kit dialog: the chest menu instead.
                player.closeDialog();
                openKits(player);
            }
        }
    }

    void openKits(Player player) {
        KitMenu menu = kits.orElseThrow();
        Layout layout = layout(menu.kits().size(), 0);
        Menu holder = new Menu(this, null, 0);
        Inventory inventory = Bukkit.createInventory(holder, layout.size(), Component.text("Choose a kit"));
        holder.inventory = inventory;
        OptionalInt kept = GameContext.score(menu.kept(), player.getName());
        for (int i = layout.from(); i < layout.to(); i++) {
            inventory.setItem(i, kitIcon(menu.kits().get(i), kept.isPresent() && kept.getAsInt() == menu.kits().get(i).value()));
        }
        player.openInventory(inventory);
        context.log().info(context.file().name() + ": " + player.getName() + " opened the chest menu of the kit choice");
    }

    private ItemStack kitIcon(Kit kit, boolean chosen) {
        Material material = Material.matchMaterial(kit.icon());
        ItemStack icon = new ItemStack(material == null || !material.isItem() ? Material.CHEST : material);
        ItemMeta meta = icon.getItemMeta();
        if (meta != null) {
            meta.displayName(Component.text(kit.name()).decoration(TextDecoration.ITALIC, false));
            meta.lore(List.of(Component.text(chosen ? "Your kit" : "Click to play with this kit")
                    .color(chosen ? NamedTextColor.GREEN : NamedTextColor.YELLOW).decoration(TextDecoration.ITALIC, false)));
            meta.setEnchantmentGlintOverride(chosen);
            icon.setItemMeta(meta);
        }
        return icon;
    }

    /** Chooses {@code kit}: the button's trigger and the game's {@code chose}, at once. */
    void choose(Player player, Kit kit) {
        KitMenu menu = kits.orElseThrow();
        if (!GameContext.setScore(menu.trigger(), player.getName(), kit.value())) {
            context.log().warn("the kit trigger " + menu.trigger() + " is not there; is the game's data pack on?");
            return;
        }
        justChose.put(player.getUniqueId(), tick);
        context.commands().runAs(player.getUniqueId(), context.file().functionFolder() + "kit_choice/chose");
        // `chose` enabled the trigger again for the next press; disabled, so that the next opening is seen.
        Objective trigger = Bukkit.getScoreboardManager().getMainScoreboard().getObjective(menu.trigger());
        if (trigger != null) {
            trigger.getScore(player.getName()).setTriggerable(false);
        }
        UUID uuid = player.getUniqueId();
        Bukkit.getScheduler().runTask(context.plugin(), () -> {
            Player again = Bukkit.getPlayer(uuid);
            if (again != null && again.getOpenInventory().getTopInventory().getHolder(false) instanceof Menu) {
                again.closeInventory();
            }
        });
    }

    // ---- Clicks --------------------------------------------------------------------------------------------------

    @EventHandler(priority = EventPriority.LOW)
    public void onClick(InventoryClickEvent event) {
        if (!(event.getInventory().getHolder(false) instanceof Menu menu) || menu.owner != this) {
            return;
        }
        event.setCancelled(true);
        if (!(event.getWhoClicked() instanceof Player player) || event.getRawSlot() < 0
                || event.getRawSlot() >= event.getInventory().getSize()) {
            return;
        }
        int slot = event.getRawSlot();
        if (menu.kits()) {
            List<Kit> list = kits.orElseThrow().kits();
            if (slot < list.size()) {
                choose(player, list.get(slot));
            }
            return;
        }
        Layout layout = layout(menu.shop.offers().size(), menu.page);
        if (layout.previous() && slot == PREVIOUS) {
            openShopPage(player, menu.shop, menu.page - 1);
        } else if (layout.next() && slot == NEXT) {
            openShopPage(player, menu.shop, menu.page + 1);
        } else if (layout.from() + slot < layout.to() && slot < (layout.previous() || layout.next() ? PAGE : 54)) {
            buy(player, menu.shop, menu.shop.offers().get(layout.from() + slot), menu.page);
        }
    }

    @EventHandler(priority = EventPriority.LOW)
    public void onDrag(InventoryDragEvent event) {
        if (event.getInventory().getHolder(false) instanceof Menu menu && menu.owner == this) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        seen.remove(event.getPlayer().getUniqueId());
        justChose.remove(event.getPlayer().getUniqueId());
        pending.remove(event.getPlayer().getUniqueId());
    }

    private static void arrows(Inventory inventory, Layout layout) {
        if (layout.previous()) {
            inventory.setItem(PREVIOUS, arrow("Previous page"));
        }
        if (layout.next()) {
            inventory.setItem(NEXT, arrow("Next page"));
        }
    }

    private static ItemStack arrow(String words) {
        ItemStack arrow = new ItemStack(Material.ARROW);
        ItemMeta meta = arrow.getItemMeta();
        if (meta != null) {
            meta.displayName(Component.text(words).decoration(TextDecoration.ITALIC, false));
            arrow.setItemMeta(meta);
        }
        return arrow;
    }

    /** The menus shown, for the log and tests. */
    List<String> names() {
        List<String> out = new ArrayList<>();
        shops.forEach(s -> out.add(s.name()));
        kits.ifPresent(k -> out.add("the kit choice"));
        return out;
    }
}
