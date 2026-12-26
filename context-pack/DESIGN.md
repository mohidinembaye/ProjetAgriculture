---
name: "ProjetAgricole 2026"
description: "Système de design agritech sénégalais alliant clarté éditoriale, cartes bento translucides et contraste élevé pour la chaîne agricole de la récolte au marché."
---

## Overview

**ProjetAgricole** est une plateforme agritech 2026 dédiée à l'écosystème agricole du Sénégal et de l'Afrique de l'Ouest. Elle relie producteurs ruraux, agents de terrain, acheteurs urbains et analystes agronomiques autour d'une interface claire, fiable et vivante.

L'esthétique marie **Minimalisme éditorial** et **Glassmorphisme léger** : des surfaces claires inspirées de la terre claire et des feuilles de mil (`#F8FAF4`), un vert forêt sahélien profond (`#004526`) pour les actions principales, un accent ocre-latérite (`#C86428`) pour les moments de récolte, et des cartes bento translucides (`backdrop-blur`) sur les expériences immersives (Hero vidéo et Connexion).

## Colors

La palette repose sur un vert agricole profond (`primary`) garantissant un contraste WCAG AA/AAA sur fond clair, soutenu par des conteneurs tonaux organiques et des couleurs sémantiques strictement réservées aux états métier (`success`, `warning`, `error`, `accent`).

- **Primary :** Actions principales, navigation active et validation de récolte.
- **Accent :** Terre cuite sahélienne réservée aux repères saisonniers, étiquettes de terroir et points focaux.
- **Status (`success`, `warning`, `error`) :** États des signalements, alertes géographiques et codes d'erreur HTTP (`400`, `401`, `403`, `409`).

```yaml
colors:
  accent: "#C86428"
  on-accent: "#171717"
  accent-container: "#FFEDE2"
  on-accent-container: "#7A340C"
  success: "#14532D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#92400E"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  light:
    primary: "#004526"
    on-primary: "#FFFFFF"
    primary-container: "#1B5E3A"
    on-primary-container: "#92D5A8"
    secondary: "#4B6452"
    on-secondary: "#FFFFFF"
    secondary-container: "#CBE7D0"
    on-secondary-container: "#1E3526"
    tertiary: "#662731"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#823D47"
    on-tertiary-container: "#FFB2BA"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F8FAF4"
    on-background: "#191C19"
    surface: "#F8FAF4"
    surface-dim: "#D8DBD5"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F4EF"
    surface-container: "#ECEFE9"
    surface-container-high: "#E6E9E3"
    surface-container-highest: "#E1E3DE"
    on-surface: "#191C19"
    surface-variant: "#DCE5DB"
    on-surface-variant: "#404942"
    outline: "#707971"
    outline-variant: "#C0C9BF"
    inverse-surface: "#2E312E"
    inverse-on-surface: "#EFF2EC"
    inverse-primary: "#92D5A8"
  dark:
    primary: "#92D5A8"
    on-primary: "#00391E"
    primary-container: "#1B5E3A"
    on-primary-container: "#92D5A8"
    secondary: "#B2CDB7"
    on-secondary: "#1E3526"
    secondary-container: "#344C3B"
    on-secondary-container: "#CEE9D3"
    tertiary: "#FFB2BA"
    on-tertiary: "#571C26"
    tertiary-container: "#823D47"
    on-tertiary-container: "#FFB2BA"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#111411"
    on-background: "#E1E3DE"
    surface: "#111411"
    surface-dim: "#111411"
    surface-bright: "#363A36"
    surface-container-lowest: "#0B0F0C"
    surface-container-low: "#191C19"
    surface-container: "#1D201D"
    surface-container-high: "#272B27"
    surface-container-highest: "#323632"
    on-surface: "#E1E3DE"
    surface-variant: "#404942"
    on-surface-variant: "#C0C9BF"
    outline: "#8A938A"
    outline-variant: "#404942"
    inverse-surface: "#E1E3DE"
    inverse-on-surface: "#2E312E"
    inverse-primary: "#296A45"
```

## Typography

L'association typographique allie **Volkhov** pour les titres éditoriaux et d'accroche, **Lato** pour l'interface et les contenus longs en français, et **Spline Sans Mono** pour les chiffres tabulaires, identifiants de lots, coordonnées GPS et journaux immuables.

```yaml
typography:
  display-lg:
    fontFamily: "Volkhov"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Volkhov"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Volkhov"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Volkhov"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Volkhov"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Lato"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0.15px
  label-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

La mise en page desktop (`1440×900`) s'appuie sur une grille fluide à 12 colonnes centrée dans un conteneur maximal de `1360px` avec des marges latérales de `32px` et des gouttières de `24px`. Les grilles bento combinent des cartes de 4, 6, 8 ou 12 colonnes selon la priorité visuelle.

Sur mobile et tablette, les grilles multi-colonnes se replient en une seule colonne et la navigation supérieure bascule vers un tiroir compact.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 32px
```

## Elevation & Depth

La hiérarchie visuelle repose sur des **couches tonales** (`surface` → `surface-container-low` → `surface-container-lowest`) complétées par des bordures fines (`outline-variant`) et des ombres ambiantes très diffuses. Sur les sections vidéo (Hero Boutique et écran Connexion), les cartes adoptent un **glassmorphisme** maîtrisé (`bg-light-surface-container-lowest/85 backdrop-blur-md`) avec un voile sombre sous-jacent pour garantir une lisibilité parfaite du texte.

## Shapes

Les formes privilégient des arrondis généreux et organiques : `16px` (`lg`) pour les cartes bento, `12px` (`md`) pour les champs de formulaire et vignettes produits, `8px` (`DEFAULT`) pour les boutons et `9999px` (`full`) pour les badges de statut, filtres et pilules de stock.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Les micro-interactions sont fluides, nettes et respectent `prefers-reduced-motion`. Seules les propriétés `transform`, `opacity` et couleur sont animées. Les survols de cartes bento élèvent légèrement le contenu (`-translate-y-0.5`), tandis que les transitions d'onglets, tiroirs panier et flux vidéo ambiants utilisent des courbes décélérées douces.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
  ambient-drift:
    duration: 16000ms
    delay: 0ms
    timingFunction: ease-in-out
```

## Voice & Content Strategy

- **Ton :** Direct, concret, ancré dans le terrain agricole sénégalais (régions de Niayes, Casamance, Vallée du Fleuve, Bassin Arachidier) — sans jargon superflu.
- **Casse :** Casse de phrase (*Sentence case*) pour les titres, boutons et étiquettes ; majuscules réservées aux codes d'état techniques (`SIGNALE`, `ASSIGNE`, `COLLECTE_STOCKEE`, `EN_VENTE`, `SECHERESSE`, `MALADIE_ZONE`, `PRIX_FAVORABLE`).
- **Boutons d'action :** Toujours formulés à l'infinitif ou par un verbe d'action précis (`Ajouter au panier`, `Publier le lot`, `Soumettre le signalement`, `Exporter le journal`).
- **États d'erreur et de statut :** Chaque code HTTP (`400`, `401`, `403`, `409`) affiche un badge clair, la cause exacte en français et l'action corrective immédiate.
- **Unités et devises :** Montants en `FCFA` avec séparateur d'espaces (`1 450 FCFA/kg`), masses en `kg` ou `t`, coordonnées GPS en degrés décimaux (`14.7167° N, 17.4677° O`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
