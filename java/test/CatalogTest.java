import Entities.Catalog;
import Entities.Event;
import Entities.EventEffect;
import Entities.MobEntity;
import Entities.Player;
import Entities.Weapon;
import Service.DataException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class CatalogTest {
    private Path copy;

    @AfterEach
    void cleanUp() throws IOException {
        if (copy != null) {
            TestData.delete(copy);
        }
    }

    @Test
    void allJsonFilesLoadAndValidate() {
        Catalog catalog = TestData.catalog();
        assertEquals(5, catalog.getPlayers().size());
        assertEquals("Demon King", catalog.getBoss().getName());
        assertFalse(catalog.getRegularMobs().isEmpty());
        assertNotNull(catalog.weapon("DiamondSword"));
        for (Event event : catalog.getEvents()) {
            assertTrue(EventEffect.KNOWN_EFFECTS.contains(event.getEffect().getName()), event.getName());
        }
        for (int code = 1; code <= 5; code++) {
            Player player = catalog.newPlayer(code);
            assertNotNull(player, "difficulty " + code);
            assertFalse(player.getWeapons().isEmpty());
            assertEquals(player.getHealth(), player.getMaxHealth());
        }
    }

    @Test
    void filesAreReadSortedByName() {
        Catalog catalog = TestData.catalog();
        for (int i = 0; i < catalog.getPlayers().size(); i++) {
            assertEquals(i + 1, catalog.getPlayers().get(i).getDifficultyCode());
        }
    }

    @Test
    void mobMaxHealthIsDerivedFromHealth() {
        for (MobEntity mob : TestData.catalog().getMobs()) {
            assertEquals(mob.getHealth(), mob.getMaxHealth(), mob.getName());
        }
    }

    @Test
    void accessByNameReturnsCopies() {
        Catalog catalog = TestData.catalog();
        Weapon first = catalog.weapon("Sword");
        first.wear(50);
        assertEquals(100, catalog.weapon("Sword").getDurability());
    }

    @Test
    void unknownNameGivesClearError() {
        DataException e = assertThrows(DataException.class, () -> TestData.catalog().weapon("Laser"));
        assertTrue(e.getMessage().contains("Laser"));
    }

    @Test
    void unknownReferencesAreReportedTogether() throws IOException {
        copy = TestData.copyData();
        TestData.replace(copy.resolve("mobs/zombie.json"), "Stone Axe", "Stone Axxe");
        TestData.replace(copy.resolve("locations/forest.json"), "\"ambush\"", "\"ambsh\"");
        TestData.replace(copy.resolve("events/ambush.json"), "lose_health", "lose_helth");
        TestData.replace(copy.resolve("initialPlayer/3_DoOrDie.json"), "\"Sword\"", "\"Swrd\"");

        DataException e = assertThrows(DataException.class, () -> Catalog.load(copy.toFile()));
        assertTrue(e.getMessage().contains("Stone Axxe"), e.getMessage());
        assertTrue(e.getMessage().contains("ambsh"), e.getMessage());
        assertTrue(e.getMessage().contains("lose_helth"), e.getMessage());
        assertTrue(e.getMessage().contains("Swrd"), e.getMessage());
    }

    @Test
    void typoInFieldNameFailsWithFileName() throws IOException {
        copy = TestData.copyData();
        TestData.replace(copy.resolve("weapons/bow.json"), "\"damage\"", "\"damgae\"");
        DataException e = assertThrows(DataException.class, () -> Catalog.load(copy.toFile()));
        assertTrue(e.getMessage().contains("bow.json"), e.getMessage());
        assertTrue(e.getMessage().contains("damgae"), e.getMessage());
    }

    @Test
    void missingBossIsReported() throws IOException {
        copy = TestData.copyData();
        Files.delete(copy.resolve("mobs/demon_king.json"));
        DataException e = assertThrows(DataException.class, () -> Catalog.load(copy.toFile()));
        assertTrue(e.getMessage().contains("boss"), e.getMessage());
    }

    @Test
    void missingFolderIsReported() {
        DataException e = assertThrows(DataException.class, () -> Catalog.load(Path.of("does-not-exist").toFile()));
        assertTrue(e.getMessage().contains("does-not-exist"), e.getMessage());
    }
}
