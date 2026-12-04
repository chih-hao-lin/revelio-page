/* Revelio results viewer. Data: window.SITE (data.js). No external requests. */
(() => {
'use strict';
const S = window.SITE || {};
const KEYS = 'abcdefghijklmnopqrstuvwxyz';
const $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const get = path => path.split('.').reduce((o, k) => (o || {})[k], S);
const SWATCH = {'Klein': 'var(--c-base)', 'Kontext': 'var(--c-base)', 'FLUX.2': 'var(--c-base)', 'FLUX.1': 'var(--c-base)', 'Edit': 'var(--c-base)',
  'RegionE': 'var(--c-regione)', 'SpotEdit': 'var(--c-spotedit)', 'Revelio': 'var(--c-ours)'};
const swatch = label => { for (const k in SWATCH) if (label.startsWith(k)) return SWATCH[k]; return null; };

/* ------------------------------------------------------------------ viewer */
const viewers = [];
let active = null;          // viewer receiving keys
let hovered = null;

/* ------------------------------------------------------------------ carousel (teaser): one demo at a time, autoplay */
class Carousel {
  constructor(el, spec) {
    this.el = el; this.spec = spec; this.d = 0; this.f = 0; this.visible = false; this.timer = null;
    el.classList.add('carousel'); el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { hovered = this; setActive(this); });
    el.addEventListener('mouseleave', () => { if (hovered === this) hovered = null; });
    el.addEventListener('mousedown', () => setActive(this));
    const D = spec.demos;
    el.innerHTML = `<div class="c-view"></div>` +
      `<div class="c-thumbs"><button class="c-arr" data-d="-1" title="Previous (←)">‹</button>` +
      D.map((d, i) => `<button class="th c-th" data-i="${i}" title="${esc(d.title)}"><img src="${d.thumb}" alt=""></button>`).join('') +
      `<button class="c-arr" data-d="1" title="Next (→)">›</button></div>` +
      `<div class="c-hint">Hover over the image to pause; click a thumbnail or press <kbd>←</kbd> <kbd>→</kbd> to switch.</div>`;
    this.vEl = $('.c-view', el);
    this.held = false;     // the mouse is over the image: no switching
    this.sliding = false;  // a demo is sliding in: its frames start afterwards
    $('.c-thumbs', el).onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i) this.show(+b.dataset.i, +b.dataset.i < this.d ? -1 : 1); else this.show(this.d + +b.dataset.d, +b.dataset.d); };
    D.forEach(d => d.frames.forEach(f => { (new Image()).src = f.src || f.poster; }));   // preload every demo (video: its poster)
    new IntersectionObserver(es => es.forEach(e => { this.visible = e.isIntersecting; if (this.visible && !this.timer) this.schedule(); else if (!this.visible) { clearTimeout(this.timer); this.timer = null; this.vids().forEach(v => v.pause()); } })).observe(el);
    addEventListener('resize', () => this.fitPrompt());
    this.show(0, 0);
  }
  get demo() { return this.spec.demos[this.d]; }
  show(i, dir = 1) {
    // dir 1: the old demo slides out to the left and the new one comes in from the right (-1: the reverse, 0: no slide)
    const D = this.spec.demos; this.d = (i + D.length) % D.length; this.f = 0;
    const d = this.demo, f0 = d.frames[0];
    this.el.querySelectorAll('.c-th').forEach((b, j) => b.classList.toggle('on', j === this.d));
    const old = this.slideEl;
    this.vEl.querySelectorAll('.c-slide.out').forEach(x => x.remove());          // a slide still leaving: drop it
    const sl = document.createElement('div'); sl.className = 'c-slide';
    sl.innerHTML = `<div class="c-title">${esc(d.title)}</div><div class="c-prompt"></div>` +
      `<div class="c-stage${d.fade ? ' fade' : ''}${d.video ? ' fast' : ''}" style="aspect-ratio:${f0.w} / ${f0.h};width:min(100%, calc(56vh * ${f0.w / f0.h}))">` +
      d.frames.map((f, j) => f.video
        ? `<video src="${f.video}" poster="${f.poster}" muted playsinline preload="auto" class="${j ? '' : 'on'}"></video>`
        : `<img src="${f.src}" alt="${esc(f.label)}" class="${j ? '' : 'on'}">`).join('') + '<span class="tag"></span></div>';
    this.vEl.append(sl);
    this.slideEl = sl; this.pEl = $('.c-prompt', sl); this.sEl = $('.c-stage', sl);
    this.sEl.addEventListener('mouseenter', () => { this.held = true; clearTimeout(this.timer); this.timer = null; this.vids().forEach(v => v.pause()); });
    // video demo: the clips (input, map, edit) play once, in sync; the visible one follows the time, a third each
    const vs = this.vids();
    if (vs.length) {
      const m = vs[0];
      const done = () => { if (m.dataset.done) return; m.dataset.done = '1'; vs.forEach(v => v.pause()); this.schedule(); };
      m.addEventListener('ended', done);      // (or the last timeupdate: some browsers stop at the end without 'ended')
      m.addEventListener('timeupdate', () => { if (m.duration && m.currentTime >= m.duration - 0.05) done(); });
      const tick = () => {
        if (!m.isConnected) return;
        if (m.duration) {
          const seg = Math.min(vs.length - 1, Math.floor(m.currentTime / m.duration * vs.length));
          if (seg !== this.f && this.sEl === m.parentElement) { this.f = seg; this.render(); }
          if (!m.paused) vs.forEach(v => { if (v !== m && Math.abs(v.currentTime - m.currentTime) > 0.05) v.currentTime = m.currentTime; });
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    this.sEl.addEventListener('mouseleave', () => { this.held = false; this.schedule(); });
    if (this.held) this.held = this.sEl.matches(':hover');
    this.fitPrompt(); this.render();
    clearTimeout(this.timer); this.timer = null; clearTimeout(this.slideT);
    const T = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000;
    if (old && dir && T) {
      old.classList.add('out');
      this.vEl.style.minHeight = old.offsetHeight + 'px';             // keep the thumbnails still while the slides pass
      const opt = {duration: T, easing: 'ease-in-out'};
      old.animate([{transform: 'translateX(0)'}, {transform: `translateX(${-100 * dir}%)`}], opt);
      sl.animate([{transform: `translateX(${100 * dir}%)`}, {transform: 'translateX(0)'}], opt);
      this.sliding = true;
      this.slideT = setTimeout(() => { old.remove(); this.vEl.style.minHeight = ''; this.sliding = false; this.schedule(); }, T);
    } else {
      if (old) old.remove();
      this.sliding = false; this.schedule();
    }
  }
  fitPrompt() {
    // reserve the longest prompt of the demo, so the image does not move
    const d = this.demo, ps = d.frames.map(f => f.prompt ?? d.prompt ?? '');
    const m = document.createElement('div'); m.className = 'c-prompt'; m.style.cssText = `position:absolute;visibility:hidden;width:${this.pEl.clientWidth}px`;
    this.el.append(m); let h = 0; for (const p of ps) { m.textContent = p ? `“${p}”` : 'x'; h = Math.max(h, m.offsetHeight); }
    m.remove(); this.pEl.style.minHeight = h + 'px';
  }
  vids() { return this.sEl ? [...this.sEl.querySelectorAll('video')] : []; }
  render() {
    const d = this.demo, f = d.frames[this.f], p = f.prompt ?? d.prompt ?? '';
    this.pEl.innerHTML = !p ? '' : f.color ? `<b class="hl" style="--hl:${f.color[0]};--hl-d:${f.color[1]}">${esc(p)}</b>` : `“${esc(p)}”`;
    // frames up to the current one stay opaque: a later frame lies on top and fades in over the previous (no dip)
    [...this.sEl.querySelectorAll('img,video')].forEach((im, j) => im.classList.toggle('on', j <= this.f));
    $('.tag', this.sEl).textContent = f.label;
  }
  schedule() {
    clearTimeout(this.timer); this.timer = null;
    if (!this.visible || this.held || this.sliding) { if (!this.visible) this.vids().forEach(v => v.pause()); return; }
    const d = this.demo, last = this.f === d.frames.length - 1;
    if (d.video) {      // advanced by the clip's time; after its end, the next demo
      const vs = this.vids(), m = vs[0]; if (!m) return;
      if (!m.dataset.done) vs.forEach(v => { if (v !== m) v.currentTime = m.currentTime; v.play().catch(() => {}); });
      else this.timer = setTimeout(() => { this.timer = null; this.show(this.d + 1, 1); }, 1000);
      return;
    }
    const wait = d.dur + (last ? 1000 : 0);          // the final frame of a demo stays one extra second
    this.timer = setTimeout(() => {
      this.timer = null;
      if (last) this.show(this.d + 1, 1); else { this.f++; this.render(); this.schedule(); }
    }, wait);
  }
  key(e) {
    if (e.key === 'ArrowRight') { this.show(this.d + 1, 1); return true; }
    if (e.key === 'ArrowLeft') { this.show(this.d - 1, -1); return true; }
    return false;
  }
}

/* ------------------------------------------------------------------ quad: all methods side by side, turns autoplay */
class Quad {
  constructor(el, spec) {
    this.el = el; this.spec = spec; this.groups = spec.groups; this.g = 0; this.r = 0;
    this.playing = true; this.visible = false; this.hold = 0;
    el.classList.add('viewer', 'quad'); el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { hovered = this; setActive(this); });
    el.addEventListener('mouseleave', () => { if (hovered === this) hovered = null; });
    el.addEventListener('mousedown', () => setActive(this));
    this.build();
    new IntersectionObserver(es => es.forEach(e => { this.visible = e.isIntersecting; })).observe(el);
    setInterval(() => this.tick(), 1000 / (spec.fps || 5));
    addEventListener('resize', () => this.fitPrompt());
  }
  get rows() { return this.groups[this.g].rows; }
  get row() { return this.rows[this.r]; }

  build() {
    const s = this.spec, el = this.el, K = s.cols.length;
    el.innerHTML = `<div class="thumbs">${this.groups.map((g, i) => `<button class="th" data-g="${i}" aria-label="Example ${i + 1}"><img src="${g.thumb}" alt=""></button>`).join('')}</div>` +
      `<div class="q-prompt"></div>` +
      `<div class="q-grid">${s.cols.map((c, ci) => `<figure data-c="${ci}"><img alt="${esc(c.label)}"><figcaption><span class="key">${KEYS[ci]}</span><span class="sw" style="background:${swatch(c.label)}"></span>${esc(c.label)}</figcaption></figure>`).join('')}</div>` +
      `<div class="v-slider"><button class="pp" title="Play / pause (Space)"></button><button data-d="-1" title="Previous turn (←)">‹</button><input type="range" min="0" value="0"><button data-d="1" title="Next turn (→)">›</button><span class="lab"></span></div>` +
      `<div class="v-foot"><span><kbd>Space</kbd> play / pause · <kbd>←</kbd><kbd>→</kbd> turn · <kbd>[</kbd><kbd>]</kbd> example · click an image or <kbd>a</kbd>–<kbd>${KEYS[K - 1]}</kbd>: full size, flick between methods</span></div>` +
      (s.note ? `<div class="v-note">${esc(s.note)}</div>` : '');
    this.gEl = $('.thumbs', el); this.pEl = $('.q-prompt', el); this.gridEl = $('.q-grid', el);
    this.imgs = [...el.querySelectorAll('.q-grid img')];
    this.inp = $('.v-slider input', el); this.ppEl = $('.pp', el);
    this.gEl.onclick = e => { const b = e.target.closest('button'); if (b) this.setGroup(+b.dataset.g); };
    this.gridEl.onclick = e => { const f = e.target.closest('figure'); if (f) openLB(this, this.r, +f.dataset.c); };
    this.inp.oninput = () => { this.pause(); this.setRow(+this.inp.value); };
    el.querySelectorAll('.v-slider button[data-d]').forEach(b => b.onclick = () => { this.pause(); this.setRow(this.r + +b.dataset.d); });
    this.ppEl.onclick = () => this.toggle();
    this.setGroup(0);
  }
  setGroup(g) {
    this.g = (g + this.groups.length) % this.groups.length;
    const rows = this.rows, c0 = rows[0].cells[this.spec.cols[0].k];
    this.gEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === this.g));
    const G = this.groups[this.g];
    this.gridEl.style.width = `min(100%, calc(2 * 31vh * ${(G.scale || 1) * c0.w / c0.h} + 8px))`;
    this.pEl.classList.toggle('long', !!G.long_prompt);
    this.imgs.forEach(im => { im.style.aspectRatio = `${c0.w} / ${c0.h}`; });
    this.inp.max = rows.length - 1;
    // preload the whole session (frames advance at the autoplay rate)
    this.pre = rows.map(r => this.spec.cols.map(c => { const x = r.cells[c.k]; if (!x) return null; const im = new Image(); im.src = x.src; return im; }));
    this.fitPrompt();
    this.r = this.playing ? 0 : rows.length - 1; this.hold = 0;
    this.render();
  }
  fitPrompt() {
    // reserve the height of the longest instruction of the session, so the images do not jump while playing
    const m = document.createElement('div'); m.className = this.pEl.className; m.style.cssText = `position:absolute;visibility:hidden;width:${this.pEl.clientWidth}px`;
    this.el.append(m);
    let h = 0; for (const r of this.rows) { m.innerHTML = this.promptHtml(r); h = Math.max(h, m.offsetHeight); }
    m.remove(); this.pEl.style.minHeight = h + 'px';
  }
  promptHtml(row) {
    if (!row.prompt) return '<span class="in">Input</span>';
    let h = esc(row.prompt);
    if (row.hl) h = h.replace(esc(row.hl), `<b class="hl"${row.hl_color ? ` style="--hl:${row.hl_color[0]};--hl-d:${row.hl_color[1]}"` : ''}>${esc(row.hl)}</b>`);     // e.g. the team name of a long prompt
    return `<span>“${h}”</span>`;     // one flex item, so inline runs wrap as text
  }
  ready(r) { return (this.pre[r] || []).every(im => !im || (im.complete && im.naturalWidth)); }
  tick() {
    if (!this.playing || !this.visible || lb) return;
    if (this.r === this.rows.length - 1 && this.hold++ < (this.spec.fps || 5)) return;     // rest 1 s on the last turn
    const n = (this.r + 1) % this.rows.length;
    if (!this.ready(n)) return;
    this.hold = 0; this.r = n; this.render();
  }
  setRow(r) { this.r = Math.max(0, Math.min(this.rows.length - 1, r)); this.render(); }
  pause() { this.playing = false; this.renderPP(); }
  toggle() { this.playing = !this.playing; this.hold = 0; this.renderPP(); }
  renderPP() { this.ppEl.textContent = this.playing ? 'Pause' : 'Play'; }
  render() {
    const row = this.row;
    this.pEl.innerHTML = this.promptHtml(row);
    this.spec.cols.forEach((c, ci) => { const x = row.cells[c.k], im = this.imgs[ci]; if (x && im.getAttribute('src') !== x.src) im.src = x.src; im.style.visibility = x ? 'visible' : 'hidden'; });
    this.inp.value = this.r;
    $('.lab', this.el).textContent = `${row.title === 'Input' ? 'Input' : 'Turn ' + this.r} / ${this.rows.length - 1}`;
    this.renderPP();
  }
  onLB() { this.pause(); }
  lbName(row) { return row.title; }     // Input / Turn i
  fromLB(r) { this.setRow(r); }
  key(e) {
    const k = e.key, ki = KEYS.indexOf(k);
    if (ki >= 0 && ki < this.spec.cols.length) { openLB(this, this.r, ki); return true; }
    if (k === ' ') { this.toggle(); return true; }
    if (k === 'ArrowRight') { this.pause(); this.setRow(this.r + 1); return true; }
    if (k === 'ArrowLeft') { this.pause(); this.setRow(this.r - 1); return true; }
    if (k === ']') { this.setGroup(this.g + 1); return true; }
    if (k === '[') { this.setGroup(this.g - 1); return true; }
    return false;
  }
}

class Grid {
  // every column at once in a fixed grid (a paper figure); several examples: thumbnails on top, no autoplay;
  // click or a–z: full size, flick between columns (↑↓ example)
  constructor(el, spec) {
    this.el = el; this.spec = spec; this.r = 0;
    el.classList.add('viewer', 'gridv'); el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { hovered = this; setActive(this); });
    el.addEventListener('mouseleave', () => { if (hovered === this) hovered = null; });
    el.addEventListener('mousedown', () => setActive(this));
    const R = this.rows, multi = R.length > 1, V = !!spec.video;
    this.playing = true; this.visible = false;
    el.innerHTML = (multi ? `<div class="thumbs">${R.map((r, i) => `<button class="th" data-r="${i}" ${r.tag ? `title="${esc(r.tag)}"` : ''} aria-label="Example ${i + 1}"><img src="${r.thumb}" alt=""></button>`).join('')}</div>` : '') +
      `<div class="v-head"></div>` +
      `<div class="g-grid" style="grid-template-columns:repeat(${spec.ncol || 4},minmax(0,1fr))">` +
      spec.cols.map((c, ci) => `<div class="g-cell"><figure data-c="${ci}"${c.ours ? ' class="ours"' : ''}>${V ? '<video muted loop playsinline preload="auto"></video>' : `<img alt="${esc(c.label)}">`}<figcaption><span class="key">${KEYS[ci]}</span><span class="lab"></span></figcaption></figure><div class="g-below"></div></div>`).join('') +
      `</div>${V ? `<div class="v-slider"><button class="pp" title="Play / pause (Space)"></button><button data-d="-1" title="Previous frame">‹</button><input type="range" min="0" value="0"><button data-d="1" title="Next frame">›</button><span class="lab"></span></div>` : ''}` +
      `<div class="v-foot"><span>Click an image or press <kbd>a</kbd>–<kbd>${KEYS[spec.cols.length - 1]}</kbd> for full size, then flick between them${multi ? ' · <kbd>←</kbd><kbd>→</kbd> example' : ''}${V ? ' · <kbd>Space</kbd> play / pause' : ''}.</span></div>`;
    this.hEl = $('.v-head', el); this.tEl = $('.thumbs', el);
    if (this.tEl) this.tEl.onclick = e => { const b = e.target.closest('button'); if (b) this.set(+b.dataset.r); };
    $('.g-grid', el).onclick = e => { const f = e.target.closest('figure'); if (f) openLB(this, this.r, +f.dataset.c); };
    if (multi) addEventListener('resize', () => this.fitHead());
    if (V) {    // every clip of an example plays in sync with the first (the input)
      this.vids = [...el.querySelectorAll('.g-grid video')];
      this.inp = $('.v-slider input', el); this.ppEl = $('.v-slider .pp', el);
      this.ppEl.onclick = () => this.toggle();
      this.inp.oninput = () => { this.playing = false; this.seek(+this.inp.value); };
      el.querySelectorAll('.v-slider button[data-d]').forEach(b => b.onclick = () => { this.playing = false; this.seek(this.frame() + +b.dataset.d); });
      const loop = () => { this.renderSlider(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
      new IntersectionObserver(es => es.forEach(e => { this.visible = e.isIntersecting; this.sync(); })).observe(el);
      setInterval(() => this.sync(), 250);
    }
    this.set(0); if (multi) this.fitHead();
  }
  master() { return this.vids && this.vids[0]; }
  get fps() { return this.rows[this.r].fps || 24; }
  get nf() { return this.rows[this.r].frames || 73; }
  frame() { const m = this.master(); return Math.min(this.nf - 1, Math.floor(m.currentTime * this.fps + 1e-3)); }
  seek(f) { f = Math.max(0, Math.min(this.nf - 1, f)); const t = (f + 0.5) / this.fps; this.vids.forEach(v => { v.currentTime = t; }); this.sync(); this.renderSlider(); }
  toggle() { this.playing = !this.playing; this.sync(); this.renderSlider(); }
  renderSlider() {
    if (!this.inp) return;
    const f = this.frame();
    this.inp.max = this.nf - 1; if (document.activeElement !== this.inp || this.playing) this.inp.value = f;
    const lab = `Frame ${f} / ${this.nf - 1}`; const le = $('.v-slider .lab', this.el); if (le.textContent !== lab) le.textContent = lab;
    const pp = this.playing ? 'Pause' : 'Play'; if (this.ppEl.textContent !== pp) this.ppEl.textContent = pp;
  }
  sync() {
    if (!this.vids) return;
    const run = this.playing && this.visible && !lb, m = this.master();
    this.vids.forEach(v => { if (run && v.paused) v.play().catch(() => {}); if (!run && !v.paused) v.pause(); });
    if (run && m.readyState >= 2) this.vids.forEach(v => { if (v !== m && Math.abs(v.currentTime - m.currentTime) > 0.08) v.currentTime = m.currentTime; });
  }
  onLB() { this.sync(); }
  get rows() { return this.spec.rows; }
  headHtml(row) { return `${row.tag ? `<span class="t">${esc(row.tag)}</span>` : ''}${row.prompt ? `<span class="p">“${esc(row.prompt)}”</span>` : ''}`; }
  fitHead() {
    const m = document.createElement('div'); m.className = 'v-head'; m.style.cssText = `position:absolute;visibility:hidden;width:${this.hEl.clientWidth}px`;
    this.el.append(m); let h = 0;
    for (const r of this.rows) { m.innerHTML = this.headHtml(r); h = Math.max(h, m.offsetHeight); }
    m.remove(); this.hEl.style.minHeight = h + 'px';
  }
  set(r) {
    const R = this.rows; this.r = (r + R.length) % R.length; const row = R[this.r];
    if (this.tEl) this.tEl.querySelectorAll('.th').forEach((b, i) => b.classList.toggle('on', i === this.r));
    this.hEl.innerHTML = this.headHtml(row);
    const below = row.below || {};
    this.el.querySelectorAll('.g-grid .g-cell').forEach((g, ci) => { const c = this.spec.cols[ci], x = row.cells[c.k];
      if (this.vids) { const v = $('video', g); if (v.getAttribute('src') !== x.video) { v.poster = x.poster; v.src = x.video; } v.style.aspectRatio = `${x.w} / ${x.h}`; }
      else { const im = $('img', g); im.src = x.src; im.style.aspectRatio = `${x.w} / ${x.h}`; }
      $('.lab', g).textContent = (row.labels || {})[c.k] && !c.short ? row.labels[c.k] : (c.short || c.label);
      $('.g-below', g).textContent = below[c.k] || ''; });
    this.el.classList.toggle('has-below', Object.keys(below).length > 0);
    if (this.vids) { this.vids.forEach(v => { v.currentTime = 0; }); this.sync(); }
  }
  fromLB(r) { if (r !== this.r) this.set(r); else setTimeout(() => this.sync()); }
  key(e) {
    const k = e.key, ki = KEYS.indexOf(k);
    if (ki >= 0 && ki < this.spec.cols.length) { openLB(this, this.r, ki); return true; }
    if (this.rows.length > 1 && (k === 'ArrowRight' || k === ']')) { this.set(this.r + 1); return true; }
    if (this.rows.length > 1 && (k === 'ArrowLeft' || k === '[')) { this.set(this.r - 1); return true; }
    if (this.vids && k === ' ') { this.toggle(); return true; }
    return false;
  }
}

class Pair {
  // input | predicted map (hover: the edit); the examples switch automatically, hovering does not stop them
  constructor(el, spec) {
    this.el = el; this.spec = spec; this.r = 0; this.visible = false;
    el.classList.add('viewer', 'mapctl', 'pair'); el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { hovered = this; setActive(this); });
    el.addEventListener('mouseleave', () => { if (hovered === this) hovered = null; });
    el.addEventListener('mousedown', () => setActive(this));
    const R = spec.rows, c = R[0].cells.input;
    el.innerHTML = `<div class="thumbs">${R.map((r, i) => `<button class="th" data-r="${i}" ${r.tag ? `title="${esc(r.tag)}"` : ''} aria-label="Example ${i + 1}"><img src="${r.thumb}" alt=""></button>`).join('')}</div>` +
      `<div class="v-head"></div>` +
      `<div class="m-body" style="width:min(100%, calc(2 * 46vh * ${c.w / c.h} + 16px))">` +
      `<figure class="m-in" data-c="0"><img alt="Input" style="aspect-ratio:${c.w} / ${c.h}"><figcaption>Input</figcaption></figure>` +
      `<div class="m-grid one"><figure data-c="2" style="aspect-ratio:${c.w} / ${c.h}"><img class="map" alt=""><img class="edit" alt=""><figcaption></figcaption></figure></div></div>` +
      `<div class="c-hint">Hover over the map to see the edit (switching pauses); click an image for full size and press <kbd>a</kbd> input, <kbd>b</kbd> map, <kbd>c</kbd> edit.</div>`;
    this.tEl = $('.thumbs', el); this.hEl = $('.v-head', el); this.fig = $('.m-grid figure', el);
    this.tEl.onclick = e => { const b = e.target.closest('button'); if (b) { this.set(+b.dataset.r); this.restart(); } };
    $('.m-body', el).onclick = e => { const f = e.target.closest('figure'); if (f) openLB(this, this.r, +f.dataset.c); };
    this.held = false;     // the mouse is over an image: no switching (as the teaser)
    el.querySelectorAll('.m-body figure').forEach(f => {
      f.addEventListener('mouseenter', () => { this.held = true; });
      f.addEventListener('mouseleave', () => { this.held = false; this.restart(); }); });
    R.forEach(r => ['map', 'edit'].forEach(k => { (new Image()).src = r.cells[k].src; }));
    new IntersectionObserver(es => es.forEach(e => { this.visible = e.isIntersecting; })).observe(el);
    addEventListener('resize', () => this.fitHead());
    this.set(0); this.fitHead(); this.restart();
  }
  get rows() { return this.spec.rows; }
  headHtml(row) { return `${row.tag ? `<span class="t">${esc(row.tag)}</span>` : ''}<span class="p">“${esc(row.prompt)}”</span>`; }
  fitHead() {
    const m = document.createElement('div'); m.className = 'v-head'; m.style.cssText = `position:absolute;visibility:hidden;width:${this.hEl.clientWidth}px`;
    this.el.append(m); let h = 0;
    for (const r of this.rows) { m.innerHTML = this.headHtml(r); h = Math.max(h, m.offsetHeight); }
    m.remove(); this.hEl.style.minHeight = h + 'px';
  }
  restart() { clearInterval(this.timer); this.timer = setInterval(() => { if (this.visible && !lb && !this.held) this.set(this.r + 1); }, this.spec.dur || 2000); }
  set(r) {
    const R = this.rows; this.r = (r + R.length) % R.length; const row = R[this.r];
    this.tEl.querySelectorAll('.th').forEach((b, i) => b.classList.toggle('on', i === this.r));
    this.hEl.innerHTML = this.headHtml(row);
    $('.m-in img', this.el).src = row.cells.input.src;
    $('img.map', this.fig).src = row.cells.map.src; $('img.edit', this.fig).src = row.cells.edit.src;
    const sup = (row.info || {}).map;
    $('figcaption', this.fig).innerHTML = `<span class="mode"></span>${sup ? `<span class="sup"> · ${esc(sup)}</span>` : ''}`;
  }
  fromLB(r) { this.set(r); this.restart(); }
  key(e) {
    const k = e.key, ki = KEYS.indexOf(k);
    if (ki >= 0 && ki < this.spec.cols.length) { openLB(this, this.r, ki); return true; }
    if (k === 'ArrowRight' || k === ']') { this.set(this.r + 1); this.restart(); return true; }
    if (k === 'ArrowLeft' || k === '[') { this.set(this.r - 1); this.restart(); return true; }
    return false;
  }
}

class MapCtl {
  // per scene: instruction + input on the left, 2x2 user maps on the right; hovering a map shows its edit
  constructor(el, spec) {
    this.el = el; this.spec = spec; this.groups = spec.groups; this.g = 0; this.r = 0;
    el.classList.add('viewer', 'mapctl'); el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { hovered = this; setActive(this); });
    el.addEventListener('mouseleave', () => { if (hovered === this) hovered = null; });
    el.addEventListener('mousedown', () => setActive(this));
    el.innerHTML = `<div class="thumbs">${this.groups.map((g, i) => `<button class="th" data-g="${i}" aria-label="Example ${i + 1}"><img src="${g.thumb}" alt=""></button>`).join('')}</div>` +
      `<div class="m-body"><div class="m-left"><div class="m-prompt"></div><figure class="m-in" data-r="-1"><img alt="Input"><figcaption>Input</figcaption></figure></div>` +
      `<div class="m-grid">${[0, 1, 2, 3].map(i => `<figure data-r="${i}"><img class="map" alt=""><img class="edit" alt=""><figcaption></figcaption></figure>`).join('')}</div></div>` +
      `<div class="c-hint">Hover over a map to see its edit; click an image for full size and press <kbd>a</kbd> input, <kbd>b</kbd> map, <kbd>c</kbd> edit. <kbd>[</kbd> <kbd>]</kbd> switch the scene.</div>`;
    this.tEl = $('.thumbs', el); this.pEl = $('.m-prompt', el); this.bEl = $('.m-body', el);
    this.figs = [...el.querySelectorAll('.m-grid figure')];
    this.tEl.onclick = e => { const b = e.target.closest('button'); if (b) this.setGroup(+b.dataset.g); };
    this.bEl.onclick = e => { const f = e.target.closest('figure'); if (!f) return;
      const r = +f.dataset.r; if (r < 0) openLB(this, 0, 0); else openLB(this, r, 2); };
    this.figs.forEach(f => f.addEventListener('mouseenter', () => { this.r = +f.dataset.r; }));
    this.groups.forEach(g => g.rows.forEach(r => { (new Image()).src = r.cells.edit.src; }));    // hover must not wait
    this.setGroup(0);
  }
  get rows() { return this.groups[this.g].rows; }
  setGroup(g) {
    this.g = (g + this.groups.length) % this.groups.length; this.r = 0;
    const G = this.groups[this.g], c = G.input;
    this.tEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === this.g));
    this.bEl.style.width = `min(100%, calc(2 * 46vh * ${c.w / c.h} + 16px))`;
    this.pEl.innerHTML = `<span>“${esc(G.prompt)}”</span>`;
    const inp = $('.m-in img', this.el); inp.src = c.src; inp.style.aspectRatio = `${c.w} / ${c.h}`;
    this.figs.forEach((f, i) => { const row = G.rows[i];
      f.style.visibility = row ? 'visible' : 'hidden'; if (!row) return;
      $('img.map', f).src = row.cells.map.src; $('img.edit', f).src = row.cells.edit.src;
      f.style.aspectRatio = `${c.w} / ${c.h}`;
      $('figcaption', f).innerHTML = `${esc(row.title)}<span class="mode"></span>`; });
  }
  fromLB(r) { this.r = r; }
  lbName(row) { return row.title; }     // the map case
  key(e) {
    const k = e.key, ki = KEYS.indexOf(k);
    if (ki >= 0 && ki < this.spec.cols.length) { openLB(this, this.r, ki); return true; }
    if (k === ']' || k === 'ArrowRight') { this.setGroup(this.g + 1); return true; }
    if (k === '[' || k === 'ArrowLeft') { this.setGroup(this.g - 1); return true; }
    return false;
  }
}

// a thumbnail strip that wraps is split into rows of equal length (16 -> 8 + 8, not 15 + 1)
function balanceThumbs(el) {
  const bs = [...el.querySelectorAll(':scope > .th')];
  if (!bs.length) return;
  el.style.maxWidth = '';
  const top = bs[0].offsetTop, per = bs.filter(b => b.offsetTop === top).length;
  if (per >= bs.length) return;
  const rows = Math.ceil(bs.length / per), n = Math.ceil(bs.length / rows), gap = parseFloat(getComputedStyle(el).columnGap) || 0;
  const w = Math.max(...Array.from({length: rows}, (_, r) => bs.slice(r * n, r * n + n).reduce((a, b) => a + b.offsetWidth, 0) + gap * (n - 1)));
  el.style.maxWidth = Math.ceil(w + 1) + 'px'; el.style.marginLeft = el.style.marginRight = 'auto';
}
function balanceAll() { document.querySelectorAll('.thumbs').forEach(balanceThumbs); }
addEventListener('resize', balanceAll);
addEventListener('load', balanceAll);

function setActive(v) { if (active === v) return; if (active) active.el.classList.remove('active'); active = v; v.el.classList.add('active'); }

/* ------------------------------------------------------------------ lightbox (lettered switching) */
let lb = null;    // {v, r, c}
function openLB(v, r, c) {
  const rows = v.rows, cols = v.spec.cols;
  r = (r + rows.length) % rows.length; c = (c + cols.length) % cols.length;
  lb = {v, r, c};
  if (v.onLB) v.onLB();
  const row = rows[r], cell = row.cells[cols[c].k], w = $('#lbw');
  if (v.spec.video) {
    const t = v.master() ? v.master().currentTime : 0;
    w.innerHTML = cell ? `<video src="${cell.video}" muted loop playsinline autoplay controls></video>` : '';
    const nv = $('video', w); if (nv) nv.addEventListener('loadedmetadata', () => { nv.currentTime = t; }, {once: true});
  } else w.innerHTML = cell ? `<img src="${cell.src}" alt="">` : '';
  $('#lbc').innerHTML = `${row.prompt ? `<span class="p">“${esc(row.prompt)}”</span>` : ''}${(() => { const nm = v.lbName ? v.lbName(row) : row.tag; return nm ? esc(nm) + ' · ' : ''; })()}${KEYS[c]} · ${esc((row.labels || {})[cols[c].k] || cols[c].label)}${cell ? '' : ' (not available)'}` +
    `${(row.info || {})[cols[c].k] ? ' · ' + esc(row.info[cols[c].k]) : ''}<br><span style="color:#999">←→ column · ↑↓ ${v.spec.nav === 'slider' ? 'turn' : 'example'} · a–z column · 0–9 row · Esc close</span>`;
  $('#lbk').innerHTML = cols.slice(0, 26).map((x, ci) => `<button data-c="${ci}" title="${esc((row.labels || {})[x.k] || x.label)}"${ci === c ? ' class="on"' : ''}${row.cells[x.k] ? '' : ' disabled'}>${KEYS[ci]}</button>`).join('');
  $('#lb').style.display = 'flex';
}
function closeLB() { $('#lb').style.display = 'none'; $('#lbw').innerHTML = ''; if (lb && lb.v.fromLB) lb.v.fromLB(lb.r, lb.c); lb = null; }
$('#lbk').onclick = e => { e.stopPropagation(); const b = e.target.closest('button'); if (b && !b.disabled) openLB(lb.v, lb.r, +b.dataset.c); };
$('#lb').onclick = e => { if (e.target.closest('video') || e.target.closest('#lbk')) return; closeLB(); };

// public page: link buttons without a URL yet ("Coming soon") do nothing; the BibTeX block's copy button
document.addEventListener('click', e => {
  if (e.target.closest('a.soon')) e.preventDefault();
  const c = e.target.closest('.bib .copy');
  if (c) navigator.clipboard.writeText($('pre', c.parentElement).textContent.trim())
    .then(() => { c.textContent = 'Copied'; setTimeout(() => { c.textContent = 'Copy'; }, 1500); });
});

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  if (!lb && e.target.tagName === 'VIDEO') return;    // the intro video's own keys (space, arrows)
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (lb) {
    const {v, r, c} = lb, k = e.key, ki = KEYS.indexOf(k);
    if (k === 'Escape') closeLB();
    else if (k === 'ArrowRight') openLB(v, r, c + 1);
    else if (k === 'ArrowLeft') openLB(v, r, c - 1);
    else if (k === 'ArrowDown') openLB(v, r + 1, c);
    else if (k === 'ArrowUp') openLB(v, r - 1, c);
    else if (ki >= 0 && ki < v.spec.cols.length) openLB(v, r, ki);
    else if (/^[0-9]$/.test(k)) { const si = v.rows.findIndex((x, i) => String(x.seed ?? i) === k); if (si >= 0) openLB(v, si, c); }
    else return;
    e.preventDefault(); return;
  }
  const v = hovered || active;
  if (!v) return;
  if (e.target.tagName === 'INPUT' && e.target.type === 'range' && !v.el.contains(e.target)) return;
  if (v.key(e)) e.preventDefault();
});

/* ------------------------------------------------------------------ tables */
function renderTables() {
  const box = $('#tables'); if (!box || !S.tables) return;
  box.innerHTML = S.tables.map(t => {
    const head = t.head.concat(t.body.filter(r => r[0] && r[0].t === '' )).map(r => `<tr>${r.map(c => `<th colspan="${c.span}">${c.t}</th>`).join('')}</tr>`).join('');
    const body = t.body.filter(r => !(r[0] && r[0].t === '')).map(r => `<tr${/^(Ours|Revelio)/.test(r[0].t.replace(/<[^>]+>/g, '')) ? ' class="ours"' : ''}>${r.map(c => `<td colspan="${c.span}">${c.t}</td>`).join('')}</tr>`).join('');
    return `<h3>${esc(t.title)}</h3><div class="tbl-scroll"><table class="res"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }).join('');
}

/* ------------------------------------------------------------------ charts (inline SVG, hover crosshair) */
const SERIES = [['Klein-9B', 'var(--c-base)', 'square'], ['RegionE', 'var(--c-regione)', 'triangle'],
  ['SpotEdit', 'var(--c-spotedit)', 'diamond'], ['Revelio (ours)', 'var(--c-ours)', 'circle']];
function marker(shape, x, y, col) {
  const r = 4;
  if (shape === 'square') return `<rect x="${x - r + .5}" y="${y - r + .5}" width="${2 * r - 1}" height="${2 * r - 1}" rx="1" fill="${col}" stroke="var(--surface)" stroke-width="1.5"/>`;
  if (shape === 'triangle') return `<path d="M${x},${y - r - 1}L${x + r + .5},${y + r - .5}L${x - r - .5},${y + r - .5}Z" fill="${col}" stroke="var(--surface)" stroke-width="1.5"/>`;
  if (shape === 'diamond') return `<path d="M${x},${y - r - 1}L${x + r},${y}L${x},${y + r + 1}L${x - r},${y}Z" fill="${col}" stroke="var(--surface)" stroke-width="1.5"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="var(--surface)" stroke-width="1.5"/>`;
}
function legend(el) {
  el.innerHTML = SERIES.map(([n, c, sh]) => `<span><svg width="16" height="12">${marker(sh, 8, 6, c)}</svg>${esc(n)}</span>`).join('');
}
function niceTicks(lo, hi, n = 4) {
  const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n + .5);
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out;
}
function chart(el, {title, ylabel, data, xlabel, xdom, xticks, ydom, fmt, xfmt, letter, lower = false}) {
  const W = 340, H = 220, m = {l: 40, r: 10, t: 8, b: 32};
  const ys = Object.values(data).flat().map(p => p[1]);
  let [y0, y1] = ydom || [Math.min(...ys), Math.max(...ys)];
  if (!ydom) { const pad = (y1 - y0) * .08; y0 -= pad; y1 += pad; }
  if (ydom && ydom[1] == null) y1 = Math.max(...ys) * 1.08;
  const yt = niceTicks(y0, y1);
  const X = x => m.l + (x - xdom[0]) / (xdom[1] - xdom[0]) * (W - m.l - m.r);
  const Y = y => H - m.b - (y - y0) / (y1 - y0) * (H - m.t - m.b);
  let svg = `<g class="grid">${yt.map(t => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/>`).join('')}</g>`;
  svg += `<g class="axis">${yt.map(t => `<text x="${m.l - 6}" y="${Y(t) + 3.5}" text-anchor="end">${fmt(t)}</text>`).join('')}` +
    `${xticks.map(t => `<text x="${X(t)}" y="${H - m.b + 14}" text-anchor="middle">${t}</text>`).join('')}` +
    `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}"/>` +
    `<text x="${(m.l + W - m.r) / 2}" y="${H - 3}" text-anchor="middle">${esc(xlabel)}</text></g>`;
  for (const [name, col, sh] of SERIES) {
    const pts = data[name]; if (!pts) continue;
    svg += `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
    svg += pts.map(p => marker(sh, X(p[0]), Y(p[1]), col)).join('');
  }
  svg += `<line class="xh" y1="${m.t}" y2="${H - m.b}" style="display:none"/><rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>`;
  el.innerHTML = `<h4>${letter ? letter + ' ' : ''}${esc(title)}</h4><div class="yl">${esc(ylabel)}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${svg}</svg><div class="tip"></div>`;
  const s = $('svg', el), tip = $('.tip', el), xh = $('.xh', el);
  const xs = [...new Set(Object.values(data).flat().map(p => p[0]))].sort((a, b) => a - b);
  s.addEventListener('mousemove', e => {
    const b = s.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * W;
    const x = xs.reduce((a, v) => Math.abs(X(v) - px) < Math.abs(X(a) - px) ? v : a, xs[0]);
    xh.setAttribute('x1', X(x)); xh.setAttribute('x2', X(x)); xh.style.display = '';
    const lines = SERIES.map(([n, c, sh]) => [n, c, sh, (data[n] || []).find(q => q[0] === x)]).filter(z => z[3])
      .sort((a, b) => (lower ? 1 : -1) * (a[3][1] - b[3][1]))      // best first
      .map(([n, c, sh, p]) => `<div class="r"><svg width="12" height="10">${marker(sh, 6, 5, c)}</svg>${esc(n)}: <b>${fmt(p[1], true)}</b>${p[2] ? ` <span style="color:var(--ink-3)">(n=${p[2]})</span>` : ''}</div>`).join('');
    tip.innerHTML = `<div class="h">${xfmt(x)}</div>${lines}`; tip.style.display = 'block';
    const left = X(x) / W * b.width; tip.style.left = (left > b.width / 2 ? left - tip.offsetWidth - 12 : left + 12) + 'px'; tip.style.top = '40px';
  });
  s.addEventListener('mouseleave', () => { tip.style.display = 'none'; xh.style.display = 'none'; });
}
function dataTable(panels, xname, xfmt) {
  const xs = [...new Set(panels.flatMap(p => Object.values(p.data).flat().map(q => q[0])))].sort((a, b) => a - b);
  let h = `<details class="data"><summary>Show the plotted values as a table</summary><div class="tbl-scroll"><table class="res"><thead><tr><th>${esc(xname)}</th>`;
  panels.forEach(p => SERIES.forEach(([n]) => { h += `<th>${esc(p.title)}<br><span style="font-weight:400">${esc(n)}</span></th>`; }));
  h += '</tr></thead><tbody>';
  xs.forEach(x => { h += `<tr><td>${xfmt(x)}</td>`; panels.forEach(p => SERIES.forEach(([n]) => { const q = (p.data[n] || []).find(v => v[0] === x); h += `<td>${q ? p.fmt(q[1], true) : '–'}</td>`; })); h += '</tr>'; });
  return h + '</tbody></table></div></details>';
}
function renderCharts() {
  const P = S.plots; if (!P) return;
  if ($('#legend-turns')) legend($('#legend-turns'));
  const bins = [
    {title: 'Quality', ylabel: 'GPT-4o score (1–5)', key: 'quality_gpt-4o-x3_score', ydom: [2.5, 5], fmt: (v, d) => v.toFixed(d ? 2 : 1)},
    {title: 'Preservation', ylabel: 'Background PSNR (dB)', key: 'own_psnr', fmt: (v, d) => v.toFixed(d ? 2 : 0)},
    {title: 'Efficiency', ylabel: 'DiT FLOPs speed-up (×)', key: 'flops_speedup_dit', ydom: [0, null], fmt: (v, d) => d ? v.toFixed(2) + '×' : v + '×'}];
  const xfB = x => `${x - 2.5}–${x + 2.5}% unedited`;
  const box = $('#charts-bins');
  if (box) { legend($('#legend-bins')); bins.forEach((p, i) => { const d = document.createElement('div'); d.className = 'chart'; box.append(d); p.data = P.bins[p.key] || {};
    chart(d, {...p, letter: '(' + 'abc'[i] + ')', data: p.data, xlabel: 'Unedited share of the frame (%)', xdom: [0, 100], xticks: [0, 20, 40, 60, 80, 100], xfmt: xfB}); });
  box.insertAdjacentHTML('afterend', dataTable(bins, 'Unedited (%)', xfB)); }
  const turns = [
    {title: 'Quality', ylabel: 'GPT-4o score (1–5)', key: 'imgedit_score', ydom: [2.5, 5], fmt: (v, d) => v.toFixed(d ? 2 : 1)},
    {title: 'Preservation vs. source', ylabel: 'GPT-4o score (0–10)', key: 'preservation', ydom: [3, 10], fmt: (v, d) => v.toFixed(d ? 2 : 0)},
    {title: 'Efficiency', ylabel: 'DiT FLOPs speed-up (×)', key: 'flops_speedup_dit', ydom: [0, null], fmt: (v, d) => d ? v.toFixed(2) + '×' : v + '×'}];
  const xfT = x => `Turn ${x}`;
  const box2 = $('#charts-turns'); if (!box2) return;
  turns.forEach((p, i) => { const d = document.createElement('div'); d.className = 'chart'; box2.append(d); p.data = P.turns[p.key] || {};
    chart(d, {...p, letter: '(' + 'abc'[i] + ')', data: p.data, xlabel: 'Turn', xdom: [0.5, 20.5], xticks: [1, 5, 10, 15, 20], xfmt: xfT}); });
}   // no table of the plotted values under the multi-turn charts (user, 12-03): hover a chart for them

/* ------------------------------------------------------------------ boot */
document.querySelectorAll('[data-viewer]').forEach(el => {
  const spec = get(el.dataset.viewer);
  if (!spec) { el.textContent = `(missing data: ${el.dataset.viewer})`; return; }
  const K = {carousel: Carousel, quad: Quad, grid: Grid, pair: Pair, mapctl: MapCtl}[spec.kind];
  if (!K) { el.textContent = `(unknown viewer kind: ${spec.kind})`; return; }
  viewers.push(new K(el, spec));
});
if (S.method) { const m = $('#methodvid'); m.poster = S.method.poster; m.width = S.method.w; m.height = S.method.h; m.src = S.method.video; m.play().catch(() => {});
  const st = m.parentElement;   // hover pauses, as the teaser carousel
  st.addEventListener('mouseenter', () => m.pause());
  st.addEventListener('mouseleave', () => m.play().catch(() => {})); }
renderTables(); renderCharts();
if (S.credits) $('#credits').innerHTML = S.credits.map(c => `<tr><td>${esc(c.file.replace(/\.jpg$/, ''))}</td><td>${esc(c.author)}</td><td>${esc(c.license)}</td><td>${esc(c.src)}</td></tr>`).join('');
// active viewer = the one nearest the viewport centre when nothing is hovered or clicked
const vis = new Map();
const io = new IntersectionObserver(es => { es.forEach(e => vis.set(e.target, e.intersectionRatio)); if (hovered) return;
  let best = null, br = 0; viewers.forEach(v => { const r = vis.get(v.el) || 0; if (r > br) { br = r; best = v; } }); if (best) setActive(best); },
  {threshold: [0, .25, .5, .75, 1]});
viewers.forEach(v => io.observe(v.el));
// nav highlight
const secs = [...document.querySelectorAll('header.hero, section')];
addEventListener('scroll', () => { let cur = secs[0]; secs.forEach(s => { if (s.getBoundingClientRect().top < 120) cur = s; });
  document.querySelectorAll('#top nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + cur.id)); }, {passive: true});
window.__viewers = viewers;

/* self-test (open index.html#selftest): lettered lightbox switching, per the viewer checklist */
if (location.hash === '#selftest') {
  const res = {}, key = k => document.dispatchEvent(new KeyboardEvent('keydown', {key: k}));
  const v = viewers.find(x => x.spec.id === 'qual');
  openLB(v, 0, 0);
  res.open = $('#lb').style.display === 'flex';
  const src0 = $('#lbw img').getAttribute('src'); key('b');
  res.b_switches = $('#lbw img').getAttribute('src') === v.rows[0].cells[v.spec.cols[1].k].src && src0 !== $('#lbw img').getAttribute('src');
  res.b_on = $('#lbk button.on').textContent === 'b';
  key('ArrowDown'); res.down_row = lb.r === 1 && lb.c === 1;
  key('Escape'); res.closed = $('#lb').style.display === 'none';
  const q = viewers.find(x => x.spec.id === 'multiturn');
  openLB(q, 3, 0); key('d');
  res.quad_lb = $('#lbw img').getAttribute('src') === q.rows[3].cells.ours.src && !q.playing; key('Escape');
  res.quad_row = q.r === 3;
  hovered = q; key(']'); res.quad_group = q.g === 1; key('ArrowRight'); res.quad_step = q.r === q.rows.length - 1 || q.r === 1; hovered = null;
  res.stage_key = (() => { hovered = v; key('c'); hovered = null; const ok = lb && lb.c === 2; key('Escape'); return ok; })();
  res.qual_rows = v.rows.length === 10 && v.el.querySelectorAll('.g-cell').length === 10;
  v.set(7); res.qual_base_label = v.el.querySelectorAll('.g-cell .lab')[1].textContent.includes('Kontext')
    && v.el.querySelectorAll('.g-below')[9].textContent.includes('TFLOPs');
  const m = viewers.find(x => x.spec.id === 'control');
  m.figs[2].dispatchEvent(new MouseEvent('mouseenter')); m.figs[2].click();
  res.ctl_lb = lb && lb.r === 2 && lb.c === 2 && $('#lbw img').getAttribute('src') === m.rows[2].cells.edit.src;
  key('b'); res.ctl_map = $('#lbw img').getAttribute('src') === m.rows[2].cells.map.src; key('Escape');
  hovered = m; key(']'); res.ctl_group = m.g === 1 && $('.m-grid figure img.edit', m.el).getAttribute('src') === m.groups[1].rows[0].cells.edit.src; hovered = null;
  const gv = viewers.find(x => x.spec.id === 'motive');
  gv.el.querySelectorAll('.g-grid figure')[5].click(); key('b');
  res.grid_lb = lb && lb.c === 1 && $('#lbw img').getAttribute('src') === gv.rows[0].cells.edit.src; key('Escape');
  res.grid_n = gv.el.querySelectorAll('.g-grid figure').length === 8;
  const pv = viewers.find(x => x.spec.id === 'seeds');
  pv.set(3); pv.fig.click(); res.pair_lb = lb && lb.r === 3 && $('#lbw img').getAttribute('src') === pv.rows[3].cells.edit.src;
  key('a'); res.pair_input = $('#lbw img').getAttribute('src') === pv.rows[3].cells.input.src; key('Escape');
  res.pair_no_base = !pv.spec.cols.some(c => c.k === 'base');
  pv.fig.dispatchEvent(new MouseEvent('mouseenter')); res.pair_hold = pv.held; pv.fig.dispatchEvent(new MouseEvent('mouseleave')); res.pair_release = !pv.held;
  const mb = viewers.find(x => x.spec.id === 'magicbrush');
  res.mb_grid = mb.el.querySelectorAll('.g-grid figure').length === 8 && mb.el.querySelectorAll('.th').length === mb.rows.length;
  mb.set(2); mb.el.querySelectorAll('.g-grid figure')[7].click();
  res.mb_lb = lb && lb.r === 2 && $('#lbw img').getAttribute('src') === mb.rows[2].cells.map_ours.src; key('Escape');
  const vv = viewers.find(x => x.spec.id === 'video');
  res.video_grid = vv.vids.length === 6 && vv.el.querySelectorAll('figure.ours').length === 3 && /ours\.mp4$/.test(vv.vids[2].getAttribute('src'));
  vv.renderSlider(); res.video_slider = !!vv.el.querySelector('.v-slider input') && vv.ppEl.textContent === 'Pause';     // seek itself: checked in real time (headless does not load video)
  res.all_viewers = viewers.length;
  document.body.insertAdjacentHTML('beforeend', `<pre id="selftest">${JSON.stringify(res)}</pre>`);
}
})();
