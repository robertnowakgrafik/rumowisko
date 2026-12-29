# Rumowisko

**Zagraj / Play:** https://robertnowakgrafik.github.io/rumowisko/

Gra 3D w przeglądarce: osiem budynków na skrzyżowaniu, które naprawdę pękają i się walą, auta, tramwaje i uciekający przechodnie, wyrzutnia, laser, ładunki i chwytak. Działa na komputerze i telefonie. Czysty JavaScript, bez kroku budowania.

*A 3D browser game: eight buildings on a crossroads that really break and collapse, cars, trams and pedestrians who run away, a rocket launcher, a laser, charges and a grapple. Desktop and phone. Plain JavaScript, no build step.*

## Sterowanie / Controls
Komputer: WASD ruch, mysz celowanie, lewy przycisk strzał, 1–4 broń. Podpowiedzi są na dole ekranu.
Telefon: lewa strona ekranu to ruch, prawa to celowanie, przyciski na ekranie.

## Uruchomienie lokalne / Run locally
`python3 -m http.server`, potem otwórz `http://localhost:8000`.

## Budowa / Code
- `js/budynki.js` dzieli budynki na kawałki, `js/uklad.js` ustawia je w mieście
- `js/sim.js` liczy podparcie, zawalanie, wybuchy, cięcie laserem, leje w ziemi i hałdę gruzu (Rapier)
- `js/ruch.js` prowadzi auta, tramwaje, światła i przechodniów
- `js/czesci.js` rozbija auta, tramwaj, drzewa i latarnie na części
- `js/render.js` materiały, niebo, odbicia, okluzja, bloom
- `js/fx.js` dym, ogień, iskry, kamienie; `js/miasto.js` ulica, auta, tramwaj, drzewa, szyldy
- `js/dzwiek.js` dźwięk syntezowany; `js/gra.js` pętla, gracz, sterowanie, powtórka

## Protoplasta / Predecessor
Pomysł na mechanikę pochodzi z gry [Aftershock](https://www.spawn.co/@mattshumer/aftershock) Matta Shumera. Kod, miasto, nazwy i modele są własne. Projekt nie jest z nią powiązany.

*The mechanics were inspired by Aftershock by Matt Shumer. The code, city, names and models here are original. Not affiliated.*

## Licencje / Third-party
- three.js 0.188 (MIT), Rapier 0.21 (Apache-2.0)
- Tekstury i niebo / textures and sky: Poly Haven (CC0)
- Kroje / fonts: Barlow Condensed, Big Shoulders Stencil, Limelight (OFL, Google Fonts)

Projekt i kierunek: Robert Nowak. Kod: Claude (Anthropic).
