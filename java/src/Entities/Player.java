package Entities;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.ArrayList;
import java.util.List;

/**
 * The hero. The JSON files in initialPlayer/ describe one difficulty each and
 * name weapons, enchantments, items and infos; {@link #resolve(Catalog)} turns
 * these names into objects.
 */
public class Player {
    // ---- loaded from JSON ----
    private String difficultySlogan;
    private String difficulty;
    private int difficultyCode;
    private String name;
    private int health;
    private int regenerationRate;
    private double enemyDamageMultiplier = 1.0;
    private boolean noRespawn;
    @JsonProperty("weapon")
    private List<String> weaponNames = new ArrayList<>();
    @JsonProperty("enchantments")
    private List<String> enchantmentNames = new ArrayList<>();
    @JsonProperty("items")
    private List<String> itemNames = new ArrayList<>();
    @JsonProperty("infos")
    private List<String> infoNames = new ArrayList<>();

    // ---- runtime state ----
    @JsonIgnore
    private int maxHealth;
    @JsonIgnore
    private final List<Weapon> weapons = new ArrayList<>();
    @JsonIgnore
    private Weapon primaryWeapon;
    @JsonIgnore
    private final List<Enchantment> enchantments = new ArrayList<>();
    @JsonIgnore
    private final List<Item> items = new ArrayList<>();
    @JsonIgnore
    private final List<Info> infos = new ArrayList<>();
    @JsonIgnore
    private boolean dead;

    public Player() {}

    /** Fresh, unresolved copy of a difficulty template. */
    public Player copyTemplate() {
        Player copy = new Player();
        copy.difficultySlogan = difficultySlogan;
        copy.difficulty = difficulty;
        copy.difficultyCode = difficultyCode;
        copy.name = name;
        copy.health = health;
        copy.regenerationRate = regenerationRate;
        copy.enemyDamageMultiplier = enemyDamageMultiplier;
        copy.noRespawn = noRespawn;
        copy.weaponNames = new ArrayList<>(weaponNames);
        copy.enchantmentNames = new ArrayList<>(enchantmentNames);
        copy.itemNames = new ArrayList<>(itemNames);
        copy.infoNames = new ArrayList<>(infoNames);
        return copy;
    }

    /**
     * Replaces the names from JSON with copies from the catalog.
     * @throws Service.DataException if a name is unknown
     */
    public void resolve(Catalog catalog) {
        weapons.clear();
        enchantments.clear();
        items.clear();
        infos.clear();
        for (String weaponName : weaponNames) {
            Stackable.addOrStack(weapons, catalog.weapon(weaponName));
        }
        for (String enchantmentName : enchantmentNames) {
            Stackable.addOrStack(enchantments, catalog.enchantment(enchantmentName));
        }
        for (String itemName : itemNames) {
            Stackable.addOrStack(items, catalog.item(itemName));
        }
        for (String infoName : infoNames) {
            Stackable.addOrStack(infos, catalog.info(infoName));
        }
        primaryWeapon = weapons.isEmpty() ? catalog.fallbackWeapon() : weapons.get(0);
        maxHealth = health;
        dead = false;
    }

    public void configure(String name) {
        this.name = name;
        this.maxHealth = this.health;
    }

    public void configure() {
        this.maxHealth = this.health;
    }

    public void heal() {
        if (health == maxHealth) {
            return;
        }
        if (health + regenerationRate > maxHealth) {
            health = maxHealth;
        }
        health += regenerationRate;
    }

    public void validateAlive() {
        if (health > 0) {
            return;
        }
        if (hasRevivalTool()) {
            health = (int) Math.round((double) maxHealth * 1.12);
        }
        if (!noRespawn) {
            health = (int) Math.round((double) maxHealth * 0.12);
        }
        dead = true;
    }

    private boolean hasRevivalTool() {
        for (Item item : items) {
            if ("revival_tools".equals(item.getGroup()) && !item.isEmpty()) {
                return true;
            }
        }
        return false;
    }

    public boolean getAlive() {
        return !dead;
    }

    public List<String> getWeaponNames() {
        return weaponNames;
    }

    public List<String> getEnchantmentNames() {
        return enchantmentNames;
    }

    public List<String> getItemNames() {
        return itemNames;
    }

    public List<String> getInfoNames() {
        return infoNames;
    }

    public int getHealth() {
        return health;
    }

    public void setHealth(int health) {
        this.health = health;
    }

    public int getMaxHealth() {
        return maxHealth;
    }

    public String getName() {
        return name;
    }

    public boolean isNoRespawn() {
        return noRespawn;
    }

    public String getDifficultySlogan() {
        return difficultySlogan;
    }

    public String getDifficulty() {
        return difficulty;
    }

    public int getDifficultyCode() {
        return difficultyCode;
    }

    public int getRegenerationRate() {
        return regenerationRate;
    }

    public double getEnemyDamageMultiplier() {
        return enemyDamageMultiplier;
    }

    public List<Weapon> getWeapons() {
        return weapons;
    }

    public Weapon getPrimaryWeapon() {
        return primaryWeapon;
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
}
