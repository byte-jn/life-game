import Entities.Catalog;
import Entities.EventEffect;
import Entities.Player;
import Entities.Stackable;
import Service.Effects;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.io.PrintStream;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class EffectsTest {
    private final Catalog catalog = TestData.catalog();
    private final Effects effects = new Effects(catalog, new Random(7),
            new PrintStream(OutputStream.nullOutputStream()));

    private int damageTaken(Player player, int damage) {
        int before = player.getHealth();
        effects.apply(new EventEffect(EventEffect.LOSE_HEALTH, damage, "danger"), player);
        return before - player.getHealth();
    }

    @Test
    void loseHealthWithoutInfos() {
        assertEquals(40, damageTaken(catalog.newPlayer(3), 40));
    }

    @Test
    void hiddenPathHalvesDamage() {
        Player player = catalog.newPlayer(3);
        player.getInfos().add(catalog.info(Effects.INFO_HIDDEN_PATH));
        assertEquals(20, damageTaken(player, 40));
    }

    @Test
    void banditRumorReducesDamageByQuarter() {
        Player player = catalog.newPlayer(3);
        player.getInfos().add(catalog.info(Effects.INFO_BANDIT_RUMOR));
        assertEquals(30, damageTaken(player, 40));
    }

    @Test
    void bothInfosStack() {
        Player player = catalog.newPlayer(3);
        player.getInfos().add(catalog.info(Effects.INFO_HIDDEN_PATH));
        player.getInfos().add(catalog.info(Effects.INFO_BANDIT_RUMOR));
        assertEquals(15, damageTaken(player, 40));
    }

    @Test
    void safeRestDoublesRegenerationInVillageOnly() {
        Player player = catalog.newPlayer(3);
        int normal = player.getRegenerationRate();
        assertEquals(normal, Effects.regeneration(player, "village"));
        player.getInfos().add(catalog.info(Effects.INFO_SAFE_REST));
        assertEquals(normal * 2, Effects.regeneration(player, "village"));
        assertEquals(normal, Effects.regeneration(player, "forest"));
    }

    @Test
    void healEffectRespectsMaxHealth() {
        Player player = catalog.newPlayer(3);
        player.setHealth(player.getMaxHealth() - 20);
        effects.apply(new EventEffect(EventEffect.HEAL, 150, null), player);
        assertEquals(player.getMaxHealth(), player.getHealth());
    }

    @Test
    void gainWeaponNeverGivesHandOrBossWeapon() {
        Player player = catalog.newPlayer(3);
        for (int i = 0; i < 200; i++) {
            effects.apply(new EventEffect(EventEffect.GAIN_WEAPON, 1, null), player);
        }
        assertNull(Stackable.findByName(player.getWeapons(), "Hand"));
        assertNull(Stackable.findByName(player.getWeapons(), "Hellfire Scythe"));
        assertEquals(player.bestWeapon(), player.getPrimaryWeapon());
    }

    @Test
    void gainEnchantmentStacks() {
        Player player = catalog.newPlayer(3);
        for (int i = 0; i < 30; i++) {
            effects.apply(new EventEffect(EventEffect.GAIN_ENCHANTMENT, 1, null), player);
        }
        int total = player.getEnchantments().stream().mapToInt(Stackable::getCount).sum();
        assertEquals(30, total);
        assertTrue(player.getEnchantments().size() <= catalog.getEnchantments().size());
    }

    @Test
    void infosDoNotStack() {
        Player player = catalog.newPlayer(3);
        for (int i = 0; i < 10; i++) {
            effects.apply(new EventEffect(EventEffect.GAIN_INFO, 1, "traveler"), player);
        }
        assertEquals(catalog.getInfos().size(), player.getInfos().size());
        for (var info : player.getInfos()) {
            assertEquals(1, info.getCount());
        }
    }

    @Test
    void gainItemUsesGroup() {
        Player player = catalog.newPlayer(3);
        effects.apply(new EventEffect(EventEffect.GAIN_ITEM, 5, "treasure"), player);
        int total = 0;
        for (var item : player.getItems()) {
            assertEquals("treasure", item.getGroup());
            total += item.getCount();
        }
        assertEquals(5, total);
    }
}
