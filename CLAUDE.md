# Siłka — aplikacja treningowa

Osobista aplikacja jednej osoby, używana na siłowni z telefonu (Android, zainstalowana jako PWA z GitHub Pages). Zastępuje codzienne korzystanie ze strony w Notion „Siłka - FULL BODY (3 dni) — Push / Pull / Upper - Fizjo”. **Strony w Notion nie zmieniamy** — posłużyła tylko jako źródło planu i ciężarów startowych (funkcja `seed()`, stan na 10.12.2026).

## Domena

- Plan: dni (`days`: push, pull, upper) → pozycje (`slots`) z zakresem powtórzeń `lo–hi`, liczbą serii i RIR. Pozycja wskazuje ćwiczenie przez `cur` (pole `ex[]` zostało w danych na przyszłość). **Zamiana ćwiczeń jest celowo usunięta** — użytkownik nie chce jej na razie; nie dodawaj z powrotem bez prośby.
- Ćwiczenie (`S.ex[id]`) ma **jedną historię niezależnie od dnia** — wyciskanie na płaskiej z Push i z Upper to ten sam wykres.
- `unit`: `kg` albo `kaf` (kafelki na maszynach bez opisanych kilogramów — wartość to liczba kafelków, nie przeliczamy na kg).
- `assist: true` — przeciwwaga (podciąganie na maszynie): **mniej kg = progres**. Każda logika porównująca ciężary musi to uwzględniać.
- Progresja podwójna: górny zakres we wszystkich seriach na tym samym ciężarze → podpowiedź „dołóż” (`progressHint`). Pozycje `noProg` (V-raise od fizjo) jej nie dostają — tam nie goni się ciężaru.
- Wynik treningu do wykrywania zastoju/spadku: szacowany 1RM Epleya; przy przeciwwadze najmniejszy ciężar, potem powtórzenia (`analyze`). Zastój = 3+ treningi bez poprawy rekordu.
- Dzień na start: ten już zaczęty danego dnia, inaczej ten, którego nie było najdłużej (`suggestDay`). **Nie opierać się na rozpisce dni tygodnia z Notion** — treningi są przestawne.

## Architektura

Jeden plik `index.html`, vanilla JS, bez budowania — ten sam wzorzec co wcześniejszy panel budżetu. Pełne przemalowanie `innerHTML` przy każdej zmianie, zdarzenia przez delegację: `data-act="akcja:param"` → `act()`. Pole ciężaru (`data-w`) aktualizuje stan bez przerysowania, żeby nie tracić focusu.

```
S  — {v:1, ex:{id:{id,name,unit,step,assist?}}, days:[{id,name,sub,color,slots:[…]}], workouts:[{id,date,day,imported?,entries:[{ex,sets:[{w,r}]}]}],
     body:[{id,date,weight?,waist?,chest?,arm?,hips?,thigh?,calf?}] (jeden pomiar na dzień), acts:['Brzuch',…], marks:[{date,type}],
     imports:['avodiet-2026-12',…] (wykonane jednorazowe importy z BODY_IMPORTS — z sync czekają na pierwszy pull), updatedAt}
ui — stan ulotny: tab ('trening'|'kalendarz'|'cialo'|'wiecej'), prevTab, cal/calSel (kalendarz), body (formularz pomiaru, metryka), date, day, open (otwarta pozycja), w (wpisywany ciężar), r (powtórzenia w niezaznaczonych seriach), chart (okienko z wykresem), metric, pt…
```

Trwałość: `localStorage` natychmiast, wysyłka do Google Apps Script po 1,5 s (`queuePush`). Skrypt trzyma `silownia.json` na Dysku i robi arkusze „Serie” (wiersz na serię), „Ciało” i „Aktywności”. Konflikty: wygrywa nowszy `updatedAt` — nie przerabiać na merge bez prośby. Kod skryptu jest w stałej `GAS` i w `apps-script.gs` — **muszą być identyczne** (plik `.gs` generowany z `index.html`). Adres skryptu tylko w `localStorage`, nigdy w repo (repo jest publiczne).

`sw.js` — network-first z kopią offline; przy zmianie listy plików podbij `CACHE`. Ikony PNG wygenerowane skryptem z `icon.svg`.

## Konwencje

- Cały interfejs po polsku, komunikaty po ludzku.
- Tekst od użytkownika zawsze przez `esc()`. Liczby przez `fmt()` (przecinek dziesiętny), wejście przez `num()`.
- Kolory przez zmienne CSS; kolory dni `--c-push/pull/upper` (fiolet/niebieski/zielony jak w Notion), akcent pomarańczowy.
- Dolne zakładki: Trening, Kalendarz, Ciało. Bez napisu z nazwą aplikacji u góry (po lewej status synchronizacji, po prawej zębatka ustawień). Wykres ćwiczenia to okienko otwierane z karty, nie osobna zakładka.
- Kalendarz: treningi pojawiają się same z zapisanych serii (kolor dnia); ręcznie zaznacza się tylko inne aktywności (`acts`, domyślnie Brzuch, można dopisać własne). Dotknięcie treningu/dnia otwiera Trening na tej dacie.
- Ciało: u góry lista rozwijana (co na wykresie) i „+ Nowy pomiar” po prawej; formularz pomiaru to okienko (waga −/+ 0,1, opcjonalne obwody, zapis przyciskiem), otwierane też dotknięciem wpisu w historii. Zakres wykresu: miesiąc / 3 mies. (domyślnie) / 6 mies. / wszystko; bez średniej (usunięta na prośbę użytkownika), kropki pomiarów jaskrawopomarańczowe (`--c-pt`), zmiana w wybranym zakresie. Historia: karta na pomiar, nagłówki miesięcy, waga ze zmianą od poprzedniej, obwody w siatce.
- Ustawienia pod zębatką. Okienko i ustawienia odkładają wpis w historii, żeby Wstecz na Androidzie je zamykał.
- Karta ćwiczenia: duże pola „Ostatnio” (ciężar + powtórzenia z każdej serii) i „Cel”; po zrobieniu „Dziś” (zielone) obok „Ostatnio”. Małe kółko (rozmiar numerka) w prawym górnym rogu = oznacz całe ćwiczenie jako zrobione (zapisuje wartości z edytora albo z ostatniego razu); ponowne dotknięcie odznacza, a wartości wracają przy kolejnym zaznaczeniu (`ui.undo`).
- Edytor (po rozwinięciu): ciężar −/+ (jeden dla wszystkich serii) i stałe wiersze powtórzeń −/+. **Zmiany to szkic (`ui.draft`) — nic nie zapisuje się automatycznie**; zapis tylko przyciskiem „Zapisz” (zwija kartę) albo kółkiem. Zwinięcie bez zapisu porzuca szkic.
- Ciężar i serie mają być duże i wyróżnione. Bez tekstów-instrukcji w interfejsie.
- Tylko ciemny motyw — jasnego nie dodawać.

## Plan rozwoju

1. ✅ Etap 1: plan, zapis serii, kafelki, wykres w okienku, synchronizacja. (Zamiana ćwiczeń, sygnał barku, jasny motyw i zakładka Postępy usunięte na prośbę użytkownika.)
2. ✅ Etap 2: kalendarz (automatycznie z treningów + inne aktywności) i zakładka Ciało (waga ze średnią 7-dniową, obwody).
3. Etap 3: raport dla AI do schowka (1/2/3 miesiące, z zasadami planu), edycja planu w aplikacji.
