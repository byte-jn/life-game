//! One game: the turn loop. All random numbers come from one [`StdRng`].

use std::io::Write;
use std::thread;
use std::time::Duration;

use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};

use crate::battle::{self, Outcome};
use crate::catalog::Catalog;
use crate::console::Console;
use crate::effects;
use crate::error::{GameError, Result};
use crate::model::{list_or_none, DeathOutcome, Location, Mob, Player};
use crate::rules;

/// Settings of one game.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GameOptions {
    /// Random seed, `None` for a random game.
    pub seed: Option<i64>,
    /// Pause after each turn in milliseconds.
    pub delay_ms: u64,
    /// Difficulty code, `None` to ask.
    pub difficulty: Option<i32>,
    /// Hero name, `None` to use the difficulty's name or ask.
    pub name: Option<String>,
    /// Turn limit, 0 for no limit.
    pub max_turns: u32,
}

impl Default for GameOptions {
    fn default() -> Self {
        GameOptions {
            seed: None,
            delay_ms: rules::DEFAULT_DELAY_MS,
            difficulty: None,
            name: None,
            max_turns: 0,
        }
    }
}

/// How a game ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum GameOutcome {
    Victory,
    Defeat,
    TurnLimit,
}

impl GameOutcome {
    /// Text for the summary.
    pub fn text(self) -> &'static str {
        match self {
            GameOutcome::Victory => "Victory - the final boss is defeated",
            GameOutcome::Defeat => "Defeat - the hero is dead for good",
            GameOutcome::TurnLimit => "Turn limit reached - the journey ends here",
        }
    }
}

/// State of one game.
pub struct Game<'a, W: Write> {
    catalog: &'a Catalog,
    options: GameOptions,
    console: Console,
    out: W,
    rng: StdRng,
    player: Player,
    location: Option<&'a Location>,
    turn: u32,
    outcome: Option<GameOutcome>,
    /// Kills needed before the boss appears; grows after a lost boss fight.
    boss_kills_needed: u32,
}

impl<'a, W: Write> Game<'a, W> {
    /// Creates the game: chooses the difficulty and the hero name (from the
    /// options or asked on the console).
    pub fn new(
        catalog: &'a Catalog,
        options: GameOptions,
        mut console: Console,
        mut out: W,
    ) -> Result<Self> {
        let rng = match options.seed {
            // the bits of the signed seed, so negative seeds work too
            Some(seed) => StdRng::seed_from_u64(seed as u64),
            None => StdRng::from_os_rng(),
        };
        let mut player = choose_difficulty(catalog, &options, &mut console, &mut out)?;
        configure_name(&mut player, &options, &mut console, &mut out)?;
        Ok(Game {
            catalog,
            options,
            console,
            out,
            rng,
            player,
            location: None,
            turn: 0,
            outcome: None,
            boss_kills_needed: rules::BOSS_AFTER_KILLS,
        })
    }

    /// Plays until the game ends.
    pub fn run(&mut self) -> Result<GameOutcome> {
        writeln!(
            self.out,
            "{} sets out on difficulty \"{}\".",
            self.player.name, self.player.difficulty_slogan
        )?;
        loop {
            if let Some(outcome) = self.outcome {
                return Ok(outcome);
            }
            if self.options.max_turns > 0 && self.turn >= self.options.max_turns {
                self.outcome = Some(GameOutcome::TurnLimit);
                continue;
            }
            self.play_turn()?;
            self.out.flush()?;
            self.pause();
        }
    }

    /// Plays one turn: wander, event, encounter, regeneration.
    pub fn play_turn(&mut self) -> Result<()> {
        self.turn += 1;
        writeln!(self.out)?;
        writeln!(self.out, "--- Turn {} ---", self.turn)?;
        let location = self.wander_around()?;
        if !self.check_death()? {
            return Ok(());
        }
        if self.rng.random::<f64>() < rules::ENCOUNTER_CHANCE {
            self.encounter()?;
            if self.outcome.is_some() || !self.check_death()? {
                return Ok(());
            }
        }
        let regeneration = effects::regeneration(&self.player, &location.name);
        self.player.heal(regeneration);
        writeln!(self.out, "{}", self.status_line())?;
        Ok(())
    }

    fn wander_around(&mut self) -> Result<&'a Location> {
        let locations = self.catalog.locations();
        let location = &locations[self.rng.random_range(0..locations.len())];
        self.location = Some(location);
        writeln!(
            self.out,
            "{} arrives at the {}. {}",
            self.player.name, location.name, location.description
        )?;
        let events = &location.possible_events;
        if events.is_empty() || self.rng.random::<f64>() >= rules::EVENT_CHANCE {
            writeln!(self.out, "Nothing happens here.")?;
            return Ok(location);
        }
        let name = &events[self.rng.random_range(0..events.len())];
        // validated by the catalog: every possible event exists
        if let Some(event) = self.catalog.event(name) {
            writeln!(self.out, "{}", event.description)?;
            effects::apply(
                &event.effect,
                &mut self.player,
                self.catalog,
                &mut self.rng,
                &mut self.out,
            )?;
        }
        Ok(location)
    }

    fn encounter(&mut self) -> Result<()> {
        let template: &Mob = if self.player.kills >= self.boss_kills_needed {
            let boss = self.catalog.boss();
            writeln!(
                self.out,
                "The sky turns black. The {} blocks the way!",
                boss.name
            )?;
            boss
        } else {
            let mobs = self.catalog.regular_mobs();
            mobs[self.rng.random_range(0..mobs.len())]
        };
        let mut mob = template.spawn(self.player.level);
        let result = battle::fight(
            &mut self.player,
            &mut mob,
            self.catalog,
            &mut self.rng,
            &mut self.out,
        )?;
        if result.outcome != Outcome::Won {
            if mob.boss {
                self.boss_kills_needed = self.player.kills + rules::KILLS_PER_LEVEL;
                writeln!(
                    self.out,
                    "The {} laughs and vanishes. He will return when {} has grown stronger.",
                    mob.name, self.player.name
                )?;
            }
            return Ok(());
        }
        if mob.boss {
            self.player.add_kill();
            self.outcome = Some(GameOutcome::Victory);
            writeln!(
                self.out,
                "The {} falls. The land is free, and songs about {} will be sung for ages.",
                mob.name, self.player.name
            )?;
            return Ok(());
        }
        self.drop_loot(template)?;
        if self.player.add_kill() {
            writeln!(
                self.out,
                "Level up! {} is now level {} (max HP {}).",
                self.player.name, self.player.level, self.player.max_health
            )?;
        }
        Ok(())
    }

    /// With DROP_CHANCE the mob leaves its weapon (a fresh copy).
    fn drop_loot(&mut self, template: &Mob) -> Result<()> {
        let names = &template.weapon_names;
        if names.is_empty() || self.rng.random::<f64>() >= rules::DROP_CHANCE {
            return Ok(());
        }
        let name = &names[self.rng.random_range(0..names.len())];
        if name == rules::FALLBACK_WEAPON {
            return Ok(());
        }
        if let Some(weapon) = self.catalog.weapon(name) {
            self.player.add_weapon(weapon);
            writeln!(
                self.out,
                "{} dropped {}. {} now wields {}.",
                template.name,
                name,
                self.player.name,
                self.player.primary_weapon().name
            )?;
        }
        Ok(())
    }

    /// Returns false if the game is over.
    fn check_death(&mut self) -> Result<bool> {
        let outcome = self.player.check_death();
        let name = &self.player.name;
        match outcome {
            DeathOutcome::Totem => writeln!(
                self.out,
                "The Totem Of Undying shatters. {name} rises with full health!"
            )?,
            DeathOutcome::Respawn => {
                let left = match self.player.respawns_left() {
                    None => ".".to_string(),
                    Some(left) => format!(" ({left} respawns left)."),
                };
                writeln!(self.out, "{name} died and respawns with half health{left}")?;
            }
            DeathOutcome::Dead => {
                self.outcome = Some(GameOutcome::Defeat);
                writeln!(
                    self.out,
                    "{name} died. There is no coming back. The darkness wins."
                )?;
            }
            DeathOutcome::Alive => {}
        }
        Ok(self.player.is_alive())
    }

    /// Status line printed after each turn.
    pub fn status_line(&self) -> String {
        let p = &self.player;
        format!(
            "[Turn {}] Lv {} | HP {}/{} | {} | Kills {} | Deaths {} | Loot {}",
            self.turn,
            p.level,
            p.health,
            p.max_health,
            p.primary_weapon(),
            p.kills,
            p.deaths,
            p.loot_count()
        )
    }

    /// Full report at the end of the game.
    pub fn summary(&self) -> String {
        let p = &self.player;
        let line = "=".repeat(44);
        [
            line.clone(),
            format!(
                "Result:       {}",
                self.outcome.map_or("-", GameOutcome::text)
            ),
            format!("Name:         {}", p.name),
            format!("Difficulty:   {} ({})", p.difficulty_slogan, p.difficulty),
            format!("Turns:        {}", self.turn),
            format!("Level:        {}", p.level),
            format!("Kills:        {}", p.kills),
            format!("Deaths:       {}", p.deaths),
            format!("Loot:         {}", p.loot_count()),
            format!("HP:           {}/{}", p.health, p.max_health),
            format!("Weapon:       {}", p.primary_weapon()),
            format!("Weapons:      {}", list_or_none(&p.weapons)),
            format!("Enchantments: {}", list_or_none(&p.enchantments)),
            format!("Items:        {}", list_or_none(&p.items)),
            format!("Infos:        {}", list_or_none(&p.infos)),
            line,
        ]
        .join("\n")
    }

    /// Prints an empty line and the summary.
    pub fn print_summary(&mut self) -> Result<()> {
        let summary = self.summary();
        writeln!(self.out)?;
        writeln!(self.out, "{summary}")?;
        self.out.flush()?;
        Ok(())
    }

    fn pause(&self) {
        if self.options.delay_ms > 0 {
            thread::sleep(Duration::from_millis(self.options.delay_ms));
        }
    }

    pub fn player(&self) -> &Player {
        &self.player
    }

    pub fn outcome(&self) -> Option<GameOutcome> {
        self.outcome
    }

    pub fn turn(&self) -> u32 {
        self.turn
    }

    /// The location of the current turn.
    pub fn location(&self) -> Option<&Location> {
        self.location
    }

    /// The console the game reads from.
    pub fn console(&self) -> &Console {
        &self.console
    }

    /// Gives back the output (e.g. a `Vec<u8>` in tests).
    pub fn into_output(self) -> W {
        self.out
    }
}

/// Uses --difficulty, else asks until a known difficulty is chosen.
fn choose_difficulty(
    catalog: &Catalog,
    options: &GameOptions,
    console: &mut Console,
    out: &mut impl Write,
) -> Result<Player> {
    if let Some(code) = options.difficulty {
        return catalog
            .new_player(code)
            .ok_or(GameError::UnknownDifficulty(code));
    }
    let mut message = String::from("Choose one of the difficulties:\n");
    for template in catalog.players() {
        message.push_str(&format!(
            " {} - {} ({})\n",
            template.difficulty_code, template.difficulty_slogan, template.difficulty
        ));
    }
    loop {
        let Some(code) = console.read_int(&message, out)? else {
            let code = rules::DEFAULT_DIFFICULTY;
            writeln!(out, "No input, using difficulty {code}")?;
            // the catalog validation makes sure the default difficulty exists
            return catalog
                .new_player(code)
                .ok_or(GameError::UnknownDifficulty(code));
        };
        if let Some(player) = catalog.new_player(code) {
            return Ok(player);
        }
        writeln!(out, "Unknown difficulty, try again")?;
    }
}

/// Name from --name, else from the difficulty, else asked.
fn configure_name(
    player: &mut Player,
    options: &GameOptions,
    console: &mut Console,
    out: &mut impl Write,
) -> Result<()> {
    if let Some(name) = options.name.as_deref().filter(|n| !n.trim().is_empty()) {
        player.set_name(name);
        return Ok(());
    }
    if !player.name.is_empty() {
        return Ok(());
    }
    let name = console.read_line("How would you like to be known under: ", out)?;
    let name = name
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| rules::DEFAULT_NAME.to_string());
    player.set_name(&name);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::CatalogData;

    fn catalog() -> Catalog {
        let mut data = CatalogData::default();
        let files = [
            (
                "weapons",
                r#"{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}"#,
            ),
            (
                "weapons",
                r#"{"name": "Sword", "durability": 100, "damage": 10, "coolDown": 1.2}"#,
            ),
            (
                "mobs",
                r#"{"name": "chicken", "health": 30, "weapon": ["Sword"]}"#,
            ),
            (
                "mobs",
                r#"{"name": "Demon King", "health": 60, "boss": true}"#,
            ),
            (
                "events",
                r#"{"name": "spring", "description": "Water.", "effect": {"name": "heal", "value": 10}}"#,
            ),
            (
                "locations",
                r#"{"name": "village", "description": "Houses.", "possibleEvents": ["spring"]}"#,
            ),
            (
                "initialPlayer",
                r#"{"difficultySlogan": "Easy", "difficulty": "easy", "difficultyCode": 1, "name": "Baby", "health": 500, "regenerationRate": 5, "weapon": ["Sword"]}"#,
            ),
            (
                "initialPlayer",
                r#"{"difficultySlogan": "Hard", "difficulty": "hard", "difficultyCode": 3, "health": 50, "weapon": ["Sword"], "noRespawn": true, "enemyDamageMultiplier": 50}"#,
            ),
        ];
        for (folder, json) in files {
            data.add_file(folder, folder, json).expect("valid json");
        }
        Catalog::new(data).expect("valid catalog")
    }

    fn options(seed: i64, difficulty: Option<i32>) -> GameOptions {
        GameOptions {
            seed: Some(seed),
            delay_ms: 0,
            difficulty,
            name: None,
            max_turns: 300,
        }
    }

    fn console(input: &'static str) -> Console {
        Console::new(Box::new(input.as_bytes()))
    }

    #[test]
    fn easy_game_is_won_and_reproducible() {
        let catalog = catalog();
        let play = || {
            let mut game = Game::new(&catalog, options(9, Some(1)), Console::empty(), Vec::new())
                .expect("game");
            let outcome = game.run().expect("run");
            game.print_summary().expect("summary");
            (
                outcome,
                String::from_utf8(game.into_output()).expect("utf8"),
            )
        };
        let (outcome, text) = play();
        assert_eq!(outcome, GameOutcome::Victory);
        assert!(
            text.starts_with("Baby sets out on difficulty \"Easy\"."),
            "{text}"
        );
        assert!(text.contains("The sky turns black. The Demon King blocks the way!"));
        assert!(text.contains("Result:       Victory - the final boss is defeated"));
        assert_eq!(play().1, text, "same seed, same game");
    }

    #[test]
    fn permadeath_ends_with_defeat() {
        let catalog = catalog();
        let mut game =
            Game::new(&catalog, options(1, Some(3)), Console::empty(), Vec::new()).expect("game");
        assert_eq!(game.player().name, "Hero");
        assert_eq!(game.run().expect("run"), GameOutcome::Defeat);
        assert!(!game.player().is_alive());
        assert_eq!(game.player().deaths, 0);
    }

    #[test]
    fn turn_limit_ends_the_game() {
        let catalog = catalog();
        let mut opts = options(1, Some(1));
        opts.max_turns = 2;
        let mut game = Game::new(&catalog, opts, Console::empty(), Vec::new()).expect("game");
        assert_eq!(game.run().expect("run"), GameOutcome::TurnLimit);
        assert_eq!(game.turn(), 2);
        assert!(game.status_line().starts_with("[Turn 2] Lv "));
    }

    #[test]
    fn difficulty_and_name_are_asked() {
        let catalog = catalog();
        let mut opts = options(1, None);
        opts.max_turns = 1;
        let game = Game::new(&catalog, opts, console("7\n3\n  Zed \n"), Vec::new()).expect("game");
        assert_eq!(game.player().difficulty_code, 3);
        assert_eq!(game.player().name, "Zed");
        let text = String::from_utf8(game.into_output()).expect("utf8");
        assert!(text.starts_with(
            "Choose one of the difficulties:\n 1 - Easy (easy)\n 3 - Hard (hard)\n\n"
        ));
        assert!(text.contains("Unknown difficulty, try again"));
        assert!(text.contains("How would you like to be known under: "));
    }

    #[test]
    fn eof_uses_defaults() {
        let catalog = catalog();
        let game =
            Game::new(&catalog, options(1, None), Console::empty(), Vec::new()).expect("game");
        assert_eq!(game.player().difficulty_code, 3);
        assert_eq!(game.player().name, "Hero");
    }

    #[test]
    fn name_option_wins() {
        let catalog = catalog();
        let mut opts = options(1, Some(1));
        opts.name = Some("Sim".into());
        let game = Game::new(&catalog, opts, Console::empty(), Vec::new()).expect("game");
        assert_eq!(game.player().name, "Sim");
    }

    #[test]
    fn unknown_difficulty_is_an_error() {
        let catalog = catalog();
        let result = Game::new(&catalog, options(1, Some(9)), Console::empty(), Vec::new());
        assert!(matches!(result, Err(GameError::UnknownDifficulty(9))));
    }
}
