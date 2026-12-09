package Service;

/** Thrown when game data (JSON files) cannot be loaded or is inconsistent. */
public class DataException extends RuntimeException {
    public DataException(String message) {
        super(message);
    }

    public DataException(String message, Throwable cause) {
        super(message, cause);
    }
}
