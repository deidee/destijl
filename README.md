# ![deStijl](https://deidee.com/logo.png?str=deStijl)

*deStijl* is het stijlblad van de websites van [deIdee](https://deidee.nl/) en aanverwante projecten, zoals [deMail](https://demail.nl/) en [deChat](https://dechat.nl/).

## Bijdragen

De broncode van *deStijl* is sinds augustus 2018 openbaar raadpleegbaar. De gepubliceerde bijdragebevoegdheden en eerder verleende toestemmingen blijven van kracht.

Het is toegestaan (en zelfs aangemoedigd) om een eigen aftakking (*fork*) van het project te maken om hier vervolgens wijzigingen in aan te brengen. Wijzigingen kunnen vervolgens middels een *pull request* aan *deIdee* worden voorgesteld. Het is vervolgens aan deIdee of deze wijzigingen worden overgenomen en gebruikt.

Oudere versies van *deStijl* zijn gearchiveerd in privérepositories op [GitLab](https://gitlab.com/).

## Implementatie

```html
<link rel="stylesheet" href="dist/css/de2026.min.css">
```

### CDN

```html
<link rel="stylesheet" href="https://hetcdn.nl/deidee/css/de2026.min.css">
```

## de2026

De2026 is het standaardstijlblad voor alle deIdee-websites en ondersteunt meerdere huisstijlen.
Gebruik `demo/css/de2026.css` (leesbaar) of `dist/css/de2026.min.css` (gecomprimeerd).
Dezelfde componenten worden ook nog gebruikt door de2023.

```html
<html lang="nl" data-brand="denous">
<link rel="stylesheet" href="dist/css/de2026.min.css">
```

Zonder `data-brand` of met `data-brand="deidee"` blijft deJade de standaard.
`data-brand="denous"` selecteert [deHalo](https://github.com/deidee/dehalo).
De kleuren van de componenten (waaronder deRuit, formulierelementen,
netwerkiconen, gradients en selecties) volgen de geselecteerde huisstijl. Ook
de bestaande `data-hetglas-jade`-variaties volgen het actieve palet; de
pseudo-willekeurige kleurverschillen tussen de variaties blijven behouden.
Links naar denous.nl (inclusief www.denous.nl) krijgen bij hover deHalo, ongeacht
de huisstijl van de huidige pagina. Andere merkspecifieke hoverkleuren blijven gelden.
Expliciete kleurclasses zoals `bg-dejade`, `bg--dejade` en `bg-dehalo` blijven
letterlijk deJade of deHalo; gebruik de merkneutrale utilities voor de actieve huisstijl.
Semantische statuskleuren worden niet door de huisstijl vervangen.
Gebruik `--brand-color` en `--brand-color-t` voor de actieve huisstijl,
`--brand-color-text` voor tekst op de normale lichte of donkere achtergrond,
of de classes `bg-brand`, `border-brand`, `fill-brand`, `stroke-brand` en `text-brand`.
De goudgele tint is niet geschikt voor gewone tekst op wit; daarvoor gebruikt
deNous een donkere goudbruine kleur, en in donkere modus deHalo zelf.
De expliciete deHalo-hoverkleur is, net als de andere merkspecifieke kleuren,
een accent en geen gegarandeerd toegankelijke tekstkleur.

Bouwen: `npm ci`, `npx gulp sass`. Controleren: `npm test`.
De bestaande de2023-uitvoer blijft beschikbaar voor oudere websites.
De nieuwe editie wordt niet automatisch naar hetCDN gepubliceerd.

## Zie ook

- [deFlex](https://github.com/deidee/deflex)
- [deGrid](https://github.com/deidee/degrid)
- [deJade](https://github.com/deidee/dejade)
- [hetPalet](https://github.com/deidee/hetpalet)
- [Default.style](https://github.com/acjbizar/default.style)
- [deHalo](https://github.com/deidee/dehalo)
