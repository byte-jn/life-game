package Service;

/** How a game ended. */
public enum GameOutcome {
    VICTORY("Victory - the final boss is defeated"),
    DEFEAT("Defeat - the hero is dead for good"),
    TURN_LIMIT("Turn limit reached - the journey ends here");

    private final String text;

    GameOutcome(String text) {
        this.text = text;
    }

    public String text() {
        return text;
    }
}
