//! Plays 200 games per difficulty (seeds 1..=200, at most 200 turns, no
//! delay) and prints the win rates, like `java/test/Simulation.java`.
//!
//! Usage: `cargo run --release --bin simulate [-- FIRST_SEED]`

use std::collections::HashMap;
use std::io;
use std::process::ExitCode;

use life_game::catalog::load_catalog;
use life_game::console::Console;
use life_game::{Catalog, Game, GameOptions, GameOutcome, Result};

const RUNS: i64 = 200;
const MAX_TURNS: u32 = 200;

/// Outcome counts, total turns and total deaths of all runs.
struct Stats {
    outcomes: HashMap<GameOutcome, u32>,
    turns: u64,
    deaths: u64,
}

impl Stats {
    fn count(&self, outcome: GameOutcome) -> u32 {
        self.outcomes.get(&outcome).copied().unwrap_or(0)
    }
}

fn play(catalog: &Catalog, difficulty: i32, first_seed: i64) -> Result<Stats> {
    let mut stats = Stats {
        outcomes: HashMap::new(),
        turns: 0,
        deaths: 0,
    };
    for seed in first_seed..first_seed + RUNS {
        let options = GameOptions {
            seed: Some(seed),
            delay_ms: 0,
            difficulty: Some(difficulty),
            name: Some("Sim".to_string()),
            max_turns: MAX_TURNS,
        };
        let mut game = Game::new(catalog, options, Console::empty(), io::sink())?;
        let outcome = game.run()?;
        stats.turns += u64::from(game.turn());
        stats.deaths += u64::from(game.player().deaths);
        *stats.outcomes.entry(outcome).or_insert(0) += 1;
    }
    Ok(stats)
}

fn run(first_seed: i64) -> Result<()> {
    let catalog = load_catalog(None)?;
    println!("| Difficulty | Wins | Defeats | Turn limit | Win rate | Avg turns | Avg deaths |");
    println!("|---|---|---|---|---|---|---|");
    let runs = RUNS as f64;
    for template in catalog.players() {
        let stats = play(&catalog, template.difficulty_code, first_seed)?;
        let wins = stats.count(GameOutcome::Victory);
        println!(
            "| {} {} | {} | {} | {} | {:.1} % | {:.0} | {:.1} |",
            template.difficulty_code,
            template.difficulty_slogan,
            wins,
            stats.count(GameOutcome::Defeat),
            stats.count(GameOutcome::TurnLimit),
            f64::from(wins) * 100.0 / runs,
            stats.turns as f64 / runs,
            stats.deaths as f64 / runs
        );
    }
    Ok(())
}

fn main() -> ExitCode {
    let first_seed = match std::env::args().nth(1).map(|arg| arg.parse::<i64>()) {
        None => 1,
        Some(Ok(seed)) => seed,
        Some(Err(_)) => {
            eprintln!("Usage: simulate [FIRST_SEED]");
            return ExitCode::from(1);
        }
    };
    match run(first_seed) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("Error: {error}");
            ExitCode::from(1)
        }
    }
}
