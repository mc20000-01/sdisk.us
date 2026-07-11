/* app.js — tiny hash router: fetches pages.json manifest, loads <slug>.bbmd,
   parses it with BBMD.parse, and renders it into #content. */
(function () {
  const contentEl = document.getElementById('content');
  const navList = document.getElementById('nav-list');
  const pageCountEl = document.getElementById('page-count');
  const termbarPath = document.getElementById('termbar-path');
  const statusSlug = document.getElementById('status-slug');
  const statusUptime = document.getElementById('status-uptime');

  let manifest = [];
  const bootTime = Date.now();

  function pad(n) { return String(n).padStart(2, '0'); }

  function tickClock() {
    const d = new Date();
    document.getElementById('clock').textContent =
      `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const up = Math.floor((Date.now() - bootTime) / 1000);
    statusUptime.textContent = `uptime ${up}s`;
  }
  setInterval(tickClock, 1000);
  tickClock();

  function fakeSize(title) {
    // cosmetic only — gives the sidebar an `ls -la` flavor
    return String(400 + (title.length * 37) % 4000).padStart(4, ' ');
  }

  function renderNav(activeSlug) {
    navList.innerHTML = '';
    manifest.forEach((p, idx) => {
      const li = document.createElement('li');
      li.className = 'nav-item' + (p.slug === activeSlug ? ' active' : '');
      const perm = document.createElement('span');
      perm.className = 'nav-perm';
      perm.textContent = '-rw-r--r--';
      const size = document.createElement('span');
      size.className = 'nav-size';
      size.textContent = fakeSize(p.title);
      const a = document.createElement('a');
      a.href = `#${p.slug}`;
      a.textContent = p.title;
      li.append(perm, size, a);
      navList.appendChild(li);
    });
    pageCountEl.textContent = manifest.length;
  }

  async function loadPage(slug) {
    const page = manifest.find(p => p.slug === slug) || manifest[0];
    if (!page) {
      contentEl.innerHTML = '<p class="error">no pages configured — add one to pages.json</p>';
      return;
    }
    contentEl.innerHTML = '<div class="loading">loading…</div>';
    termbarPath.textContent = `/${page.slug}`;
    statusSlug.textContent = `~/${page.slug}.bbmd`;
    document.title = `${page.title} — sdisk.us`;
    try {
      const res = await fetch(`pages/${page.slug}.bbmd`, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      const raw = await res.text();
      contentEl.innerHTML = `<article class="page">${BBMD.parse(raw)}</article>`;
    } catch (err) {
      contentEl.innerHTML = `<p class="error">couldn't load pages/${page.slug}.bbmd (${err.message})</p>`;
    }
    renderNav(page.slug);
  }

  function currentSlug() {
    return decodeURIComponent(location.hash.replace(/^#/, '')) || (manifest[0] && manifest[0].slug);
  }

  window.addEventListener('hashchange', () => loadPage(currentSlug()));

  async function init() {
    try {
      const res = await fetch('pages.json', { cache: 'no-store' });
      manifest = await res.json();
    } catch (err) {
      contentEl.innerHTML = '<p class="error">couldn\'t load pages.json</p>';
      return;
    }
    renderNav(currentSlug());
    loadPage(currentSlug());
  }

  init();
})();
