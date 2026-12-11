# Plan: grafische Version von Life Game

## 1. Ziel

Eine grafische Version des Autobattlers, die man ohne Installation auf jedem PC starten kann.
Der Held zieht über eine Karte, kämpft sichtbar gegen Gegner, sammelt Waffen, steigt im Level auf und tritt am Ende gegen den Dämonenkönig an.
Die Spielregeln entsprechen der Java-Version (`release/java`), damit alle Fassungen dasselbe Spiel sind.

Nicht-Ziele für die erste Version: Mehrspieler, Online-Funktionen, Speicherstände in der Cloud, Mobil-Apps.

## 2. Technik

| Bereich | Wahl | Grund |
|---|---|---|
| Sprache | TypeScript | statische Typen, läuft überall, gleiche Logik wie der JavaScript-Port (`release/javascript`) |
| Laufzeit | Browser (Chrome, Firefox, Edge, Safari) | keine Installation, läuft unter Windows, macOS und Linux |
| Grafik | PixiJS (WebGL, Canvas als Ausweichlösung) | schnelles 2D mit Sprites und Animationen, kleine Bibliothek |
| Oberfläche | HTML und CSS über dem Spielfeld | Menüs, Texte und Barrierefreiheit einfacher als im Canvas |
| Build | Vite | schneller Entwicklungsserver, statischer Build |
| Tests | Vitest für die Spiellogik, Playwright für die Oberfläche | Logik ohne Browser testbar, Bildvergleiche der Szenen |
| Veröffentlichung | GitHub Pages | statische Dateien, kostenlos, ein Link zum Spielen |
| Optional später | Tauri | Desktop-Programm für Windows, macOS und Linux aus demselben Code |

Warum nicht Python mit pygame: Die Fenster-Version zeigt, dass pygame eine Installation braucht, kaum Layout-Hilfen bietet und schwer zu verteilen ist.
Warum nicht Godot oder Unity: großer Editor, eigene Projektformate, für ein textlastiges Spiel mehr als nötig.

## 3. Architektur

```
src/
  core/        reine Spiellogik, keine Grafik, keine Zeit, kein DOM
    rules.ts       Konstanten aus Rules.java
    model.ts       Spieler, Gegner, Waffen, Verzauberungen, Gegenstände, Infos
    catalog.ts     Laden und strenges Prüfen der JSON-Daten
    rng.ts         ein Zufallsgenerator mit Seed
    battle.ts      zeitbasierter Kampf, Waffenabnutzung
    effects.ts     Ereignisse und ihre Wirkungen
    game.ts        Spielschleife als Zustandsautomat
    events.ts      Ereignisstrom (siehe unten)
  view/        Darstellung mit PixiJS
    scenes/        Titel, Karte, Kampf, Ereignis, Levelaufstieg, Endbildschirm
    sprites/       Laden der Grafiken, Animationen
  ui/          HTML-Oberfläche: Menüs, Inventar, Protokoll, Einstellungen
  data/        Spieldaten (JSON), gleiches Format wie java/resources/data
  assets/      Grafiken, Schriften, Töne
tools/
  simulate.ts  Gewinnraten ohne Grafik
```

Kernidee: Die Spiellogik erzeugt keinen Text und zeichnet nichts.
Jeder Schritt liefert eine Liste von Ereignissen, zum Beispiel `MoveTo(location)`, `BattleStart(mob)`, `Hit(attacker, damage, weaponWear)`, `LevelUp(level)`, `EventCard(event, effects)`, `BossAppears`, `GameOver(summary)`.
Die Darstellung spielt diese Ereignisse als Animation ab, die Textausgabe macht daraus Protokollzeilen.
Dadurch bleibt die Logik testbar, die Simulation läuft ohne Grafik, und die Geschwindigkeit ist frei einstellbar.

## 4. Spielablauf und Bildschirme

1. **Titel und Start**: Name, Schwierigkeit 1 bis 5 mit Beschreibung, optional Seed, Geschwindigkeit.
2. **Karte**: Orte aus `locations` als Stationen auf einem Weg, der Held läuft von Station zu Station. Anzeige von Level, HP, Waffe, Zug.
3. **Kampf**: Held und Gegner gegenüber, HP-Balken, Schadenszahlen, Abnutzungsbalken der Waffe, kurze Trefferanimationen.
4. **Ereigniskarte**: Bild, Titel, Text und Wirkung (zum Beispiel Heilung, neue Waffe, Verzauberung).
5. **Levelaufstieg**: kurze Einblendung mit den neuen Werten.
6. **Dämonenkönig**: eigene Einleitung, größere Figur, eigene Musik.
7. **Endbildschirm**: Zusammenfassung wie in Java (Züge, Siege, Tode, Beute, Waffen, Gegenstände), Knopf „Neues Spiel“ und „Gleicher Seed“.

Steuerung: Pause, Einzelschritt, Geschwindigkeit 1x, 2x, 4x, sofort zum Ende. Alles auch per Tastatur.
Ein einblendbares Protokoll zeigt jeden Schritt als Text.

## 5. Grafik und Ton

- Stil: Pixel-Art mit 32 × 32 Kacheln, ruhige Farben, freundlich, keine Gewaltdarstellung über Treffer-Blitze hinaus.
- Quelle: freie Grafiken mit klarer Lizenz (zum Beispiel CC0 von Kenney), Lizenzliste in `assets/LICENSES.md`.
- Jede Figur, Waffe und jeder Ort in den Daten bekommt einen Bildschlüssel. Fehlt ein Bild, wird ein Platzhalter mit dem Namen gezeigt, damit neue Daten das Spiel nicht kaputt machen.
- Ton: kurze Effekte für Treffer, Levelaufstieg und Sieg, leise Hintergrundmusik, alles abschaltbar.

## 6. Daten

- Gleiches JSON-Format wie `java/resources/data` (Gegner, Waffen, Verzauberungen, Ereignisse, Infos, Gegenstände, Orte, Startspieler).
- Zusätzliches optionales Feld `sprite` je Eintrag. Java, Rust, Go und JavaScript müssen dieses Feld dann ebenfalls zulassen; das wird vor der Einführung abgestimmt.
- Strenge Prüfung beim Laden wie in Java: unbekannte Felder und fehlende Verweise sind Fehler mit Dateiname und Feld.
- Eigene Daten lassen sich im Browser per Datei-Auswahl laden.

## 7. Qualität

- **Gleiches Spiel**: Die Simulation (`npm run simulate`, Seeds 1 bis 200, höchstens 200 Züge) muss je Schwierigkeit höchstens 10 Prozentpunkte von Java abweichen (Java: 100 / 98,0 / 62,0 / 13,5 / 2,0 %).
- **Tests**: Unit-Tests für Regeln, Kampf, Ereignisse und Datenprüfung; ein Test spielt komplette Spiele mit festen Seeds; Playwright prüft Start, Kampf und Endbildschirm mit Bildvergleich.
- **Barrierefreiheit**: Tastaturbedienung, Textprotokoll für Screenreader, ausreichender Kontrast, Option „weniger Bewegung“.
- **Leistung**: 60 Bilder pro Sekunde auf einem normalen Laptop, Ladezeit unter 3 Sekunden, Build unter 5 MB.
- **CI**: GitHub Actions mit Typprüfung, Lint, Tests, Build und Bereitstellung auf GitHub Pages.

## 8. Meilensteine

| Nr. | Inhalt | fertig, wenn |
|---|---|---|
| M1 | Projektgerüst, Spiellogik aus dem JavaScript-Port in TypeScript, Ereignisstrom, Simulation | Tests grün, Simulation innerhalb der Zielwerte |
| M2 | Textansicht im Browser (nur Protokoll und Steuerung) | ein komplettes Spiel lässt sich im Browser durchspielen |
| M3 | Karte und Kampfszene mit Platzhaltergrafiken, HP-Balken, Geschwindigkeit | Kampf und Wege sind sichtbar animiert |
| M4 | Ereigniskarten, Levelaufstieg, Dämonenkönig, Endbildschirm | alle Spielphasen haben eine eigene Ansicht |
| M5 | echte Grafiken, Töne, Einstellungen, Barrierefreiheit | Playwright-Bildvergleiche stabil, Prüfliste Barrierefreiheit erfüllt |
| M6 | GitHub Pages, README, Release | Spiel unter einem öffentlichen Link spielbar |
| M7 (optional) | Desktop-Programm mit Tauri | Installationsdateien für Windows, macOS, Linux aus der CI |

## 9. Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Regeln weichen von Java ab | Simulation als CI-Schritt mit festen Grenzen |
| Grafiken mit unklarer Lizenz | nur CC0 oder selbst erstellt, Lizenzliste pflegen |
| Neues Datenfeld `sprite` bricht andere Versionen | Feld erst einführen, wenn alle Versionen es zulassen, bis dahin Zuordnung über eine eigene Datei |
| Zu viele Animationen machen das Spiel langsam | Geschwindigkeitsstufen, Option „weniger Bewegung“, Leistungsmessung in der CI |

## 10. Was mit der Fenster-Version passiert

Die pygame-Fassung (`release/python-windowmode`) wird durch diese Version ersetzt. Vor dem Löschen wird ihr letzter Stand mit einem Tag gesichert.

## 11. Offene Entscheidungen

- Name des Branches für den Code, zum Beispiel `release/web`.
- Ob die Spiellogik mit dem JavaScript-Port in einem gemeinsamen Paket geteilt wird oder kopiert bleibt.
- Pixel-Art oder schlichter Vektorstil.
