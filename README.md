# life-game (Python version)

A text-based hero story in the terminal with battles, weapons, enemies and locations. It is an auto-battler: you watch what the hero does.

This branch (`release/python/en`) holds only the original Python version (2024) in English. The German version is on `release/python/de/main`, older German variants on `release/python/windowmode`, `release/python/henry` and `release/python/beta` (first version, June 2024). The finished Java version and the Rust port live on `main` (folders `java/` and `rust/`) and on the branches `release/java` and `release/rust`.

## Run

Python 3.10 or newer (the code uses `match`).

```bash
cd python
python LifeGame.py
```

## Content

New locations and enemies are added in `python/enemy.json` and `python/locations.json`.

Umlauts are typed as replacement codes:

```
(Ae) = Ä    (ae) = ä
(Oe) = Ö    (oe) = ö
(Ue) = Ü    (ue) = ü
(sz) = ß    (Sz) = ẞ
```

## License

MIT, see [`LICENSE`](LICENSE).
