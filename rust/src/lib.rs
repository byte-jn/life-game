//! life-game: a text based auto-battler. Rust port of the Java version; it
//! reads the same JSON data files.

pub mod error;
pub mod model;
pub mod rules;

pub use error::{GameError, Result};
