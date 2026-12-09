package Service;

import Entities.Catalog;
import Entities.EventEffect;
import Entities.Info;
import Entities.Item;
import Entities.Player;
import Entities.Stackable;

import java.io.PrintStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Applies event effects to the player. */
public class Effects {
    private final Catalog catalog;
    private final Random random;
    private final PrintStream out;

    public Effects(Catalog catalog, Random random, PrintStream out) {
        this.catalog = catalog;
        this.random = random;
        this.out = out;
    }

    public void apply(EventEffect effect, Player player) {
        switch (effect.getName()) {
            case EventEffect.LOSE_HEALTH -> loseHealth(player, effect.getValue());
            case EventEffect.GAIN_ITEM -> {
                for (int i = 0; i < effect.getValue(); i++) {
                    gainItem(player, effect.getGroup());
                }
            }
            case EventEffect.GAIN_INFO -> {
                for (int i = 0; i < effect.getValue(); i++) {
                    gainInfo(player, effect.getGroup());
                }
            }
            default -> throw new DataException("Unknown effect '" + effect.getName() + "'");
        }
    }

    private void loseHealth(Player player, int damage) {
        player.setHealth(Math.max(0, player.getHealth() - damage));
        out.println("You lose " + damage + " health.");
    }

    private void gainItem(Player player, String group) {
        List<Item> candidates = byGroup(catalog.getItems(), group);
        if (candidates.isEmpty()) {
            return;
        }
        Item item = candidates.get(random.nextInt(candidates.size())).copy();
        Stackable.addOrStack(player.getItems(), item);
        out.println("You found an item: " + item.getName());
    }

    private void gainInfo(Player player, String group) {
        List<Info> candidates = byGroupInfo(catalog.getInfos(), group);
        if (candidates.isEmpty()) {
            return;
        }
        Info info = candidates.get(random.nextInt(candidates.size())).copy();
        Stackable.addOrStack(player.getInfos(), info);
        out.println("You learned: " + info.getName() + " - " + info.getDescription());
    }

    private static List<Item> byGroup(List<Item> items, String group) {
        List<Item> result = new ArrayList<>();
        for (Item item : items) {
            if (group == null || group.equals(item.getGroup())) {
                result.add(item);
            }
        }
        return result;
    }

    private static List<Info> byGroupInfo(List<Info> infos, String group) {
        List<Info> result = new ArrayList<>();
        for (Info info : infos) {
            if (group == null || group.equals(info.getGroup())) {
                result.add(info);
            }
        }
        return result;
    }
}
