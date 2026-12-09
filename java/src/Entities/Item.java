package Entities;

public class Item extends Stackable {
    private String description;
    private String group;

    public Item() {}

    public Item(String name, String description, String group) {
        this(name, description, group, 1);
    }

    public Item(String name, String description, String group, int count) {
        super(name, count);
        this.description = description;
        this.group = group;
    }

    public String getDescription() {
        return description;
    }

    public String getGroup() {
        return group;
    }

    @Override
    public Item copy() {
        return new Item(name, description, group, count);
    }
}
