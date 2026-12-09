import Entities.Catalog;
import Service.Console;
import Service.GameOptions;
import Service.GameOutcome;
import Service.Instance;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.util.EnumMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Plays RUNS games per difficulty with --delay 0 and fixed seeds 1..RUNS and
 * checks the balance targets. Run as main to print the table.
 */
public class Simulation {
    static final int RUNS = 200;
    static final int MAX_TURNS = 200;

    /** Win rate in percent for the difficulty. */
    static double winRate(Catalog catalog, int difficulty) {
        return play(catalog, difficulty).getOrDefault(GameOutcome.VICTORY, 0) * 100.0 / RUNS;
    }

    static long totalTurns;
    static long totalDeaths;

    static Map<GameOutcome, Integer> play(Catalog catalog, int difficulty) {
        return play(catalog, difficulty, 1);
    }

    static Map<GameOutcome, Integer> play(Catalog catalog, int difficulty, long firstSeed) {
        PrintStream silent = new PrintStream(OutputStream.nullOutputStream());
        Map<GameOutcome, Integer> outcomes = new EnumMap<>(GameOutcome.class);
        totalTurns = 0;
        totalDeaths = 0;
        for (long seed = firstSeed; seed < firstSeed + RUNS; seed++) {
            GameOptions options = new GameOptions(seed, 0, difficulty, "Sim", MAX_TURNS);
            Console console = new Console(new ByteArrayInputStream(new byte[0]), silent);
            Instance instance = new Instance(catalog, options, console, silent);
            GameOutcome outcome = instance.run();
            totalTurns += instance.getTurn();
            totalDeaths += instance.getPlayer().getDeaths();
            outcomes.merge(outcome, 1, Integer::sum);
        }
        return outcomes;
    }

    @Test
    void balanceTargets() {
        Catalog catalog = Catalog.load();
        double daddy = winRate(catalog, 1);
        double dontHurt = winRate(catalog, 2);
        double doOrDie = winRate(catalog, 3);
        double terror = winRate(catalog, 4);
        double meinLeben = winRate(catalog, 5);
        String table = String.format("win rates: 1=%.1f 2=%.1f 3=%.1f 4=%.1f 5=%.1f",
                daddy, dontHurt, doOrDie, terror, meinLeben);
        System.out.println(table);
        assertTrue(daddy >= 95, "Can I play, Daddy? almost always won: " + table);
        assertTrue(dontHurt >= 90, "Don't hurt me almost always won: " + table);
        assertTrue(doOrDie >= 55 && doOrDie < 90, "Do or die mostly won: " + table);
        assertTrue(terror >= 5 && terror <= 35, "Call me Terror rarely won: " + table);
        assertTrue(meinLeben <= 5, "Mein Leben hardly ever won: " + table);
    }

    public static void main(String[] args) {
        Catalog catalog = Catalog.load();
        long firstSeed = args.length > 0 ? Long.parseLong(args[0]) : 1;
        System.out.println("| Difficulty | Wins | Defeats | Turn limit | Win rate | Avg turns | Avg deaths |");
        System.out.println("|---|---|---|---|---|---|---|");
        for (var template : catalog.getPlayers()) {
            Map<GameOutcome, Integer> o = play(catalog, template.getDifficultyCode(), firstSeed);
            int wins = o.getOrDefault(GameOutcome.VICTORY, 0);
            System.out.printf("| %d %s | %d | %d | %d | %.1f %% | %.0f | %.1f |%n", template.getDifficultyCode(),
                    template.getDifficultySlogan(), wins, o.getOrDefault(GameOutcome.DEFEAT, 0),
                    o.getOrDefault(GameOutcome.TURN_LIMIT, 0), wins * 100.0 / RUNS,
                    totalTurns / (double) RUNS, totalDeaths / (double) RUNS);
        }
    }
}
