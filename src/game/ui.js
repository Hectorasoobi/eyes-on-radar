// Everything drawn over the 3D picture: subtitles, objectives, prompts, name tags, letter, menus.
import '@fontsource/special-elite';
import '@fontsource/homemade-apple';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import './ui.css';
const el = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  },
  esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const hud = el(
    `<div id="hud"><div id="dot"></div><div id="obj"><b>Objective</b><span></span><small></small></div><div id="ask"></div><div id="tag"></div><div id="card"></div><div id="toast"></div><div id="fly"><div id="foes"></div><div id="speed"></div><div id="gee"><b></b><i><u></u></i><span></span></div></div><div id="sub"></div></div>`,
  ),
  letter = el(`<div id="letter"><article></article></div>`);
document.body.append(hud, letter);
// Firefox and Safari do not lend Ctrl + W to a page (it would close the tab in a dive), so there the throttle key is called Z, which works everywhere.
const keys = (t) => (navigator.keyboard?.lock ? t : t.replace(/\bCtrl\b/g, 'Z'));
const $ = (id) => document.getElementById(id);
let objT = 0,
  toastT = 0,
  askKey = '';
export const ui = {
  hud,
  el,
  $,
  keys,
  sub(who, text) {
    const s = $('sub');
    if (!text) {
      s.className = '';
      return;
    }
    s.innerHTML = `<b>${esc(who)}:</b>${esc(text)}`;
    s.className = 'on';
  },
  objective(text, note = '') {
    clearTimeout(objT);
    const o = $('obj');
    if (!text) {
      if (o.classList.contains('on')) {
        o.classList.add('done');
        objT = setTimeout(() => (o.className = ''), 1100);
      }
      return;
    }
    const show = () => {
      o.children[1].textContent = text;
      o.children[2].textContent = keys(note);
      o.className = 'on';
    };
    if (o.classList.contains('on') && o.children[1].textContent !== text) {
      o.classList.add('done');
      objT = setTimeout(() => {
        o.className = '';
        objT = setTimeout(show, 450);
      }, 700);
    } else show();
  },
  note(t) {
    $('obj').children[2].textContent = keys(t);
  },
  // Key prompt in the middle: ask('E', 'Open the door'). Without arguments it disappears.
  // A second pair is another thing that can be done here: ask('E', 'Answer', 'Q', 'Silence it').
  ask(key, text, key2, text2) {
    const k = key ? key + text + (key2 ?? '') + (text2 ?? '') : '';
    if (k === askKey) return;
    askKey = k;
    const a = $('ask');
    if (!key) {
      a.className = '';
      return;
    }
    a.innerHTML =
      `<kbd>${esc(key)}</kbd>${esc(text)}` + (key2 ? `<kbd class="two">${esc(key2)}</kbd>${esc(text2)}` : '');
    a.className = 'on';
  },
  dot(on, show = true) {
    $('dot').className = on ? 'on' : '';
    $('dot').style.display = show ? '' : 'none';
  },
  tag(name, role, x, y) {
    const t = $('tag');
    if (!name) {
      t.className = '';
      return;
    }
    if (t.dataset.n !== name) {
      t.dataset.n = name;
      t.innerHTML = `${esc(name)}<small>${esc(role || '')}</small>`;
    }
    t.className = 'on';
    t.style.left = x + 'px';
    t.style.top = y + 'px';
  },
  card(lines, hold = 5) {
    const c = $('card');
    if (!lines) {
      c.className = '';
      return;
    }
    c.innerHTML = '';
    c.className = 'on';
    lines.forEach((l, i) => {
      const n = document.createElement(i ? 'i' : 'div');
      c.append(n);
      [...l].forEach((ch, k) => setTimeout(() => (n.textContent += ch), (i * 24 + k) * 42));
    });
    clearTimeout(ui.cardT);
    ui.cardT = setTimeout(() => (c.className = ''), hold * 1000);
  },
  toast(t, s = 2.4) {
    const o = $('toast');
    clearTimeout(toastT);
    o.textContent = t;
    o.className = 'on';
    toastT = setTimeout(() => (o.className = ''), s * 1000);
  },
  letter(html) {
    letter.className = html ? 'on' : '';
    hud.classList.toggle('reading', !!html);
    if (html) letter.firstChild.innerHTML = html + '<footer>Press E to put it away</footer>';
  },
  screen(id, html) {
    let s = $(id);
    s?.remove();
    if (!html) return null;
    s = el(`<section class="screen" id="${id}">${html}</section>`);
    document.body.append(s);
    s.querySelector('.big')?.focus({ preventScroll: true }); // Enter is enough
    return s;
  },
  fade(id) {
    const s = $(id);
    if (s) {
      s.classList.add('hidden');
      setTimeout(() => s.remove(), 800);
    }
  },
  // Every kind of sign once, all but invisible, while the game still loads. The first time a browser meets a glowing ring or a turned square it builds a drawing program for it (and the first letter of a typeface fetches the font), and that must not happen in the middle of a landing.
  async rehearse() {
    const b = hud.cloneNode(true),
      l = letter.cloneNode(true),
      q = (s) => b.querySelector(s),
      marks = ['mark', 'mark hot', 'mark pal', 'mark far', 'mark far pal', 'lead', 'guide', 'guide on'];
    for (const x of [b, l]) x.style.cssText = 'opacity:.012;transition:none;z-index:9';
    l.className = 'on';
    l.firstChild.innerHTML = '<p>My dear Lieutenant</p><footer>Press E to put it away</footer>';
    q('#obj').children[1].textContent = 'Report to the command center';
    q('#obj').children[2].textContent = 'Past the mess';
    q('#ask').innerHTML = '<kbd>E</kbd>Open the door';
    q('#tag').innerHTML = 'Sinan<small>Roommate</small>';
    q('#card').innerHTML = '<div>USS RESOLUTE</div><i>Somewhere in the Pacific</i>';
    q('#toast').textContent = 'Easy mode on';
    q('#sub').innerHTML = '<b>Sinan:</b>Good morning';
    q('#tag').style.cssText = 'left:70%;top:40%';
    q('#speed').innerHTML =
      '<b>SPD</b><u class="ok">100 mph</u><br><b>ALT</b>20 ft<br><i>TORPEDO</i><i class="bad">STALL</i>';
    q('#foes').innerHTML = marks
      .map((m, i) => `<div class="${m}" style="left:${12 + i * 9}%;top:${30 + (i % 3) * 12}%"><b>ZERO 120</b></div>`)
      .join('');
    const all = ['#dot', '#obj', '#ask', '#tag', '#card', '#toast', '#fly', '#sub'].map(q),
      rings = [...b.querySelectorAll('.guide')];
    document.body.append(b, l);
    for (let k = 0; k < 3; k++) {
      for (const e of all) e.className = k === 1 ? '' : 'on';
      rings.forEach((r, i) => {
        r.className = 'guide' + ((i + k) % 2 ? ' on' : '');
        r.style.opacity = k === 1 ? 0 : '';
      });
      const t = performance.now();
      for (let n = 0; (n < 5 || performance.now() - t < 420) && performance.now() - t < 1500; n++)
        await new Promise((ok) => {
          requestAnimationFrame(ok);
          setTimeout(ok, 120);
        });
    }
    b.remove();
    l.remove();
  },
  clear() {
    ui.sub();
    ui.ask();
    ui.tag();
    ui.card();
    ui.letter();
    $('obj').className = '';
    $('fly').className = '';
  },
};
