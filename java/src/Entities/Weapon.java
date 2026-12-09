package Entities;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSetter;

/**
 * A weapon. durability -1 means unbreakable. count is the number of spare
 * copies: when a weapon breaks and count &gt; 1, the next copy is used.
 */
public class Weapon extends Stackable {
    private double durability;
    private double damage;
    private double coolDown;
    /** false for weapons that can not be found (Hand, boss weapons). */
    private boolean lootable = true;
    @JsonIgnore
    private double maxDurability;

    public Weapon() {}

    public Weapon(String name, double durability, double damage, double coolDown) {
        this(name, durability, damage, coolDown, 1);
    }

    public Weapon(String name, double durability, double damage, double coolDown, int count) {
        super(name, count);
        initDurability(durability);
        this.damage = damage;
        this.coolDown = coolDown;
    }

    @JsonSetter("durability")
    private void initDurability(double durability) {
        this.durability = durability;
        this.maxDurability = durability;
    }

    public boolean isUnbreakable() {
        return maxDurability < 0;
    }

    /**
     * Lowers the durability by the wear of one hit.
     * @return true if the last copy broke (the weapon is gone)
     */
    public boolean wear(double amount) {
        if (isUnbreakable()) {
            return false;
        }
        durability -= amount;
        if (durability > 1e-9) {
            return false;
        }
        decrease(1);
        if (isEmpty()) {
            durability = 0;
            return true;
        }
        durability = maxDurability;
        return false;
    }

    /** Damage per second of battle time, used to pick the best weapon. */
    public double damagePerSecond() {
        return coolDown > 0 ? damage / coolDown : damage;
    }

    public boolean isLootable() {
        return lootable;
    }

    public double getDurability() {
        return durability;
    }

    public double getMaxDurability() {
        return maxDurability;
    }

    public double getDamage() {
        return damage;
    }

    public double getCoolDown() {
        return coolDown;
    }

    @Override
    public Weapon copy() {
        Weapon copy = new Weapon(name, maxDurability, damage, coolDown, count);
        copy.durability = durability;
        copy.lootable = lootable;
        return copy;
    }

    @Override
    public String toString() {
        String text = super.toString();
        return isUnbreakable() ? text : text + " (" + Math.round(Math.max(0, durability)) + ")";
    }
}
