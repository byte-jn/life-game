import Entities.Catalog;
import Entities.Enchantment;
import Entities.ItemValues;
import Entities.MobEntity;
import Entities.Player;
import Entities.Weapon;
import Service.Battle;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.io.PrintStream;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class BattleTest {
    private final Catalog catalog = TestData.catalog();
    private final PrintStream silent = new PrintStream(OutputStream.nullOutputStream());

    private Battle battle(long seed) {
        return new Battle(catalog, new Random(seed), silent);
    }

    private MobEntity mob(String name) {
        for (MobEntity mob : catalog.getMobs()) {
            if (mob.getName().equals(name)) {
                return mob.spawn(catalog);
            }
        }
        throw new IllegalArgumentException(name);
    }

    @Test
    void strongPlayerBeatsChicken() {
        Player player = catalog.newPlayer(1);
        Battle.Result result = battle(1).fight(player, mob("chicken"));
        assertEquals(Battle.Outcome.WON, result.outcome());
        assertTrue(player.getHealth() > 0);
        assertTrue(result.playerHits() >= result.mobHits(), "player attacks first and faster");
    }

    @Test
    void weakPlayerLosesAgainstBoss() {
        Player player = catalog.newPlayer(5);
        player.setHealth(50);
        Battle.Result result = battle(1).fight(player, catalog.getBoss().spawn(catalog));
        assertEquals(Battle.Outcome.LOST, result.outcome());
        assertEquals(0, player.getHealth());
    }

    @Test
    void playerAttacksFirst() {
        Player player = catalog.newPlayer(3);
        player.setHealth(1);
        MobEntity mob = mob("chicken");
        mob.setHealth(1);
        assertEquals(Battle.Outcome.WON, battle(1).fight(player, mob).outcome());
    }

    @Test
    void brokenWeaponFallsBackToHand() {
        Player player = catalog.newPlayer(1);
        player.getWeapons().clear();
        player.addWeapon(new Weapon("Glass Sword", 1, 10, 1.0));
        assertEquals("Glass Sword", player.getPrimaryWeapon().getName());

        battle(1).fight(player, mob("chicken"));

        assertEquals(Catalog.FALLBACK_WEAPON, player.getPrimaryWeapon().getName());
        assertNull(Entities.Stackable.findByName(player.getWeapons(), "Glass Sword"));
    }

    @Test
    void spareCopyIsUsedWhenWeaponBreaks() {
        Weapon weapon = new Weapon("Glass Sword", 2, 10, 1.0, 2);
        assertFalse(weapon.wear(1));
        assertFalse(weapon.wear(1), "first copy breaks, second is used");
        assertEquals(1, weapon.getCount());
        assertEquals(2, weapon.getDurability());
        weapon.wear(1);
        assertTrue(weapon.wear(1), "last copy breaks");
    }

    @Test
    void unbreakableWeaponKeepsDurability() {
        Weapon hand = catalog.fallbackWeapon();
        assertTrue(hand.isUnbreakable());
        for (int i = 0; i < 10_000; i++) {
            assertFalse(hand.wear(1));
        }
        assertEquals(-1, hand.getDurability());
    }

    @Test
    void handNeverBreaksInBattle() {
        Player player = catalog.newPlayer(1);
        player.getWeapons().clear();
        player.addWeapon(catalog.fallbackWeapon());
        battle(3).fight(player, mob("chicken"));
        assertEquals(Catalog.FALLBACK_WEAPON, player.getPrimaryWeapon().getName());
    }

    @Test
    void wearUsesDurabilityFactor() {
        Weapon weapon = new Weapon("Test", 100, 10, 1.0);
        List<Enchantment> tough = List.of(new Enchantment("Tough", "", new ItemValues(100, 0, 0)));
        weapon.wear(Battle.wear(tough));
        assertEquals(99.5, weapon.getDurability(), 1e-9);
    }

    @Test
    void enchantmentFactorsArePoweredByCount() {
        Enchantment fire = new Enchantment("Fire", "", new ItemValues(-10, 15, 10), 2);
        assertEquals(1.15 * 1.15, Battle.damageFactor(List.of(fire)), 1e-9);
        assertEquals(0.9 * 0.9, Battle.durabilityFactor(List.of(fire)), 1e-9);
        assertEquals(1.1 * 1.1, Battle.coolDownFactor(List.of(fire)), 1e-9);
        assertEquals(1.0, Battle.damageFactor(List.of()), 1e-9);
    }

    @Test
    void mobRegeneratesDuringLongBattles() {
        Player player = catalog.newPlayer(1);
        player.getWeapons().clear();
        player.addWeapon(catalog.fallbackWeapon());
        MobEntity zombie = mob("zombie");
        Battle.Result result = battle(5).fight(player, zombie);
        assertEquals(Battle.Outcome.WON, result.outcome());
        // without regeneration 150 HP need at most 150 / 2*0.9 = 84 hits of 2 damage
        assertTrue(result.playerHits() > 75, "hits: " + result.playerHits());
    }
}
