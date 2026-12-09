package Entities;

public class Info extends Stackable {
    private String description;
    private String group;

    public Info() {}

    public Info(String name, String description, String group) {
        this(name, description, group, 1);
    }

    public Info(String name, String description, String group, int count) {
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
    public Info copy() {
        return new Info(name, description, group, count);
    }
}
