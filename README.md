# ![deStijl](https://deidee.com/logo.png?str=deStijl)

*deStijl* is het stijlblad van de websites van [deIdee](https://deidee.nl/) en aanverwante projecten, zoals [deMail](https://demail.nl/) en [deChat](https://dechat.nl/).

## Bijdragen

De broncode van *deStijl* is sinds augustus 2018 openbaar raadpleegbaar. De gepubliceerde bijdragebevoegdheden en eerder verleende toestemmingen blijven van kracht.

Het is toegestaan (en zelfs aangemoedigd) om een eigen aftakking (*fork*) van het project te maken om hier vervolgens wijzigingen in aan te brengen. Wijzigingen kunnen vervolgens middels een *pull request* aan *deIdee* worden voorgesteld. Het is vervolgens aan deIdee of deze wijzigingen worden overgenomen en gebruikt.

Oudere versies van *deStijl* zijn gearchiveerd in privérepositories op [GitLab](https://gitlab.com/).

## Implementatie

```html
<link rel="stylesheet" href="dist/de2023.min.css">
```

### CDN

```html
<link rel="stylesheet" href="https://hetcdn.nl/deidee/css/de2023.min.css">
```

## de2026

De nieuwe editie bouwt voort op de2023 en ondersteunt meerdere huisstijlen.
Gebruik `demo/de2026.css` (leesbaar) of `dist/de2026.min.css` (gecomprimeerd).

```html
<html lang="nl" data-brand="denous">
<link rel="stylesheet" href="dist/de2026.min.css">
```

Zonder `data-brand` of met `data-brand="deidee"` blijft deJade de standaard.
`data-brand="denous"` selecteert [deHalo](https://github.com/deidee/dehalo).
De expliciete deJade- en deHalo-classes blijven onafhankelijk van de gekozen huisstijl.
Gebruik `--brand-color` en `--brand-color-t` voor de actieve huisstijl,
`--brand-color-text` voor tekst op de normale lichte of donkere achtergrond,
of de classes `bg-brand`, `border-brand`, `fill-brand`, `stroke-brand` en `text-brand`.
De goudgele tint is niet geschikt voor gewone tekst op wit; daarvoor gebruikt
deNous een donkere goudbruine kleur, en in donkere modus deHalo zelf.

Bouwen: `npm ci`, `npx gulp sass`. Controleren: `npm test`.
De bestaande de2023-uitvoer kan afzonderlijk worden gebruikt en de nieuwe
editie wordt niet automatisch naar hetCDN gepubliceerd.

## Zie ook

- [deFlex](https://github.com/deidee/deflex)
- [deGrid](https://github.com/deidee/degrid)
- [deJade](https://github.com/deidee/dejade)
- [hetPalet](https://github.com/deidee/hetpalet)
- [Default.style](https://github.com/acjbizar/default.style)
- [deHalo](https://github.com/deidee/dehalo)
