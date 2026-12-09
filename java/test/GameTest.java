import Entities.Catalog;
import Service.Console;
import Service.GameOptions;
import Service.GameOutcome;
import Service.Instance;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class GameTest {
    private final Catalog catalog = TestData.catalog();

    private String play(GameOptions options, String input) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        PrintStream out = new PrintStream(bytes, true, StandardCharsets.UTF_8);
        Console console = new Console(new ByteArrayInputStream(input.getBytes(StandardCharsets.UTF_8)), out);
        Instance instance = new Instance(catalog, options, console, out);
        instance.run();
        instance.printSummary();
        return bytes.toString(StandardCharsets.UTF_8);
    }

    @Test
    void sameSeedGivesSameGame() {
        GameOptions options = new GameOptions(42L, 0, 3, "Repro", 200);
        String first = play(options, "");
        String second = play(options, "");
        assertEquals(first, second);
        assertTrue(first.contains("Result:"));
    }

    @Test
    void differentSeedsGiveDifferentGames() {
        assertNotEquals(play(new GameOptions(1L, 0, 3, "A", 50), ""),
                play(new GameOptions(2L, 0, 3, "A", 50), ""));
    }

    @Test
    void turnLimitEndsTheGame() {
        Instance instance = new Instance(catalog, new GameOptions(1L, 0, 3, "T", 3),
                new Console(new ByteArrayInputStream(new byte[0]), System.out),
                new PrintStream(java.io.OutputStream.nullOutputStream()));
        GameOutcome outcome = instance.run();
        assertTrue(outcome == GameOutcome.TURN_LIMIT || instance.getTurn() <= 3);
        assertTrue(instance.getTurn() <= 3);
    }

    @Test
    void consoleInputChoosesDifficultyAndName() {
        String output = play(new GameOptions(5L, 0, null, null, 5), "abc\n2\nAnna\n");
        assertTrue(output.contains("Please enter a number"), output);
        assertTrue(output.contains("Name:         Anna"), output);
        assertTrue(output.contains("Don't hurt me"), output);
    }

    @Test
    void endOfInputUsesDefaults() {
        String output = play(new GameOptions(5L, 0, null, null, 5), "");
        assertTrue(output.contains("Do or die"), output);
        assertTrue(output.contains("Name:         Hero"), output);
    }

    @Test
    void endOfInputNeverLoops() {
        String output = play(new GameOptions(5L, 0, null, null, 3), "7\n");
        assertTrue(output.contains("Unknown difficulty"), output);
        assertTrue(output.contains("Do or die"), output);
    }

    @Test
    void summaryHasAllFields() {
        String output = play(new GameOptions(1L, 0, 3, "Test", 200), "");
        for (String field : new String[] {"Result:", "Name:", "Difficulty:", "Turns:", "Level:",
                "Kills:", "Deaths:", "Loot:"}) {
            assertTrue(output.contains(field), field);
        }
        assertTrue(output.matches("(?s).*\\[Turn 1] Lv 1 \\| HP \\d+/\\d+ \\| .*"), "status line");
    }
}
