import random as rd
import time
import json
import pygame

# Initialisiere pygame
pygame.init()

# Setze Fenstergröße und Farben
SCREEN_WIDTH = 1024  # Neue Breite
SCREEN_HEIGHT = 768  # Neue Höhe
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT), pygame.RESIZABLE)
pygame.display.set_caption("Life Game")

# Schriftart und Größe
font = pygame.font.SysFont(None, 36)

# Globale Variablen
standartwartezeit = 2

class LifeGameMain:
    def weaponsgetaddon(self, object1):
        with open("weapondmg.json") as f:
            weapon_data = json.load(f)
            weaponlist = weapon_data[0]  # Access the dictionary within the list
        
        weaponlist = self.replace_umlauts(weaponlist)

        # Sicherstellen, dass der 'rank'-Schlüssel existiert
        if 'rank' not in object1:
            raise KeyError("Der Schlüssel 'rank' fehlt im übergebenen Objekt")

        if object1["rank"] < 11:
                weapon_rank_key = f"r{object1['rank']}"
                if weapon_rank_key in weaponlist:
                    rank_weaponlist = weaponlist[weapon_rank_key]
                    weapon_rank_key_true = True
                    a = 0
                    while weapon_rank_key_true:
                        a += 1
                        weapon_rank_key = f"r{object1['rank']-a}"
                        if weapon_rank_key in weaponlist:
                            rank_weaponlist += weaponlist[weapon_rank_key]
                        else:
                            weapon_rank_key_true = False
                    weapon = rd.choice(rank_weaponlist)
                else:
                    raise ValueError(f"Rank {object1['rank']} not found in weaponlist")
        else:
                weapon = {
                    "name": "Macht der Unendlichkeit",
                    "waffe": "wirkt die Magie der Unendlichkeit auf",
                    "attack-s": 1000000000000
                }

        object1 = {
            "name": object1.get("name", "Unbekannt"),
            "alter": object1.get("alter", 0),
            "attack-s": weapon["attack-s"],
            "leben": object1.get("leben", 100),
            "waffe": weapon["waffe"],
            "rank": object1["rank"]
        }
        
        return object1

    def fight(self, player1, gegner, die, r):
        messages = []

        if die > rd.randint(30, 301):
            moa = {"name": "Der Dämonenkönig", "alter": rd.randint(101,1000000), "attack-s": 90000000, "leben": 500000, "waffe": "wirkt dunkle Magie auf", "rank": 10}
            gegner = moa
            messages.append(f"{player1['name']} kämpft gegen {gegner['name']}")
            messages.append("Der Gegner hat sich als Dämonenkönig entpuppt")
        else:
            messages.append(f"{player1['name']} kämpft gegen {gegner['name']}")

        xs = rd.randint(1, 2) == 1
        loopcount = 1
        loop = 0
        while True:
            loop += 1
            if gegner["leben"] < 1:
                messages.append(f"{player1['name']} hat gegen {gegner['name']} gewonnen")
                break
            elif player1["leben"] < 1:
                messages.append(f"{player1['name']} hat gegen {gegner['name']} verloren")
                break

            if xs:
                if loop >= 6:
                    loopcount *= 2
                dmg = int(player1["attack-s"] * (rd.randint(80, 120) / 100) * loopcount)
                gegner["leben"] -= dmg
                messages.append(f"{player1['name']} {player1['waffe']} {gegner['name']} und macht {dmg} Schaden")
                xs = False
            else:
                dmg = int(gegner["attack-s"] * (rd.randint(80, 120) / 100) * (loopcount / 1000))
                player1["leben"] -= dmg
                messages.append(f"{gegner['name']} {gegner['waffe']} {player1['name']} und macht {dmg} Schaden")
                xs = True

        return gegner, messages

    def replace_umlauts(self, data):
        if isinstance(data, str):
            data = (data.replace("(Ae)", "Ä")
                        .replace("(ae)", "ä")
                        .replace("(Oe)", "Ö")
                        .replace("(oe)", "ö")
                        .replace("(Ue)", "Ü")
                        .replace("(ue)", "ü")
                        .replace("(sz)", "ß")
                        .replace("(Sz)", "ẞ"))
        elif isinstance(data, dict):
            for key, value in data.items():
                data[key] = self.replace_umlauts(value)
        elif isinstance(data, list):
            for i in range(len(data)):
                data[i] = self.replace_umlauts(data[i])
        return data

def draw_text(surface, text, position, color=BLACK):
    textobj = font.render(text, True, color)
    textrect = textobj.get_rect()
    textrect.center = position
    surface.blit(textobj, textrect)

def draw_multiple_texts(surface, texts, start_position, color=BLACK):
    y_offset = 0
    for text in texts:
        draw_text(surface, text, (surface.get_width() // 2, start_position + y_offset), color)
        y_offset += 40  # Abstand zwischen den Zeilen

def wait(seconds):
    """Wartet, verarbeitet dabei Fenster-Ereignisse. Gibt False zurück, wenn beendet werden soll."""
    global SCREEN_WIDTH, SCREEN_HEIGHT, screen
    end = time.time() + seconds
    while True:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                return False
            if event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
                return False
            if event.type == pygame.VIDEORESIZE:
                SCREEN_WIDTH, SCREEN_HEIGHT = event.size
                screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT), pygame.RESIZABLE)
        if time.time() >= end:
            return True
        time.sleep(0.02)

def show(lines):
    """Zeigt Textzeilen mittig an, darunter den Hinweis zum Beenden."""
    screen.fill(WHITE)
    draw_multiple_texts(screen, lines, SCREEN_HEIGHT // 2 - 20 * len(lines))
    draw_text(screen, "Drücke ESC zum Beenden", (SCREEN_WIDTH // 2, SCREEN_HEIGHT - 20))
    pygame.display.flip()

def main_game():
    global standartwartezeit
    global automode
    global randommode
    global SCREEN_WIDTH
    global SCREEN_HEIGHT
    global screen

    # Initialisiere Variablen
    r = 5  # Beispielwert, setze den initialen Rang
    l = 1.5  # Beispielwert, setze den initialen Lebenswert
    name = "Held"  # Beispielname für den Spieler
    player1 = {"name": name, "alter": 0, "leben": 100 * l, "rank": r}

    lg = LifeGameMain()
    player1 = lg.weaponsgetaddon(player1)

    moa = {"name": "Der Dämonenkönig", "alter": rd.randint(101, 1000000), "attack-s": 90000000, "leben": 500000, "waffe": "wirkt dunkle Magie auf", "rank": 10}

    die = 0
    goblin1 = moa

    running = True
    while running:
        if goblin1["leben"] < 1 and goblin1["name"] == moa["name"]:
            show([f"{player1['name']} hat gegen den {goblin1['name']} gewonnen", "Die Welt ist jetzt befreit"])
            wait(standartwartezeit * 3)
            break
        if player1["leben"] < 1:
            show([f"{player1['name']} wurde besiegt", f"Punkte: {die}"])
            wait(standartwartezeit * 3)
            break

        #addons
        with open("verb.json") as f:
            verblist = json.load(f)
        with open("enemy.json") as f:
            enemylist = json.load(f)
        with open("locations.json") as f:
            locationslist = json.load(f)

        # Replace characters in the JSON objects
        enemy_list = lg.replace_umlauts(enemylist)
        locations_list = lg.replace_umlauts(locationslist)
        verb_list = lg.replace_umlauts(verblist)

        verb = rd.choice(verb_list)
        location = rd.choice(locations_list)
        show([f"{player1['name']} {verb['verb']} {location['info']}"])
        if not wait(standartwartezeit):
            break

        if rd.randint(r, 25) > 15:
            if rd.randint(1, 5) != 1:
                enemy = rd.choice(enemy_list)
                enemy_data = lg.weaponsgetaddon(enemy)
                goblin1, messages = lg.fight(player1, enemy_data, die, r)
                if goblin1["leben"] < 1:
                    die += goblin1["rank"]  # Ränge der besiegten Gegner, ab 30 kann der Dämonenkönig erscheinen
                for msg in messages:
                    show([msg])
                    if not wait(standartwartezeit):
                        running = False
                        break

    pygame.quit()

if __name__ == "__main__":
    main_game()
