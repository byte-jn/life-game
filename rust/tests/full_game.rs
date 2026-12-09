//! Loads all JSON files of the shared data folder and plays whole games.

use std::fs;
use std::path::PathBuf;

use life_game::catalog::{CatalogData, FOLDERS};
use life_game::console::Console;
use life_game::{Catalog, Game, GameOptions, GameOutcome};

fn data_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("java")
        .join("resources")
        .join("data")
}

fn catalog() -> Catalog {
    Catalog::load(&data_dir()).expect("the shared data folder is valid")
}

fn json_count(folder: &str) -> usize {
    fs::read_dir(data_dir().join(folder))
        .expect("folder exists")
        .filter(|entry| {
            entry
                .as_ref()
                .is_ok_and(|e| e.path().extension().is_some_and(|ext| ext == "json"))
        })
        .count()
}

fn options(seed: i64, difficulty: i32, max_turns: u32) -> GameOptions {
    GameOptions {
        seed: Some(seed),
        delay_ms: 0,
        difficulty: Some(difficulty),
        name: None,
        max_turns,
    }
}

fn play(catalog: &Catalog, options: GameOptions) -> (GameOutcome, u32, String) {
    let mut game = Game::new(catalog, options, Console::empty(), Vec::new()).expect("game starts");
    let outcome = game.run().expect("game runs");
    game.print_summary().expect("summary");
    let turns = game.turn();
    let text = String::from_utf8(game.into_output()).expect("UTF-8 output");
    (outcome, turns, text)
}

#[test]
fn every_file_is_loaded() {
    let data = CatalogData::read_dir(&data_dir()).expect("all files parse");
    assert_eq!(data.mobs.len(), json_count("mobs"));
    assert_eq!(data.weapons.len(), json_count("weapons"));
    assert_eq!(data.enchantments.len(), json_count("enchantments"));
    assert_eq!(data.items.len(), json_count("items"));
    assert_eq!(data.infos.len(), json_count("infos"));
    assert_eq!(data.locations.len(), json_count("locations"));
    assert_eq!(data.events.len(), json_count("events"));
    assert_eq!(data.players.len(), json_count("initialPlayer"));
    assert_eq!(FOLDERS.len(), 8);

    let catalog = catalog();
    assert_eq!(catalog.boss().name, "Demon King");
    let codes: Vec<i32> = catalog
        .players()
        .iter()
        .map(|p| p.difficulty_code)
        .collect();
    assert_eq!(codes, vec![1, 2, 3, 4, 5], "sorted by file name");
    for code in codes {
        let player = catalog.new_player(code).expect("difficulty exists");
        assert_eq!(player.health, player.max_health);
        assert!(!player.weapons.is_empty());
    }
}

#[test]
fn game_with_fixed_seed_runs_to_the_end() {
    let catalog = catalog();
    let (outcome, turns, text) = play(&catalog, options(42, 3, 200));
    assert!((1..=200).contains(&turns));
    if outcome == GameOutcome::TurnLimit {
        assert_eq!(turns, 200);
    }
    assert!(text.contains("--- Turn 1 ---"));
    assert!(text.contains("[Turn 1] Lv 1 | HP ") || text.contains("died"));
    assert!(text.contains(&format!("Result:       {}", outcome.text())));
    assert!(text.contains(&format!("Turns:        {turns}")));

    let (again, _, text_again) = play(&catalog, options(42, 3, 200));
    assert_eq!(outcome, again);
    assert_eq!(text, text_again, "the same seed replays the same game");
}

#[test]
fn turn_limit_stops_the_game() {
    let catalog = catalog();
    let (outcome, turns, text) = play(&catalog, options(5, 1, 3));
    assert_eq!(outcome, GameOutcome::TurnLimit);
    assert_eq!(turns, 3);
    assert!(text.contains("Result:       Turn limit reached - the journey ends here"));
}

#[test]
fn every_difficulty_finishes() {
    let catalog = catalog();
    for code in 1..=5 {
        for seed in 1..=10 {
            let (outcome, turns, _) = play(&catalog, options(seed, code, 200));
            assert!(turns <= 200, "difficulty {code}, seed {seed}");
            assert!(matches!(
                outcome,
                GameOutcome::Victory | GameOutcome::Defeat | GameOutcome::TurnLimit
            ));
        }
    }
}

#[test]
fn easy_games_are_mostly_won() {
    let catalog = catalog();
    let wins = (1..=20)
        .filter(|&seed| play(&catalog, options(seed, 1, 200)).0 == GameOutcome::Victory)
        .count();
    assert!(wins >= 18, "only {wins} of 20 won on difficulty 1");
}
