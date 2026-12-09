package Service;

/** All game constants in one place. */
public final class Rules {
    private Rules() {}

    /** Chance that a location triggers one of its events. */
    public static final double EVENT_CHANCE = 0.7;
    /** Chance per turn to meet a mob (after the event). */
    public static final double ENCOUNTER_CHANCE = 0.5;
    /** Kills needed per level. */
    public static final int KILLS_PER_LEVEL = 2;
    /** maxHealth bonus per level up (relative). */
    public static final double LEVEL_HP_BONUS = 0.10;
    /** Healing on level up, as part of maxHealth. */
    public static final double LEVEL_UP_HEAL = 0.25;
    /** Damage bonus per level (relative, additive). */
    public static final double LEVEL_DAMAGE_BONUS = 0.05;
    /** Mob health bonus per player level above 1 (relative, additive). */
    public static final double MOB_LEVEL_SCALING = 0.08;
    /** Chance that a defeated mob drops its weapon. */
    public static final double DROP_CHANCE = 0.25;
    /** Kills after which the next encounter is the boss. */
    public static final int BOSS_AFTER_KILLS = 12;

    /** Random damage spread: damage is multiplied by a value in [MIN, MAX). */
    public static final double DAMAGE_SPREAD_MIN = 0.9;
    public static final double DAMAGE_SPREAD_MAX = 1.1;
    /** Health after a respawn, as part of maxHealth. */
    public static final double RESPAWN_HEALTH = 0.5;
    /** Mobs regenerate regenerationRate / this per second of battle time. */
    public static final double MOB_REGEN_DIVISOR = 10.0;
    /** Safety limit for one battle, in seconds of battle time. */
    public static final double MAX_BATTLE_SECONDS = 600.0;
    /** Health loss reduction by the info "Hidden Path" (0.5 = half). */
    public static final double HIDDEN_PATH_FACTOR = 0.5;
    /** Health loss reduction by the info "Bandit Rumor". */
    public static final double BANDIT_RUMOR_FACTOR = 0.75;
    /** Regeneration multiplier in the village with the info "Safe Rest". */
    public static final double SAFE_REST_FACTOR = 2.0;
}
