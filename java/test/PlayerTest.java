import Entities.Catalog;
import Entities.Item;
import Entities.Player;
import Entities.Stackable;
import Service.Rules;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class PlayerTest {
    private final Catalog catalog = TestData.catalog();

    private Player withTotems(int difficulty, int totems) {
        Player player = catalog.newPlayer(difficulty);
        Item totem = catalog.item("Totem Of Undying");
        totem.setCount(totems);
        Stackable.addOrStack(player.getItems(), totem);
        return player;
    }

    @Test
    void healNeverExceedsMaxHealth() {
        Player player = catalog.newPlayer(3);
        player.setHealth(player.getMaxHealth() - 3);
        player.heal();
        assertEquals(player.getMaxHealth(), player.getHealth());
        player.heal(500);
        assertEquals(player.getMaxHealth(), player.getHealth());
    }

    @Test
    void totemIsConsumedAndHealsFully() {
        Player player = withTotems(5, 2);
        player.setHealth(0);
        assertEquals(Player.DeathOutcome.TOTEM, player.checkDeath());
        assertEquals(player.getMaxHealth(), player.getHealth());
        assertEquals(1, Stackable.findByName(player.getItems(), "Totem Of Undying").getCount());
        assertEquals(0, player.getDeaths());

        player.setHealth(0);
        assertEquals(Player.DeathOutcome.TOTEM, player.checkDeath());
        assertNull(Stackable.findByName(player.getItems(), "Totem Of Undying"), "last totem removed");
    }

    @Test
    void respawnWithHalfHealth() {
        Player player = catalog.newPlayer(1);
        player.setHealth(0);
        assertEquals(Player.DeathOutcome.RESPAWN, player.checkDeath());
        assertEquals(Math.round(player.getMaxHealth() * Rules.RESPAWN_HEALTH), player.getHealth());
        assertEquals(1, player.getDeaths());
        assertTrue(player.isAlive());
    }

    @Test
    void respawnLimitEndsTheGame() {
        Player player = catalog.newPlayer(4);
        int limit = player.respawnsLeft();
        assertTrue(limit > 0);
        for (int i = 0; i < limit; i++) {
            player.setHealth(0);
            assertEquals(Player.DeathOutcome.RESPAWN, player.checkDeath());
        }
        player.setHealth(0);
        assertEquals(Player.DeathOutcome.DEAD, player.checkDeath());
        assertFalse(player.isAlive());
    }

    @Test
    void permadeathEndsTheGame() {
        Player player = catalog.newPlayer(5);
        assertTrue(player.isNoRespawn());
        player.setHealth(0);
        assertEquals(Player.DeathOutcome.DEAD, player.checkDeath());
        assertFalse(player.isAlive());
        assertEquals(0, player.getDeaths());
    }

    @Test
    void totemBeatsPermadeath() {
        Player player = withTotems(5, 1);
        player.setHealth(0);
        assertEquals(Player.DeathOutcome.TOTEM, player.checkDeath());
        assertTrue(player.isAlive());
    }

    @Test
    void alivePlayerIsUnchanged() {
        Player player = catalog.newPlayer(3);
        assertEquals(Player.DeathOutcome.ALIVE, player.checkDeath());
        assertEquals(1000, player.getHealth());
    }

    @Test
    void levelUpAfterKillsPerLevel() {
        Player player = catalog.newPlayer(3);
        player.setHealth(500);
        for (int i = 1; i < Rules.KILLS_PER_LEVEL; i++) {
            assertFalse(player.addKill());
        }
        assertTrue(player.addKill());
        assertEquals(2, player.getLevel());
        assertEquals(1100, player.getMaxHealth());
        assertEquals(500 + 275, player.getHealth());
        assertEquals(1 + Rules.LEVEL_DAMAGE_BONUS, player.damageFactor(), 1e-9);
    }

    @Test
    void mobsScaleWithLevel() {
        var chicken = catalog.getRegularMobs().get(0);
        int base = chicken.spawn(catalog).getHealth();
        int scaled = chicken.spawn(catalog, 6).getHealth();
        assertEquals(Math.round(base * (1 + 5 * Rules.MOB_LEVEL_SCALING)), scaled);
        assertEquals(scaled, chicken.spawn(catalog, 6).getMaxHealth());
    }

    @Test
    void bestWeaponBecomesPrimary() {
        Player player = catalog.newPlayer(3);
        assertEquals("Sword", player.getPrimaryWeapon().getName());
        player.addWeapon(catalog.weapon("Bow"));
        assertEquals("Sword", player.getPrimaryWeapon().getName());
        player.addWeapon(catalog.weapon("DiamondSword"));
        assertEquals("DiamondSword", player.getPrimaryWeapon().getName());
        player.addWeapon(catalog.weapon("Bow"));
        assertEquals(2, Stackable.findByName(player.getWeapons(), "Bow").getCount());
    }

    @Test
    void stackingAddsCounts() {
        Player player = catalog.newPlayer(3);
        Stackable.addOrStack(player.getItems(), catalog.item("Gold Coin"));
        Stackable.addOrStack(player.getItems(), catalog.item("Gold Coin"));
        assertEquals(1, player.getItems().size());
        assertEquals(2, player.getItems().get(0).getCount());
    }
}
