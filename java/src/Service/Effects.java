package Service;

import Entities.Catalog;
import Entities.Enchantment;
import Entities.EventEffect;
import Entities.Info;
import Entities.Item;
import Entities.Player;
import Entities.Stackable;
import Entities.Weapon;

import java.io.PrintStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Applies event effects to the player. */
public class Effects {
    public static final String INFO_HIDDEN_PATH = "Hidden Path";
    public static final String INFO_BANDIT_RUMOR = "Bandit Rumor";
    public static final String INFO_SAFE_REST = "Safe Rest";
    public static final String VILLAGE = "village";

    private final Catalog catalog;
    private final Random random;
    private final PrintStream out;

    public Effects(Catalog catalog, Random random, PrintStream out) {
        this.catalog = catalog;
        this.random = random;
        this.out = out;
    }

    public void apply(EventEffect effect, Player player) {
        int times = Math.max(1, effect.getValue());
        switch (effect.getName()) {
            case EventEffect.LOSE_HEALTH -> loseHealth(player, effect.getValue());
            case EventEffect.HEAL -> heal(player, effect.getValue());
            case EventEffect.GAIN_ITEM -> repeat(times, () -> gainItem(player, effect.getGroup()));
            case EventEffect.GAIN_INFO -> repeat(times, () -> gainInfo(player, effect.getGroup()));
            case EventEffect.GAIN_WEAPON -> repeat(times, () -> gainWeapon(player));
            case EventEffect.GAIN_ENCHANTMENT -> repeat(times, () -> gainEnchantment(player));
            default -> throw new DataException("Unknown effect '" + effect.getName() + "'");
        }
    }

    private static void repeat(int times, Runnable action) {
        for (int i = 0; i < times; i++) {
            action.run();
        }
    }

    /**
     * Health loss, reduced by known infos: Hidden Path halves it, Bandit Rumor
     * reduces it by 25 % (both together: x 0.375).
     */
    public static int reducedDamage(Player player, int damage) {
        double factor = 1;
        if (Stackable.findByName(player.getInfos(), INFO_HIDDEN_PATH) != null) {
            factor *= Rules.HIDDEN_PATH_FACTOR;
        }
        if (Stackable.findByName(player.getInfos(), INFO_BANDIT_RUMOR) != null) {
            factor *= Rules.BANDIT_RUMOR_FACTOR;
        }
        return (int) Math.round(damage * factor);
    }

    /** Regeneration per turn; Safe Rest doubles it in the village. */
    public static int regeneration(Player player, String locationName) {
        int amount = player.getRegenerationRate();
        if (VILLAGE.equals(locationName) && Stackable.findByName(player.getInfos(), INFO_SAFE_REST) != null) {
            amount = (int) Math.round(amount * Rules.SAFE_REST_FACTOR);
        }
        return amount;
    }

    private void loseHealth(Player player, int damage) {
        int reduced = Math.max(0, reducedDamage(player, damage));
        player.setHealth(Math.max(0, player.getHealth() - reduced));
        out.println(reduced < damage
                ? player.getName() + " knows the area and loses only " + reduced + " health instead of " + damage + "."
                : player.getName() + " loses " + reduced + " health.");
    }

    private void heal(Player player, int amount) {
        int before = player.getHealth();
        player.heal(Math.max(0, amount));
        out.println(player.getName() + " recovers " + (player.getHealth() - before) + " health.");
    }

    private void gainItem(Player player, String group) {
        List<Item> candidates = new ArrayList<>();
        for (Item item : catalog.getItems()) {
            if (group == null || group.equals(item.getGroup())) {
                candidates.add(item);
            }
        }
        if (candidates.isEmpty()) {
            return;
        }
        Item item = candidates.get(random.nextInt(candidates.size())).copy();
        Stackable.addOrStack(player.getItems(), item);
        out.println(player.getName() + " finds: " + item.getName());
    }

    /** Teaches one info the player does not know yet (infos do not stack). */
    private void gainInfo(Player player, String group) {
        List<Info> candidates = new ArrayList<>();
        for (Info info : catalog.getInfos()) {
            if ((group == null || group.equals(info.getGroup()))
                    && Stackable.findByName(player.getInfos(), info.getName()) == null) {
                candidates.add(info);
            }
        }
        if (candidates.isEmpty()) {
            out.println(player.getName() + " has heard it all before.");
            return;
        }
        Info info = candidates.get(random.nextInt(candidates.size())).copy();
        player.getInfos().add(info);
        out.println(player.getName() + " learns: " + info.getName() + " - " + info.getDescription());
    }

    private void gainWeapon(Player player) {
        List<Weapon> candidates = new ArrayList<>();
        for (Weapon weapon : catalog.getWeapons()) {
            if (weapon.isLootable()) {
                candidates.add(weapon);
            }
        }
        if (candidates.isEmpty()) {
            return;
        }
        Weapon weapon = candidates.get(random.nextInt(candidates.size())).copy();
        player.addWeapon(weapon);
        out.println(player.getName() + " finds a weapon: " + weapon.getName() + ". Primary weapon: "
                + player.getPrimaryWeapon().getName());
    }

    private void gainEnchantment(Player player) {
        List<Enchantment> all = catalog.getEnchantments();
        if (all.isEmpty()) {
            return;
        }
        Enchantment enchantment = all.get(random.nextInt(all.size())).copy();
        Enchantment owned = Stackable.addOrStack(player.getEnchantments(), enchantment);
        out.println(player.getName() + " gains an enchantment: " + owned);
    }
}
