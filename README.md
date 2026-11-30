# HA Pan Zoom Card

A Home Assistant Lovelace custom card for interactive floor plans. Place any number of native Lovelace cards and independent visual room zones over a background image. Every overlay is positioned and sized in percentages of the virtual plan, so the overlays move and scale together with the image.

## Install with HACS

1. Open **HACS**.
2. Open the three-dot menu and choose **Custom repositories**.
3. Add `YSuprun/ha-pan-zoom-card` and select **Dashboard**.
4. Download **HA Pan Zoom Card** and reload the Home Assistant frontend.

## Configure in the Home Assistant visual editor

Add **HA Pan Zoom Card** using the dashboard card picker. The editor uses Home Assistant's native media selector, card picker (`hui-card-picker`) and card editor (`hui-card-element-editor`).

- Set the virtual canvas width and height to match the floor-plan image's aspect ratio.
- Select the background image from the media picker or provide a `/local/...` path.
- Use **Add card** to add any number of Lovelace cards. Select each card and set its X, Y, width and height in percentages.
- Use **Add zone** to create independent room/area overlays. Zones have their own position, dimensions, outline color and fill opacity. They do not contain cards or entities.
- A zone may optionally have a `tap_action` in YAML for navigation, URL opening or more-info. The zone's geometry remains separate from the card overlays.

Example configuration:

```yaml
type: custom:pan-zoom-card
width: 1920
height: 1080
image: /local/floorplan.png
image_fit: contain
fit_to_screen: true
double_tap_to_fit: true
cards:
  - id: living_temperature
    x: 24
    y: 28
    width: 14
    height: 12
    card:
      type: sensor
      entity: sensor.living_temperature
  - id: kitchen_light
    x: 68
    y: 24
    width: 12
    height: 14
    card:
      type: light
      entity: light.kitchen
zones:
  - id: living
    name: Вітальня
    x: 10
    y: 10
    width: 35
    height: 40
    color: "#2196f3"
    opacity: 0.15
```

## Options

| Option | Default | Description |
|---|---:|---|
| `width` | `1920` | Virtual plan width in pixels |
| `height` | `1080` | Virtual plan height in pixels |
| `image` | — | Background image URL, media source or `/local/...` path |
| `image_fit` | `contain` | Background sizing: `contain`, `cover` or `100% 100%` |
| `cards` | `[]` | Independent Lovelace card overlays |
| `zones` | `[]` | Independent visual area overlays |
| `fit_to_screen` | `true` | Fit the whole plan to the available panel on load/resize until manually adjusted |
| `double_tap_to_fit` | `true` | Double-tap/double-click to restore the full-plan view |

### Card overlay fields

Each entry in `cards[]` has an optional `id`, percentage `x` and `y` coordinates, percentage `width` and `height`, and a native Lovelace `card` configuration. Coordinates are relative to the virtual plan, not the screen.

Optional per-card background settings:

| Field | Default | Description |
|---|---:|---|
| `transparent` | `false` | Enable background transparency for this card only |
| `background_transparency` | `35` | Background transparency from 0% (opaque) to 100% (fully transparent). Applies only when `transparent: true`; card content remains fully opaque. |

The plan canvas itself is always transparent. The surrounding panel background (theme color or dashboard background image) is controlled by Home Assistant's view/panel settings, not by this card.

### Zone fields

Each entry in `zones[]` has `id`, `name`, percentage `x`, `y`, `width`, `height`, `color` and `opacity` (0–1). Opacity affects the fill only; the outline and label remain visible. Zones are independent from the `cards[]` collection.

## Version 1.1.4

- Removed the obsolete global `transparent` and `background` options. The plan canvas remains transparent.
- Added per-card `transparent` and `background_transparency` controls in the selected card's settings.
- Fixed editor updates so changing values does not rebuild the form and lose input focus or scroll position.

## Gestures

- Touch: one-finger drag on the empty plan pans; two-finger pinch zooms. Double-tap restores the full plan.
- Mouse: wheel zooms; left-button drag on the empty plan pans. Double-click restores the full plan.
- Interactions inside overlay cards are not treated as single-pointer pan gestures.
