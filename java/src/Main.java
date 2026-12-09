import Entities.Catalog;
import Service.Console;
import Service.GameOptions;
import Service.Instance;

public class Main {
    public static void main(String[] args) {
        try {
            Instance instance = new Instance(Catalog.load(), new GameOptions(1L, 0, 3, "Test", 200), new Console(), System.out);
            instance.run();
        } catch (Exception exception) {
            System.out.println("Error: " + exception.getMessage());
            System.exit(1);
        }
    }
}
