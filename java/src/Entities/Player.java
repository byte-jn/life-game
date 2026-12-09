package Entities;

import Service.Rules;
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
    /** Maximum number of respawns, null = unlimited. Ignored with noRespawn. */
    private Integer respawns;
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
    @JsonIgnore
    private int deaths;
    @JsonIgnore
    private int level = 1;
    @JsonIgnore
    private int kills;

    /** Item group of totems. */
    public static final String REVIVAL_GROUP = "revival_tools";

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
        copy.respawns = respawns;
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
        if (weapons.isEmpty()) {
            weapons.add(catalog.fallbackWeapon());
        }
        primaryWeapon = bestWeapon();
        maxHealth = health;
        dead = false;
        deaths = 0;
        level = 1;
        kills = 0;
    }

    /** Weapon with the highest damage per second. */
    public Weapon bestWeapon() {
        Weapon best = null;
        for (Weapon weapon : weapons) {
            if (!weapon.isEmpty() && (best == null || weapon.damagePerSecond() > best.damagePerSecond())) {
                best = weapon;
            }
        }
        return best;
    }

    /** Adds a weapon (stacking by name) and makes the best weapon primary. */
    public Weapon addWeapon(Weapon weapon) {
        Weapon owned = Stackable.addOrStack(weapons, weapon);
        Weapon hand = Stackable.findByName(weapons, Catalog.FALLBACK_WEAPON);
        if (hand != null && weapons.size() > 1) {
            weapons.remove(hand);
        }
        primaryWeapon = bestWeapon();
        return owned;
    }

    /** Removes a broken weapon; the best remaining one or "Hand" becomes primary. */
    public void removeBrokenWeapon(Weapon broken, Catalog catalog) {
        weapons.remove(broken);
        if (weapons.isEmpty()) {
            weapons.add(catalog.fallbackWeapon());
        }
        primaryWeapon = bestWeapon();
    }

    /** Damage factor from the level: 1 + LEVEL_DAMAGE_BONUS per level above 1. */
    public double damageFactor() {
        return 1 + Rules.LEVEL_DAMAGE_BONUS * (level - 1);
    }

    public void configure(String name) {
        this.name = name;
        this.maxHealth = this.health;
    }

    public void configure() {
        this.maxHealth = this.health;
    }

    /** Result of {@link #checkDeath()}. */
    public enum DeathOutcome { ALIVE, TOTEM, RESPAWN, DEAD }

    /** Heals by the amount, never above maxHealth. */
    public void heal(int amount) {
        if (amount <= 0 || dead) {
            return;
        }
        health = Math.min(maxHealth, health + amount);
    }

    /** Regular regeneration by regenerationRate. */
    public void heal() {
        heal(regenerationRate);
    }

    /**
     * Handles health &lt;= 0: a totem is used up and heals to full health;
     * without totem the player respawns with half health (deaths + 1), unless
     * noRespawn (permadeath) is set, then the player is dead for good.
     */
    public DeathOutcome checkDeath() {
        if (dead) {
            return DeathOutcome.DEAD;
        }
        if (health > 0) {
            return DeathOutcome.ALIVE;
        }
        Item totem = findRevivalTool();
        if (totem != null) {
            totem.decrease(1);
            if (totem.isEmpty()) {
                items.remove(totem);
            }
            health = maxHealth;
            return DeathOutcome.TOTEM;
        }
        if (canRespawn()) {
            deaths++;
            health = Math.max(1, (int) Math.round(maxHealth * Rules.RESPAWN_HEALTH));
            return DeathOutcome.RESPAWN;
        }
        health = 0;
        dead = true;
        return DeathOutcome.DEAD;
    }

    /** True if the player may respawn once more. */
    public boolean canRespawn() {
        return !noRespawn && (respawns == null || deaths < respawns);
    }

    /** Respawns left, or -1 for unlimited. */
    public int respawnsLeft() {
        if (noRespawn) {
            return 0;
        }
        return respawns == null ? -1 : Math.max(0, respawns - deaths);
    }

    private Item findRevivalTool() {
        for (Item item : items) {
            if (REVIVAL_GROUP.equals(item.getGroup()) && !item.isEmpty()) {
                return item;
            }
        }
        return null;
    }

    public boolean isAlive() {
        return !dead;
    }

    public int getLevel() {
        return level;
    }

    public int getKills() {
        return kills;
    }

    /**
     * Counts a kill. Every KILLS_PER_LEVEL kills the player levels up.
     * @return true on level up
     */
    public boolean addKill() {
        kills++;
        if (kills % Rules.KILLS_PER_LEVEL == 0) {
            levelUp();
            return true;
        }
        return false;
    }

    /** maxHealth +LEVEL_HP_BONUS, heals LEVEL_UP_HEAL of maxHealth, damage bonus via level. */
    public void levelUp() {
        level++;
        maxHealth = (int) Math.round(maxHealth * (1 + Rules.LEVEL_HP_BONUS));
        heal((int) Math.round(maxHealth * Rules.LEVEL_UP_HEAL));
    }

    public int getDeaths() {
        return deaths;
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
