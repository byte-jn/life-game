package Entities;

import Service.Rules;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;

import java.util.ArrayList;
import java.util.List;

/** An enemy. maxHealth is not stored in JSON, it is the initial health. */
public class MobEntity {
    private String name;
    private int health;
    private int regenerationRate;
    /** The boss ends the game when defeated. */
    private boolean boss;
    @JsonProperty("weapon")
    private List<String> weaponNames = new ArrayList<>();
    @JsonProperty("enchantments")
    private List<String> enchantmentNames = new ArrayList<>();

    @JsonIgnore
    private int maxHealth;
    @JsonIgnore
    private final List<Weapon> weapons = new ArrayList<>();
    @JsonIgnore
    private final List<Enchantment> enchantments = new ArrayList<>();

    public MobEntity() {}

    @JsonSetter("health")
    private void initHealth(int health) {
        this.health = health;
        this.maxHealth = health;
    }

    /** Fresh copy for player level 1. */
    public MobEntity spawn(Catalog catalog) {
        return spawn(catalog, 1);
    }

    /**
     * Fresh copy with weapons and enchantments resolved from the catalog.
     * Health grows by MOB_LEVEL_SCALING per player level above 1.
     */
    public MobEntity spawn(Catalog catalog, int playerLevel) {
        MobEntity mob = new MobEntity();
        mob.name = name;
        mob.initHealth((int) Math.round(health * (1 + Rules.MOB_LEVEL_SCALING * (playerLevel - 1))));
        mob.regenerationRate = regenerationRate;
        mob.boss = boss;
        mob.weaponNames = new ArrayList<>(weaponNames);
        mob.enchantmentNames = new ArrayList<>(enchantmentNames);
        for (String weaponName : weaponNames) {
            Stackable.addOrStack(mob.weapons, catalog.weapon(weaponName));
        }
        for (String enchantmentName : enchantmentNames) {
            Stackable.addOrStack(mob.enchantments, catalog.enchantment(enchantmentName));
        }
        return mob;
    }

    public String getName() {
        return name;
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

    public int getRegenerationRate() {
        return regenerationRate;
    }

    public boolean isBoss() {
        return boss;
    }

    public List<String> getWeaponNames() {
        return weaponNames;
    }

    public List<String> getEnchantmentNames() {
        return enchantmentNames;
    }

    public List<Weapon> getWeapons() {
        return weapons;
    }

    public List<Enchantment> getEnchantments() {
        return enchantments;
    }
}
