package Service;

import java.io.InputStream;
import java.io.PrintStream;
import java.util.NoSuchElementException;
import java.util.Scanner;

/**
 * Line based console input with one shared Scanner.
 * The underlying stream is never closed by this class. End of input (EOF) is
 * reported as {@code null}, so callers can fall back to a default value.
 */
public class Console {
    private final Scanner scanner;
    private final PrintStream out;
    private boolean eof;

    public Console() {
        this(System.in, System.out);
    }

    public Console(InputStream in, PrintStream out) {
        this.scanner = new Scanner(in);
        this.out = out;
    }

    /**
     * Prints the prompt and reads one line.
     * @return the trimmed line, or {@code null} at end of input
     */
    public String readLine(String prompt) {
        if (prompt != null && !prompt.isEmpty()) {
            out.println(prompt);
        }
        if (eof) {
            return null;
        }
        try {
            return scanner.nextLine().trim();
        } catch (NoSuchElementException | IllegalStateException e) {
            eof = true;
            return null;
        }
    }

    /**
     * Reads an integer, asking again on invalid input.
     * @return the number, or {@code null} at end of input
     */
    public Integer readInt(String prompt) {
        String message = prompt;
        while (true) {
            String line = readLine(message);
            if (line == null) {
                return null;
            }
            try {
                return Integer.parseInt(line);
            } catch (NumberFormatException e) {
                message = "Please enter a number:";
            }
        }
    }

    public boolean isEof() {
        return eof;
    }
}
