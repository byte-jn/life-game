import Service.GameOptions;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class MainTest {
    @Test
    void defaults() {
        GameOptions options = Main.parse(new String[0]);
        assertNull(options.seed());
        assertEquals(300, options.delayMs());
        assertNull(options.difficulty());
        assertNull(options.name());
        assertEquals(0, options.maxTurns());
    }

    @Test
    void allOptions() {
        GameOptions options = Main.parse(new String[] {"--seed", "7", "--delay", "0", "--difficulty", "4",
                "--name", "Max", "--max-turns", "99"});
        assertEquals(7L, options.seed());
        assertEquals(0, options.delayMs());
        assertEquals(4, options.difficulty());
        assertEquals("Max", options.name());
        assertEquals(99, options.maxTurns());
    }

    @Test
    void helpReturnsNull() {
        assertNull(Main.parse(new String[] {"--seed", "1", "--help"}));
    }

    @Test
    void invalidOptions() {
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--seed"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--seed", "x"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--delay", "-5"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--fast"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--difficulty", "4294967299"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--max-turns", "4294967296"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--difficulty", "0"}));
        assertThrows(IllegalArgumentException.class, () -> Main.parse(new String[] {"--name", "--delay", "0"}));
    }
}
