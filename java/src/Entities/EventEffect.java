package Entities;

import java.util.List;

/** Effect of an event, as written in the event JSON: {name, value, group}. */
public class EventEffect {
    public static final String LOSE_HEALTH = "lose_health";
    public static final String GAIN_ITEM = "gain_item";
    public static final String GAIN_INFO = "gain_info";

    /** Effect names the game understands; anything else fails validation. */
    public static final List<String> KNOWN_EFFECTS = List.of(LOSE_HEALTH, GAIN_ITEM, GAIN_INFO);

    private String name;
    private int value;
    private String group;

    public EventEffect() {}

    public EventEffect(String name, int value, String group) {
        this.name = name;
        this.value = value;
        this.group = group;
    }

    public String getName() {
        return name;
    }

    public int getValue() {
        return value;
    }

    public String getGroup() {
        return group;
    }
}
