---
name: rootlab-zespol
description: Zasady pracy zespołu nad repozytorium RootLab (try_hack_me_for_beginners). Używaj przed każdą zmianą w kodzie, commitem, gałęzią, pull requestem, scaleniem lub wydaniem w tym repo, przy konfliktach oraz przy pytaniach „co się zmieniło”.
---

# RootLab: praca w zespole

Nad repo pracują trzy osoby: RobertBudnik (właściciel), makswos i p1terek. Każda może mieć
niewypchnięte zmiany, więc nie zakładaj, że lokalny stan jest aktualny.

## Zanim zaczniesz

1. `git status -sb` i `git fetch origin`. Sprawdź, co doszło: `git log --oneline HEAD..origin/main`.
2. `gh pr list`. Jeśli ktoś zmienia te same pliki, powiedz o tym użytkownikowi.
3. Przy czystym katalogu: `npm run aktualizuj`. Przy niezapisanych zmianach najpierw je pokaż
   i ustal z użytkownikiem, co z nimi zrobić. Nie kasuj cudzej pracy.

## Zmiana

- Nowa gałąź z aktualnego main: `feat/…`, `fix/…` albo `docs/…`. Jedna gałąź to jeden temat.
- Dodawaj do commita konkretne pliki, nie `git add -A`.
- Tytuł commita krótki, po angielsku, jak w dotychczasowej historii.
- Bez dopisków `Co-Authored-By: Claude` i „Generated with Claude Code” w commitach i PR-ach.
- Nie przepisuj wypchniętej historii i nie używaj `--force` na main.
- Repo jest publiczne: żadnych haseł, tokenów ani klucza `service_role` z Supabase.

## Pull request

- Opis po polsku: co się zmienia, jak to sprawdzono, czego nie sprawdzono.
- Poproś o przegląd jedną z pozostałych osób. Scalaj dopiero, gdy użytkownik o to poprosi.
- Konflikt rozwiązuj, zachowując intencję obu stron. Gdy nie da się jej ustalić, zapytaj.

## Kod

- Opis budowy: `docs/ARCHITEKTURA.md`. Opis ekranów: `docs/EKRANY.md`. Zmieniasz działanie, popraw też opis.
- Teksty interfejsu po polsku i angielsku w `src/i18n.js`, zawsze oba języki.
- Nowy kanał IPC wymaga zmian w `lab/ipc.js` i `preload.js`.
- Podpowiedzi w pokojach nie zawierają gotowych poleceń. Nie kopiuj treści z TryHackMe.
- Ataki tylko na maszyny labu tej aplikacji. Cel nie może być dostępny z sieci lokalnej.
- Zmiana pliku yaml bazy albo dołączanego do niej pliku wymusza u każdego przebudowę maszyny.
  Narzędzia dokładaj przy starcie labu, jak `attackerTools()` w `lab/orchestrator.js`.

## Sprawdzenie

- `node --check <plik>` dla każdego zmienionego pliku JS.
- Zmiana w interfejsie: uruchom `npm start` i obejrzyj ekran.
- Zmiana w pokoju: `node test/verify-rooms.js <prefiks>` przy działającym labie.

## Wydanie

Wydanie trafia przez „Zaktualizuj” do wszystkich użytkowników, więc tylko na wyraźną prośbę.

1. Podnieś wersję w `package.json` i `package-lock.json`, scal zmianę do main.
2. Ustal z zespołem, że nikt inny nie wydaje w tym samym czasie.
3. `npm run wydanie` z czystego main. Skrypt kasuje folder `dist/`.
