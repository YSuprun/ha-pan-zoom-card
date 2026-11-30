# HA Pan Zoom Card

A Home Assistant Lovelace custom card that places another Lovelace card on a virtual canvas. Pan with touch, zoom with a pinch gesture or mouse wheel, and optionally use a background image.

## Install with HACS

1. Open **HACS**.
2. Open the three-dot menu and choose **Custom repositories**.
3. Add `YSuprun/ha-pan-zoom-card` and select **Dashboard** as the category.
4. Download **HA Pan Zoom Card**.
5. Reload the Home Assistant frontend.

HACS manages the frontend resource; no manual folder creation, file copying, or resource YAML is needed.

## Configure

Add **HA Pan Zoom Card** from the dashboard card picker. The visual editor provides the virtual canvas size, optional background image, image fitting, and transparency options. Add or replace the embedded card using Home Assistant's native card picker, then configure it in Home Assistant's native card editor. No manual YAML editing is needed for cards that provide a visual editor.

Example:

```yaml
type: custom:pan-zoom-card
width: 1920
height: 1080
background: true
transparent: true
image: /local/floorplan.png
image_fit: contain
card:
  type: picture-elements
  image: /local/floorplan.png
  elements: []
```

### Options

| Option | Default | Description |
|---|---:|---|
| `width` | `1920` | Virtual canvas width in pixels |
| `height` | `1080` | Virtual canvas height in pixels |
| `background` | `true` | Show the theme card background behind the canvas |
| `transparent` | `true` | Make the embedded card background, shadow and border transparent |
| `fit_to_screen` | `true` | Fit the canvas to the available panel area on load and resize until the user zooms or pans | 
| `double_tap_to_fit` | `true` | Double-tap/double-click the canvas to restore the full-canvas view |
| `image` | — | Optional background image URL or Home Assistant `/local/...` path |
| `image_fit` | `cover` | Background image sizing: `cover`, `contain`, or `100% 100%` |
| `card` | required | Any Lovelace card configuration to display inside the canvas |

## Gestures

- Touch: drag to pan and use two fingers to zoom. Double-tap to fit the full canvas again.
- Mouse: use the wheel to zoom; Ctrl + drag or middle-button drag to pan. Double-click to fit the full canvas again.
- With `fit_to_screen` enabled, the canvas stays fitted when the panel resizes until the user manually zooms or pans.
