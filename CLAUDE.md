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
S  — {v:1, ex:{id:{id,name,unit,step,assist?}}, days:[{id,name,sub,color,slots:[…]}], workouts:[{id,date,day,imported?,manual?,copy?,entries:[{ex,sets:[{w,r}]}]}] (manual = zaznaczony w Kalendarzu, zostaje nawet bez serii; copy = data treningu, z którego skopiowano — znika po pierwszej poprawce),
     body:[{id,date,weight?,waist?,chest?,arm?,hips?,thigh?,calf?}] (jeden pomiar na dzień), acts:['Brzuch',…], marks:[{date,type}] (kalendarz: inne aktywności), cal:2 (dawne ręczne znaczniki treningów jednorazowo zamienione na kopie treningów),
     imports:['avodiet-2026-12',…] (wykonane jednorazowe importy z BODY_IMPORTS — z sync czekają na pierwszy pull), updatedAt}
ui — stan ulotny: tab ('trening'|'kalendarz'|'cialo'|'wiecej'), prevTab, cal/calSel (kalendarz), rep ({date,day,open} — raport treningu w okienku), body (formularz pomiaru, metryka), date (zawsze dziś), day, open (otwarta pozycja), w (wpisywany ciężar), r (powtórzenia w niezaznaczonych seriach), chart (okienko z wykresem), metric, pt…
```

Trwałość: `localStorage` natychmiast, wysyłka do Google Apps Script po 1,5 s (`queuePush`). Skrypt trzyma `silownia.json` na Dysku i robi arkusze „Serie” (wiersz na serię), „Ciało” i „Aktywności”. Konflikty: wygrywa nowszy `updatedAt` — nie przerabiać na merge bez prośby. Kod skryptu jest w stałej `GAS` i w `apps-script.gs` — **muszą być identyczne** (plik `.gs` generowany z `index.html`). Adres skryptu tylko w `localStorage`, nigdy w repo (repo jest publiczne).

`sw.js` — network-first z kopią offline; przy zmianie listy plików podbij `CACHE`. Ikony PNG wygenerowane skryptem z `icon.svg`.

## Konwencje

- Cały interfejs po polsku, komunikaty po ludzku.
- Tekst od użytkownika zawsze przez `esc()`. Liczby przez `fmt()` (przecinek dziesiętny), wejście przez `num()`.
- Kolory przez zmienne CSS; kolory dni `--c-push/pull/upper` (fiolet/niebieski/zielony jak w Notion). **Wygląd w stylu Apple** (inspiracje w `inspo/`, kierunek w `.impeccable/surface-brief.md`): czarne tło, karty jednolite `--card` z włosową krawędzią `--edge` (bez gradientu w środku bloku — usunięty na prośbę użytkownika), font Inter. **Kolor według czynności:** zielony `.btn` = zapisz/zatwierdź i zrobione, czerwony `.btn.danger` = usuń/odrzuć, niebieski `.btn.add` = dodaj nowe, pomarańcz tylko „dołóż” (plus zastój i wykres ciała `--c-pt`), neutralny `.btn.ghost` = reszta. Kolorowe gradienty tylko tam, gdzie coś znaczą (Dziś, komunikaty, wybrany dzień, wykresy). Wykresy: gładka linia z gradientem i poświatą pod nią (`curve()`). Ikony to SVG z `ic()`: kształty pełne (`FILL`), proste znaki grubą kreską (`STROKE`) — bez emoji i znaków typu ✓ ‹ ›. Zamiast systemowych kontrolek własne: wybór dnia (`dpSheet`, okienko z miesiącem) i lista wyboru (`.menu`).
- **Ruch** (`afterRender`, skill emil:apple-design): sprężyny `spring(tłumienie, reakcja)` przez WAAPI. Element z `data-anim` animuje się przy pierwszym pojawieniu (`data-at`: sheet/fade/view/push/grow/pop/menu/slide); zamykanie gra wyjście tą samą drogą przez `leave()`, a każde dotknięcie od razu je kończy (nic nie blokuje). Tło aktywnej zakładki (`.navpill`) i wybranego dnia (`.daypill`) przesuwa się sprężyną. Przy „ogranicz ruch” tylko przenikania.
- Dolne zakładki: Trening, Kalendarz, Ciało. Bez napisu z nazwą aplikacji u góry (po lewej status synchronizacji: lokalnie / zapisuję / w chmurze / bez sieci / nie wysłano — dotknięcie ponawia; na Treningu w środku dzisiejsza data jako podpis — **Trening zapisuje się zawsze na dziś, bez wyboru daty**; po prawej zębatka ustawień). Pod spodem przełącznik dni (kapsuła z przesuwanym tłem w kolorze dnia) z postępem „2/7”, przy komplecie wypełniony kolorem dnia. Dolne menu to pływająca kapsuła. Wykres ćwiczenia to okienko otwierane z karty, nie osobna zakładka.
- Kalendarz: **treningi biorą się z zapisów** (`S.workouts`) — to, co wpiszesz na Treningu, pojawia się samo. U góry wybrany dzień i trzy duże przyciski Push/Pull/Upper (zaznaczony wypełniony kolorem dnia). Zaznaczenie dnia bez zapisu tworzy **kopię ostatniego wcześniejszego treningu tego dnia wpisanego przez Trening** (`copyWorkout`); drugie dotknięcie usuwa trening (pyta, gdy są w nim prawdziwe serie). Pod przyciskami wiersz każdego treningu z tego dnia → okienko z raportem (`repSheet`): te same karty i edytor co na Treningu (kontekst `cx()`), bez przycisku Wykres, z „Usuń trening”. Historia w wykresie ćwiczenia otwiera ten raport. Skopiowane treningi liczą się w historii i wykrywaniu zastoju jak zwykłe. Niżej inne aktywności (`acts`, domyślnie Brzuch; „+ Nowa” rozwija pole, usuwanie w ustawieniach). Siatka miesiąca z kolorowymi etykietami w komórkach; dotknięcie komórki tylko wybiera dzień. Przyszłych dni nie da się zaznaczyć. Pod siatką: treningi w tym tygodniu i w miesiącu, podział na dni, „Ostatnio” (ile dni temu).
- Ciało: u góry lista rozwijana (co na wykresie); „Nowy pomiar” to przycisk przyklejony nad dolną nawigacją (w zasięgu kciuka); formularz pomiaru to okienko (waga −/+ 0,1 — przepisana z ostatniego pomiaru jest przygaszona, dopóki jej nie ruszysz; obwody z ostatnimi wartościami jako podpowiedź; zapis przyciskiem), otwierane też dotknięciem wpisu w historii — wtedy zmiana daty przenosi pomiar. Zakres wykresu: miesiąc / 3 mies. (domyślnie) / 6 mies. / wszystko; bez średniej (usunięta na prośbę użytkownika), linia żółto-pomarańczowa z poświatą, zmiana w wybranym zakresie. Historia: zwarte wiersze w kartach miesięcy — data (pod nią wybrany obwód, gdy na wykresie nie waga), zmiana od poprzedniej wagi, waga; pełne obwody po dotknięciu wiersza.
- Ustawienia pod zębatką. Okienko i ustawienia odkładają wpis w historii, żeby Wstecz na Androidzie je zamykał.
- Karta ćwiczenia: duże pola „Ostatnio” (ciężar + powtórzenia z każdej serii) i „Cel”; po zrobieniu „Dziś” (zielone) obok „Ostatnio”. Kółko (34 px) w prawym górnym rogu = oznacz całe ćwiczenie jako zrobione (zapisuje wartości z edytora albo z ostatniego razu — **także gdy jest podpowiedź „dołóż”; użytkownik chce tak zostawić**). Po zapisie przy „Dziś” zielony znaczek postępu („+1 kg”, „+2 powt.”, „rekord”); ponowne dotknięcie odznacza, a wartości wracają przy kolejnym zaznaczeniu (`ui.undo`).
- Edytor (po rozwinięciu): ciężar −/+ (jeden dla wszystkich serii; „Różne ciężary” daje ciężar na serię — włącza się sam, gdy ostatnio był różny) i wiersze powtórzeń −/+ z „ostatnio N” (zielone/czerwone przy zmianie). „−” poniżej 1 = seria pominięta (nie zapisuje się), „+ Seria” dodaje wiersz. **Zmiany to szkic (`ui.drafts`, klucz data|dzień|pozycja, kopia w `localStorage` `silka:drafts`) — nic nie zapisuje się automatycznie**; zapis tylko przyciskiem „Zapisz” (zwija kartę) albo kółkiem. Szkic przeżywa zmianę zakładki, dnia, otwarcie innej karty i zamknięcie aplikacji (pomarańczowa kropka na numerku); porzuca go tylko zwinięcie karty.
- Komunikaty: zielony = zapis, czerwony = błąd, szary = reszta. Nieudany zapis w telefonie = stały czerwony baner z „Zapisz kopię”. Cele dotyku min. 44 px; drobny tekst w `--dim`/`--dim2` z kontrastem AA.
- Ciężar i serie mają być duże i wyróżnione. Bez tekstów-instrukcji w interfejsie.
- Tylko ciemny motyw — jasnego nie dodawać.

## Plan rozwoju

1. ✅ Etap 1: plan, zapis serii, kafelki, wykres w okienku, synchronizacja. (Zamiana ćwiczeń, sygnał barku, jasny motyw i zakładka Postępy usunięte na prośbę użytkownika.)
2. ✅ Etap 2: kalendarz (automatycznie z treningów + inne aktywności) i zakładka Ciało (waga ze średnią 7-dniową, obwody).
3. Etap 3: raport dla AI do schowka (1/2/3 miesiące, z zasadami planu), edycja planu w aplikacji.
