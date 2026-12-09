# Life Game – Fenstermodus

Deutschsprachige Variante des Python-Autobattlers aus dem Projekt [life-game](https://github.com/byte-jn/life-game), die die Geschichte des Helden in einem eigenen Fenster (pygame) statt im Terminal anzeigt.
Der Held zieht durch die Welt, trifft auf Gegner und tritt am Ende gegen den Dämonenkönig an. Das Spiel läuft automatisch ab, man schaut zu.
Die Hauptversion (Deutsch und Englisch, Terminal) liegt im Branch `release/python`.

## Starten

Benötigt Python 3.10 oder neuer und pygame.

```bash
pip install -r requirements.txt
```

```bash
python LifeGame.py
```

Das Spiel muss aus diesem Ordner gestartet werden, da die JSON-Dateien relativ zum aktuellen Verzeichnis gelesen werden.
ESC oder Schließen des Fensters beendet das Spiel. Die Größe des Fensters lässt sich ändern.

## Eigene Inhalte

Gegner (`enemy.json`), Orte (`locations.json`), Bewegungen (`verb.json`) und Waffen (`weapondmg.json`, Ränge `r1` bis `r10`) lassen sich erweitern.
Umlaute werden in den JSON-Dateien so geschrieben:

| Code | Zeichen |
|------|---------|
| `(Ae)` / `(ae)` | Ä / ä |
| `(Oe)` / `(oe)` | Ö / ö |
| `(Ue)` / `(ue)` | Ü / ü |
| `(sz)` / `(Sz)` | ß / ẞ |

## Lizenz

MIT, siehe [LICENSE](LICENSE).
