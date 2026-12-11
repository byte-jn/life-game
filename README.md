# Life Game – Henry-Version

Deutschsprachige Variante des Python-Autobattlers aus dem Projekt [life-game](https://github.com/byte-jn/life-game).
Der Held zieht durch die Welt, trifft auf Gegner, sammelt Erfahrung, steigt im Level auf und tritt am Ende gegen den Dämonenkönig an.
Die Hauptversion (Deutsch und Englisch) liegt im Branch `release/python`.

## Starten

Benötigt Python 3.10 oder neuer, keine weiteren Pakete.

```bash
python LifeGame.py
```

Das Spiel muss aus diesem Ordner gestartet werden, da die JSON-Dateien relativ zum aktuellen Verzeichnis gelesen werden.

## Eingaben beim Start

| Frage  | Eingabe |
|--------|---------|
| Name   | beliebiger Text |
| Stärke | `s`, `a`, `b`, `c`, `d`, `e`, `f` (`s` am stärksten, unbekannte Eingabe = `d`) |
| Modus  | `a` = automatisch kämpfen, `e` = vor jedem Kampf selbst wählen |
| Waffen | `r` = zufällige Waffen, `n` = Waffen passend zum Rang |

Im Eingabemodus stehen vor jedem Kampf zur Wahl: fliehen (`f`/`n`), kämpfen (`k`/`j`), hinweisen (`h`), anfeuern (`a`), Waffentausch (`w`) und Huhn kämpft (`c`).

## Besonderheiten der Henry-Version

- eigene Gegner wie Eisengolem, Steinriese, Bergkönig und Sturmzauberer
- eigene Orte und Waffen in zehn Rängen (`r1` bis `r10`)
- Zuschauerkämpfe zwischen zwei Gegnern

## Eigene Inhalte

Gegner (`enemy.json`), Orte (`locations.json`), Bewegungen (`verb.json`) und Waffen (`weapondmg.json`) lassen sich erweitern.
Umlaute werden in den JSON-Dateien so geschrieben:

| Code | Zeichen |
|------|---------|
| `(Ae)` / `(ae)` | Ä / ä |
| `(Oe)` / `(oe)` | Ö / ö |
| `(Ue)` / `(ue)` | Ü / ü |
| `(sz)` / `(Sz)` | ß / ẞ |

## Entstehung

Das Spiel haben Jannis Lauer und Henry Rudolph geschrieben.
Mit KI (Claude von Anthropic) überarbeitet wurden:

- die Namen von Gegnern, Orten und Waffen (entschärft, Werte und Ränge unverändert)
- Texte und Rechtschreibung im Spiel
- der Absturz bei unbekannter Stärke im Zufallsmodus
- der Code `(Sz)` für großes ß
- diese README

## Lizenz

MIT, siehe [LICENSE](LICENSE).
