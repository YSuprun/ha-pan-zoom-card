class HAPanZoomCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("pan-zoom-card-editor");
  }

  static getStubConfig() {
    return {
      width: 1920,
      height: 1080,
      transparent: true,
      background: true,
      fit_to_screen: true,
      double_tap_to_fit: true,
      card: { type: "markdown", content: "HA Pan Zoom Card" }
    };
  }

  setConfig(config) {
    this.config = config;
    // setConfig rebuilds the stage, so the background must be applied to the new stage.
    this._backgroundImageSource = null;
    this._backgroundImagePromise = null;
    this.W = Number(config.width) || 1920;
    this.H = Number(config.height) || 1080;
    this._background = config.background === false ? "transparent" : "var(--card-background-color, var(--ha-card-background, #fff))";
    this._fitToScreen = config.fit_to_screen !== false;
    this._doubleTapToFit = config.double_tap_to_fit !== false;

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }

    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.replaceChildren();

    const style = document.createElement("style");
    style.textContent = `
      :host {
        display: block;
        width: 100%;
        height: 100%;
        overflow: hidden;
        margin: 0;
        background: ${this._background};
      }
      .viewport {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        touch-action: none;
        background: ${this._background};
      }
      .stage {
        position: absolute;
        left: 0;
        top: 0;
        width: ${this.W}px;
        height: ${this.H}px;
        transform-origin: 0 0;
        will-change: transform;
        background: ${this._background};
      }
    `;

    this._viewport = document.createElement("div");
    this._viewport.className = "viewport";

    this._stage = document.createElement("div");
    this._stage.className = "stage";

    this._viewport.appendChild(this._stage);
    root.append(style, this._viewport);

    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.pointers = new Map();
    this.drag = null;
    this.pinch = null;
    this.moved = false;
    this.initialized = false;
    this.userAdjusted = false;
    this._lastTap = null;

    this._viewport.addEventListener("wheel", e => this.onWheel(e), {
      passive: false
    });

    this._viewport.addEventListener("pointerdown", e => this.onDown(e));
    this._viewport.addEventListener("pointermove", e => this.onMove(e));
    this._viewport.addEventListener("pointerup", e => this.onUp(e));
    this._viewport.addEventListener("pointercancel", e => this.onUp(e));
    this._viewport.addEventListener("dblclick", e => {
      if (!this._doubleTapToFit) return;
      e.preventDefault();
      e.stopPropagation();
      this.fit(true);
    });

    this._viewport.addEventListener("click", e => {
      if (this.moved) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.moved = false;
      }
    }, true);

    this._resizeObserver = new ResizeObserver(() => this.fit());
    this._resizeObserver.observe(this._viewport);

    // A card added with only { type: "custom:pan-zoom-card" } has no
    // embedded card yet. Keep the canvas alive and wait for the editor
    // to supply one instead of passing undefined to HA's card factory.
    if (this.config.card && this.config.card.type) {
      this.createInnerCard();
    } else {
      this._stage.textContent = "Додайте внутрішню картку в налаштуваннях Pan Zoom Card";
      this._stage.style.display = "grid";
      this._stage.style.placeItems = "center";
      this._stage.style.color = "var(--secondary-text-color)";
    }
  }

  async createInnerCard() {
    try {
      if (!this.config?.card?.type) return;
      const helpers = await window.loadCardHelpers();

      this._card = helpers.createCardElement(this.config.card);
      this._card.style.width = `${this.W}px`;
      this._card.style.maxWidth = "none";
      if (this.config.transparent !== false) {
        this._card.style.setProperty("--ha-card-background", "transparent", "important");
        this._card.style.setProperty("--card-background-color", "transparent", "important");
        this._card.style.setProperty("--ha-card-box-shadow", "none", "important");
        this._card.style.setProperty("--ha-card-border-width", "0px", "important");
      }

      if (this._hass) this._card.hass = this._hass;
      if (this._lovelace) this._card.lovelace = this._lovelace;

      this._stage.appendChild(this._card);
      await this._applyBackgroundImage();
      this.fit();
    } catch (err) {
      console.error("HAPanZoomCard: card creation failed", err);
      this._stage.textContent = "Не вдалося створити внутрішню картку";
    }
  }

  async _applyBackgroundImage() {
    if (!this._stage) return;
    const selected = this.config.image;
    const imageValue = selected && typeof selected === "object"
      ? selected.media_content_id
      : selected || this.config.image_url || "";
    const requestedImage = String(imageValue || "");

    if (!requestedImage) {
      this._backgroundImageSource = "";
      this._backgroundImagePromise = null;
      this._stage.style.backgroundImage = "";
      return;
    }

    // Do not resolve the same media-source URL on every hass state update.
    if (this._backgroundImageSource === requestedImage) {
      if (this._backgroundImagePromise) return this._backgroundImagePromise;
      return;
    }

    this._backgroundImageSource = requestedImage;
    this._backgroundImagePromise = (async () => {
      let imageUrl = requestedImage;
      if (imageUrl.startsWith("media-source://")) {
        try {
          if (!this._hass) {
            this._backgroundImageSource = null;
            return;
          }
          const resolved = await this._hass.callWS({
            type: "media_source/resolve_media",
            media_content_id: requestedImage
          });
          imageUrl = resolved.url;
        } catch (err) {
          console.warn("HAPanZoomCard: could not resolve background image", err);
          if (this._backgroundImageSource === requestedImage) {
            this._backgroundImageSource = null;
          }
          return;
        }
      }

      if (!this._stage || this._backgroundImageSource !== requestedImage) return;

      this._stage.style.backgroundImage = `url("${imageUrl.replace(/["\\\\]/g, "")}")`;
      this._stage.style.backgroundSize = this.config.image_fit || "cover";
      this._stage.style.backgroundPosition = "center";
      this._stage.style.backgroundRepeat = "no-repeat";
      this._backgroundImagePromise = null;
    })();

    return this._backgroundImagePromise;
  }

  set hass(value) {
    this._hass = value;
    if (this._card) this._card.hass = value;
    if (this._stage && (this.config.image || this.config.image_url) &&
        this._backgroundImageSource == null) {
      this._applyBackgroundImage();
    }
  }

  set lovelace(value) {
    this._lovelace = value;
    if (this._card) this._card.lovelace = value;
  }

  getCardSize() {
    return 10;
  }

  fit(force = false) {
    if (!this._viewport) return;

    const r = this._viewport.getBoundingClientRect();
    if (!r.width || !r.height) return;

    // Keep the canvas fitted on first render and on panel resize until
    // the user takes control. A forced fit is used by the double-tap gesture.
    if (force || (!this.initialized && this._fitToScreen) ||
        (this._fitToScreen && !this.userAdjusted)) {
      this.scale = Math.min(r.width / this.W, r.height / this.H);
      this.x = (r.width - this.W * this.scale) / 2;
      this.y = (r.height - this.H * this.scale) / 2;
      this.initialized = true;
      this.userAdjusted = false;
    } else if (!this.initialized) {
      this.scale = 1;
      this.x = 0;
      this.y = 0;
      this.initialized = true;
    }

    this.apply();
  }

  apply() {
    this._stage.style.transform =
      `translate(${this.x}px, ${this.y}px) scale(${this.scale})`;
  }

  zoom(factor, cx, cy) {
    const old = this.scale;
    const next = Math.max(0.2, Math.min(5, old * factor));

    this.x = cx - (cx - this.x) * next / old;
    this.y = cy - (cy - this.y) * next / old;
    this.scale = next;
    this.userAdjusted = true;
    this.apply();
  }

  onWheel(e) {
    e.preventDefault();

    const r = this._viewport.getBoundingClientRect();

    this.zoom(
      Math.exp(-e.deltaY * 0.0015),
      e.clientX - r.left,
      e.clientY - r.top
    );
  }

  onDown(e) {
    const touch = e.pointerType === "touch";
    const mousePan = e.pointerType === "mouse" &&
      (e.ctrlKey || e.button === 1);

    if (!touch && !mousePan) return;

    if (e.pointerType === "mouse") e.preventDefault();

    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });

    this._viewport.setPointerCapture(e.pointerId);

    if (this.pointers.size === 1) {
      this.drag = {
        x: e.clientX,
        y: e.clientY,
        baseX: this.x,
        baseY: this.y
      };
    }

    if (this.pointers.size === 2) {
      const p = [...this.pointers.values()];
      const midX = (p[0].x + p[1].x) / 2;
      const midY = (p[0].y + p[1].y) / 2;

      this.pinch = {
        distance: Math.hypot(
          p[0].x - p[1].x,
          p[0].y - p[1].y
        ),
        scale: this.scale,
        anchorX: (midX - this.x) / this.scale,
        anchorY: (midY - this.y) / this.scale
      };
    }
  }

  onMove(e) {
    if (!this.pointers.has(e.pointerId)) return;

    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });

    if (this.pointers.size === 2 && this.pinch) {
      const p = [...this.pointers.values()];
      const midX = (p[0].x + p[1].x) / 2;
      const midY = (p[0].y + p[1].y) / 2;

      const distance = Math.hypot(
        p[0].x - p[1].x,
        p[0].y - p[1].y
      );

      this.scale = Math.max(0.2, Math.min(
        5,
        this.pinch.scale * distance / this.pinch.distance
      ));

      const r = this._viewport.getBoundingClientRect();

      this.x = midX - r.left - this.pinch.anchorX * this.scale;
      this.y = midY - r.top - this.pinch.anchorY * this.scale;

      this.moved = true;
      this.apply();
      e.preventDefault();
      return;
    }

    if (this.pointers.size === 1 && this.drag) {
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;

      if (Math.abs(dx) + Math.abs(dy) > 5) this.moved = true;

      if (this.moved) {
        this.x = this.drag.baseX + dx;
        this.y = this.drag.baseY + dy;
        this.userAdjusted = true;
        this.apply();
        e.preventDefault();
      }
    }
  }

  onUp(e) {
    const wasTouch = e.pointerType === "touch";
    const tapX = e.clientX;
    const tapY = e.clientY;
    const wasTap = wasTouch && !this.moved && this.pointers.size === 1;
    this.pointers.delete(e.pointerId);

    if (wasTap && this._doubleTapToFit) {
      const now = Date.now();
      const previous = this._lastTap;
      if (previous && now - previous.time < 350 &&
          Math.hypot(tapX - previous.x, tapY - previous.y) < 40) {
        this._lastTap = null;
        this.fit(true);
      } else {
        this._lastTap = { time: now, x: tapX, y: tapY };
      }
    }

    if (this.pointers.size === 0) {
      this.drag = null;
      this.pinch = null;
    } else if (this.pointers.size === 1) {
      const p = [...this.pointers.values()][0];

      this.drag = {
        x: p.x,
        y: p.y,
        baseX: this.x,
        baseY: this.y
      };

      this.pinch = null;
    }

    if (this.moved) {
      setTimeout(() => { this.moved = false; }, 150);
    }
  }

  disconnectedCallback() {
    if (this._resizeObserver) this._resizeObserver.disconnect();
  }
}

if (!customElements.get("pan-zoom-card")) {
  customElements.define("pan-zoom-card", HAPanZoomCard);
}


// Home Assistant visual configuration editor.
// Uses HA's native card picker and native card editor for the embedded card.
class HAPanZoomCardEditor extends HTMLElement {
  constructor() {
    super();
    this._config = {};
    this._pickerVisible = false;
    this._preloadStarted = false;
  }

  setConfig(config) {
    this._config = { ...config };
    this.render();
  }

  connectedCallback() {
    this._preloadNativeEditors();
    if (this._config) this.render();
  }

  async _preloadNativeEditors() {
    if (this._preloadStarted) return;
    this._preloadStarted = true;
    try {
      const helpers = await window.loadCardHelpers();
      // Loading HA's built-in stack-card editor registers its native
      // hui-card-picker and hui-card-element-editor dependencies.
      helpers.createCardElement({ type: "vertical-stack", cards: [] });
      await customElements.whenDefined("hui-vertical-stack-card");
      const stackClass = customElements.get("hui-vertical-stack-card");
      if (stackClass && stackClass.getConfigElement) {
        await stackClass.getConfigElement();
      }
      await Promise.all([
        customElements.whenDefined("hui-card-picker"),
        customElements.whenDefined("hui-card-element-editor")
      ]);
      if (this.isConnected) this.render();
    } catch (err) {
      console.warn("HAPanZoomCard: could not preload Home Assistant card editor", err);
    }
  }

  set hass(value) {
    this._hass = value;
    for (const el of this.querySelectorAll("ha-form, hui-card-picker, hui-card-element-editor")) {
      el.hass = value;
    }
  }

  get hass() {
    return this._hass;
  }

  set lovelace(value) {
    this._lovelace = value;
    const picker = this.querySelector("hui-card-picker");
    const editor = this.querySelector("hui-card-element-editor");
    if (picker) picker.lovelace = value;
    if (editor) editor.lovelace = value;
  }

  get lovelace() {
    return this._lovelace;
  }

  _fireChanged() {
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: this._config },
      bubbles: true,
      composed: true
    }));
  }

  _pickCard(ev) {
    ev.stopPropagation();
    const card = ev.detail && ev.detail.config;
    if (!card) return;
    this._config = { ...this._config, card };
    this._pickerVisible = false;
    this._fireChanged();
    this.render();
  }

  _innerCardChanged(ev) {
    ev.stopPropagation();
    const card = ev.detail && ev.detail.config;
    if (!card) return;
    this._config = { ...this._config, card };
    this._fireChanged();
  }

  render() {
    if (!this._config) return;
    this.innerHTML = "";

    const form = document.createElement("ha-form");
    form.hass = this._hass;
    form.data = {
      width: this._config.width ?? 1920,
      height: this._config.height ?? 1080,
      image: this._config.image
        ? (typeof this._config.image === "object"
            ? this._config.image
            : (this._config.image.startsWith("media-source://")
                ? { media_content_id: this._config.image, media_content_type: "image" }
                : undefined))
        : undefined,
      image_url: this._config.image_url ??
        (typeof this._config.image === "string" && !this._config.image.startsWith("media-source://")
          ? this._config.image
          : ""),
      image_fit: this._config.image_fit ?? "cover",
      background: this._config.background !== false,
      transparent: this._config.transparent !== false,
      fit_to_screen: this._config.fit_to_screen !== false,
      double_tap_to_fit: this._config.double_tap_to_fit !== false
    };
    form.schema = [
      { name: "width", label: "Ширина полотна (px)", selector: { number: { min: 1, max: 10000, mode: "box" } } },
      { name: "height", label: "Висота полотна (px)", selector: { number: { min: 1, max: 10000, mode: "box" } } },
      { name: "image", label: "Фонове зображення з медіатеки", selector: { media: { accept: ["image/*"], image_upload: true } } },
      { name: "image_url", label: "Або URL / шлях /local/...", selector: { text: {} } },
      { name: "image_fit", label: "Масштаб фонового зображення", selector: { select: { options: [{ value: "cover", label: "Заповнити" }, { value: "contain", label: "Вмістити" }, { value: "100% 100%", label: "Розтягнути" }] } } },
      { name: "background", label: "Показувати фон картки", selector: { boolean: {} } },
      { name: "transparent", label: "Прозора внутрішня картка", selector: { boolean: {} } },
      { name: "fit_to_screen", label: "Автоматично вписувати полотно в панель", selector: { boolean: {} } },
      { name: "double_tap_to_fit", label: "Подвійний тап — повернути повний огляд", selector: { boolean: {} } }
    ];
    form.addEventListener("value-changed", ev => {
      ev.stopPropagation();
      const values = { ...ev.detail.value };
      if (values.image && typeof values.image === "object") {
        values.image = values.image.media_content_id || "";
        if (values.image) values.image_url = "";
      }
      if (values.image_url && values.image_url !== this._config.image_url) {
        values.image = "";
      }
      this._config = { ...this._config, ...values };
      this._fireChanged();
    });

    const section = document.createElement("div");
    section.style.cssText = "margin-top:20px;border-top:1px solid var(--divider-color);padding-top:16px";
    const title = document.createElement("div");
    title.textContent = "Внутрішня картка";
    title.style.cssText = "font-weight:500;margin-bottom:12px";
    section.appendChild(title);

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;align-items:center;margin-bottom:12px";
    const choose = document.createElement("button");
    choose.type = "button";
    choose.textContent = this._config.card ? "Замінити картку" : "Додати картку";
    choose.style.cssText = "border:0;border-radius:6px;padding:8px 14px;background:var(--primary-color);color:var(--text-primary-color);cursor:pointer";
    choose.addEventListener("click", () => {
      this._pickerVisible = true;
      this.render();
    });
    actions.appendChild(choose);
    if (this._config.card) {
      const type = document.createElement("span");
      type.textContent = this._config.card.type || "";
      type.style.cssText = "color:var(--secondary-text-color)";
      actions.appendChild(type);
    }
    section.appendChild(actions);

    if (this._pickerVisible || !this._config.card) {
      const picker = document.createElement("hui-card-picker");
      picker.hass = this._hass;
      picker.lovelace = this._lovelace || { views: [] };
      picker.addEventListener("config-changed", ev => this._pickCard(ev));
      section.appendChild(picker);
      if (this._pickerVisible && this._config.card) {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "Скасувати";
        cancel.style.cssText = "margin-top:8px;border:1px solid var(--divider-color);border-radius:6px;padding:7px 12px;background:var(--card-background-color);color:var(--primary-text-color);cursor:pointer";
        cancel.addEventListener("click", () => {
          this._pickerVisible = false;
          this.render();
        });
        section.appendChild(cancel);
      }
    } else {
      const editor = document.createElement("hui-card-element-editor");
      editor.hass = this._hass;
      editor.lovelace = this._lovelace || { views: [] };
      editor.value = this._config.card;
      editor.addEventListener("config-changed", ev => this._innerCardChanged(ev));
      section.appendChild(editor);
    }

    this.append(form, section);
  }
}

if (!customElements.get("pan-zoom-card-editor")) {
  customElements.define("pan-zoom-card-editor", HAPanZoomCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "pan-zoom-card")) {
  window.customCards.push({
    type: "pan-zoom-card",
    name: "HA Pan Zoom Card",
    description: "Полотно з масштабуванням і переміщенням для будь-якої картки Home Assistant.",
    preview: false,
    configurable: true,
    documentationURL: "https://github.com/YSuprun/ha-pan-zoom-card"
  });
}
