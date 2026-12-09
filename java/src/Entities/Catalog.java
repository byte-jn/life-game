package Entities;

import Service.DataException;
import Service.EntityRepository;

import java.io.File;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * All entities loaded from the data folder. Access by name returns copies,
 * so the game never changes the templates.
 */
public class Catalog {
    public static final String FALLBACK_WEAPON = "Hand";
    /** Difficulty used when the console input ends. */
    public static final int DEFAULT_DIFFICULTY = 3;

    private final List<MobEntity> mobs;
    private final List<Weapon> weapons;
    private final List<Enchantment> enchantments;
    private final List<Item> items;
    private final List<Info> infos;
    private final List<Location> locations;
    private final List<Event> events;
    private final List<Player> players;

    public Catalog(List<MobEntity> mobs, List<Weapon> weapons, List<Enchantment> enchantments,
                   List<Item> items, List<Info> infos, List<Location> locations,
                   List<Event> events, List<Player> players) {
        this.mobs = List.copyOf(mobs);
        this.weapons = List.copyOf(weapons);
        this.enchantments = List.copyOf(enchantments);
        this.items = List.copyOf(items);
        this.infos = List.copyOf(infos);
        this.locations = List.copyOf(locations);
        this.events = List.copyOf(events);
        this.players = List.copyOf(players);
    }

    /** Loads and validates resources/data. */
    public static Catalog load() {
        return load(new File(EntityRepository.DATA_DIR));
    }

    public static Catalog load(File dataDir) {
        Catalog catalog = new Catalog(
                EntityRepository.loadAll(new File(dataDir, "mobs"), MobEntity.class),
                EntityRepository.loadAll(new File(dataDir, "weapons"), Weapon.class),
                EntityRepository.loadAll(new File(dataDir, "enchantments"), Enchantment.class),
                EntityRepository.loadAll(new File(dataDir, "items"), Item.class),
                EntityRepository.loadAll(new File(dataDir, "infos"), Info.class),
                EntityRepository.loadAll(new File(dataDir, "locations"), Location.class),
                EntityRepository.loadAll(new File(dataDir, "events"), Event.class),
                EntityRepository.loadAll(new File(dataDir, "initialPlayer"), Player.class));
        catalog.validate();
        return catalog;
    }

    /**
     * Checks references between the files. All problems are collected and
     * reported in one exception.
     */
    public void validate() {
        List<String> errors = new ArrayList<>();
        if (find(weapons, FALLBACK_WEAPON) == null) {
            errors.add("weapon '" + FALLBACK_WEAPON + "' (fallback) is missing");
        }
        if (players.isEmpty()) {
            errors.add("no difficulty in initialPlayer/");
        }
        checkUnique(errors, "weapon", weapons);
        checkUnique(errors, "enchantment", enchantments);
        checkUnique(errors, "item", items);
        checkUnique(errors, "info", infos);
        checkUniqueNames(errors, "mob", mobs.stream().map(MobEntity::getName).toList());
        checkUniqueNames(errors, "location", locations.stream().map(Location::getName).toList());
        checkUniqueNames(errors, "event", events.stream().map(Event::getName).toList());
        Set<Integer> codes = new HashSet<>();
        for (Player player : players) {
            if (!codes.add(player.getDifficultyCode())) {
                errors.add("difficulty code " + player.getDifficultyCode() + " is used twice");
            }
            if (player.getHealth() <= 0) {
                errors.add("difficulty " + player.getDifficultyCode() + " needs health > 0");
            }
            if (player.getRegenerationRate() < 0 || player.getEnemyDamageMultiplier() < 0) {
                errors.add("difficulty " + player.getDifficultyCode()
                        + " has a negative regenerationRate or enemyDamageMultiplier");
            }
            if (player.getRespawns() != null && player.getRespawns() < 0) {
                errors.add("difficulty " + player.getDifficultyCode() + " has negative respawns");
            }
        }
        if (!players.isEmpty() && !codes.contains(DEFAULT_DIFFICULTY)) {
            errors.add("default difficulty " + DEFAULT_DIFFICULTY + " is missing");
        }
        for (Weapon weapon : weapons) {
            if (weapon.getDamage() < 0 || weapon.getCoolDown() <= 0) {
                errors.add("weapon '" + weapon.getName() + "' needs damage >= 0 and coolDown > 0");
            }
            if (!weapon.isUnbreakable() && weapon.getDurability() <= 0) {
                errors.add("weapon '" + weapon.getName() + "' needs durability > 0 or -1 (unbreakable)");
            }
        }
        for (Enchantment enchantment : enchantments) {
            if (enchantment.getChange() == null) {
                errors.add("enchantment '" + enchantment.getName() + "' has no change");
            }
        }
        for (MobEntity mob : mobs) {
            if (mob.getHealth() <= 0 || mob.getRegenerationRate() < 0) {
                errors.add("mob '" + mob.getName() + "' needs health > 0 and regenerationRate >= 0");
            }
        }
        long bosses = mobs.stream().filter(MobEntity::isBoss).count();
        if (bosses != 1) {
            errors.add("expected exactly one mob with \"boss\": true, found " + bosses);
        }
        if (mobs.size() - bosses < 1) {
            errors.add("no regular mob in mobs/");
        }
        if (locations.isEmpty()) {
            errors.add("no location in locations/");
        }
        for (Event event : events) {
            if (event.getEffect() == null) {
                errors.add("event '" + event.getName() + "' has no effect");
            } else if (!EventEffect.KNOWN_EFFECTS.contains(event.getEffect().getName())) {
                errors.add("event '" + event.getName() + "' has unknown effect '"
                        + event.getEffect().getName() + "', known: " + EventEffect.KNOWN_EFFECTS);
            } else {
                checkEffect(errors, event);
            }
        }
        for (Location location : locations) {
            for (String eventName : location.getPossibleEvents()) {
                if (event(eventName) == null) {
                    errors.add("location '" + location.getName() + "' uses unknown event '" + eventName + "'");
                }
            }
        }
        for (MobEntity mob : mobs) {
            checkNames(errors, "mob '" + mob.getName() + "'", "weapon", mob.getWeaponNames(), weapons);
            checkNames(errors, "mob '" + mob.getName() + "'", "enchantment", mob.getEnchantmentNames(), enchantments);
        }
        for (Player player : players) {
            String owner = "difficulty " + player.getDifficultyCode();
            checkNames(errors, owner, "weapon", player.getWeaponNames(), weapons);
            checkNames(errors, owner, "enchantment", player.getEnchantmentNames(), enchantments);
            checkNames(errors, owner, "item", player.getItemNames(), items);
            checkNames(errors, owner, "info", player.getInfoNames(), infos);
        }
        if (!errors.isEmpty()) {
            throw new DataException("Invalid game data:\n  - " + String.join("\n  - ", errors));
        }
    }

    private void checkEffect(List<String> errors, Event event) {
        EventEffect effect = event.getEffect();
        if (effect.getValue() < 0) {
            errors.add("event '" + event.getName() + "' has a negative effect value");
        }
        String group = effect.getGroup();
        if (group == null) {
            return;
        }
        boolean found = switch (effect.getName()) {
            case EventEffect.GAIN_ITEM -> items.stream().anyMatch(item -> group.equals(item.getGroup()));
            case EventEffect.GAIN_INFO -> infos.stream().anyMatch(info -> group.equals(info.getGroup()));
            default -> true;
        };
        if (!found) {
            errors.add("event '" + event.getName() + "' uses group '" + group + "', but nothing has this group");
        }
    }

    private static void checkUnique(List<String> errors, String kind, List<? extends Stackable> list) {
        checkUniqueNames(errors, kind, list.stream().map(Stackable::getName).toList());
    }

    private static void checkUniqueNames(List<String> errors, String kind, List<String> names) {
        Set<String> seen = new HashSet<>();
        for (String name : names) {
            if (name == null || name.isBlank()) {
                errors.add(kind + " without name");
            } else if (!seen.add(name)) {
                errors.add(kind + " '" + name + "' exists twice");
            }
        }
    }

    private static void checkNames(List<String> errors, String owner, String kind,
                                   List<String> names, List<? extends Stackable> known) {
        for (String name : names) {
            if (find(known, name) == null) {
                errors.add(owner + " uses unknown " + kind + " '" + name + "'");
            }
        }
    }

    private static <T extends Stackable> T find(List<T> list, String name) {
        return Stackable.findByName(list, name);
    }

    private static <T extends Stackable> T require(List<T> list, String kind, String name) {
        T found = find(list, name);
        if (found == null) {
            throw new DataException("Unknown " + kind + " '" + name + "'");
        }
        return found;
    }

    public Weapon weapon(String name) {
        return require(weapons, "weapon", name).copy();
    }

    public Weapon fallbackWeapon() {
        return weapon(FALLBACK_WEAPON);
    }

    public Enchantment enchantment(String name) {
        return require(enchantments, "enchantment", name).copy();
    }

    public Item item(String name) {
        return require(items, "item", name).copy();
    }

    public Info info(String name) {
        return require(infos, "info", name).copy();
    }

    public Event event(String name) {
        for (Event event : events) {
            if (Objects.equals(event.getName(), name)) {
                return event;
            }
        }
        return null;
    }

    /** New player for the difficulty, resolved; null if the code is unknown. */
    public Player newPlayer(int difficultyCode) {
        for (Player template : players) {
            if (template.getDifficultyCode() == difficultyCode) {
                Player player = template.copyTemplate();
                player.resolve(this);
                return player;
            }
        }
        return null;
    }

    /** All mobs including the boss. */
    public List<MobEntity> getMobs() {
        return mobs;
    }

    /** Mobs for normal encounters (no boss). */
    public List<MobEntity> getRegularMobs() {
        List<MobEntity> result = new ArrayList<>();
        for (MobEntity mob : mobs) {
            if (!mob.isBoss()) {
                result.add(mob);
            }
        }
        return result;
    }

    /** The boss (first mob with boss: true). */
    public MobEntity getBoss() {
        for (MobEntity mob : mobs) {
            if (mob.isBoss()) {
                return mob;
            }
        }
        throw new DataException("No boss mob (\"boss\": true) in mobs/");
    }

    public List<Weapon> getWeapons() {
        return weapons;
    }

    public List<Enchantment> getEnchantments() {
        return enchantments;
    }

    public List<Item> getItems() {
        return items;
    }

    public List<Info> getInfos() {
        return infos;
    }

    public List<Location> getLocations() {
        return locations;
    }

    public List<Event> getEvents() {
        return events;
    }

    public List<Player> getPlayers() {
        return players;
    }
}
