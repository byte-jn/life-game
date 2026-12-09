package Entities;

public class Enchantment extends Stackable {
    private String description;
    private ItemValues change;

    public Enchantment() {}

    public Enchantment(String name, String description, ItemValues change) {
        this(name, description, change, 1);
    }

    public Enchantment(String name, String description, ItemValues change, int count) {
        super(name, count);
        this.description = description;
        this.change = change;
    }

    public String getDescription() {
        return description;
    }

    public ItemValues getChange() {
        return change;
    }

    @Override
    public Enchantment copy() {
        return new Enchantment(name, description, change, count);
    }
}
