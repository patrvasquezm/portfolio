import { ICONS } from './icons.js?v=9.3';
import { PROFILE, STACK_GROUPS, CONTENT, CHAT_API } from './data.js?v=9.3';
import { initAmbient } from './ambient.js?v=9.3';

const state = {
  lang: localStorage.getItem('pv_lang') === 'en' ? 'en' : 'es',
  theme: localStorage.getItem('pv_theme') === 'light' ? 'light' : 'dark',
  copied: false,
  booted: false,
  chat: {
    messages: [],
    busy: false,
    error: '',
    draft: '',
    open: false,
  },
};

let copyTimer = null;

const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');
const chatShortcut = isMac ? '⌘K' : 'Ctrl K';

function applyPrefs() {
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.lang = state.lang;
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(PROFILE.email);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = PROFILE.email;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  state.copied = true;
  if (copyTimer) clearTimeout(copyTimer);
  render();
  copyTimer = setTimeout(() => {
    state.copied = false;
    render();
  }, 2000);
}

function setupReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!els.length) return;

  const settle = el => {
    el.classList.remove('reveal', 'in');
  };

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window) || reduced) {
    els.forEach(settle);
    return;
  }

  const io = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        io.unobserve(el);

        const done = () => {
          el.removeEventListener('transitionend', onEnd);
          settle(el);
        };
        const onEnd = ev => {
          if (ev.target === el && (ev.propertyName === 'opacity' || ev.propertyName === 'transform')) done();
        };

        el.addEventListener('transitionend', onEnd);
        el.classList.add('in');
        setTimeout(done, 900);
      });
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.05 }
  );

  els.forEach(el => io.observe(el));
}

const clockFormat = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function updateClock() {
  const nodes = document.querySelectorAll('[data-clock]');
  if (!nodes.length) return;
  const now = clockFormat.format(new Date());
  nodes.forEach(node => {
    node.textContent = now;
  });
}

function sectionHead(num, label) {
  return `
    <h2 class="section-title">
      <span class="section-num">${num}</span>
      <span class="section-label">${esc(label)}</span>
      <span class="section-rule" aria-hidden="true"></span>
    </h2>
  `;
}

function renderChat(t) {
  const c = t.chat;

  if (!state.chat.open) {
    return `
      <button type="button" class="chat-fab" data-action="chat-toggle" aria-label="${esc(c.heading)}" aria-expanded="false" aria-controls="chat-panel" aria-keyshortcuts="Meta+K Control+K">
        ${ICONS.chat}
        <span>${esc(c.heading)}</span>
        <kbd class="chat-kbd" aria-hidden="true">${chatShortcut}</kbd>
      </button>
    `;
  }

  const started = state.chat.messages.length > 0;
  const messages = state.chat.messages
    .map(m => `<div class="msg msg-${m.role}">${esc(m.content)}</div>`)
    .join('');
  const live = state.chat.busy ? `<div class="msg msg-assistant typing" id="chat-live"></div>` : '';
  const error = state.chat.error ? `<div class="msg msg-error">${esc(state.chat.error)}</div>` : '';
  const hint =
    !started && !state.chat.busy && !state.chat.error && c.hint
      ? `<div class="chat-empty">${esc(c.hint)}</div>`
      : '';

  return `
    <section class="chat-panel" id="chat-panel" role="dialog" aria-label="${esc(c.heading)}">
      <header class="chat-panel-head">
        <div class="chat-title">
          ${ICONS.chat}
          <div>
            ${esc(c.heading)}
            <small>${esc(c.badge)}</small>
          </div>
        </div>
        <button type="button" class="chat-close" data-action="chat-toggle" aria-label="${esc(c.close)}">
          ${ICONS.close}
        </button>
      </header>
      <div class="chat-log" id="chat-log" role="log" aria-live="polite">
        ${hint}${messages}${live}${error}
      </div>
      <form class="chat-form" id="chat-form">
        <input
          class="chat-input"
          id="chat-input"
          type="text"
          maxlength="400"
          autocomplete="off"
          placeholder="${esc(c.placeholder)}"
          value="${esc(state.chat.draft)}"
          ${state.chat.busy ? 'disabled' : ''}
        />
        <button class="chat-send" type="submit" ${state.chat.busy ? 'disabled' : ''}>
          ${state.chat.busy ? esc(c.thinking) : esc(c.send)}
        </button>
      </form>
      <div class="chat-foot">
        <span>${esc(c.note)}</span>
        <button type="button" class="chat-clear" data-action="chat-clear" ${state.chat.busy ? 'disabled' : ''}>${esc(c.clear)}</button>
      </div>
    </section>
  `;
}

function render() {
  const t = CONTENT[state.lang];
  const root = document.getElementById('root');
  if (!root) return;

  const ui =
    state.lang === 'es'
      ? {
          lang: 'Cambiar idioma a inglés',
          theme: state.theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro',
          copy: 'Copiar email',
        }
      : {
          lang: 'Switch language to Spanish',
          theme: state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
          copy: 'Copy email',
        };

  const firstPaint = !state.booted;
  const sectionClass = firstPaint ? 'section reveal' : 'section';

  root.innerHTML = `
    <main class="page ${firstPaint ? 'fade' : ''}">
      <header class="header">
        <div class="identity">
          <h1>${esc(PROFILE.name)}</h1>
          <div class="subtitle">${esc(t.subtitle)}</div>
        </div>

        <div class="controls">
          <button type="button" class="ctrl-btn" data-action="lang" aria-label="${ui.lang}" title="${ui.lang}">
            ${state.lang === 'es' ? 'EN' : 'ES'}
          </button>
          <span class="ctrl-sep">/</span>
          <button type="button" class="ctrl-btn" data-action="theme" aria-label="${ui.theme}" title="${ui.theme}">
            ${state.theme === 'dark' ? ICONS.sun : ICONS.moon}
          </button>
        </div>
      </header>

      <section class="intro">
        ${t.intro.map(p => `<p>${esc(p)}</p>`).join('')}

        <div class="links">
          <button type="button" class="link ${state.copied ? 'is-copied' : ''}" data-action="copy-email" aria-label="${ui.copy}" title="${ui.copy}">
            <span>${esc(PROFILE.email)}</span>
            ${state.copied ? ICONS.check : ICONS.copy}
            ${state.copied ? `<span class="copied-note">${esc(t.links.copied)}</span>` : ''}
          </button>

          <a href="${esc(PROFILE.cvUrl)}" target="_blank" rel="noopener" class="link">
            <span>${esc(t.links.cv)}</span>
            ${ICONS.arrowUpRight}
          </a>

          <a href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer" class="link">
            <span>LinkedIn</span>
            ${ICONS.arrowUpRight}
          </a>

          <a href="${esc(PROFILE.github)}" target="_blank" rel="noopener noreferrer" class="link">
            <span>GitHub</span>
            ${ICONS.arrowUpRight}
          </a>
        </div>
      </section>

      <section class="${sectionClass}">
        ${sectionHead('01', t.headings.projects)}
        <div class="list focusable">
          ${t.projects
            .map(
              p => `
            <article class="item">
              <div class="item-meta">${esc(p.meta)}</div>
              <div>
                <div class="item-head">
                  ${
                    p.url
                      ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" class="item-title">
                          <span>${esc(p.title)}</span>
                          ${ICONS.arrowUpRight}
                        </a>`
                      : `<h3 class="item-title">${esc(p.title)}</h3>`
                  }
                </div>
                <p class="item-desc">${esc(p.desc)}</p>
                <div class="item-tech">
                  ${p.tech.map(item => `<span>${esc(item)}</span>`).join('')}
                </div>
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      </section>

      <section class="${sectionClass}">
        ${sectionHead('02', t.headings.experience)}
        <div class="list">
          ${t.experience
            .map(
              xp => `
            <article class="item">
              <div class="item-meta">${esc(xp.period)}</div>
              <div>
                <div class="item-head">
                  <h3 class="item-title">${esc(xp.company)}</h3>
                  <span class="item-sub">${esc(xp.role)}</span>
                </div>
                <ul class="bullets">
                  ${xp.bullets.map(b => `<li>${esc(b)}</li>`).join('')}
                </ul>
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      </section>

      <section class="${sectionClass}">
        ${sectionHead('03', t.headings.stack)}
        <div class="list">
          ${STACK_GROUPS.map(
            g => `
            <div class="item">
              <div class="item-meta">${esc(state.lang === 'es' ? g.labelEs : g.labelEn)}</div>
              <div class="stack-list">
                ${g.items
                  .map(
                    it => `
                  <span class="stack-entry">
                    <span class="stack-ico">${it.logo}</span>
                    <span>${esc(it.name)}</span>
                  </span>
                `
                  )
                  .join('')}
              </div>
            </div>
          `
          ).join('')}
        </div>
      </section>

      <section class="${sectionClass}">
        ${sectionHead('04', t.headings.education)}
        <div class="list">
          <div class="item">
            <div class="item-meta">${esc(t.education.period)}</div>
            <div>
              <div class="item-head">
                <h3 class="item-title">${esc(t.education.school)}</h3>
                <span class="item-sub">${esc(t.education.degree)}</span>
              </div>
              <p class="item-desc" style="color: var(--fg-muted); font-size: 13.5px;">${esc(t.education.note)}</p>
            </div>
          </div>
        </div>
      </section>

      <footer class="footer">
        <span>${esc(PROFILE.name)}</span>
        <span class="footer-loc">
          ${esc(t.footerRight)}
          <span class="footer-sep" aria-hidden="true">·</span>
          <time class="footer-clock" data-clock aria-label="${state.lang === 'es' ? 'Hora local en Santiago' : 'Local time in Santiago'}">--:--</time>
        </span>
      </footer>
    </main>
    ${renderChat(t)}
  `;

  state.booted = true;
  if (firstPaint) setupReveal();
  updateClock();

  const chatLog = document.getElementById('chat-log');
  if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
}

async function sendChat() {
  const text = state.chat.draft.trim();
  if (!text || state.chat.busy) return;

  const t = CONTENT[state.lang];
  state.chat.messages.push({ role: 'user', content: text });
  state.chat.draft = '';
  state.chat.error = '';
  state.chat.busy = true;
  render();

  let full = '';

  try {
    const res = await fetch(CHAT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: state.chat.messages.slice(-8) }),
      signal: AbortSignal.timeout(90000),
    });

    if (!res.ok) {
      state.chat.messages.pop();
      state.chat.draft = text;
      state.chat.error = res.status === 429 ? t.chat.limited : t.chat.error;
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const live = document.getElementById('chat-live');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let cut;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);

        for (const line of event.split('\n')) {
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;

          let obj;
          try {
            obj = JSON.parse(data);
          } catch {
            continue;
          }
          if (obj.error) throw new Error(obj.error);
          if (obj.delta) {
            full += obj.delta;
            if (live) {
              live.textContent = full;
              const log = document.getElementById('chat-log');
              if (log) log.scrollTop = log.scrollHeight;
            }
          }
        }
      }
    }

    if (!full.trim()) throw new Error('empty');
    state.chat.messages.push({ role: 'assistant', content: full.trim() });
  } catch (err) {
    if (state.chat.messages[state.chat.messages.length - 1]?.role === 'user') {
      state.chat.messages.pop();
    }
    state.chat.draft = text;
    state.chat.error = err.name === 'TimeoutError' ? t.chat.limited : t.chat.offline;
  } finally {
    state.chat.busy = false;
    render();
  }
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'theme') {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('pv_theme', state.theme);
    applyPrefs();
    render();
  } else if (action === 'lang') {
    state.lang = state.lang === 'es' ? 'en' : 'es';
    localStorage.setItem('pv_lang', state.lang);
    applyPrefs();
    render();
  } else if (action === 'copy-email') {
    copyEmail();
  } else if (action === 'chat-toggle') {
    state.chat.open = !state.chat.open;
    render();
    const target = state.chat.open
      ? document.getElementById('chat-input')
      : document.querySelector('.chat-fab');
    if (target) target.focus();
  } else if (action === 'chat-clear') {
    state.chat.messages = [];
    state.chat.error = '';
    state.chat.draft = '';
    state.chat.busy = false;
    render();
  }
});

document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    state.chat.open = !state.chat.open;
    render();
    const target = state.chat.open
      ? document.getElementById('chat-input')
      : document.querySelector('.chat-fab');
    if (target) target.focus();
    return;
  }

  if (e.key === 'Escape' && state.chat.open) {
    state.chat.open = false;
    render();
    const fab = document.querySelector('.chat-fab');
    if (fab) fab.focus();
  }
});

document.addEventListener('input', e => {
  if (e.target.id === 'chat-input') state.chat.draft = e.target.value;
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'chat-form') return;
  e.preventDefault();
  sendChat();
});

applyPrefs();
render();
initAmbient();
setInterval(updateClock, 15000);
