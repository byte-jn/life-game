//! Line based console input. End of input (EOF) is reported as `None`, so
//! callers can fall back to a default value.

use std::io::{self, BufRead, Write};

/// Reads lines from any input; prompts go to the given output.
pub struct Console {
    input: Box<dyn BufRead>,
    eof: bool,
}

impl Console {
    /// Console on standard input.
    pub fn stdin() -> Self {
        Console::new(Box::new(io::stdin().lock()))
    }

    /// Console without input: every read returns `None`.
    pub fn empty() -> Self {
        Console::new(Box::new(io::empty()))
    }

    /// Console on the given input.
    pub fn new(input: Box<dyn BufRead>) -> Self {
        Console { input, eof: false }
    }

    /// Prints the prompt (if not empty) and reads one line.
    /// Returns the trimmed line, or `None` at end of input.
    pub fn read_line(&mut self, prompt: &str, out: &mut impl Write) -> io::Result<Option<String>> {
        if !prompt.is_empty() {
            writeln!(out, "{prompt}")?;
            out.flush()?;
        }
        if self.eof {
            return Ok(None);
        }
        let mut line = String::new();
        // a read error is treated like the end of input
        match self.input.read_line(&mut line) {
            Ok(0) | Err(_) => {
                self.eof = true;
                Ok(None)
            }
            Ok(_) => Ok(Some(line.trim().to_string())),
        }
    }

    /// Reads an integer, asking again on invalid input.
    /// Returns the number, or `None` at end of input.
    pub fn read_int(&mut self, prompt: &str, out: &mut impl Write) -> io::Result<Option<i32>> {
        let mut message = prompt;
        loop {
            let Some(line) = self.read_line(message, out)? else {
                return Ok(None);
            };
            match line.parse() {
                Ok(number) => return Ok(Some(number)),
                Err(_) => message = "Please enter a number:",
            }
        }
    }

    /// True once the end of input was reached.
    pub fn is_eof(&self) -> bool {
        self.eof
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn console(input: &'static str) -> Console {
        Console::new(Box::new(input.as_bytes()))
    }

    #[test]
    fn read_int_asks_again_on_invalid_input() {
        let mut console = console("abc\n 4 \n");
        let mut out = Vec::new();
        assert_eq!(console.read_int("Number?", &mut out).expect("io"), Some(4));
        assert_eq!(
            String::from_utf8(out).expect("utf8"),
            "Number?\nPlease enter a number:\n"
        );
    }

    #[test]
    fn eof_returns_none() {
        let mut console = console("x\n");
        let mut out = Vec::new();
        assert_eq!(console.read_int("", &mut out).expect("io"), None);
        assert!(console.is_eof());
        assert_eq!(console.read_line("Name?", &mut out).expect("io"), None);
    }

    #[test]
    fn read_line_trims() {
        let mut console = console("  Alice  \n");
        assert_eq!(
            console.read_line("", &mut io::sink()).expect("io"),
            Some("Alice".to_string())
        );
    }
}
