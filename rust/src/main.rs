//! Command line entry point.

use std::io;
use std::path::PathBuf;
use std::process::ExitCode;

use clap::error::ErrorKind;
use clap::Parser;

use life_game::catalog::load_catalog;
use life_game::console::Console;
use life_game::{Game, GameError, GameOptions, Result};

/// life-game is an auto-battler: choose a difficulty and watch the hero.
#[derive(Debug, Parser)]
#[command(name = "life-game", version)]
struct Cli {
    /// Random seed, the same seed replays the same game
    #[arg(long, value_name = "N", allow_negative_numbers = true)]
    seed: Option<i64>,
    /// Pause after each turn in milliseconds
    #[arg(
        long,
        value_name = "MS",
        allow_negative_numbers = true,
        default_value_t = life_game::rules::DEFAULT_DELAY_MS
    )]
    delay: u64,
    /// Difficulty code 1-5, skips the question
    #[arg(
        long,
        value_name = "N",
        allow_negative_numbers = true,
        value_parser = clap::value_parser!(i32).range(1..)
    )]
    difficulty: Option<i32>,
    /// Hero name, skips the question
    #[arg(long, value_name = "X")]
    name: Option<String>,
    /// End the game after N turns (default: no limit)
    #[arg(
        long,
        value_name = "N",
        default_value_t = 0,
        hide_default_value = true,
        allow_negative_numbers = true,
        value_parser = clap::value_parser!(u32).range(..=i64::from(i32::MAX))
    )]
    max_turns: u32,
    /// Data folder (default: ./resources/data, ../java/resources/data, then next to the binary)
    #[arg(long, value_name = "DIR")]
    data: Option<PathBuf>,
}

fn run(cli: Cli) -> Result<()> {
    let catalog = load_catalog(cli.data.as_deref())?;
    let options = GameOptions {
        seed: cli.seed,
        delay_ms: cli.delay,
        difficulty: cli.difficulty,
        name: cli.name,
        max_turns: cli.max_turns,
    };
    let mut game = Game::new(&catalog, options, Console::stdin(), io::stdout().lock())?;
    game.run()?;
    game.print_summary()
}

fn main() -> ExitCode {
    let cli = match Cli::try_parse() {
        Ok(cli) => cli,
        Err(error)
            if matches!(
                error.kind(),
                ErrorKind::DisplayHelp | ErrorKind::DisplayVersion
            ) =>
        {
            // help and version go to stdout, exit code 0
            let _ = error.print();
            return ExitCode::SUCCESS;
        }
        Err(error) => {
            let _ = error.print();
            return ExitCode::from(1);
        }
    };
    match run(cli) {
        Ok(()) => ExitCode::SUCCESS,
        // the reader of the output went away (e.g. `| head`): nothing to report
        Err(GameError::Output(error)) if error.kind() == io::ErrorKind::BrokenPipe => {
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("Error: {error}");
            ExitCode::from(1)
        }
    }
}
