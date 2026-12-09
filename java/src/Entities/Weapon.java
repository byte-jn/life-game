package Entities;

public class Weapon extends Stackable {
    private double durability;
    private double damage;
    private double coolDown;

    public Weapon() {}

    public Weapon(String name, double durability, double damage, double coolDown) {
        this(name, durability, damage, coolDown, 1);
    }

    public Weapon(String name, double durability, double damage, double coolDown, int count) {
        super(name, count);
        this.durability = durability;
        this.damage = damage;
        this.coolDown = coolDown;
    }

    public double getDurability() {
        return durability;
    }

    public double getDamage() {
        return damage;
    }

    public double getCoolDown() {
        return coolDown;
    }

    @Override
    public Weapon copy() {
        return new Weapon(name, durability, damage, coolDown, count);
    }
}
