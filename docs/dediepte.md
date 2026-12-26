# deDiepte

Progressieve uitbreiding van deStijl, gebaseerd op de Diepte II-experimenten.
De Sass is opgenomen in de2023 en daarmee ook in de2026. De JavaScript is
optioneel: laad `dist/js/descene.js` met `defer` op pagina's met diepte.

```html
<div data-descene>
  <div class="hetlood" data-dediepte="-.45"></div>
  <div class="deruit" data-dediepte=".35" data-deruit-shape="circle"></div>
  <div class="deruit" data-dediepte=".8" data-deruit-shape="diamond"></div>
  <div class="deruit hetpaneel" data-dediepte="1" data-dediepte-parallax="none">
    Stilstaande inhoud, bewegende schaduw.
  </div>
</div>
<script defer src="/js/descene.js"></script>
```

De pagina kan een standaardscène hebben (`<body data-descene>`). Geneste scènes
vormen een eigen scrollreferentie; per element geldt alleen de dichtstbijzijnde
scène. De diepte-API blijft `window.deDiepte`.

De scène heeft gewone CSS-geometrie; deDiepte positioneert of ordent de
elementen niet automatisch. Kies de compositie zelf met deGrid of eigen
positionering. Gebruik bij voorkeur parallax voor decoratieve elementen en
schakel deze uit voor bedieningselementen.

- `data-descene`: referentievlak voor scrollparallax.
- `data-dediepte`: relatieve, eindige numerieke diepte (ook negatief en nul).
  De verplaatsing gebruikt het teken; schaduwafstand en diffusie gebruiken
  de absolute waarde, zodat de blur nooit negatief wordt.
- `data-dediepte-parallax="none"`: behouden positie, ook met dynamisch licht.
- `data-dediepte-shadow="none"`: behoud de gewone statische schaduw.
  `data-hetlood-relief="none"` blijft een volledig schaduwloze contour.
- `data-dediepte-diffusion="none"`: behoud de ingestelde glasdiffusie.
  Anders vermenigvuldigt deDiepte de bestaande materiaal- of expliciete
  diffusie met de absolute diepte.
- De schaduw wordt alleen op hetLood toegepast, niet op hetGlas. De
  contour van geroteerde deRuit-pseudo-elementen wordt tegengesteld
  gecorrigeerd zodat het licht in schermcoördinaten blijft.

De werking is opt-in. Zonder script, bij verminderde beweging of
geforceerde kleuren blijven de oorspronkelijke panelen behouden.
Verminderde transparantie blijft via deRuit werken. Verplaatsing gebruikt
`translate` en overschrijft dus niet een bestaande `transform`; reserveer
wel de individuele `translate`-eigenschap voor deDiepte op deze elementen.
Een scène zelf dient stationair te blijven.

## Instellingen

```js
window.deDiepte.configure({
    pointer: 12,
    scroll: 32,
    tilt: 12,
    inertia: 65,
    shadow: 2,
    dynamicLight: true,
    motion: true
});
```

Afstanden in CSS-pixels, inertie in procenten. De grenzen en
standaardwaarden zijn die uit de oorspronkelijke proef. De oorspronkelijke
diffusiewaarde (4 px) komt uit deRuit. Aanpassen kan met de bestaande
`--hetglas-diffusion` of het diffusieattribuut.

`refresh()` herleest scènes, bijvoorbeeld na het toevoegen van HTML.
`reset()` herstelt de standaardinstellingen en kalibreert de bron.
`getState()` geeft de huidige instellingen en sensorstatus.

Apparaatkanteling is alleen beschikbaar na een expliciete gebruikersactie
en op browsers die DeviceOrientation ondersteunen in een veilige context.
Roep `enableTilt()` rechtstreeks vanuit een klik aan. Gebruik
`disableTilt()` en `calibrate()` om de sensor te stoppen of opnieuw te ijken.
Het document krijgt een `dediepte:sensor`-event met `detail.status` voor de
statusweergave. Bij geweigerde toestemming of ontbrekende sensorgegevens
blijven pointer- en scrolleffecten werken.

## Bouwen

`gulp default` bouwt Sass, iconen, JS en Twig-demo's.
`gulp js` kopieert uitsluitend de zelfstandige scripts naar `demo/js` en
`dist/js`. De demo staat in `templates/demo-dediepte.html.twig`.
