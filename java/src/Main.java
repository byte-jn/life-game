import Entities.Catalog;
import Service.Console;
import Service.DataException;
import Service.GameOptions;
import Service.Instance;

/** Entry point. Start from the java/ folder, the data is read from resources/data. */
public class Main {
    static final String USAGE = """
            Usage: java -cp "out:lib/*" Main [options]

            life-game is an auto-battler: choose a difficulty and watch the hero.

            Options:
              --seed N         random seed, the same seed replays the same game
              --delay MS       pause after each turn in milliseconds (default 300)
              --difficulty N   difficulty code 1-5, skips the question
              --name X         hero name, skips the question
              --max-turns N    end the game after N turns (default: no limit)
              --help           show this help
            """;

    public static void main(String[] args) {
        GameOptions options;
        try {
            options = parse(args);
        } catch (IllegalArgumentException e) {
            System.err.println("Error: " + e.getMessage());
            System.err.println("Use --help for the list of options.");
            System.exit(1);
            return;
        }
        if (options == null) {
            System.out.print(USAGE);
            return;
        }
        try {
            Instance instance = new Instance(Catalog.load(), options, new Console(), System.out);
            instance.run();
            instance.printSummary();
        } catch (DataException | IllegalArgumentException e) {
            System.err.println("Error: " + e.getMessage());
            System.exit(1);
        }
    }

    /** @return the options, or null if --help was given */
    static GameOptions parse(String[] args) {
        Long seed = null;
        long delay = GameOptions.DEFAULT_DELAY_MS;
        Integer difficulty = null;
        String name = null;
        int maxTurns = 0;
        for (int i = 0; i < args.length; i++) {
            String arg = args[i];
            switch (arg) {
                case "--help", "-h" -> {
                    return null;
                }
                case "--seed" -> seed = parseLong(arg, value(args, ++i, arg));
                case "--delay" -> delay = atLeast(arg, parseLong(arg, value(args, ++i, arg)), 0);
                case "--difficulty" -> difficulty = parseInt(arg, value(args, ++i, arg), 1);
                case "--name" -> name = value(args, ++i, arg);
                case "--max-turns" -> maxTurns = parseInt(arg, value(args, ++i, arg), 0);
                default -> throw new IllegalArgumentException("Unknown option " + arg);
            }
        }
        return new GameOptions(seed, delay, difficulty, name, maxTurns);
    }

    private static String value(String[] args, int index, String option) {
        if (index >= args.length || args[index].startsWith("--")) {
            throw new IllegalArgumentException(option + " needs a value");
        }
        return args[index];
    }

    private static int parseInt(String option, String value, int min) {
        long number = atLeast(option, parseLong(option, value), min);
        if (number > Integer.MAX_VALUE) {
            throw new IllegalArgumentException(option + " is too large: " + value);
        }
        return (int) number;
    }

    private static long parseLong(String option, String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(option + " expects a number, got '" + value + "'");
        }
    }

    private static long atLeast(String option, long value, long min) {
        if (value < min) {
            throw new IllegalArgumentException(option + " must be at least " + min);
        }
        return value;
    }
}
