# Warsztat postaci 3D

Tu powstają wszystkie pliki z `model/` oprócz `model3d.js`. Duże dane (siatki, wagi, oryginał postaci) są tylko na komputerze: `.gitignore` nie wpuszcza ich do repo.

Skrypty Blendera uruchamiaj z folderu `bl/`: `./run.sh skrypt.py -- argument`.

| Co | Jak | Wynik w `nowa/` |
|---|---|---|
| Ruchy ćwiczeń | `node nowa/ruchy.mjs rig` (z folderu `warsztat`) | `ruchy.json` |
| Odstęp gryfu od ciała (po każdej zmianie ruchu z drążkiem) | `./run.sh odstep.py` | wypis w mm; liczba ujemna = gryf wchodzi w ciało |
| Poprawki zginania skóry (po każdej zmianie ruchów) | `./run.sh kor3.py` | `zg_<id>.gz`, `lkor.json` (tylko wybrane: `-- '{"tylko":["bich"]}'`) |
| Pola mięśni do świecenia | `./run.sh mies.py`, potem `./run.sh cien.py` (usuwa cień namalowany na rękach, pod pachami, na nogach i spodenkach) | `lmies.gz`, `lmies.json` |
| Odchudzenie oryginału | `./run.sh od.py -- 100000` | `lekki/lo_100000.npz` |
| Wagi i zapis modelu | `./run.sh pak.py -- 100000` | `lekki_100000.glb.gz` |
| Mapa rzeźby i cieni | `./run.sh ao2.py` | webp |

Na końcu `./do_aplikacji.sh`, potem `node obrazki.mjs` (zwykłe obrazki początku i końca ruchu, przy włączonej aplikacji) i `node pliki.mjs` (spis plików ze skrótami, żeby telefony pobrały zmiany).

- `postac/model.glb`: oryginał z Magnific. Kształtu spoczynkowego i kolorów nie zmieniamy, poprawiamy tylko zginanie.
- `rig/`: opis szkieletu i zakresy ruchu z human-muscle-rig 1.1.1 (CC BY 4.0).
- `stary-model/`: poprzednia wersja (mięśnie human-muscle-rig, kolor niebieski).
