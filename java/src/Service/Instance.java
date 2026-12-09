package Service;

import Entities.Catalog;
import Entities.Event;
import Entities.Item;
import Entities.Location;
import Entities.MobEntity;
import Entities.Player;

import java.io.PrintStream;
import java.util.List;
import java.util.Random;

/** One game: the turn loop. All random numbers come from {@link #random}. */
public class Instance {
    public static final String TREASURE_GROUP = "treasure";

    private final Catalog catalog;
    private final GameOptions options;
    private final Console console;
    private final PrintStream out;
    private final Random random;
    private final Effects effects;
    private final Battle battle;
    private Player player;
    private Location location;
    private int turn;
    private GameOutcome outcome;
    /** Kills needed before the boss appears; grows after a lost boss fight. */
    private int bossKillsNeeded = Rules.BOSS_AFTER_KILLS;

    public Instance(Catalog catalog, GameOptions options, Console console, PrintStream out) {
        this.catalog = catalog;
        this.options = options;
        this.console = console;
        this.out = out;
        this.random = options.seed() == null ? new Random() : new Random(options.seed());
        this.effects = new Effects(catalog, random, out);
        this.battle = new Battle(catalog, random, out);
    }

    /** Plays until the game ends. */
    public GameOutcome run() {
        choosePlayerDifficulty();
        configurePlayerName();
        out.println(player.getName() + " sets out on difficulty \"" + player.getDifficultySlogan() + "\".");
        while (outcome == null) {
            if (options.maxTurns() > 0 && turn >= options.maxTurns()) {
                outcome = GameOutcome.TURN_LIMIT;
                break;
            }
            playTurn();
            pause();
        }
        return outcome;
    }

    void playTurn() {
        turn++;
        out.println();
        out.println("--- Turn " + turn + " ---");
        wanderAround();
        if (!checkDeath()) {
            return;
        }
        if (random.nextDouble() < Rules.ENCOUNTER_CHANCE) {
            encounter();
            if (outcome != null || !checkDeath()) {
                return;
            }
        }
        player.heal(Effects.regeneration(player, location.getName()));
        out.println(statusLine());
    }

    /** Lets the user choose the difficulty (or uses --difficulty). */
    public void choosePlayerDifficulty() {
        if (options.difficulty() != null) {
            player = catalog.newPlayer(options.difficulty());
            if (player == null) {
                throw new IllegalArgumentException("Unknown difficulty " + options.difficulty());
            }
            return;
        }
        while (true) {
            StringBuilder message = new StringBuilder("Choose one of the difficulties:\n");
            for (Player template : catalog.getPlayers()) {
                message.append(" ").append(template.getDifficultyCode()).append(" - ")
                        .append(template.getDifficultySlogan()).append(" (")
                        .append(template.getDifficulty()).append(")\n");
            }
            Integer difficulty = console.readInt(message.toString());
            if (difficulty == null) {
                difficulty = Catalog.DEFAULT_DIFFICULTY;
                out.println("No input, using difficulty " + difficulty);
                player = catalog.newPlayer(difficulty);
                return;
            }
            player = catalog.newPlayer(difficulty);
            if (player != null) {
                return;
            }
            out.println("Unknown difficulty, try again");
        }
    }

    /** Name from --name, else from the difficulty, else asked. */
    public void configurePlayerName() {
        if (options.name() != null && !options.name().isBlank()) {
            player.setName(options.name());
            return;
        }
        if (player.getName() != null && !player.getName().isEmpty()) {
            return;
        }
        String name = console.readLine("How would you like to be known under: ");
        player.setName(name == null || name.isEmpty() ? "Hero" : name);
    }

    private void wanderAround() {
        List<Location> locations = catalog.getLocations();
        location = locations.get(random.nextInt(locations.size()));
        out.println(player.getName() + " arrives at the " + location.getName() + ". " + location.getDescription());
        List<String> possibleEvents = location.getPossibleEvents();
        if (possibleEvents.isEmpty() || random.nextDouble() >= Rules.EVENT_CHANCE) {
            out.println("Nothing happens here.");
            return;
        }
        Event event = catalog.event(possibleEvents.get(random.nextInt(possibleEvents.size())));
        out.println(event.getDescription());
        effects.apply(event.getEffect(), player);
    }

    private void encounter() {
        MobEntity template;
        if (player.getKills() >= bossKillsNeeded) {
            template = catalog.getBoss();
            out.println("The sky turns black. The " + template.getName() + " blocks the way!");
        } else {
            List<MobEntity> mobs = catalog.getRegularMobs();
            template = mobs.get(random.nextInt(mobs.size()));
        }
        MobEntity mob = template.spawn(catalog, player.getLevel());
        Battle.Result result = battle.fight(player, mob);
        if (result.outcome() != Battle.Outcome.WON) {
            if (mob.isBoss()) {
                bossKillsNeeded = player.getKills() + Rules.KILLS_PER_LEVEL;
                out.println("The " + mob.getName() + " laughs and vanishes. He will return when "
                        + player.getName() + " has grown stronger.");
            }
            return;
        }
        if (mob.isBoss()) {
            player.addKill();
            outcome = GameOutcome.VICTORY;
            out.println("The " + mob.getName() + " falls. The land is free, and songs about "
                    + player.getName() + " will be sung for ages.");
            return;
        }
        dropLoot(template);
        if (player.addKill()) {
            out.println("Level up! " + player.getName() + " is now level " + player.getLevel()
                    + " (max HP " + player.getMaxHealth() + ").");
        }
    }

    /** With DROP_CHANCE the mob leaves its weapon (a fresh copy). */
    private void dropLoot(MobEntity template) {
        if (template.getWeaponNames().isEmpty() || random.nextDouble() >= Rules.DROP_CHANCE) {
            return;
        }
        String weaponName = template.getWeaponNames().get(random.nextInt(template.getWeaponNames().size()));
        if (Catalog.FALLBACK_WEAPON.equals(weaponName)) {
            return;
        }
        player.addWeapon(catalog.weapon(weaponName));
        out.println(template.getName() + " dropped " + weaponName + ". "
                + player.getName() + " now wields " + player.getPrimaryWeapon().getName() + ".");
    }

    /** @return false if the game is over */
    private boolean checkDeath() {
        switch (player.checkDeath()) {
            case TOTEM -> out.println("The Totem Of Undying shatters. " + player.getName() + " rises with full health!");
            case RESPAWN -> out.println(player.getName() + " died and respawns with half health"
                    + (player.respawnsLeft() < 0 ? "." : " (" + player.respawnsLeft() + " respawns left)."));
            case DEAD -> {
                outcome = GameOutcome.DEFEAT;
                out.println(player.getName() + " died. There is no coming back. The darkness wins.");
            }
            default -> { }
        }
        return player.isAlive();
    }

    /** Number of treasure items (group "treasure"). */
    public int lootCount() {
        int loot = 0;
        for (Item item : player.getItems()) {
            if (TREASURE_GROUP.equals(item.getGroup())) {
                loot += item.getCount();
            }
        }
        return loot;
    }

    /** Full report at the end of the game. */
    public String summary() {
        String line = "=".repeat(44);
        return String.join(System.lineSeparator(),
                line,
                "Result:       " + (outcome == null ? "-" : outcome.text()),
                "Name:         " + player.getName(),
                "Difficulty:   " + player.getDifficultySlogan() + " (" + player.getDifficulty() + ")",
                "Turns:        " + turn,
                "Level:        " + player.getLevel(),
                "Kills:        " + player.getKills(),
                "Deaths:       " + player.getDeaths(),
                "Loot:         " + lootCount(),
                "HP:           " + player.getHealth() + "/" + player.getMaxHealth(),
                "Weapon:       " + player.getPrimaryWeapon(),
                "Weapons:      " + listOrNone(player.getWeapons()),
                "Enchantments: " + listOrNone(player.getEnchantments()),
                "Items:        " + listOrNone(player.getItems()),
                "Infos:        " + listOrNone(player.getInfos()),
                line);
    }

    private static String listOrNone(List<?> list) {
        return list.isEmpty() ? "-" : list.toString().substring(1, list.toString().length() - 1);
    }

    public void printSummary() {
        out.println();
        out.println(summary());
    }

    public String statusLine() {
        return String.format("[Turn %d] Lv %d | HP %d/%d | %s | Kills %d | Deaths %d | Loot %d",
                turn, player.getLevel(), player.getHealth(), player.getMaxHealth(),
                player.getPrimaryWeapon(), player.getKills(), player.getDeaths(), lootCount());
    }

    private void pause() {
        if (options.delayMs() <= 0) {
            return;
        }
        try {
            Thread.sleep(options.delayMs());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public Player getPlayer() {
        return player;
    }

    public GameOutcome getOutcome() {
        return outcome;
    }

    public int getTurn() {
        return turn;
    }
}
