//! life-game: a text based auto-battler for the terminal. All content is
//! read from the JSON data files in `resources/data`.

pub mod battle;
pub mod catalog;
pub mod console;
pub mod effects;
pub mod error;
pub mod game;
pub mod model;
pub mod rules;

pub use catalog::Catalog;
pub use error::{GameError, Result};
pub use game::{Game, GameOptions, GameOutcome};
