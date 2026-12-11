# Siłka — aplikacja treningowa

Osobista aplikacja jednej osoby, używana na siłowni z telefonu (Android, zainstalowana jako PWA z GitHub Pages). Zastępuje codzienne korzystanie ze strony w Notion „Siłka - FULL BODY (3 dni) — Push / Pull / Upper - Fizjo”. **Strony w Notion nie zmieniamy** — posłużyła tylko jako źródło planu i ciężarów startowych (funkcja `seed()`, stan na 10.12.2026).

## Domena

- Plan: dni (`days`: push, pull, upper) → pozycje (`slots`) z zakresem powtórzeń `lo–hi`, liczbą serii i RIR. Każda pozycja ma listę zamienników `ex[]` i aktualnie wybrane ćwiczenie `cur`. Zamiana (⇄) zmienia `cur` na stałe.
- Ćwiczenie (`S.ex[id]`) ma **jedną historię niezależnie od dnia** — wyciskanie na płaskiej z Push i z Upper to ten sam wykres.
- `unit`: `kg` albo `kaf` (kafelki na maszynach bez opisanych kilogramów — wartość to liczba kafelków, nie przeliczamy na kg).
- `assist: true` — przeciwwaga (podciąganie na maszynie): **mniej kg = progres**. Każda logika porównująca ciężary musi to uwzględniać.
- Progresja podwójna: górny zakres we wszystkich seriach na tym samym ciężarze → podpowiedź „dołóż” (`progressHint`). Pozycje `noProg` (V-raise od fizjo) jej nie dostają — tam nie goni się ciężaru.
- Wynik treningu do wykrywania zastoju/spadku: szacowany 1RM Epleya; przy przeciwwadze najmniejszy ciężar, potem powtórzenia (`analyze`). Zastój = 3+ treningi bez poprawy rekordu.
- 🩹 flaga przy wpisie = sygnał z barku/łokcia (w planie reguła: +1 RIR następnym razem). Ma trafić do przyszłego raportu dla AI.

## Architektura

Jeden plik `index.html`, vanilla JS, bez budowania — ten sam wzorzec co wcześniejszy panel budżetu. Pełne przemalowanie `innerHTML` przy każdej zmianie, zdarzenia przez delegację: `data-act="akcja:param"` → `act()`. Pole ciężaru (`data-w`) aktualizuje stan bez przerysowania, żeby nie tracić focusu.

```
S  — {v:1, ex:{id:{id,name,unit,step,assist?}}, days:[{id,name,sub,color,slots:[…]}], workouts:[{id,date,day,imported?,entries:[{ex,flag,sets:[{w,r}]}]}], updatedAt}
ui — stan ulotny: tab, date, day, open (otwarta pozycja), w (wpisywane ciężary), sheet, ex (szczegóły ćwiczenia), metric, pt…
```

Trwałość: `localStorage` natychmiast, wysyłka do Google Apps Script po 1,5 s (`queuePush`). Skrypt trzyma `silownia.json` na Dysku i robi arkusz „Serie” (wiersz na serię). Konflikty: wygrywa nowszy `updatedAt` — nie przerabiać na merge bez prośby. Kod skryptu jest w stałej `GAS` i w `apps-script.gs` — **muszą być identyczne** (plik `.gs` generowany z `index.html`). Adres skryptu tylko w `localStorage`, nigdy w repo (repo jest publiczne).

`sw.js` — network-first z kopią offline; przy zmianie listy plików podbij `CACHE`. Ikony PNG wygenerowane skryptem z `icon.svg`.

## Konwencje

- Cały interfejs po polsku, komunikaty po ludzku.
- Tekst od użytkownika zawsze przez `esc()`. Liczby przez `fmt()` (przecinek dziesiętny), wejście przez `num()`.
- Kolory przez zmienne CSS; kolory dni `--c-push/pull/upper` (fiolet/niebieski/zielony jak w Notion), akcent pomarańczowy.
- Zapis serii ma zostać w 1–2 dotknięciach: dotknięcie liczby powtórzeń = zapis serii z bieżącym ciężarem.

## Plan rozwoju

1. ✅ Etap 1: plan, zapis serii, zamiana ćwiczeń, kafelki, wykresy, synchronizacja.
2. Etap 2: kalendarz (wypełniany automatycznie z treningów + ręczne wpisy, np. brzuch) i zakładka Ciało (waga ze średnią 7-dniową, obwody).
3. Etap 3: raport dla AI do schowka (1/2/3 miesiące, z zasadami planu), edycja planu w aplikacji.
