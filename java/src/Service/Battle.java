package Service;

import Entities.Catalog;
import Entities.Enchantment;
import Entities.MobEntity;
import Entities.Player;
import Entities.Weapon;

import java.io.PrintStream;
import java.util.List;
import java.util.Random;

/**
 * Time based battle between the player and one mob. Each side attacks in the
 * rhythm of its weapon's coolDown, the player attacks first.
 * <p>
 * Damage = weapon damage x enchantment factor x level factor x random 0.9-1.1,
 * mob damage additionally x enemyDamageMultiplier. Every hit wears the weapon
 * by 1 / durabilityFactor; a broken weapon is replaced by the best remaining
 * one or by "Hand". The mob regenerates regenerationRate / 10 per second.
 */
public class Battle {
    public enum Outcome { WON, LOST, FLED }

    /** Result of a battle. */
    public record Result(Outcome outcome, double seconds, int playerHits, int mobHits) {}

    private final Catalog catalog;
    private final Random random;
    private final PrintStream out;

    public Battle(Catalog catalog, Random random, PrintStream out) {
        this.catalog = catalog;
        this.random = random;
        this.out = out;
    }

    public Result fight(Player player, MobEntity mob) {
        Weapon mobWeapon = mob.getWeapons().isEmpty() ? catalog.fallbackWeapon() : mob.getWeapons().get(0);
        out.println(player.getName() + " (" + player.getHealth() + " HP, " + player.getPrimaryWeapon().getName()
                + ") fights " + mob.getName() + " (" + mob.getHealth() + " HP, " + mobWeapon.getName() + ")");

        double time = 0;
        double nextPlayer = 0;
        double nextMob = 0;
        double regenBuffer = 0;
        int playerHits = 0;
        int mobHits = 0;

        while (player.getHealth() > 0 && mob.getHealth() > 0) {
            boolean playerTurn = nextPlayer <= nextMob;
            double now = playerTurn ? nextPlayer : nextMob;
            if (now > Rules.MAX_BATTLE_SECONDS) {
                out.println(player.getName() + " is exhausted and retreats from " + mob.getName() + ".");
                return new Result(Outcome.FLED, time, playerHits, mobHits);
            }

            regenBuffer += (now - time) * mob.getRegenerationRate() / Rules.MOB_REGEN_DIVISOR;
            time = now;
            int regen = (int) regenBuffer;
            if (regen > 0) {
                regenBuffer -= regen;
                mob.setHealth(Math.min(mob.getMaxHealth(), mob.getHealth() + regen));
            }

            if (playerTurn) {
                Weapon weapon = player.getPrimaryWeapon();
                int damage = damage(weapon, player.getEnchantments(), player.damageFactor());
                mob.setHealth(Math.max(0, mob.getHealth() - damage));
                playerHits++;
                out.println("  " + player.getName() + " hits with " + weapon.getName() + " for " + damage
                        + " (" + mob.getName() + " " + mob.getHealth() + " HP)");
                if (weapon.wear(wear(player.getEnchantments()))) {
                    out.println("  " + weapon.getName() + " breaks!");
                    player.removeBrokenWeapon(weapon, catalog);
                    out.println("  " + player.getName() + " now uses " + player.getPrimaryWeapon().getName() + ".");
                }
                nextPlayer = now + coolDown(player.getPrimaryWeapon(), player.getEnchantments());
            } else {
                int damage = damage(mobWeapon, mob.getEnchantments(), player.getEnemyDamageMultiplier());
                player.setHealth(Math.max(0, player.getHealth() - damage));
                mobHits++;
                out.println("  " + mob.getName() + " hits with " + mobWeapon.getName() + " for " + damage
                        + " (" + player.getName() + " " + player.getHealth() + " HP)");
                if (mobWeapon.wear(wear(mob.getEnchantments()))) {
                    out.println("  " + mob.getName() + "'s " + mobWeapon.getName() + " breaks!");
                    mob.getWeapons().remove(mobWeapon);
                    mobWeapon = mob.getWeapons().isEmpty() ? catalog.fallbackWeapon() : mob.getWeapons().get(0);
                }
                nextMob = now + coolDown(mobWeapon, mob.getEnchantments());
            }
        }

        Outcome outcome = mob.getHealth() <= 0 ? Outcome.WON : Outcome.LOST;
        out.printf("  %s after %.1f s of battle.%n",
                outcome == Outcome.WON ? player.getName() + " defeats " + mob.getName()
                        : mob.getName() + " defeats " + player.getName(), time);
        return new Result(outcome, time, playerHits, mobHits);
    }

    /** Damage of one hit, at least 1. */
    int damage(Weapon weapon, List<Enchantment> enchantments, double multiplier) {
        double spread = Rules.DAMAGE_SPREAD_MIN
                + random.nextDouble() * (Rules.DAMAGE_SPREAD_MAX - Rules.DAMAGE_SPREAD_MIN);
        double value = weapon.getDamage() * damageFactor(enchantments) * multiplier * spread;
        return Math.max(1, (int) Math.round(value));
    }

    /** Product of all enchantment damage factors, each to the power of its count. */
    public static double damageFactor(List<Enchantment> enchantments) {
        double factor = 1;
        for (Enchantment enchantment : enchantments) {
            factor *= Math.pow(enchantment.getChange().getDamageIncrease(), enchantment.getCount());
        }
        return factor;
    }

    public static double durabilityFactor(List<Enchantment> enchantments) {
        double factor = 1;
        for (Enchantment enchantment : enchantments) {
            factor *= Math.pow(enchantment.getChange().getDurabilityIncrease(), enchantment.getCount());
        }
        return factor;
    }

    public static double coolDownFactor(List<Enchantment> enchantments) {
        double factor = 1;
        for (Enchantment enchantment : enchantments) {
            factor *= Math.pow(enchantment.getChange().getCoolDownIncrease(), enchantment.getCount());
        }
        return factor;
    }

    /** Wear of one hit: 1 / durabilityFactor. */
    public static double wear(List<Enchantment> enchantments) {
        return 1.0 / Math.max(0.01, durabilityFactor(enchantments));
    }

    public static double coolDown(Weapon weapon, List<Enchantment> enchantments) {
        return Math.max(0.1, weapon.getCoolDown() * coolDownFactor(enchantments));
    }
}
