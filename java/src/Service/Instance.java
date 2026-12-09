package Service;

import Entities.*;

import java.util.List;
import java.util.Random;

public class Instance {
    private final Catalog catalog;
    private final Console console = new Console();
    private final Random random = new Random();
    private final Effects effects;
    private Player player;

    public Instance() {
        catalog = Catalog.load();
        effects = new Effects(catalog, random);
    }

    public void printPlayerInfo() {
        System.out.println("HP " + player.getHealth() + "/" + player.getMaxHealth()
                + " | " + player.getPrimaryWeapon() + " | items " + player.getItems());
    }

    /** Lets the user choose the difficulty. */
    public void choosePlayerDifficulty() {
        while (true) {
            StringBuilder message = new StringBuilder("Choose one of the difficulties:\n");
            for (Player template : catalog.getPlayers()) {
                message.append(" ").append(template.getDifficultyCode()).append(" - ")
                        .append(template.getDifficultySlogan()).append(" (")
                        .append(template.getDifficulty()).append(")\n");
            }
            Integer difficulty = console.readInt(message.toString());
            if (difficulty == null) {
                difficulty = 3;
                System.out.println("No input, using difficulty " + difficulty);
            }
            player = catalog.newPlayer(difficulty);
            if (player != null) {
                return;
            }
            System.out.println("Unknown difficulty, try again");
        }
    }

    /** Asks for the name unless the difficulty already defines one. */
    public void configurePlayerName() {
        if (player.getName() != null && !player.getName().isEmpty()) {
            player.configure();
            return;
        }
        String name = console.readLine("How would you like to be known under: ");
        player.configure(name == null || name.isEmpty() ? "Hero" : name);
    }

    public void wanderAround() {
        List<Location> locations = catalog.getLocations();
        Location location = locations.get(random.nextInt(locations.size()));
        System.out.println("You wander around and arrive at " + location.getName() + ".");
        System.out.println(location.getDescription());
        processEvent(location.getPossibleEvents());
    }

    private void processEvent(List<String> possibleEvents) {
        if (possibleEvents.isEmpty() || random.nextDouble() >= Rules.EVENT_CHANCE) {
            System.out.println("Nothing happens here.");
            return;
        }
        Event event = catalog.event(possibleEvents.get(random.nextInt(possibleEvents.size())));
        System.out.println(event.getDescription());
        effects.apply(event.getEffect(), player);
    }

    public boolean playerAlive() {
        switch (player.checkDeath()) {
            case TOTEM -> System.out.println("The Totem Of Undying shatters. " + player.getName() + " rises with full health!");
            case RESPAWN -> System.out.println(player.getName() + " died and respawns with half health.");
            case DEAD -> System.out.println(player.getName() + " died. There is no coming back.");
            default -> { }
        }
        return player.isAlive();
    }
}
