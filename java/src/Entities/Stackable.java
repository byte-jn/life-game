package Entities;

import java.util.List;
import java.util.Objects;

/**
 * Base class for everything the player can own several of (items, infos,
 * enchantments, weapons). Holds the name and the count.
 */
public abstract class Stackable {
    protected String name;
    protected int count = 1;

    protected Stackable() {}

    protected Stackable(String name, int count) {
        this.name = name;
        this.count = Math.max(1, count);
    }

    public String getName() {
        return name;
    }

    public int getCount() {
        return count;
    }

    public void setCount(int count) {
        this.count = Math.max(0, count);
    }

    public void increase(int amount) {
        count += Math.max(0, amount);
    }

    /** Lowers the count, never below zero. */
    public void decrease(int amount) {
        count = Math.max(0, count - Math.max(0, amount));
    }

    public boolean isEmpty() {
        return count <= 0;
    }

    /** Independent copy, so catalog templates are never changed by the game. */
    public abstract Stackable copy();

    /**
     * Adds the entry to the list or, if an entry with the same name exists,
     * increases its count.
     * @return the entry that is now in the list
     */
    public static <T extends Stackable> T addOrStack(List<T> list, T entry) {
        T owned = findByName(list, entry.getName());
        if (owned != null) {
            owned.increase(entry.getCount());
            return owned;
        }
        list.add(entry);
        return entry;
    }

    public static <T extends Stackable> T findByName(List<T> list, String name) {
        if (list == null) {
            return null;
        }
        for (T candidate : list) {
            if (Objects.equals(candidate.getName(), name)) {
                return candidate;
            }
        }
        return null;
    }

    @Override
    public String toString() {
        return count == 1 ? name : name + " x" + count;
    }
}
