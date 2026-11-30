class HAPanZoomCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("pan-zoom-card-editor");
  }

  static getStubConfig() {
    return {
      width: 1920,
      height: 1080,
      fit_to_screen: true,
      double_tap_to_fit: true,
      cards: [{ id: "card-1", x: 5, y: 5, width: 30, height: 25, card: { type: "markdown", content: "HA Pan Zoom Card" } }],
      zones: []
    };
  }

  setConfig(config) {
    this.config={...config};this._cards=Array.isArray(config.cards)?config.cards:(config.card?[{id:"legacy-card",x:0,y:0,width:100,height:100,card:config.card}]:[]);
    this._zones=Array.isArray(config.zones)?config.zones:[];this._backgroundImageSource=null;this._backgroundImagePromise=null;
    this.W=Number(config.width)||1920;this.H=Number(config.height)||1080;this._background="transparent";
    this._fitToScreen=config.fit_to_screen!==false;this._doubleTapToFit=config.double_tap_to_fit!==false;
    if(this._resizeObserver){this._resizeObserver.disconnect();this._resizeObserver=null}
    const root=this.shadowRoot||this.attachShadow({mode:"open"});root.replaceChildren();
    const style=document.createElement("style");style.textContent=':host{display:block;width:100%;height:100%;overflow:hidden;margin:0;background:'+this._background+'}.viewport{position:relative;width:100%;height:100%;min-height:180px;overflow:hidden;touch-action:none;background:'+this._background+'}.stage{position:absolute;left:0;top:0;width:'+this.W+'px;height:'+this.H+'px;transform-origin:0 0;will-change:transform;background:'+this._background+'}.overlay-card{position:absolute;box-sizing:border-box;overflow:hidden;z-index:2}.overlay-card>*{width:100%!important;height:100%;max-width:none!important;box-sizing:border-box}.overlay-card ha-card{height:100%;overflow:auto}.zone{position:absolute;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:2px solid var(--zone-color);background:var(--zone-fill);color:var(--primary-text-color);font-size:22px;font-weight:500;z-index:1;cursor:pointer;user-select:none}';
    this._viewport=document.createElement("div");this._viewport.className="viewport";this._stage=document.createElement("div");this._stage.className="stage";this._viewport.append(this._stage);root.append(style,this._viewport);
    this.scale=1;this.x=0;this.y=0;this.pointers=new Map();this.drag=null;this.pinch=null;this.moved=false;this.initialized=false;this.userAdjusted=false;this._lastTap=null;
    this._renderZones();this.createInnerCard();
    this._viewport.addEventListener("wheel",e=>this.onWheel(e),{passive:false});this._viewport.addEventListener("pointerdown",e=>this.onDown(e));this._viewport.addEventListener("pointermove",e=>this.onMove(e));this._viewport.addEventListener("pointerup",e=>this.onUp(e));this._viewport.addEventListener("pointercancel",e=>this.onUp(e));
    this._viewport.addEventListener("dblclick",e=>{if(this._doubleTapToFit&&!e.target.closest(".overlay-card")){e.preventDefault();this.fit(true)}});
    this._resizeObserver=new ResizeObserver(()=>this.fit());this._resizeObserver.observe(this._viewport);
  }

  _renderZones() {
    for(const z of this._zones){const el=document.createElement("div");el.className="zone";el.textContent=z.name||z.id||"Зона";
      const x=Math.max(0,Math.min(100,Number(z.x)||0)),y=Math.max(0,Math.min(100,Number(z.y)||0)),w=Math.max(.1,Math.min(100-x,Number(z.width)||20)),h=Math.max(.1,Math.min(100-y,Number(z.height)||20));
      el.style.left=x+"%";el.style.top=y+"%";el.style.width=w+"%";el.style.height=h+"%";
      const color=z.color||"#2196f3",a=Math.max(0,Math.min(1,Number(z.opacity??.15)));let m=color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i),fill=color;
      if(m){let hex=m[1];if(hex.length===3)hex=[...hex].map(c=>c+c).join("");let n=parseInt(hex,16);fill="rgba("+(n>>16)+","+((n>>8)&255)+","+(n&255)+","+a+")"}
      el.style.setProperty("--zone-color",color);el.style.setProperty("--zone-fill",fill);
      el.addEventListener("click",()=>{let act=z.tap_action||{};if(act.action==="more-info"&&act.entity)this.dispatchEvent(new CustomEvent("hass-more-info",{detail:{entityId:act.entity},bubbles:true,composed:true}));else if(act.action==="navigate"&&act.navigation_path){history.pushState(null,"",act.navigation_path);window.dispatchEvent(new Event("location-changed"))}else if(act.action==="url"&&act.url_path)window.open(act.url_path,"_blank","noopener")});
      this._stage.appendChild(el)}
  }

  async createInnerCard() {
    try{const helpers=await window.loadCardHelpers();for(const item of this._cards){if(!item.card?.type)continue;
      const wrap=document.createElement("div");wrap.className="overlay-card";wrap.dataset.cardId=item.id||"";
      const x=Math.max(0,Math.min(100,Number(item.x)||0)),y=Math.max(0,Math.min(100,Number(item.y)||0)),w=Math.max(.1,Math.min(100-x,Number(item.width)||20)),h=Math.max(.1,Math.min(100-y,Number(item.height)||20));
      wrap.style.left=x+"%";wrap.style.top=y+"%";wrap.style.width=w+"%";wrap.style.height=h+"%";
      const card=helpers.createCardElement(item.card);
      if (item.transparent === true) {
        const transparency = Math.max(
          0,
          Math.min(100, Number(item.background_transparency ?? 35))
        );
        const opaquePart = 100 - transparency;
        const background = "color-mix(in srgb, var(--card-background-color, #fff) " +
          opaquePart + "%, transparent)";
        // Set the variable on both the wrapper and card host so it inherits
        // through the card's shadow root to its internal ha-card. Never use
        // opacity on the card itself: text, icons and controls stay opaque.
        wrap.style.setProperty("--ha-card-background", background, "important");
        card.style.setProperty("--ha-card-background", background, "important");
      }
      if(this._hass)card.hass=this._hass;if(this._lovelace)card.lovelace=this._lovelace;wrap.appendChild(card);this._stage.appendChild(wrap)}
      await this._applyBackgroundImage();this.fit()
    }catch(err){console.error("HAPanZoomCard: card creation failed",err)}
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
      this._stage.style.backgroundSize = this.config.image_fit || "contain";
      this._stage.style.backgroundPosition = "center";
      this._stage.style.backgroundRepeat = "no-repeat";
      this._backgroundImagePromise = null;
    })();

    return this._backgroundImagePromise;
  }

  set hass(value) {
    this._hass=value;if(this._stage)this._stage.querySelectorAll(".overlay-card > *").forEach(card=>card.hass=value);
    if(this._stage&&(this.config.image||this.config.image_url)&&this._backgroundImageSource==null)this._applyBackgroundImage();
  }
  set lovelace(value) {
    this._lovelace=value;if(this._stage)this._stage.querySelectorAll(".overlay-card > *").forEach(card=>card.lovelace=value);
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
    const mousePan = e.pointerType === "mouse" && e.button === 0 &&
      (e.target === this._viewport || e.target === this._stage);

    if (!touch && !mousePan) return;

    if (e.pointerType === "mouse") e.preventDefault();

    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });

    if (mousePan || !e.target.closest?.(".overlay-card")) this._viewport.setPointerCapture(e.pointerId);

    if (this.pointers.size === 1 && !e.target.closest?.(".overlay-card")) {
      this.drag = {
        x: e.clientX,
        y: e.clientY,
        baseX: this.x,
        baseY: this.y
      };
    }

    if (this.pointers.size === 2) {
      for (const id of this.pointers.keys()) { try { this._viewport.setPointerCapture(id); } catch (_) {} }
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
      this.userAdjusted = true;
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
    this._preloadPromise = null;
    this._nativeEditorsReady = false;
    this._pickerVisible = false;
  }

  setConfig(config) {
    const next = { ...config };
    // Legacy global opacity options are intentionally no longer supported.
    delete next.transparent;
    delete next.background;
    if (!Array.isArray(next.cards)) {
      next.cards = next.card
        ? [{ id: "legacy-card", x: 0, y: 0, width: 100, height: 100, card: next.card }]
        : [];
      delete next.card;
    }
    if (!Array.isArray(next.zones)) next.zones = [];

    // HA calls setConfig again after config-changed. If this is the exact
    // config already held by the editor, do not rebuild the DOM: rebuilding
    // ha-form destroys the active input, its focus and the editor scroll.
    if (this._config && JSON.stringify(next) === JSON.stringify(this._config)) {
      return;
    }

    this._config = next;
    this._selectedCard = Math.min(
      this._selectedCard || 0,
      Math.max(0, this._config.cards.length - 1)
    );
    this.render();
  }
  connectedCallback() {
    this._preloadNativeEditors();
    if (this._config) this.render();
  }

  async _preloadNativeEditors() {
    if (this._preloadPromise) return this._preloadPromise;
    this._preloadStarted = true;
    this._preloadPromise = (async () => {
      const helpers = await window.loadCardHelpers();
      helpers.createCardElement({ type: "vertical-stack", cards: [] });
      await customElements.whenDefined("hui-vertical-stack-card");
      const stackClass = customElements.get("hui-vertical-stack-card");
      if (stackClass && stackClass.getConfigElement) await stackClass.getConfigElement();
      await Promise.all([customElements.whenDefined("hui-card-picker"), customElements.whenDefined("hui-card-element-editor")]);
      this._nativeEditorsReady = true;
      if (this.isConnected) this.render();
      return true;
    })().catch(err => {
      this._nativeEditorsReady = false;
      console.error("HAPanZoomCard: failed to load Home Assistant native card picker/editor", err);
      return false;
    });
    return this._preloadPromise;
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
      image_fit: this._config.image_fit ?? "contain",
      fit_to_screen: this._config.fit_to_screen !== false,
      double_tap_to_fit: this._config.double_tap_to_fit !== false
    };
    form.schema = [
      { name: "width", label: "Ширина полотна (px)", selector: { number: { min: 1, max: 10000, mode: "box" } } },
      { name: "height", label: "Висота полотна (px)", selector: { number: { min: 1, max: 10000, mode: "box" } } },
      { name: "image", label: "Фонове зображення з медіатеки", selector: { media: { accept: ["image/*"], image_upload: true } } },
      { name: "image_url", label: "Або URL / шлях /local/...", selector: { text: {} } },
      { name: "image_fit", label: "Масштаб фонового зображення", selector: { select: { options: [{ value: "contain", label: "Вмістити" }, { value: "cover", label: "Заповнити" }, { value: "100% 100%", label: "Розтягнути" }] } } },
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

    section.style.display = "none"; // Replaced by the multi-card native editor below.
    this.append(form, section);

    const multi=document.createElement("div");multi.style.cssText="margin-top:20px;border-top:1px solid var(--divider-color);padding-top:16px";
    const head=document.createElement("div");head.textContent="Картки на плані";head.style.cssText="font-weight:600;margin-bottom:10px";multi.appendChild(head);
    const cards=Array.isArray(this._config.cards)?this._config.cards:[];let selected=Math.max(0,Math.min(this._selectedCard||0,cards.length-1));
    const add=document.createElement("button");add.type="button";add.textContent="＋ Додати картку";add.style.cssText="padding:8px 12px;background:var(--primary-color);color:var(--text-primary-color);border:0;border-radius:6px";
    add.disabled=!this._nativeEditorsReady;
    add.title=this._nativeEditorsReady?"Додати картку":"Завантаження штатного редактора Home Assistant…";
    add.addEventListener("click",async()=>{
      const ready=await this._preloadNativeEditors();
      if(!ready||!customElements.get("hui-card-picker")){console.error("HAPanZoomCard: hui-card-picker is not available");return}
      this._pickerVisible=true;this.render();
    });
    multi.appendChild(add);
    if(this._pickerVisible){
      const picker=document.createElement("hui-card-picker");
      picker.hass=this._hass;
      picker.lovelace=this._lovelace||{views:[]};
      picker.addEventListener("config-changed",ev=>{
        ev.stopPropagation();
        const cfg=ev.detail?.config;
        if(!cfg)return;
        const next=[...(this._config.cards||[]),{id:"card-"+Date.now().toString(36),x:5,y:5,width:25,height:20,card:cfg}];
        this._selectedCard=next.length-1;
        this._pickerVisible=false;
        this._config={...this._config,cards:next};
        this._fireChanged();
        this.render();
      });
      multi.appendChild(picker);
      const cancel=document.createElement("button");
      cancel.type="button";cancel.textContent="Скасувати";
      cancel.style.cssText="margin-top:8px;padding:7px 12px;border:1px solid var(--divider-color);border-radius:6px;background:var(--card-background-color);color:var(--primary-text-color)";
      cancel.addEventListener("click",()=>{this._pickerVisible=false;this.render()});
      multi.appendChild(cancel);
    }
    if(cards.length){
      const select=document.createElement("select");select.style.cssText="padding:8px;margin:8px";cards.forEach((c,i)=>{let o=document.createElement("option");o.value=i;o.textContent=(i+1)+". "+(c.card?.type||c.id);select.appendChild(o)});select.value=selected;select.addEventListener("change",()=>{this._selectedCard=Number(select.value);this.render()});multi.appendChild(select);
      const remove=document.createElement("button");remove.type="button";remove.textContent="Видалити";remove.style.cssText=add.style.cssText;remove.addEventListener("click",()=>{let a=[...cards];a.splice(selected,1);this._config={...this._config,cards:a};this._selectedCard=Math.max(0,selected-1);this._fireChanged();this.render()});multi.appendChild(remove);
      const item=cards[selected],position=document.createElement("ha-form");position.hass=this._hass;position.data={x:item.x??0,y:item.y??0,width:item.width??25,height:item.height??20,transparent:item.transparent===true,background_transparency:item.background_transparency??35};
      position.schema=[{name:"x",label:"X — зліва (%)",selector:{number:{min:0,max:100,step:.5,mode:"box"}}},{name:"y",label:"Y — зверху (%)",selector:{number:{min:0,max:100,step:.5,mode:"box"}}},{name:"width",label:"Ширина картки (%)",selector:{number:{min:.1,max:100,step:.5,mode:"box"}}},{name:"height",label:"Висота картки (%)",selector:{number:{min:.1,max:100,step:.5,mode:"box"}}},{name:"transparent",label:"Прозорий фон цієї картки",selector:{boolean:{}}},{name:"background_transparency",label:"Прозорість фону (0% — непрозорий, 100% — прозорий)",selector:{number:{min:0,max:100,step:5,mode:"slider"}}}];
      position.addEventListener("value-changed",ev=>{ev.stopPropagation();let a=[...cards];a[selected]={...a[selected],...ev.detail.value};this._config={...this._config,cards:a};this._fireChanged()});multi.appendChild(position);
      const editor=document.createElement("hui-card-element-editor");editor.hass=this._hass;editor.lovelace=this._lovelace||{views:[]};editor.value=item.card;editor.addEventListener("config-changed",ev=>{ev.stopPropagation();if(!ev.detail?.config)return;let a=[...cards];a[selected]={...a[selected],card:ev.detail.config};this._config={...this._config,cards:a};this._fireChanged()});multi.appendChild(editor);
    }
    const zh=document.createElement("div");zh.textContent="Зони — незалежно від карток";zh.style.cssText="font-weight:600;margin:18px 0 10px";multi.appendChild(zh);
    const zones=this._config.zones||[],za=document.createElement("button");za.type="button";za.textContent="＋ Додати зону";za.style.cssText=add.style.cssText;za.addEventListener("click",()=>{let a=[...zones,{id:"zone-"+(zones.length+1),name:"Нова зона",x:5,y:5,width:25,height:25,color:"#2196f3",opacity:.15}];this._config={...this._config,zones:a};this._fireChanged();this.render()});multi.appendChild(za);
    zones.forEach((z,i)=>{let f=document.createElement("ha-form");f.hass=this._hass;f.data={id:z.id??"",name:z.name??"",x:z.x??0,y:z.y??0,width:z.width??25,height:z.height??25,color:z.color??"#2196f3",opacity:z.opacity??.15};
      f.schema=[{name:"id",label:"ID",selector:{text:{}}},{name:"name",label:"Назва",selector:{text:{}}},{name:"x",label:"X (%)",selector:{number:{min:0,max:100,step:.5,mode:"box"}}},{name:"y",label:"Y (%)",selector:{number:{min:0,max:100,step:.5,mode:"box"}}},{name:"width",label:"Ширина (%)",selector:{number:{min:.1,max:100,step:.5,mode:"box"}}},{name:"height",label:"Висота (%)",selector:{number:{min:.1,max:100,step:.5,mode:"box"}}},{name:"color",label:"Колір контуру",selector:{text:{}}},{name:"opacity",label:"Прозорість заливки (0–1)",selector:{number:{min:0,max:1,step:.05,mode:"slider"}}}];
      f.addEventListener("value-changed",ev=>{ev.stopPropagation();let a=[...zones];a[i]={...a[i],...ev.detail.value};this._config={...this._config,zones:a};this._fireChanged()});multi.appendChild(f);
      let del=document.createElement("button");del.type="button";del.textContent="Видалити зону";del.style.cssText=add.style.cssText;del.addEventListener("click",()=>{let a=[...zones];a.splice(i,1);this._config={...this._config,zones:a};this._fireChanged();this.render()});multi.appendChild(del)
    });
    this.appendChild(multi);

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

// Register the card in Home Assistant's community card picker.
window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "pan-zoom-card")) {
  window.customCards.push({
    type: "pan-zoom-card",
    name: "HA Pan Zoom Card",
    description: "Interactive floor plan with movable Lovelace cards and independent zones.",
    preview: false
  });
}
