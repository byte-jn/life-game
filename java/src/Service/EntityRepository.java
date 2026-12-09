package Service;

import com.fasterxml.jackson.annotation.JsonAutoDetect.Visibility;
import com.fasterxml.jackson.annotation.PropertyAccessor;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

/** Loads game entities from the JSON files under resources/data. */
public final class EntityRepository {
    /** Data folder, relative to the working directory (start the game from java/). */
    public static final String DATA_DIR = "resources/data";

    /**
     * Reads private fields directly (no setters needed). Unknown properties
     * stay an error, so typos in JSON files are reported.
     */
    private static final ObjectMapper MAPPER = new ObjectMapper()
            .setVisibility(PropertyAccessor.ALL, Visibility.NONE)
            .setVisibility(PropertyAccessor.FIELD, Visibility.ANY)
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

    private EntityRepository() {}

    /** Loads every *.json file of resources/data/&lt;directory&gt;, sorted by file name. */
    public static <T> List<T> loadAll(String directory, Class<T> type) {
        return loadAll(new File(DATA_DIR, directory), type);
    }

    public static <T> List<T> loadAll(File folder, Class<T> type) {
        File[] files = folder.listFiles((dir, name) -> name.endsWith(".json"));
        if (files == null) {
            throw new DataException("Data folder not found: " + folder.getPath()
                    + " (start the game from the java/ folder)");
        }
        Arrays.sort(files, Comparator.comparing(File::getName));

        List<T> result = new ArrayList<>();
        for (File file : files) {
            result.add(load(file, type));
        }
        return result;
    }

    public static <T> T load(File file, Class<T> type) {
        try {
            return MAPPER.readValue(file, type);
        } catch (JsonProcessingException e) {
            throw new DataException("Invalid JSON in " + file.getPath() + ": " + e.getOriginalMessage(), e);
        } catch (IOException e) {
            throw new DataException("Cannot read " + file.getPath() + ": " + e.getMessage(), e);
        }
    }
}
