/* ─── Bouquet Builder — App Logic ────────────────────────────────────────── */

const canvas    = document.getElementById('bouquet-canvas');
const renderer  = new BouquetRenderer(canvas);

// State
let activeColor  = 'all';
let activeSeason = 'all';
let activeType   = 'all';
let searchQuery  = '';

/* ── Init ─────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('total-count').textContent =
    `${FLOWERS.length} flowers`;

  renderFlowerGrid();
  bindFilters();
  bindBouquetControls();
  updateBouquetUI();
});

/* ── Flower Grid ──────────────────────────────────────── */

function renderFlowerGrid() {
  const grid    = document.getElementById('flower-grid');
  const visible = getVisibleFlowers();

  document.getElementById('result-count').textContent =
    visible.length === FLOWERS.length
      ? ''
      : `${visible.length} result${visible.length !== 1 ? 's' : ''}`;

  if (visible.length === 0) {
    grid.innerHTML = `
      <div class="no-results">
        <div class="no-results-icon">🌿</div>
        <p>No flowers match your filters.<br>Try adjusting the search or filters.</p>
      </div>`;
    return;
  }

  grid.innerHTML = '';
  visible.forEach(flower => {
    const card = buildCard(flower);
    grid.appendChild(card);
  });
}

function buildCard(flower) {
  const card    = document.createElement('div');
  const count   = renderer.count(flower.id);
  card.className = `flower-card${count > 0 ? ' in-bouquet' : ''}`;
  card.dataset.id = flower.id;

  card.innerHTML = `
    <div class="img-wrap" id="imgwrap-${flower.id}">
      ${buildPlaceholder(flower)}
    </div>
    <div class="card-info">
      <div class="card-name">${flower.name}</div>
      <div class="card-sci">${flower.scientific}</div>
    </div>
    <div class="badge-count">${count}</div>`;

  card.addEventListener('click', () => onFlowerClick(flower));

  // Lazy-load Wikipedia image
  lazyLoadImage(flower);

  return card;
}

function buildPlaceholder(flower) {
  const color = colorHexCard(flower.colors[0] || 'pink');
  return `
    <canvas width="120" height="120" data-placeholder="${flower.id}"
      style="background:${color}">
    </canvas>`;
}

// Draw a quick emoji placeholder on the card canvas
function drawCardPlaceholder(flower) {
  const el = document.querySelector(`canvas[data-placeholder="${flower.id}"]`);
  if (!el) return;
  const ctx = el.getContext('2d');
  const s   = el.width;

  const c1  = colorHexCard(flower.colors[0] || 'pink');
  const c2  = colorHexCard(flower.colors[1] || flower.colors[0] || 'yellow');

  const g = ctx.createRadialGradient(s/2, s/2, 0, s/2, s/2, s*0.65);
  g.addColorStop(0, lightenCard(c1, 0.45));
  g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // petals
  const petals = flower.type === 'filler' ? 0 : 6;
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2;
    ctx.save();
    ctx.translate(s/2, s/2);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, s * 0.3, s * 0.1, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = lightenCard(c1, 0.3);
    ctx.fill();
    ctx.restore();
  }
  if (petals > 0) {
    ctx.beginPath();
    ctx.arc(s/2, s/2, s * 0.17, 0, Math.PI * 2);
    ctx.fillStyle = c2;
    ctx.fill();
  }

  ctx.font = `${Math.round(s * 0.42)}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.9;
  ctx.fillText(flower.emoji, s/2, s/2 + 1);
  ctx.globalAlpha = 1;
}

async function lazyLoadImage(flower) {
  // Draw placeholder immediately
  drawCardPlaceholder(flower);

  // Try wiki image in background
  const wikiUrl = await _fetchWikiImageUrl(flower.wiki).catch(() => null);
  if (!wikiUrl) return;

  const wrap = document.getElementById(`imgwrap-${flower.id}`);
  if (!wrap) return;

  const img = document.createElement('img');
  img.alt   = flower.name;
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (document.getElementById(`imgwrap-${flower.id}`)) {
      wrap.innerHTML = '';
      wrap.appendChild(img);
    }
  };
  img.src = wikiUrl;
}

/* ── Click to Add / Remove ────────────────────────────── */

async function onFlowerClick(flower) {
  const count = renderer.count(flower.id);

  if (count >= 5) {
    // Max 5 of the same flower; remove one on extra click
    renderer.removeOne(flower.id);
  } else {
    await renderer.addFlower(flower);
  }

  refreshCard(flower.id);
  updateBouquetUI();
}

function refreshCard(flowerId) {
  const card  = document.querySelector(`.flower-card[data-id="${flowerId}"]`);
  if (!card) return;
  const count = renderer.count(flowerId);
  card.classList.toggle('in-bouquet', count > 0);
  const badge = card.querySelector('.badge-count');
  if (badge) badge.textContent = count;
}

/* ── Filters & Search ─────────────────────────────────── */

function getVisibleFlowers() {
  const q = searchQuery.trim().toLowerCase();
  return FLOWERS.filter(f => {
    if (activeColor  !== 'all' && !f.colors.includes(activeColor))   return false;
    if (activeSeason !== 'all' && !f.season.includes(activeSeason))  return false;
    if (activeType   !== 'all' && f.type !== activeType)              return false;
    if (q && !f.name.toLowerCase().includes(q) &&
             !f.scientific.toLowerCase().includes(q) &&
             !f.colors.join(' ').includes(q))                         return false;
    return true;
  });
}

function bindFilters() {
  // Search
  const searchInput = document.getElementById('search-input');
  const clearSearch = document.getElementById('clear-search');

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    clearSearch.classList.toggle('visible', searchQuery.length > 0);
    renderFlowerGrid();
  });
  clearSearch.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearch.classList.remove('visible');
    renderFlowerGrid();
    searchInput.focus();
  });

  // Color
  document.getElementById('color-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-color]');
    if (!btn) return;
    activeColor = btn.dataset.color;
    toggleActive(document.querySelectorAll('[data-color]'), btn);
    renderFlowerGrid();
  });

  // Season
  document.getElementById('season-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-season]');
    if (!btn) return;
    activeSeason = btn.dataset.season;
    toggleActive(document.querySelectorAll('[data-season]'), btn);
    renderFlowerGrid();
  });

  // Type
  document.getElementById('type-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-type]');
    if (!btn) return;
    activeType = btn.dataset.type;
    toggleActive(document.querySelectorAll('[data-type]'), btn);
    renderFlowerGrid();
  });
}

function toggleActive(all, active) {
  all.forEach(b => b.classList.remove('active'));
  active.classList.add('active');
}

/* ── Bouquet Controls ─────────────────────────────────── */

function bindBouquetControls() {
  document.getElementById('clear-btn').addEventListener('click', () => {
    renderer.clear();
    // Refresh all cards
    document.querySelectorAll('.flower-card').forEach(c => {
      c.classList.remove('in-bouquet');
      const b = c.querySelector('.badge-count');
      if (b) b.textContent = '0';
    });
    updateBouquetUI();
  });

  document.getElementById('download-btn').addEventListener('click', () => {
    renderer.downloadPNG();
  });

  // Wrap options
  document.getElementById('wrap-options').addEventListener('click', e => {
    const btn = e.target.closest('[data-wrap]');
    if (!btn) return;
    toggleActive(document.querySelectorAll('[data-wrap]'), btn);
    renderer.setWrap(btn.dataset.wrap);
  });

  // Ribbon options
  document.getElementById('ribbon-options').addEventListener('click', e => {
    const btn = e.target.closest('[data-ribbon]');
    if (!btn) return;
    toggleActive(document.querySelectorAll('[data-ribbon]'), btn);
    renderer.setRibbon(btn.dataset.ribbon);
  });
}

function updateBouquetUI() {
  const empty  = renderer.isEmpty();
  const total  = renderer.items.length;

  // Empty state
  document.getElementById('empty-state').classList.toggle('hidden', !empty);

  // Buttons
  document.getElementById('clear-btn').disabled    = empty;
  document.getElementById('download-btn').disabled = empty;

  // Count label
  document.getElementById('bouquet-count').textContent =
    empty ? '0 flowers' : `${total} flower${total !== 1 ? 's' : ''}`;

  // Selected list chips
  renderSelectedChips();
}

function renderSelectedChips() {
  const list = document.getElementById('selected-list');
  list.innerHTML = '';

  // Aggregate counts
  const counts = {};
  renderer.items.forEach(item => {
    counts[item.flower.id] = (counts[item.flower.id] || 0) + 1;
  });

  // Unique order
  const seen = new Set();
  renderer.items.forEach(item => {
    const id = item.flower.id;
    if (seen.has(id)) return;
    seen.add(id);
    const n    = counts[id];
    const chip = document.createElement('button');
    chip.className = 'sel-chip';
    chip.title     = `Remove ${item.flower.name}`;
    chip.innerHTML = `${item.flower.emoji} ${item.flower.name}${n > 1 ? ` ×${n}` : ''} <span class="x">✕</span>`;
    chip.addEventListener('click', () => {
      renderer.removeOne(id);
      refreshCard(id);
      updateBouquetUI();
    });
    list.appendChild(chip);
  });
}

/* ── Card color helpers ───────────────────────────────── */

function colorHexCard(name) {
  return {
    red:'#d84040', pink:'#e870a0', white:'#ede8e4', yellow:'#f5c840',
    orange:'#f08030', purple:'#9060c0', blue:'#4080d0', green:'#60a060',
    silver:'#a0b0c0', multi:'#e070a0',
  }[name] || '#e870a0';
}

function lightenCard(hex, amt) {
  const r = parseInt(hex.slice(1,3), 16);
  const g = parseInt(hex.slice(3,5), 16);
  const b = parseInt(hex.slice(5,7), 16);
  const l = v => Math.min(255, Math.round(v + (255 - v) * amt));
  return `rgb(${l(r)},${l(g)},${l(b)})`;
}
