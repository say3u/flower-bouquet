/* ─── Bouquet Renderer ──────────────────────────────────────────────────────
   Draws a live bouquet on a <canvas> element.
   Usage:
     const renderer = new BouquetRenderer(canvasEl);
     await renderer.addFlower(flowerObj);
     renderer.removeFlower(flowerId);
     renderer.setWrap('kraft');
     renderer.setRibbon('gold');
     renderer.downloadPNG();
─────────────────────────────────────────────────────────────────────────── */

class BouquetRenderer {
  constructor(canvas) {
    this.canvas  = canvas;
    this.ctx     = canvas.getContext('2d');
    this.items   = [];   // [{ flower, img | null }]
    this.wrap    = 'kraft';
    this.ribbon  = 'gold';
    this._imgCache = new Map();
  }

  /* ── Public API ───────────────────────────────────── */

  async addFlower(flower) {
    const img = await this._loadImage(flower);
    this.items.push({ flower, img });
    this._render();
  }

  removeOne(flowerId) {
    const idx = this._lastIndexOf(flowerId);
    if (idx !== -1) { this.items.splice(idx, 1); this._render(); }
  }

  clear() { this.items = []; this._render(); }

  setWrap(style)   { this.wrap   = style; this._render(); }
  setRibbon(style) { this.ribbon = style; this._render(); }

  count(flowerId) {
    return this.items.filter(i => i.flower.id === flowerId).length;
  }

  isEmpty() { return this.items.length === 0; }

  downloadPNG() {
    try {
      const a = document.createElement('a');
      a.download = 'my-bouquet.png';
      a.href = this.canvas.toDataURL('image/png');
      a.click();
    } catch(e) {
      // Canvas tainted by cross-origin images — re-render with emoji fallback
      const origItems = this.items.map(i => ({ flower: i.flower, img: null }));
      this.items = origItems;
      this._render();
      const a = document.createElement('a');
      a.download = 'my-bouquet.png';
      a.href = this.canvas.toDataURL('image/png');
      a.click();
    }
  }

  /* ── Image Loading ────────────────────────────────── */

  async _loadImage(flower) {
    if (this._imgCache.has(flower.id)) return this._imgCache.get(flower.id);

    const url = await _fetchWikiImageUrl(flower.wiki);
    if (!url) { this._imgCache.set(flower.id, null); return null; }

    return new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload  = () => { this._imgCache.set(flower.id, img); resolve(img); };
      img.onerror = () => { this._imgCache.set(flower.id, null); resolve(null); };
      img.src = url;
    });
  }

  /* ── Render ───────────────────────────────────────── */

  _render() {
    const { ctx, canvas, items } = this;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (items.length === 0) return;

    // Background
    const bg = ctx.createRadialGradient(W/2, H*0.4, 0, W/2, H*0.5, W*0.75);
    bg.addColorStop(0, '#fdfaf5');
    bg.addColorStop(1, '#f0ebe2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const n = items.length;
    const positions = _goldenPositions(n, W, H);

    // Painter's order: sort back-to-front by y
    const sorted = items.map((item, i) => ({ ...item, pos: positions[i] }))
                        .sort((a, b) => a.pos.y - b.pos.y);

    // Stems (draw first, under everything)
    this._drawStems(sorted);

    // Wrap (over stems, under flowers)
    this._drawWrap(W, H);

    // Flowers
    sorted.forEach(item => this._drawFlower(item));

    // Ribbon on top of wrap
    if (this.ribbon !== 'none') this._drawRibbon(W, H);
  }

  /* ── Stems ─────────────────────────────────────────── */

  _drawStems(sorted) {
    const { ctx, canvas } = this;
    const cx   = canvas.width / 2;
    const wrapTopY = canvas.height * 0.695;

    const stemColors = ['#5a7a4a','#4a6a3c','#638a52','#4e7040'];

    sorted.forEach((item, i) => {
      const { x, y, r } = item.pos;
      ctx.save();
      ctx.strokeStyle = stemColors[i % stemColors.length];
      ctx.lineWidth = 1.2 + Math.random() * 0.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.7);
      // Slight bezier curve toward handle
      const midX = x * 0.6 + cx * 0.4;
      const midY = (y + wrapTopY) / 2 + 10;
      ctx.quadraticCurveTo(midX, midY, cx + (x - cx) * 0.08, wrapTopY + 8);
      ctx.stroke();
      ctx.restore();
    });
  }

  /* ── Wrap ──────────────────────────────────────────── */

  _drawWrap(W, H) {
    const { ctx } = this;
    const cx = W / 2;

    // Wrap palette
    const palettes = {
      kraft: { main:'#c8a97e', shade:'#a07850', light:'#e0c99a', line:'#8a6840' },
      white: { main:'#f2f0ec', shade:'#d0ccc6', light:'#fafaf8', line:'#b0aca6' },
      black: { main:'#2c2a28', shade:'#1a1816', light:'#444240', line:'#0a0806' },
      sage:  { main:'#8aab8a', shade:'#5a7a5a', light:'#aacaaa', line:'#3a5a3a' },
      blush: { main:'#f0c0c0', shade:'#d08a8a', light:'#fadadc', line:'#b06060' },
    };
    const p = palettes[this.wrap] || palettes.kraft;

    const topY   = H * 0.695;
    const botY   = H * 0.96;
    const topW   = W * 0.38;
    const botW   = W * 0.13;
    const topL   = cx - topW / 2,  topR = cx + topW / 2;
    const botL   = cx - botW / 2,  botR = cx + botW / 2;

    // Main shape
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topL, topY);
    ctx.lineTo(topR, topY);
    ctx.lineTo(botR, botY);
    ctx.lineTo(botL, botY);
    ctx.closePath();
    ctx.clip();

    // Fill
    ctx.fillStyle = p.main;
    ctx.fillRect(topL - 4, topY, topW + 8, botY - topY + 4);

    // Diagonal paper texture
    ctx.strokeStyle = p.line;
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 0.18;
    for (let x0 = topL - 60; x0 < topR + 60; x0 += 9) {
      ctx.beginPath();
      ctx.moveTo(x0, topY - 4);
      ctx.lineTo(x0 + 90, botY + 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Left fold highlight
    ctx.beginPath();
    ctx.moveTo(topL, topY);
    ctx.lineTo(topL + topW * 0.22, topY + (botY - topY) * 0.45);
    ctx.lineTo(botL, botY);
    ctx.closePath();
    ctx.fillStyle = p.light;
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Right fold shadow
    ctx.beginPath();
    ctx.moveTo(topR, topY);
    ctx.lineTo(topR - topW * 0.22, topY + (botY - topY) * 0.45);
    ctx.lineTo(botR, botY);
    ctx.closePath();
    ctx.fillStyle = p.shade;
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore();

    // Outline
    ctx.beginPath();
    ctx.moveTo(topL, topY);
    ctx.lineTo(topR, topY);
    ctx.lineTo(botR, botY);
    ctx.lineTo(botL, botY);
    ctx.closePath();
    ctx.strokeStyle = p.shade;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  /* ── Ribbon ────────────────────────────────────────── */

  _drawRibbon(W, H) {
    const { ctx } = this;
    const cx = W / 2;
    const ry = H * 0.715;   // ribbon center y
    const bw = W * 0.21;    // band width

    const pal = {
      gold:   { band:'#c8a000', bow:'#e8c020', shadow:'#906000' },
      white:  { band:'#e8e8e8', bow:'#f8f8f8', shadow:'#b0b0b0' },
      red:    { band:'#c02020', bow:'#e03030', shadow:'#800000' },
      forest: { band:'#2e6040', bow:'#3a7a52', shadow:'#0e3020' },
    };
    const c = pal[this.ribbon] || pal.gold;

    // Band
    ctx.fillStyle = c.band;
    ctx.fillRect(cx - bw/2, ry - 5, bw, 10);

    // Left bow loop
    this._drawBowLoop(cx - 20, ry - 9, 22, 11, -0.25, c.bow, c.shadow);
    // Right bow loop
    this._drawBowLoop(cx + 20, ry - 9, 22, 11,  0.25, c.bow, c.shadow);

    // Knot
    ctx.beginPath();
    ctx.ellipse(cx, ry - 2, 7, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = c.bow;
    ctx.fill();
    ctx.strokeStyle = c.shadow;
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Tails
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    [[cx - 7, -1], [cx + 7, 1]].forEach(([tx, dx]) => {
      ctx.beginPath();
      ctx.moveTo(tx, ry + 4);
      ctx.bezierCurveTo(tx + dx*8, ry + 18, tx + dx*22, ry + 24, tx + dx*14, ry + 36);
      ctx.strokeStyle = c.band;
      ctx.stroke();
    });
  }

  _drawBowLoop(cx, cy, rx, ry, rotation, fill, stroke) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Crease
    ctx.beginPath();
    ctx.moveTo(-rx * 0.3, -ry);
    ctx.bezierCurveTo(0, 0, 0, 0, -rx * 0.2, ry);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ── Individual Flower ─────────────────────────────── */

  _drawFlower(item) {
    const { ctx } = this;
    const { img, flower, pos } = item;
    const { x, y, r, rotation } = pos;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    // Clip to circle
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    if (img) {
      try {
        ctx.drawImage(img, -r, -r, r * 2, r * 2);
      } catch(_) {
        this._drawEmojiFlower(flower, r);
      }
    } else {
      this._drawEmojiFlower(flower, r);
    }

    // Subtle vignette ring
    const vignette = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = vignette;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawEmojiFlower(flower, r) {
    const { ctx } = this;
    const mainColor = _colorHex(flower.colors[0] || 'pink');
    const altColor  = _colorHex(flower.colors[1] || flower.colors[0] || 'yellow');

    // Petal background gradient
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, _lighten(mainColor, 0.5));
    grad.addColorStop(1, mainColor);
    ctx.fillStyle = grad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Simple petals
    const petals = flower.type === 'filler' ? 0 : 8;
    ctx.fillStyle = _lighten(mainColor, 0.25);
    for (let i = 0; i < petals; i++) {
      const angle = (i / petals) * Math.PI * 2;
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.52, r * 0.18, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Center
    if (petals > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = altColor;
      ctx.fill();
    }

    // Emoji label
    ctx.font = `${Math.round(r * 0.7)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.85;
    ctx.fillText(flower.emoji, 0, r * 0.04);
    ctx.globalAlpha = 1;
  }

  /* ── Helpers ─────────────────────────────────────────*/

  _lastIndexOf(id) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].flower.id === id) return i;
    }
    return -1;
  }
}

/* ── Module-level helpers ─────────────────────────────── */

// Wikipedia page image API (free, CORS-enabled with origin=*)
async function _fetchWikiImageUrl(wikiTitle) {
  if (!wikiTitle) return null;
  const key = `wikithumb_${wikiTitle}`;
  const cached = sessionStorage.getItem(key);
  if (cached !== null) return cached === '' ? null : cached;

  try {
    const url =
      'https://en.wikipedia.org/w/api.php?' +
      new URLSearchParams({
        action: 'query',
        titles: wikiTitle,
        prop: 'pageimages',
        format: 'json',
        pithumbsize: 400,
        origin: '*',
      });
    const res  = await fetch(url);
    const data = await res.json();
    const pages = data?.query?.pages ?? {};
    const page  = Object.values(pages)[0];
    const thumb = page?.thumbnail?.source ?? null;
    sessionStorage.setItem(key, thumb ?? '');
    return thumb;
  } catch(_) {
    return null;
  }
}

// Golden-angle spiral arrangement centered in the dome zone
function _goldenPositions(n, W, H) {
  const cx      = W / 2;
  const cy      = H * 0.38;
  const maxR    = Math.min(W, H) * 0.28;
  const golden  = Math.PI * (3 - Math.sqrt(5));  // ≈137.5°

  if (n === 0) return [];
  if (n === 1) return [{ x: cx, y: cy, r: 46, rotation: 0 }];

  return Array.from({ length: n }, (_, i) => {
    const t        = i / n;
    const radius   = maxR * Math.sqrt(i / n);
    const angle    = i * golden;
    const baseSize = 38 + (1 - t) * 10;
    return {
      x:        cx + radius * Math.cos(angle),
      y:        cy + radius * Math.sin(angle) * 0.72,
      r:        baseSize,
      rotation: angle * 0.25 + (Math.sin(i * 7.3) * 0.15),
    };
  });
}

function _colorHex(name) {
  return {
    red:'#d84040', pink:'#e870a0', white:'#f5f0ee', yellow:'#f5c840',
    orange:'#f08030', purple:'#9060c0', blue:'#4080d0', green:'#60a060',
    silver:'#a0b0c0', multi:'#e070a0',
  }[name] || '#e870a0';
}

function _lighten(hex, amt) {
  const r = parseInt(hex.slice(1,3), 16);
  const g = parseInt(hex.slice(3,5), 16);
  const b = parseInt(hex.slice(5,7), 16);
  const l = (v) => Math.min(255, Math.round(v + (255 - v) * amt));
  return `rgb(${l(r)},${l(g)},${l(b)})`;
}
