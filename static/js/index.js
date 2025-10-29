'use strict';

const $ = (sel) => document.querySelector(sel);

const els = {
    form: $('#form'),
    count: $('#count'),
    btnMore: $('#btn-more'),
    btnClear: $('#btn-clear'),
    status: $('#status'),
    gallery: $('#gallery'),
    header: document.getElementById('appHeader')
};

const state = {perPage: 12, page: 1};

const onScroll = () => {
    if (!els.header) return;
    if (window.scrollY > 4) els.header.classList.add('app-header--stuck');
    else els.header.classList.remove('app-header--stuck');
};
window.addEventListener('scroll', onScroll, {passive: true});
onScroll();

const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

function buildLocalUrl(limit, page) {
    const n = clamp(Number(limit) || 0, 5, 50);
    const p = new URLSearchParams({limit: String(n), page: String(page)});
    return `/api/images/?${p.toString()}`;
}

function preconnectHosts(urls) {
    const existing = new Set(
        Array.from(document.head.querySelectorAll('link[rel="preconnect"]')).map(l => new URL(l.href).origin)
    );
    [...new Set(urls.map(u => new URL(u).origin))].slice(0, 3).forEach(origin => {
        if (existing.has(origin)) return;
        const l = document.createElement('link');
        l.rel = 'preconnect';
        l.href = origin;
        l.crossOrigin = '';
        document.head.appendChild(l);
        existing.add(origin);
    });
}

const io = ('IntersectionObserver' in window)
    ? new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const img = entry.target;
            io.unobserve(img);
            const full = img.getAttribute('data-src');
            if (full && img.src !== full) {
                img.addEventListener('load', () => img.classList.add('is-loaded'), {once: true});
                img.src = full;
            }
        });
    }, {rootMargin: '200px 0px'})
    : null;

function makeCards(items, startIndex = 0) {
    const frag = document.createDocumentFragment();
    items.forEach((it, i) => {
        const url = typeof it === 'string' ? it : it.url;
        const thumb = typeof it === 'string' ? it : (it.thumb || it.url);

        const card = document.createElement('article');
        card.className = 'gallery__item';

        const img = document.createElement('img');
        img.className = 'gallery__img img--fade';
        img.alt = 'Изображение ' + (startIndex + i + 1);
        img.loading = 'lazy';
        img.decoding = 'async';
        if (startIndex === 0 && i < 4) img.fetchPriority = 'high';

        img.src = thumb;
        if (url && url !== thumb) {
            img.setAttribute('data-src', url);
            io ? io.observe(img) : img.addEventListener('load', () => {
                img.src = url;
            }, {once: true});
        } else {
            img.addEventListener('load', () => img.classList.add('is-loaded'), {once: true});
        }

        const cap = document.createElement('div');
        cap.className = 'gallery__caption';
        try {
            cap.textContent = new URL(url || thumb).pathname.split('/').pop();
        } catch {
            cap.textContent = (url || thumb).split('/').slice(-1)[0];
        }

        card.append(img, cap);
        frag.append(card);
    });
    return frag;
}

function renderReplace(items) {
    els.gallery.replaceChildren(makeCards(items));
}

function renderAppend(items) {
    els.gallery.append(makeCards(items, els.gallery.children.length));
}

function setLoading(is, msg = 'Загружаем собачек…') {
    els.btnMore && (els.btnMore.disabled = is);
    els.btnClear && (els.btnClear.disabled = is);
    els.count && (els.count.disabled = is);

    if (!els.status) return;
    if (is) {
        els.status.classList.remove('status__error');
        els.status.innerHTML = `<span class="loader"><span class="loader__spinner"></span><span>${msg}</span></span>`;
    } else if (!els.status.classList.contains('status__error')) {
        els.status.textContent = '';
    }
}

function setError(msg) {
    if (!els.status) return;
    els.status.classList.add('status__error');
    els.status.textContent = msg;
}

function clearError() {
    if (!els.status) return;
    els.status.classList.remove('status__error');
    els.status.textContent = '';
}

async function fetchJSON(url, signal) {
    const res = await fetch(url, {signal});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

function maybeAdaptPerPage() {
    const c = navigator.connection || navigator.webkitConnection || navigator.mozConnection;
    if (c?.saveData || (c?.effectiveType && ['slow-2g', '2g'].includes(c.effectiveType))) {
        state.perPage = Math.min(state.perPage, 8);
    }
}

async function loadPage({append = false} = {}) {
    const url = buildLocalUrl(state.perPage, state.page);
    setLoading(true, `Загружаем собачек, порция ${state.page}…`);
    try {
        const data = await fetchJSON(url);
        const items = (data.items && Array.isArray(data.items)) ? data.items : (data.urls || []);
        if (!items.length) {
            els.btnMore && (els.btnMore.disabled = true);
            els.status && (els.status.textContent = 'Больше изображений нет.');
            return;
        }

        const origins = items.map(it => (typeof it === 'string' ? it : (it.thumb || it.url)));
        preconnectHosts(origins);

        append ? renderAppend(items) : renderReplace(items);
        state.page += 1;

        els.btnMore && (els.btnMore.disabled = false);
        els.status && (els.status.textContent = `Показано: ${els.gallery.children.length}`);
    } catch (e) {
        setError('Ошибка загрузки: ' + (e.message || e));
    } finally {
        setLoading(false);
    }
}

function loadFirstPage(ev) {
    ev?.preventDefault();
    clearError();
    state.perPage = clamp(Number(els.count?.value) || 12, 5, 50);
    maybeAdaptPerPage();
    state.page = 1;
    els.btnMore && (els.btnMore.disabled = false);
    loadPage({append: false});
}

els.form && els.form.addEventListener('submit', loadFirstPage);
els.btnMore && els.btnMore.addEventListener('click', (e) => {
    e.preventDefault();
    clearError();
    loadPage({append: true});
});
els.btnClear && els.btnClear.addEventListener('click', (e) => {
    e.preventDefault();
    els.gallery?.replaceChildren();
    clearError();
    els.status && (els.status.textContent = 'Галерея очищена');
    state.page = 1;
    setTimeout(() => {
        if (els.status && !els.status.classList.contains('status__error')) els.status.textContent = '';
    }, 1200);
});

els.status && (els.status.textContent = 'Укажите, сколько фото загружать за раз, нажмите Enter. Кнопка «Загрузить ещё» добавит следующую порцию.');
