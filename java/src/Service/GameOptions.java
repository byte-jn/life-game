package Service;

/**
 * Settings of one game.
 * @param seed       random seed, null for a random game
 * @param delayMs    pause after each turn in milliseconds
 * @param difficulty difficulty code, null to ask
 * @param name       hero name, null to use the difficulty's name or ask
 * @param maxTurns   turn limit, 0 for no limit
 */
public record GameOptions(Long seed, long delayMs, Integer difficulty, String name, int maxTurns) {
    public static final long DEFAULT_DELAY_MS = 300;

    public static GameOptions defaults() {
        return new GameOptions(null, DEFAULT_DELAY_MS, null, null, 0);
    }
}
