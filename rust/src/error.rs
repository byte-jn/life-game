//! The error type of the game.

use std::path::PathBuf;

/// Everything that can go wrong outside of the game rules.
#[derive(Debug, thiserror::Error)]
pub enum GameError {
    /// No data folder was found or a sub folder is missing.
    #[error("Data folder not found: {0}")]
    DataFolderNotFound(String),
    /// A file or folder could not be read.
    #[error("Cannot read {path}: {source}")]
    Read {
        path: PathBuf,
        source: std::io::Error,
    },
    /// A JSON file is malformed or has unknown fields.
    #[error("Invalid JSON in {path}: {source}")]
    Json {
        path: String,
        source: serde_json::Error,
    },
    /// References between the files are broken; all problems are listed.
    #[error("Invalid game data:\n  - {}", .0.join("\n  - "))]
    InvalidData(Vec<String>),
    /// --difficulty names no known difficulty.
    #[error("Unknown difficulty {0}")]
    UnknownDifficulty(i32),
    /// Writing the game output failed.
    #[error("Cannot write output: {0}")]
    Output(#[from] std::io::Error),
}

/// Result with [`GameError`].
pub type Result<T> = std::result::Result<T, GameError>;
