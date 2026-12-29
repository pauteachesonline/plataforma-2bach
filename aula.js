// Aula PAU: rutas, readings con subrayado, corrección, tarjetas de solución y teoría, y descarga en PDF
{
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const app = $('#app'), KEY = 'aulapau1';
let D = { nombre: '', u: {} };            // trabajo del alumno
let open = {}, tool = 1, pick = null, undo = [], view = 't', lastRange = null, touch = false, down = null, cur = null;

/* ---------- guardar: solo mientras la pestaña está abierta (aguanta una recarga); al abrir de nuevo, en blanco ---------- */
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} };
const st = id => { const x = D.u[id] ??= {}; x.r ??= {}; x.hl ??= {}; x.ok ??= {}; x.g ??= {}; x.self ??= {}; x.w ??= {}; return x; };
const guarda = (() => { try { sessionStorage.setItem(KEY + 't', 1); sessionStorage.removeItem(KEY + 't'); return true; } catch (e) { return false; } })();   // en un marco aislado no hay memoria
const toast = m => { const t = $('#toast'); ($('dialog[open]') || document.body).append(t); t.textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => t.textContent = '', 3500); };

/* ---------- datos ---------- */
const U = id => UNIDADES.find(u => u.id === id);
const label = u => u.lb || u.title, heading = u => u.lb && u.lb !== u.title && !u.title.startsWith(u.lb) ? `${u.lb}: ${u.title}` : u.title;
const CU = () => D.curso || '2', tp = () => parseInt(getComputedStyle(document.body).getPropertyValue('--tp')) || 52;
// Simulacros: ex = {fin: cuándo acaba, end: cuándo se entregó, o: opción del Bloque B}
const EX = u => u?.sim && st(u.id).ex || {}, run = u => !!EX(u).fin && !EX(u).end, fin = u => !!EX(u).end, MIN = 90;
const QN = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7.1', 'A7.2', 'A8.1', 'A8.2'], AB = 'ABCD';
const ask = q => q.k === 'a7' ? `ONE ${q.t.toUpperCase()} FOR:` : `ONE WORD${q.a.includes(' ') ? ' OR PHRASE' : ''} MEANING:`;
const HEAD = { 0: 'CHOOSE AND WRITE THE CORRECT OPTION (A, B, C or D). (0.5 points each)', 2: 'ARE THESE STATEMENTS TRUE OR FALSE? JUSTIFY YOUR ANSWERS WITH THE PRECISE WORDS OR PHRASES FROM THE TEXT. (0.5 points each)', 6: 'A7. FIND IN THE TEXT: (0.5 points)', 8: 'A8. FIND IN THE TEXT: (0.5 points)' };
const BLQ = {
  reading: ['BLOQUE A (Comprensión lectora)', 'Puntuación máxima: 4 puntos. Debe responderse a las 8 preguntas del texto propuesto.', 'COMPREHENSION (4 points). READ THE TEXT AND ANSWER ALL THE QUESTIONS.'],
  use: ['BLOQUE B (Uso de la lengua)', 'Puntuación máxima: 3 puntos. Debe responder a las 6 preguntas de la opción escogida.', 'USE OF ENGLISH (3 points; 0.5 points each). CHOOSE OPTION 1 OR OPTION 2 AND ANSWER ALL THE QUESTIONS FROM THAT OPTION ONLY.'],
  writing: ['BLOQUE C (Redacción)', 'Puntuación máxima: 3 puntos. Deberá realizar una redacción de entre 140 y 180 palabras de UNO SOLO de los dos temas propuestos.', 'WRITING (3 points). C. WRITE A COMPOSITION OF 140–180 WORDS ABOUT ONE OF THE TOPICS PROPOSED AND FOCUS ON IT. CHOOSE ONE TOPIC ONLY.']
};
const blq = t => `<div class="blq"><h2>${BLQ[t][0]}</h2><p>${BLQ[t][1]}</p><p lang="en"><b>${BLQ[t][2]}</b></p></div>`;
const sent = (u, e) => u.reading.text[e[0]][e[1]];
const norm = s => String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\bcannot\b/g, "can not").replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not').replace(/\bi'm\b/g, 'i am').replace(/'ve\b/g, ' have').replace(/'re\b/g, ' are').replace(/'ll\b/g, ' will').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Todas las formas aceptadas de una solución: «a / b», «(that)»…
const forms = a => {
  if (Object.hasOwn(VARIANTES, a)) return new Set(VARIANTES[a].map(norm));
  let out = [];
  const whole = a.split(/ \/ (?=[A-Z][a-z']* [a-z])|(?<=[.?!]) \/ (?=[A-Z])/);
  for (const w of whole) {
    const par = s => { const m = s.match(/\(([^)]*)\)/); return m ? [...par(s.replace(m[0], '')), ...par(s.replace(m[0], m[1]))] : [s]; };
    for (const p of par(w)) {
      const alt = s => {
        const i = s.lastIndexOf(' / '); if (i < 0) return [s];
        const L = s.slice(0, i).split(' '), R = s.slice(i + 3).split(' '), r = [];
        for (let k = 1; k <= Math.min(6, R.length); k++) r.push([...L, ...R.slice(k)].join(' '));
        for (let k = 1; k <= Math.min(6, L.length); k++) r.push([...L.slice(0, -k), ...R].join(' '));
        return r.flatMap(alt);
      };
      out.push(...alt(p));
    }
  }
  return new Set(out.map(norm));
};
const match = (v, a) => forms(a).has(norm(v));
// las otras formas correctas, para avisar al acertar con una
const otras = (v, a) => { const o = (Object.hasOwn(VARIANTES, a) ? VARIANTES[a] : []).filter(x => norm(x) !== norm(v)).slice(0, 3); if (/\(o nada\)/.test(a)) o.push('sin poner nada'); return o; };

/* ---------- corrección ---------- */
function gradeQ(u, i) {           // → {p: puntos, m: máximo, ok, msg}
  const q = u.reading.q[i], a = st(u.id).r[i], m = q.k === 'mc' || q.k === 'tf' ? .5 : .25;
  if (q.k === 'mc') { const ok = a === q.a; return { p: ok ? m : 0, m, ok, msg: a == null ? 'Sin contestar.' : ok ? 'Correcto.' : 'No es esa. Vuelve al texto o abre la solución.' }; }
  if (q.k === 'tf') {
    if (a?.v == null && !a?.e) return { p: 0, m, ok: false, msg: 'Sin contestar.' };
    const v = a?.v === q.a, e = a?.e && q.e.some(x => x[0] === a.e[0] && x[1] === a.e[1]);
    return { p: v && e ? m : 0, m, ok: v && e, msg: v && e ? 'Correcto, y la justificación también.' : v ? 'Has acertado, pero la frase elegida no lo demuestra. Sin buena justificación, en la PAU es un 0.' : e ? 'La frase es la buena, pero léela otra vez: la respuesta es la contraria.' : 'Ni la respuesta ni la frase. Prueba con la pista de la teoría.' };
  }
  if (!norm(a)) return { p: 0, m, ok: false, msg: 'Sin contestar.' };
  const ok = norm(a) === norm(q.a), inn = !ok && norm(u.reading.text.flat().join(' ')).includes(norm(a));
  return { p: ok ? m : 0, m, ok, msg: ok ? 'Correcto.' : inn ? 'Esa palabra está en el texto, pero no es la que piden.' : 'Tiene que ser una palabra que aparezca en el texto, escrita igual.' };
}
const doneQ = (u, i) => { const q = u.reading.q[i], a = st(u.id).r[i]; return q.k === 'mc' ? a != null : q.k === 'tf' ? a?.v != null && !!a.e : !!String(a || '').trim(); };
const leftR = u => u.reading.q.filter((_, i) => !doneQ(u, i)).length;
const gItems = u => { const o = []; if (!u.sets) return o; (u.fill || []).forEach((x, i) => o.push(['f' + i, x])); const k = u.sets.length > 1 ? st(u.id).set || 0 : 0; u.sets[k].items.forEach((x, i) => o.push([`s${k}-${i}`, x])); return o; };
const leftG = u => gItems(u).filter(([k]) => !String(st(u.id).g[k] || '').trim()).length;
const words = s => (String(s || '').match(/[A-Za-zÀ-ÿ0-9]+(?:['’\-][A-Za-zÀ-ÿ0-9]+)*/g) || []).length;
const prog = u => {
  let t = 0, l = 0; const s = st(u.id);
  if (u.reading) { t += u.reading.q.length; l += leftR(u); }
  if (u.all) u.sets.forEach((o, k) => o.items.forEach((_, i) => { t++; if (!String(s.g[`s${k}-${i}`] || '').trim()) l++; })); else if (u.sets) { t += gItems(u).length; l += leftG(u); }
  if (u.writing) { t++; if (words(s.w.t) < 80) l++; }
  return t ? (t - l) / t : null;
};

const HL = () => ({ 1: [['Fucsia', '#FF9ACD'], ['Amarillo', '#FFEE8C'], ['Verde', '#C5EFCF']], p: [['Azul', '#9BD0FF'], ['Amarillo', '#FFEE8C'], ['Rosa', '#FFC9DF']] })[CU()] || [['Lima', '#D7F75B'], ['Rosa', '#FFC9DF'], ['Amarillo', '#FFEE8C']];
/* ---------- piezas ---------- */
const tok = (id, s, hl) => s.split(' ').map((w, i, a) => { const k = id + '.' + i; return `<span data-w="${k}"${hl[k] ? ` class="c${hl[k]}"` : ''}>${esc(w)}${i < a.length - 1 ? ' ' : ''}</span>`; }).join('');
const isOpen = k => !!open[k];
const cardBtns = (k, chk) => `<div class="act">${chk ? `<button class="go" data-a="chk" data-k="${k}">Corregir</button>` : ''}<button data-a="card" data-k="${k}:sol" aria-expanded="${isOpen(k + ':sol')}">Solución</button><button data-a="card" data-k="${k}:teo" aria-expanded="${isOpen(k + ':teo')}">Teoría</button></div>`;
const TEO = {
  mc: '<p>Lee la pregunta antes que el texto. Localiza el párrafo y descarta las opciones que <b>dicen más</b> de lo que dice el texto.</p><p><b>Trampa:</b> opciones que repiten palabras del texto, pero con otro sentido.</p>',
  tf: '<p>Busca la <b>idea</b>, no la palabra: el examen casi siempre usa sinónimos. Copia la <b>frase exacta y completa</b>, una sola.</p><p><b>Trampa:</b> cuidado con <i>always, never, all, only, most</i>. Sin justificación, 0 puntos.</p>',
  a7: '<p>Fíjate en la <b>clase de palabra</b> que piden y busca una del mismo tipo. Comprueba si es <i>synonym</i> (igual) u <i>opposite</i> (contrario).</p><p><b>Trampa:</b> si das dos palabras, solo cuenta la primera.</p><p><b>Reconoce la clase por el final:</b></p><p><b>Nombre:</b> <i>-tion, -ment, -ness, -ity, -ship</i><br><b>Adjetivo:</b> <i>-ful, -less, -ous, -ive, -able, -al</i><br><b>Verbo:</b> <i>-ise, -en, -ify, -ate</i><br><b>Adverbio:</b> <i>-ly</i></p>',
  a8: '<p>Busca el párrafo que trata de ese tema y prueba a <b>cambiar la palabra por la definición</b>: la frase debe tener sentido.</p><p><b>Trampa:</b> escribir un sinónimo que no está en el texto.</p>'
};
const temaCard = (x, u) => { const t = TEMAS[x.t]; return `<div class="tc"><h3>Teoría: ${esc(t.title)}</h3>${x.nota ? `<p>${x.nota}</p>` : ''}<p>${t.idea}</p>${t.f}<p><b>Ejemplo:</b> ${t.ex[0][0]} → ${t.ex[0][2]}</p><p><b>Trampa:</b> ${t.trap}</p><div class="act"><a class="btn" href="#tema-${x.t}">Ver diapositivas del tema</a></div></div>`; };

/* ---------- portada ---------- */
const HERO = `<svg viewBox="0 0 520 400" role="img" aria-label="Hoja de examen con una frase subrayada y un rotulador"><g transform="rotate(-5 250 250)"><rect x="66" y="52" width="360" height="430" rx="14" fill="#352B47"/><rect x="54" y="40" width="360" height="430" rx="14" fill="#FDFBFE"/><text x="84" y="88" font-family="Poppins,sans-serif" font-weight="800" font-size="21" fill="#493D5F">Comprehension</text>
<g fill="#DCD2E3"><rect x="84" y="110" width="296" height="9" rx="4"/><rect x="84" y="132" width="270" height="9" rx="4"/><rect x="84" y="198" width="288" height="9" rx="4"/><rect x="84" y="220" width="180" height="9" rx="4"/></g><path d="M80 152h290v18H80zM80 174h166v16H80z" style="fill:var(--ac)"/><g fill="#6E5F90"><rect x="86" y="157" width="276" height="9" rx="4"/><rect x="86" y="178" width="152" height="9" rx="4"/></g>
<text x="84" y="268" font-family="Poppins,sans-serif" font-weight="700" font-size="16" fill="#2D273C">A3. True or false?</text><rect x="84" y="284" width="138" height="44" rx="12" fill="#DCEEE1" stroke="#2F6343" stroke-width="3"/><rect x="236" y="284" width="138" height="44" rx="12" fill="#fff" stroke="#DCD2E3" stroke-width="3"/><g font-family="Poppins,sans-serif" font-weight="700" font-size="17" text-anchor="middle"><text x="153" y="312" fill="#2F6343">True</text><text x="305" y="312" fill="#6A627C">False</text></g><g fill="#DCD2E3"><rect x="84" y="348" width="280" height="9" rx="4"/><rect x="84" y="370" width="230" height="9" rx="4"/></g></g>
<g transform="translate(262 178) rotate(38)"><path d="M0 0l26-15v30z" style="fill:var(--ac)"/><rect x="24" y="-20" width="34" height="40" rx="5" fill="#C6AECF"/><rect x="56" y="-28" width="190" height="56" rx="14" fill="#F6D3E1"/><path d="M56 6h190v8a14 14 0 0 1-14 14H70a14 14 0 0 1-14-14z" fill="#E3AFC6"/><rect x="96" y="-28" width="16" height="56" fill="#8A3B62"/></g></svg>`;
function home() {
  const C = CU(), seen = !!U(D.last)?.g.includes(C), last = seen ? U(D.last) : UNIDADES.find(u => u.g.includes(C)); acento();
  const state = u => fin(u) ? `Entregado. Nota: ${nota(u).txt}` : run(u) ? 'En marcha: el reloj sigue contando' : `Examen completo, ${MIN} minutos`;
  const li = us => us.map(u => { const x = prog(u), p = Math.round(x * 100); return `<a class="u" href="#${u.id}"><b>${u.n}</b><strong>${esc(u.title)}</strong><small>${u.sim ? state(u) : u.reading ? esc(cap(u.reading.title)) : u.goal}</small>${x == null || u.sim ? '' : `<span class="pb" role="img" aria-label="${p} % hecho"><i style="width:${p}%"></i></span>`}</a>`; }).join('');
  app.innerHTML = `<section class="hero band"><div class="in"><div class="tx"><h1>Inglés para Selectividad, 1º y 2º de Bachillerato</h1><p>Subraya el texto, contesta, corrige y abre la teoría cuando te atasques. Descarga tu trabajo antes de cerrar: la próxima vez, el aula empieza en blanco.</p><a class="btn" href="#${last.id}">${seen ? 'Seguir con' : 'Empezar por'} «${esc(last.title)}»</a></div>${HERO}</div></section>
  <div class="wrap"><h2 id="unidades">Elige tu cuaderno</h2><div class="chips">${[['2', '2º Bachillerato'], ['1', '1º Bachillerato'], ['r', 'Repaso'], ['p', 'Plus']].map(([k, n]) => `<button data-a="curso" data-k="${k}" aria-pressed="${C === k}"${C === k ? ' class="go"' : ''}>${n}</button>`).join('')}</div>${C === 'r' ? '<p>Todas las estructuras del curso con el mismo formato: qué cambia, qué te dan y qué escribes. Después, frases por tema y mezcladas.</p>' : ''}${[['', u => !u.sim && !(u.id[0] === 'b' && C !== 'p')], ['Simulacros de examen', u => u.sim], ['Para todo el curso', u => u.id[0] === 'b' && C !== 'p']].map(([t, f]) => [t, UNIDADES.filter(u => u.g.includes(C) && f(u))]).filter(x => x[1].length).map(([t, us]) => `${t ? `<h3 class="gt">${t}</h3>` : ''}<div class="list">${li(us)}</div>`).join('')}<h2 id="diapositivas">Diapositivas</h2><div class="chips">${TEMAS.map((t, i) => `<a class="btn" href="#tema-${i}">${i ? i + '. ' : ''}${esc(t.title)}</a>`).join('')}</div></div>`;
}
const cap = s => s[0] + s.slice(1).toLowerCase().replace(/\b(iberian|mediterranean)\b/, m => m[0].toUpperCase() + m.slice(1)).replace(/([?:] )(\w)/g, (m, a, b) => a + b.toUpperCase());

/* ---------- unidad ---------- */
const TABS = u => u.sim ? !EX(u).fin ? [['inicio', 'Instrucciones']] : [...(fin(u) ? [['nota', 'Nota']] : []), ['reading', 'Bloque A'], ['use', 'Bloque B'], ['writing', 'Bloque C']] : [[u.ficha || u.tablas, 'teoria', 'Teoría'], [u.temas, 'diapositivas', 'Diapositivas'], [u.reading, 'reading', 'Reading'], [u.sets, 'use', 'Use of English'], [u.writing, 'writing', 'Writing']].filter(x => x[0]).map(x => x.slice(1));
function unit(u, tab, sub) {
  if (!u.g.includes(CU())) D.curso = u.g[0]; acento();
  const G = UNIDADES.filter(x => x.g.includes(CU())), i = G.indexOf(u), a = G[i - 1], b = G[i + 1];
  D.last = u.id; save(); document.body.classList.toggle('ex', run(u));
  if (run(u)) { app.innerHTML = `<div class="xb band"><strong id="reloj" role="timer"></strong><nav class="tabs" aria-label="Bloques del examen">${TABS(u).map(([k, n]) => `<a href="#${u.id}-${k}"${k === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><button class="go" data-a="entregar">Entregar</button><i id="rb"></i></div><div class="wrap" id="pane"></div><dialog id="dlg"></dialog>`; pane(); return tick(); }
  app.innerHTML = `<section class="uh band"><div class="nav"><span>${a ? `<a href="#${a.id}-${tab}">${label(a)}</a>` : ''}</span><span>${b ? `<a href="#${b.id}-${tab}">${label(b)}</a>` : ''}</span></div><h1>${esc(heading(u))}</h1>${u.goal ? `<p>${u.goal}</p>` : ''}<nav class="tabs" aria-label="Partes de la unidad">${TABS(u).map(([k, n]) => `<a href="#${u.id}-${k}"${k === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav></section><div class="wrap" id="pane"></div><dialog id="dlg"></dialog>`;
  pane();
}
function pane() {
  const { u, tab } = cur, P = $('#pane'); app.dataset.tab = tab;
  if (tab === 'inicio') return introPane(u, P);
  if (tab === 'nota') return notaPane(u, P);
  if (tab === 'reading') return readingPane(u, P);
  if (tab === 'use') return usePane(u, P);
  if (tab === 'writing') return writingPane(u, P);
  if (tab === 'teoria' && u.tablas) {
    const ts = l => l.map(t => `<h2 style="margin-top:24px">${esc(t.t)}</h2><div class="rows">${t.rows.map(r => `<div class="row r${r.length}">${r.map(c => `<div>${c}</div>`).join('')}</div>`).join('')}</div>`).join('');
    if (!u.tablas[0].n) { P.innerHTML = (u.temas ? `<div class="act" style="margin:0"><a class="btn go" href="#${u.id}-diapositivas">Ver las diapositivas</a>${u.sets ? `<a class="btn" href="#${u.id}-use">Practicar</a>` : ''}</div>` : '') + ts(u.tablas); return; }
    const k = u.tablas[cur.gr] ? cur.gr : 0, g = u.tablas[k];      // Repaso: un botón por tema
    P.innerHTML = `${u.tablas.length > 1 ? `<div class="chips">${u.tablas.map((x, i) => `<button data-a="gr" data-k="${i}" aria-pressed="${i === k}"${i === k ? ' class="go"' : ''}>${esc(x.n)}</button>`).join('')}</div>` : ''}${g.ley ? `<p class="ley"><b>Colores</b> ${g.ley}</p>` : ''}${ts(g.t)}<div class="act"><button class="go" data-a="prac" data-k="${g.set}">Practicar: ${esc(u.sets[g.set].name)}</button></div>`; return; }
  if (tab === 'teoria') P.innerHTML = `<h2>El patrón: original y rephrasing</h2><div class="rows">${u.ficha.map(r => `<div class="row">${r.map(c => `<div>${c}</div>`).join('')}</div>`).join('')}</div><div class="note"><b>Ojo.</b> ${u.ojo}</div><div class="act"><a class="btn go" href="#${u.id}-diapositivas">Ver las diapositivas</a><a class="btn" href="#${u.id}-use">Practicar</a></div>`;
  if (tab === 'diapositivas') { const t = cur.t && u.temas.includes(cur.t) ? cur.t : u.temas[0]; P.innerHTML = `<div class="chips">${u.temas.map(k => `<button data-a="tema" data-k="${k}" ${k === t ? 'class="go"' : ''}>${esc(TEMAS[k].title)}</button>`).join('')}</div>${deck(t)}`; }
}
// videoclase del tema: solo Vimeo o YouTube; sin enlace no sale nada
const clase = t => {
  const v = VIDEOS[t]; if (!v || !v.c.includes(CU() === 'r' ? '2' : CU())) return '';
  const y = v.p === 'youtube', T = esc(TEMAS[t].title);
  if (window.claude) return `<div class="act" style="margin:0 0 18px"><a class="btn go" target="_blank" rel="noopener" href="${y ? 'https://youtu.be/' + v.id : 'https://vimeo.com/' + v.id + (v.h ? '/' + v.h : '')}">Ver la videoclase</a></div>`;   // en Claude no se puede incrustar
  return `<h2>Videoclase</h2><iframe class="vid" title="Videoclase: ${T}" src="${y ? `https://www.youtube-nocookie.com/embed/${v.id}?rel=0` : `https://player.vimeo.com/video/${v.id}?dnt=1${v.h ? '&amp;h=' + v.h : ''}`}" allow="fullscreen; picture-in-picture; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen loading="lazy"></iframe><h2 style="margin-top:28px">Diapositivas</h2>`;
};
const deck = t => `${clase(t)}<iframe class="deck" title="Diapositivas: ${esc(TEMAS[t].title)}" src="diapositivas.html#tema-${t}-${CU()}" allow="fullscreen" allowfullscreen></iframe><p style="margin-top:12px;color:var(--grey)">Toca la diapositiva o pulsa «Siguiente» para avanzar. En el móvil, gíralo y usa la pantalla completa.</p>`;
function temaPage(t) {
  acento();
  const us = UNIDADES.filter(u => u.temas?.includes(t));
  app.innerHTML = `<div class="wrap"><h1 style="margin-bottom:18px">${t ? `Tema ${t}: ` : ''}${esc(TEMAS[t].title)}</h1>${deck(t)}<div class="act">${t > 0 ? `<a class="btn" href="#tema-${t - 1}">Tema anterior</a>` : ''}${t < TEMAS.length - 1 ? `<a class="btn" href="#tema-${t + 1}">Tema siguiente</a>` : ''}${cur.back ? `<a class="btn go" href="#${cur.back}">Volver al ejercicio</a>` : us.map(u => `<a class="btn go" href="#${u.id}${u.sets ? '-use' : ''}">Practicar: ${esc(label(u))}</a>`).join('')}</div></div>`;
}

/* ---------- reading ---------- */
function artHTML(u) {
  const s = st(u.id), ev = {};
  u.reading.q.forEach((q, i) => { const e = q.k === 'tf' && s.r[i]?.e; if (e) (ev[e.join()] ??= []).push(QN[i]); });
  const see = new Set(u.reading.q.flatMap((q, i) => isOpen(`${u.id}:q${i}:sol`) ? [q.e[0].join()] : []));
  return `<h2>${tok('h', u.reading.title, s.hl)}</h2>` + u.reading.text.map((p, i) => '<p>' + p.map((x, j) => { const k = i + ',' + j; return `<span class="sn${ev[k] ? ' ev' : ''}${see.has(k) ? ' see' : ''}" data-s="${k}"${pick != null ? ' tabindex="0" role="button"' : ''}>${ev[k] ? `<span class="tag">${ev[k].join(' ')}</span>` : ''}${tok(`t${i}-${j}`, x, s.hl)}</span> `; }).join('') + '</p>').join('');
}
function qHTML(u, i) {
  const q = u.reading.q[i], s = st(u.id), a = s.r[i], k = `${u.id}:q${i}`, ok = s.ok['q' + i], g = ok && gradeQ(u, i), X = run(u), off = fin(u) ? ' disabled' : '', T = (id, t) => tok(`q${i}${id}`, t, s.hl);
  let h = '';
  if (q.k === 'mc') h = `<div class="st"><b>${QN[i]}</b>${T('s', q.q)}</div><div class="op">${q.o.map((o, j) => `<button data-a="mc" data-k="${i}" data-v="${j}" aria-pressed="${a === j}" class="${ok && a === j ? (g.ok ? 'good' : 'bad') : ''}"${off}>${AB[j]}) ${esc(o)}</button>`).join('')}</div>`;
  if (q.k === 'tf') h = `<div class="st"><b>${QN[i]}</b>${T('s', q.q)}</div><div class="op two">${[true, false].map(v => `<button data-a="tf" data-k="${i}" data-v="${+v}" aria-pressed="${a?.v === v}" class="${ok && a?.v === v ? (v === q.a ? 'good' : 'bad') : ''}"${off}>${v ? 'True' : 'False'}</button>`).join('')}</div><div class="evi">${a?.e ? `<q>${esc(sent(u, a.e))}</q>` : ''}${off ? a?.e ? '' : 'Sin justificación' : `<button data-a="pick" data-k="${i}">${a?.e ? 'Cambiar la frase' : 'Elegir en el texto la frase que lo justifica'}</button>`}</div>`;
  if (q.k === 'a7' || q.k === 'a8') h = `<div class="st"><b>${QN[i]}</b>${ask(q)} “${T('s', q.q)}”${q.c ? ` (${esc(q.c)})` : ''}</div><input type="text" id="a${i}" data-i="r" data-k="${i}" value="${esc(a)}" aria-label="Respuesta ${QN[i]}" autocomplete="off" autocapitalize="off" spellcheck="false"${off && ' readonly'}>`;
  if (X) return h;
  if (g) h += `<div class="res ${g.ok ? 'ok' : 'no'}">${esc(g.msg)}</div>`;
  h += cardBtns(k, !off);
  if (isOpen(k + ':sol')) h += `<div class="tc"><h3>Solución</h3><p class="ans">${q.k === 'mc' ? AB[q.a] + ') ' + esc(q.o[q.a]) : q.k === 'tf' ? (q.a ? 'True' : 'False') : esc(q.a)}</p>${q.es ? `<p>En español: ${esc(q.es)}.</p>` : `<p>${q.why}</p>`}<p><b>En el texto:</b> “${esc(sent(u, q.e[0]))}”</p><div class="act"><button data-a="see" data-k="${i}">Verlo en el texto</button></div></div>`;
  if (isOpen(k + ':teo')) h += `<div class="tc"><h3>Teoría: ${{ mc: 'multiple choice', tf: 'true / false', a7: 'synonym / opposite', a8: 'definition' }[q.k]}</h3>${TEO[q.k]}<p><b>Pista:</b> busca en el párrafo ${q.e[0][0] + 1}.</p></div>`;
  return h;
}
const sig = (u, t, n) => `<p>Puedes volver a este bloque cuando quieras, hasta que entregues.</p><div class="act">${t ? `<a class="btn dl" href="#${u.id}-${t}">Siguiente: ${n}</a>` : '<button class="dl" data-a="entregar">Entregar el examen</button>'}</div>`;
function sumHTML(u) {
  if (run(u)) return sig(u, 'use', 'Bloque B');
  const s = st(u.id), n = u.reading.q.length, c = u.reading.q.filter((_, i) => s.ok['q' + i]).length, l = leftR(u), p = u.reading.q.reduce((t, _, i) => t + (s.ok['q' + i] ? gradeQ(u, i).p : 0), 0);
  return `${c === n ? `<div class="big">${num(p)} de 4 puntos</div>` : ''}<p>${l ? `Te ${l === 1 ? 'falta 1 respuesta' : `faltan ${l} respuestas`} para terminar. En true / false cuenta también la frase.` : c < n ? 'Has contestado todo. Corrige o descárgalo tal como está.' : 'Corregido. Repasa los fallos y descarga tu trabajo.'}</p>${dlHTML(0, 'reading', c < n ? '<button data-a="all">Corregir todo</button>' : '')}`;
}
const num = x => String(Math.round(x * 100) / 100).replace('.', ',');
const dlHTML = (off, w, extra) => `<label for="nom">Tu nombre</label><input type="text" id="nom" data-i="nombre" value="${esc(D.nombre)}" autocomplete="name" placeholder="Aparecerá en el PDF"><div class="act"><button class="env" data-a="enviar" data-k="${w}" ${off ? 'disabled' : ''}>Enviar a mi teacher</button>${extra}<button class="dl" data-a="pdf" data-k="${w}" ${off ? 'disabled' : ''}>Descargar PDF</button><button data-a="copy" data-k="${w}" ${off ? 'disabled' : ''}>Copiar mi trabajo</button></div><p style="margin:10px 0 0">Envíalo o descárgalo antes de cerrar la pestaña: tus respuestas no se guardan.${w === 'writing' ? '' : ' Si está a medias, lo que falte saldrá como «sin contestar».'}</p>`;
function readingPane(u, P) {
  const s = st(u.id);
  P.innerHTML = `${run(u) ? blq('reading') : ''}<div class="rd" data-v="${view}"><div class="seg"><button data-a="view" data-k="t" aria-pressed="${view === 't'}">Texto</button><button data-a="view" data-k="q" aria-pressed="${view === 'q'}">Preguntas</button></div>
  <section class="txt" aria-label="Texto"><div id="tb"></div><div class="art" lang="en"></div></section>
  <section class="qs" lang="en">${u.reading.q.map((_, i) => `${HEAD[i] ? `<h3 class="en">${HEAD[i]}</h3>` : ''}<article class="q" id="q${i}"></article>`).join('')}<article class="q" lang="es"${run(u) ? ' hidden' : ''}><h3 style="margin-bottom:8px">Mis notas</h3><textarea id="notas" data-i="notas" rows="4" aria-label="Mis notas" placeholder="Vocabulario nuevo, dudas para clase…">${esc(s.notas)}</textarea></article><div class="sum" id="sum" lang="es"></div></section></div>`;
  u.reading.q.forEach((_, i) => $('#q' + i).innerHTML = qHTML(u, i)); art(); sum();
}
function art() {
  const { u } = cur; if (cur.tab !== 'reading') return;
  const A = $('.art'); A.innerHTML = artHTML(u); A.classList.toggle('pick', pick != null); A.classList.toggle('mk', pick == null && tool > 0); lines();
  $('#tb').innerHTML = pick != null ? `<div class="pickbar"><span>Toca la frase que justifica ${QN[pick]}</span><button data-a="nopick">Cancelar</button></div>` : `<div class="tool" role="toolbar" aria-label="Rotuladores">${HL().map(([n], i) => [n, i + 1]).map(([n, c]) => `<button data-a="tool" data-k="${c}" aria-pressed="${tool === c}"><i class="c${c}"></i>${n}</button>`).join('')}<button data-a="tool" data-k="0" aria-pressed="${tool === 0}">Borrador</button><button data-a="undo" ${undo.length ? '' : 'disabled'}>Deshacer</button><button data-a="clear">Quitar todo</button></div>`;
}
// Número de línea cada cinco, como en el examen
function lines() {
  const A = $('.art'); if (!A) return; $$('.ln', A).forEach(e => e.remove());
  const R = A.getBoundingClientRect(); if (!R.width) return; let n = 0, y = -99, h = '';
  $$('p [data-w]', A).forEach(e => { const r = e.getClientRects()[0]; if (r && r.top - y > 9) { y = r.top; if (++n % 5 === 0) h += `<i class="ln" aria-hidden="true" style="top:${r.top - R.top + A.scrollTop}px;height:${r.height}px;line-height:${r.height}px">${n}</i>`; } });
  A.insertAdjacentHTML('beforeend', h);
}
addEventListener('resize', () => lines()); document.fonts?.ready.then(() => lines());
const sum = () => { const e = $('#sum'); if (e) e.innerHTML = cur.tab === 'reading' ? sumHTML(cur.u) : useSum(cur.u); };
const redraw = i => { $('#q' + i).innerHTML = qHTML(cur.u, i); sum(); };

/* ---------- subrayar ---------- */
function paintWords(els, c) {
  if (!els.length) return; const hl = st(cur.u.id).hl; undo.push({ ...hl }); if (undo.length > 60) undo.shift();
  els.forEach(e => { const k = e.dataset.w; if (c) hl[k] = c; else delete hl[k]; e.className = c ? 'c' + c : ''; });
  save(); const b = $('[data-a=undo]'); if (b) b.disabled = false;
}
function inRange(r) {
  return $$('#pane [data-w]').filter(e => { const b = document.createRange(); b.selectNodeContents(e.firstChild); return r.compareBoundaryPoints(Range.START_TO_END, b) > 0 && r.compareBoundaryPoints(Range.END_TO_START, b) < 0; });
}
function markSel() {
  const g = getSelection(), r = g.rangeCount && !g.isCollapsed ? g.getRangeAt(0) : lastRange; if (!r) return false;
  const els = inRange(r); g.removeAllRanges(); lastRange = null; $('#pill').hidden = true; paintWords(els, tool); return els.length > 0;
}
document.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; down = [e.clientX, e.clientY]; });
document.addEventListener('pointerup', e => {
  if (cur?.tab !== 'reading' || pick != null || touch || e.target.closest?.('textarea,input,#pill')) return;
  if (Math.hypot(e.clientX - down?.[0], e.clientY - down?.[1]) > 4) setTimeout(() => { const g = getSelection(); if (g.rangeCount && !g.isCollapsed) markSel(); }, 0);
});
document.addEventListener('selectionchange', () => {
  if (!touch || cur?.tab !== 'reading' || pick != null) return;
  const g = getSelection(); if (g.rangeCount && !g.isCollapsed && $('#pane')?.contains(g.anchorNode) && !document.activeElement?.matches('textarea,input')) { lastRange = g.getRangeAt(0).cloneRange(); $('#pill').hidden = false; $('#pillb').textContent = tool ? 'Subrayar selección' : 'Borrar subrayado'; }
  else setTimeout(() => { if (getSelection().isCollapsed) { $('#pill').hidden = true; } }, 400);
});
$('#pillb').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (lastRange) markSel(); });
$('#pillb').addEventListener('click', () => { if (lastRange) markSel(); });

/* ---------- use of english ---------- */
function gHTML(u, k, x, n) {
  const s = st(u.id), v = s.g[k], id = `${u.id}:${k}`, ok = s.ok[k], fill = k[0] === 'f', hit = ok && match(v, x.a), se = s.self[k], lock = fin(u) && k.startsWith(`s${EX(u).o}-`);
  let h = `<div class="st" lang="en"><b>${n}</b>${esc(x.s).replace(/___/g, '<span class="gap"></span>')}${x.p ? ` <span class="pt">${esc(x.p)}</span>` : ''}</div><input type="text" id="g-${k}" data-i="g" data-k="${k}" value="${esc(v)}" lang="en" aria-label="Respuesta ${n}" autocomplete="off" spellcheck="false" placeholder="${fill ? '' : 'Escribe la frase completa'}"${lock ? ' readonly' : ''}>`;
  if (run(u)) return h;
  if (ok) h += hit ? `<div class="res ok">Correcto.${(o => o.length ? `<div class="tb">También vale: ${o.map(t => t === 'sin poner nada' ? t : `<b lang="en">${esc(t)}</b>`).join(fill ? ' o ' : '<br>')}</div>` : '')(otras(v, x.a))}</div>` : fill ? '<div class="res no">No coincide. Revisa la forma o abre la teoría.</div>' : `<div class="res ${se != null ? 'mid' : 'no'}">No coincide con la solución. Abre la solución, compara y puntúate: puede haber otra respuesta válida.<div class="act">${[[.5, 'Está bien'], [.25, 'Un error'], [0, 'Dos o más']].map(([p, t]) => `<button data-a="self" data-k="${k}" data-v="${p}" aria-pressed="${se === p}" class="${se === p ? 'go' : ''}">${t}</button>`).join('')}</div></div>`;
  h += cardBtns(id, !lock);
  if (isOpen(id + ':sol')) h += `<div class="tc"><h3>Solución</h3><p class="ans" lang="en">${esc(x.a)}</p></div>`;
  if (isOpen(id + ':teo')) h += temaCard(x, u);
  return h;
}
function usePane(u, P) {
  const s = st(u.id), it = gItems(u), F = it.filter(x => x[0][0] === 'f'), R = it.filter(x => x[0][0] !== 'f'), art = ([k]) => `<article class="q" id="g_${k}"></article>`;
  P.innerHTML = `${run(u) ? blq('use') : ''}${F.length ? `<h2 style="margin-bottom:14px">Fill in the gaps</h2>${F.map(art).join('')}` : ''}${u.sim ? `<p lang="en"><b>REWRITE THE FOLLOWING SENTENCES WITHOUT CHANGING THE ORIGINAL MEANING. THE NEW SENTENCE MUST CLEARLY PRESENT A DIFFERENT LINGUISTIC STRUCTURE.</b><br>○ BEGIN AS INDICATED OR USE THE WORD IN BRACKETS.<br>○ THE WORDS PROVIDED MUST NOT BE CHANGED IN ANY WAY.</p>${run(u) ? '<p>Lee las dos opciones y quédate con una. Se corrige la que tengas marcada al entregar.</p>' : `<p>Hiciste la ${esc(u.sets[EX(u).o].name.toUpperCase())}. La otra está libre para que practiques.</p>`}` : `<h2 style="margin:${F.length ? 28 : 0}px 0 10px">Rephrasing</h2><p>Escribe la frase completa. Empieza como te indican o usa la palabra entre paréntesis sin cambiarla.</p>`}${u.sets.length > 1 ? `<div class="chips">${u.sets.map((o, i) => `<button data-a="set" data-k="${i}" ${(s.set || 0) === i ? 'class="go" aria-pressed="true"' : 'aria-pressed="false"'}>${u.sim ? o.name.toUpperCase() : o.name}</button>`).join('')}</div>` : ''}${R.map(art).join('')}<div class="sum" id="sum"></div>`;
  it.forEach(([k, x]) => $('#g_' + k).innerHTML = gHTML(u, k, x, gn(k))); sum();
}
const gn = k => k[0] === 'f' ? +k.slice(1) + 1 : 'B' + (+k.split('-')[1] + 1 + (cur.u.sets.length === 2 && /^option/i.test(cur.u.sets[0].name) ? 6 * +k[1] : 0));
function useSum(u) {
  if (run(u)) return sig(u, 'writing', 'Bloque C');
  const s = st(u.id), it = gItems(u), l = leftG(u), c = it.every(([k]) => s.ok[k]), R = it.filter(x => x[0][0] !== 'f'), pend = R.some(([k, x]) => !match(s.g[k], x.a) && s.self[k] == null);
  const p = R.reduce((t, [k, x]) => t + (match(s.g[k], x.a) ? .5 : s.self[k] || 0), 0);
  return `${c && !pend ? `<div class="big">Rephrasing: ${num(p)} de ${num(R.length * .5)} puntos</div>` : ''}<p>${l ? `Te ${l === 1 ? 'falta 1 frase' : `faltan ${l} frases`} para terminar.` : !c ? 'Has contestado todo. Corrige o descárgalo tal como está.' : pend ? 'Puntúa las frases que no coinciden para ver tu nota.' : 'Corregido. Ya puedes descargar tu trabajo.'}</p>${dlHTML(0, 'use', c ? '' : '<button data-a="all">Corregir todo</button>')}`;
}

/* ---------- writing ---------- */
const pen = n => n < 80 ? 2 : n < 100 ? 1.25 : n < 120 ? .75 : n < 140 || n > 180 ? .25 : 0;
const CHECK = ['He escrito entre 140 y 180 palabras y he apuntado el número.', 'Todo responde al tema elegido.', 'Hay introducción, desarrollo y conclusión, con conectores.', 'He usado al menos tres estructuras complejas (condicional, pasiva, relativo, wish…).', 'He revisado la -s de tercera persona, los tiempos y la ortografía.'];
const MK = [['l', 'Conectores'], ['v', 'Phrasal verbs'], ['a', 'Verbos y palabras avanzadas'], ['g', 'Estructuras que suben nota']];
const modelo = (m, k) => `<div class="mod"><p>Pulsa un tipo para verlo solo. Vuelve a pulsarlo para verlos todos.</p><div class="ley">${MK.map(([c, n]) => { const x = m.join(' ').split(`{${c}:`).length - 1; return x ? `<button data-a="mf" data-k="${c}" aria-pressed="false"><mark class="m m${c}">${n}</mark> ${x}</button>` : ''; }).join('')}</div><div class="mt" lang="en">${m.map(x => `<p>${esc(x).replace(/\{([lvag]):([^}]*)\}/g, '<mark class="m m$1">$2</mark>')}</p>`).join('')}</div><p>${words(m.join(' ').replace(/\{[lvag]:/g, ''))} palabras.</p></div>`;
const planHTML = w => `<div class="plan">${w.plan.map((r, i) => `<div class="pc"><b class="pn">${i + 1}</b><div><h3><mark class="hi">${r[0]}</mark></h3><p>${r[1]}</p><div class="ch" lang="en">${r[2].map(x => `<span>${esc(x)}</span>`).join('')}</div></div></div>`).join('')}</div>`;
function writingPane(u, P) {
  const w = u.writing, s = st(u.id).w, k = u.id + ':w', X = run(u), t = s.c || (X ? '' : w.pf), off = fin(u); open[k + ':plan'] ??= true;
  P.innerHTML = `${X ? blq('writing') : ''}<div class="wr${X ? ' solo' : ''}"><div>${X ? '' : `<h2 style="margin-bottom:14px">${off ? 'Tu redacción' : 'Elige un tema'}</h2>`}<div class="op">${['c1', 'c2'].map(c => `<button data-a="wc" data-k="${c.toUpperCase()}" aria-pressed="${t === c.toUpperCase()}" lang="en"${off ? ' disabled' : ''}>${c.toUpperCase()}. ${esc(w[c])}</button>`).join('')}</div><textarea id="wt" data-i="w" rows="16" lang="en" aria-label="Tu redacción" placeholder="Write between 140 and 180 words…"${off ? ' readonly' : ''}>${esc(s.t)}</textarea><div class="cnt" id="cnt"></div><div class="sum" id="wsum">${X ? sig(u) : ''}</div></div>
  ${X ? '' : `<div>${cardW(k, 'plan', `Plan de ayuda (${w.pf})`, planHTML(w) + (w.tip ? `<p><b>Consejo:</b> ${w.tip}</p>` : ''))}${cardW(k, 'rub', 'Cómo se puntúa', '<p>Contenido 0,5 · Organización 0,75 · Gramática 0,75 · Léxico 0,75 · Ortografía 0,25.</p><p>Extensión: más de 180 o entre 120 y 139 palabras, −0,25. Entre 100 y 119, −0,75. Entre 80 y 99, −1,25. Menos de 80, −2.</p>')}${cardW(k, 'mod', `Modelo de nota alta (${w.pf})`, modelo(w.model))}<article class="q chk"><h3>Antes de entregar</h3>${CHECK.map((c, i) => `<label><input type="checkbox" id="c${i}" data-i="wk" data-k="${i}" ${s.k?.[i] ? 'checked' : ''}>${c}</label>`).join('')}</article></div>`}</div>`;
  wcount();
}
const cardW = (k, id, t, h) => `<article class="q"><div class="act" style="margin:0"><button data-a="card" data-k="${k}:${id}" aria-expanded="${isOpen(`${k}:${id}`)}">${t}</button></div>${isOpen(`${k}:${id}`) ? `<div class="tc">${h}</div>` : ''}</article>`;
function wcount() {
  const n = words($('#wt').value), p = pen(n); $('#cnt').textContent = `${n} palabras. ${run(cur.u) ? '' : !n ? 'Objetivo: 140-180.' : p ? `Con esta extensión pierdes ${num(p)} puntos.` : 'Extensión correcta.'}`;
  if (run(cur.u)) return;
  const l = !n ? 0 : n < 80 ? 1 : 2, d = $('#wsum p');
  if (!d || +d.dataset.l !== l) $('#wsum').innerHTML = `<p data-l="${l}">${['Escribe algo para poder descargarla.', 'Puedes descargar el borrador. Con menos de 80 palabras pierdes 2 puntos.', 'Descárgala para entregarla.'][l]}</p>${dlHTML(!l, 'writing', '')}`;
}

/* ---------- simulacro ---------- */
const acento = () => { document.documentElement.dataset.g = CU(); };
const setO = u => u.sets[EX(u).o || 0].items.map((x, i) => [`s${EX(u).o || 0}-${i}`, x]);
const RUB = [['Contenido', .5, '¿Respondes justo a lo que preguntan, con ejemplos?'], ['Organización', .75, '¿Hay cuatro párrafos y conectores variados?'], ['Gramática', .75, '¿Usas estructuras complejas y bien hechas?'], ['Léxico', .75, '¿Hay phrasal verbs y palabras precisas, sin repetir?'], ['Ortografía', .25, '¿Está todo bien escrito y puntuado?']];
function nota(u) {
  const s = st(u.id), a = u.reading.q.reduce((t, _, i) => t + gradeQ(u, i).p, 0), it = setO(u), pb = it.filter(([k, x]) => !match(s.g[k], x.a) && s.self[k] == null).length, b = it.reduce((t, [k, x]) => t + (match(s.g[k], x.a) ? .5 : s.self[k] || 0), 0);
  const n = words(s.w.t), r = s.w.r || {}, pc = n ? RUB.filter((_, i) => r[i] == null).length : 0, c = n ? Math.max(0, RUB.reduce((t, x, i) => t + x[1] * (r[i] || 0), 0) - pen(n)) : 0, ok = !pb && !pc;
  return { a, b, c, n, pb, pc, ok, t: a + b + c, txt: ok ? num(a + b + c) + ' de 10' : 'falta puntuar una parte' };
}
function introPane(u, P) {
  P.innerHTML = `<div class="ini"><div><h2>Prueba de inglés</h2><p>Mismas partes, mismos enunciados y mismo tiempo que en la PAU de Andalucía. El texto y las frases son de Pau Teaches.</p><ol><li><b>Duración:</b> 1 hora y 30 minutos.</li><li>El examen tiene <b>tres bloques</b>. La puntuación está indicada en cada uno.</li><li><b>Bloque A:</b> contesta las 8 preguntas. <b>Bloque B:</b> elige una opción entera. <b>Bloque C:</b> elige un solo tema.</li><li><b>Sin diccionario</b>, sin móvil y sin apuntes.</li><li>No hay soluciones ni teoría hasta que entregues.</li></ol></div>
  <div class="sum"><div class="big">90:00</div><p>El reloj empieza al pulsar «Iniciar» y no se para${guarda ? ', aunque recargues la página' : '. No recargues la página: perderías el examen'}. A los 90 minutos se entrega solo.</p><div class="act"><button class="dl" data-a="iniciar">Iniciar</button></div></div></div>
  <h2 style="margin:32px 0 14px">Reparte tu tiempo</h2><div class="plan tres">${[['A', 'Comprensión', '35 min', '4 puntos'], ['B', 'Rephrasing', '20 min', '3 puntos'], ['C', 'Redacción', '30 min', '3 puntos']].map(([k, t, m, p]) => `<div class="pc"><b class="pn">${k}</b><div><h3>${t}</h3><p><mark class="hi">${m}</mark> ${p}</p></div></div>`).join('')}</div><p>Te quedan 5 minutos para repasar.</p>`;
}
function notaPane(u, P) {
  const s = st(u.id), x = EX(u), N = nota(u), min = Math.max(1, Math.round((x.end - x.fin) / 6e4 + MIN)), box = (k, t, p, m, d) => `<div class="pc"><b class="pn">${k}</b><div><h3>${t}</h3><p><mark class="hi">${p}</mark> de ${m} puntos</p>${d}</div></div>`;
  P.innerHTML = `<div class="sum" style="margin:0 0 20px"><div class="big">${N.ok ? `${num(N.t)} de 10` : `${num(N.t)} puntos por ahora`}</div><p>${x.auto ? 'Se acabaron los 90 minutos y el examen se entregó solo.' : `Entregado en ${min} ${min === 1 ? 'minuto' : 'minutos'}.`} ${N.ok ? N.n ? 'Es una nota orientativa: la redacción la has puntuado tú.' : 'No has escrito la redacción.' : 'Para ver tu nota final, puntúa lo que falta.'}</p>${dlHTML(0, 'examen', '<button data-a="repetir">Repetir el simulacro</button>')}</div>
  <div class="plan tres">${box('A', 'Comprensión', num(N.a), 4, `<a href="#${u.id}-reading">Ver la corrección</a>`)}${box('B', 'Rephrasing', num(N.b), 3, `${N.pb ? `<p>${N.pb === 1 ? 'Falta 1 frase' : `Faltan ${N.pb} frases`} por puntuar: compara con la solución.</p>` : ''}<a href="#${u.id}-use">${N.pb ? 'Puntuar las frases' : 'Ver la corrección'}</a>`)}${box('C', 'Redacción', num(N.c), 3, `<p>${N.n} palabras.${N.n && pen(N.n) ? ` Por la extensión pierdes ${num(pen(N.n))}.` : ''}</p><a href="#${u.id}-writing">Comparar con el modelo</a>`)}</div>
  ${N.n ? `<h2 style="margin:32px 0 6px">Puntúa tu redacción</h2><p>Compárala antes con el modelo de nota alta.</p>${RUB.map(([t, m, d], i) => `<div class="q rub"><div><b>${t}</b> (${num(m)})<br>${d}</div><div class="act" style="margin:0">${[['Flojo', 0], ['Regular', .5], ['Bien', 1]].map(([n, v]) => `<button data-a="rub" data-k="${i}" data-v="${v}" aria-pressed="${s.w.r?.[i] === v}"${s.w.r?.[i] === v ? ' class="go"' : ''}>${n}</button>`).join('')}</div></div>`).join('')}` : ''}`;
}
const dialog = h => { const d = $('#dlg'); d.innerHTML = h; d.showModal(); };
function entrega(u, auto) {
  const s = st(u.id), x = s.ex; x.end = Math.min(Date.now(), x.fin); x.auto = auto; x.o = s.set || 0; $('#dlg')?.close();
  u.reading.q.forEach((_, i) => s.ok['q' + i] = 1); setO(u).forEach(([k]) => { s.ok[k] = 1; if (!String(s.g[k] || '').trim()) s.self[k] = 0; }); save();
  if (auto) toast(`${u.title}: se acabó el tiempo.`);
  if (cur?.u !== u) return; const h = '#' + u.id + '-nota'; if (location.hash === h) route(); else location.hash = h;
}
function tick() {
  for (const u of UNIDADES) if (u.sim && D.u[u.id] && run(u)) {
    const x = EX(u), l = Math.ceil((x.fin - Date.now()) / 1000); if (l <= 0) { entrega(u, true); continue; }
    if (cur?.u !== u) continue; const r = $('#reloj'); if (!r) continue;
    r.textContent = `${l / 60 | 0}:${String(l % 60).padStart(2, '0')}`; r.classList.toggle('ya', l <= 600); $('#rb').style.width = l / MIN / .6 + '%';
    const a = [30, 10, 5].find(m => l <= m * 60 && l > m * 60 - 5); if (a && x.av !== a) { x.av = a; toast(`Quedan ${a} minutos.`); }
  }
}
setInterval(tick, 1000);

/* ---------- descargar ---------- */
// Documento: lista de bloques {t:texto o [[palabra,color]], b:negrita, s:tamaño, g:espacio, i:sangría, c:color}
function build(u, what, sub) {
  const s = st(u.id), B = [], add = (t, o = {}) => B.push({ t, ...o }), hl = (id, t) => t.split(' ').map((w, i) => [w, s.hl[id + '.' + i] || 0]);
  if (!sub) add(heading(u), { b: 1, s: 17, c: '#493D5F' });
  if (!sub) add(`${D.nombre || 'Sin nombre'} · ${new Date().toLocaleDateString('es-ES')} · ${{ reading: 'Reading', use: 'Use of English', writing: 'Writing', examen: 'Examen completo' }[what]}`, { s: 10, c: '#6A627C', g: 8 });
  if (what === 'examen') {
    const N = nota(u); add(N.ok ? `Nota orientativa: ${num(N.t)} de 10 (A: ${num(N.a)} · B: ${num(N.b)} · C: ${num(N.c)})` : `A: ${num(N.a)} de 4 · B: ${num(N.b)} de 3 · C: ${num(N.c)} de 3 (sin puntuar del todo)`, { b: 1, s: 13, g: 8 });
    const old = s.set; s.set = EX(u).o; for (const t of ['reading', 'use', 'writing']) { add(BLQ[t][0], { b: 1, s: 14, c: '#493D5F', g: 5 }); B.push(...build(u, t, 1)); } s.set = old; return B;
  }
  const NO = () => add('Sin contestar', { i: 14, c: '#6A627C' }), falta = (l, n) => l && add(`Trabajo sin terminar: ${n - l} de ${n} contestadas`, { b: 1, c: '#8A3B62', g: 6 });
  const R = (ok, m) => add(m, { b: 1, i: 14, c: ok ? '#2F6343' : '#8A3B62' });
  if (what === 'reading') {
    const n = u.reading.q.length, all = u.reading.q.every((_, i) => s.ok['q' + i]);
    falta(leftR(u), n); if (all) add(`Nota: ${num(u.reading.q.reduce((t, _, i) => t + gradeQ(u, i).p, 0))} de 4 puntos`, { b: 1, s: 13, g: 6 });
    add(hl('h', u.reading.title), { b: 1, s: 13, g: 4 });
    u.reading.text.forEach((p, i) => add(p.flatMap((x, j) => hl(`t${i}-${j}`, x)), { g: 6 }));
    u.reading.q.forEach((q, i) => {
      const a = s.r[i], pre = q.k[0] === 'a' ? ask(q) : '';
      add([[QN[i] + '.', 0], ...(pre ? pre.split(' ').map(w => [w, 0]) : []), ...hl(`q${i}s`, q.q), ...(q.c ? [[`(${q.c})`, 0]] : [])], { b: 1, g: 2, k: 1 });
      if (q.k === 'tf' ? a?.v == null && !a?.e : a == null || !String(a).trim()) NO(); else if (q.k === 'mc') add(`${AB[a]}) ${q.o[a]}`, { i: 14 }); else if (q.k === 'tf') { add(a.v == null ? 'True / false: sin contestar' : a.v ? 'True' : 'False', { i: 14 }); add(a.e ? `“${sent(u, a.e)}”` : 'Justificación: sin contestar', { i: 14 }); } else add(String(a), { i: 14 });
      if (s.ok['q' + i]) { const g = gradeQ(u, i); R(g.ok, g.ok ? `Correcto (${num(g.p)})` : `Solución: ${q.k === 'mc' ? AB[q.a] + ') ' + q.o[q.a] : q.k === 'tf' ? `${q.a ? 'True' : 'False'}. “${sent(u, q.e[0])}”` : q.a}`); }
      B[B.length - 1].g = 7;
    });
    if (s.notas?.trim()) { add('Mis notas', { b: 1, s: 13, g: 3 }); s.notas.split('\n').forEach(l => add(l || ' ')); }
  }
  if (what === 'use') falta(leftG(u), gItems(u).length);
  if (what === 'use') gItems(u).forEach(([k, x], i, L) => {
    if (k === 'f0') add('Fill in the gaps', { b: 1, s: 13, g: 4 }); if (k[0] === 's' && (!i || L[i - 1][0][0] === 'f')) add('Rephrasing' + (u.sets.length > 1 ? ' · ' + u.sets[s.set || 0].name : ''), { b: 1, s: 13, g: 4 });
    add(`${gn(k)}. ${x.s} ${x.p || ''}`, { b: 1, g: 2, k: 1 }); if (String(s.g[k] || '').trim()) add(s.g[k], { i: 14 }); else NO();
    if (s.ok[k]) { const m = match(s.g[k], x.a); R(m || s.self[k] === .5, m ? 'Correcto' + (o => o.length ? '. También vale: ' + o.join(' / ') : '')(otras(s.g[k], x.a)) : `Solución: ${x.a}${s.self[k] != null ? ` (autoevaluación: ${num(s.self[k])})` : ''}`); }
    B[B.length - 1].g = 7;
  });
  if (what === 'writing') { const c = (s.w.c || u.writing.pf); add(`${c}. ${u.writing[c.toLowerCase()]}`, { b: 1, s: 13, g: 6 }); if (words(s.w.t)) s.w.t.split('\n').forEach(l => add(l || ' ', { g: 4 })); else NO(); add(`${words(s.w.t)} words`, { b: 1, c: '#6A627C' }); }
  return B;
}
const plainDoc = B => B.map(b => typeof b.t === 'string' ? b.t : b.t.map(w => w[0]).join(' ')).join('\n');
function pdf(B) {
  const d = new jspdf.jsPDF({ unit: 'pt', format: 'a4' }), L = 48, W = 595 - 96, BOT = 790, C = { 1: HL()[0][1], 2: HL()[1][1], 3: HL()[2][1] }; let y = 56;
  const clean = s => String(s).replace(/[→⇄]/g, '->').replace(/[^\x20-\x7E\u00A0-\u00FF–—‘’“”•…€]/g, '');
  for (const b of B) {
    const size = b.s || 11, lh = size * 1.5, x0 = L + (b.i || 0), max = L + W; d.setFont('helvetica', b.b ? 'bold' : 'normal'); d.setFontSize(size);
    const ws = (typeof b.t === 'string' ? b.t.split(/\s+/).map(w => [w, 0]) : b.t).map(([w, c]) => [clean(w), c]), sp = d.getTextWidth(' '), lines = [[]]; let x = x0;
    for (let [w, c] of ws) {
      let ww = d.getTextWidth(w); while (ww > max - x0) { let k = w.length; while (d.getTextWidth(w.slice(0, k)) > max - x0) k--; lines.push([[w.slice(0, k), c, x0, d.getTextWidth(w.slice(0, k))]], []); w = w.slice(k); ww = d.getTextWidth(w); x = x0; }
      if (x + ww > max && x > x0) { lines.push([]); x = x0; } lines[lines.length - 1].push([w, c, x, ww]); x += ww + sp;
    }
    if (b.k && y + lh * (lines.length + 1) > BOT) { d.addPage(); y = 56; }
    for (const l of lines) {
      if (!l.length) continue; if (y > BOT) { d.addPage(); y = 56; }
      l.forEach(([w, c, wx, ww], i) => { if (c) { d.setFillColor(C[c]); d.rect(wx - 1, y - size * .86, ww + (l[i + 1]?.[1] === c ? sp : 0) + 2, size * 1.2, 'F'); } });
      d.setTextColor(b.c || '#2D273C'); l.forEach(([w, , wx]) => w && d.text(w, wx, y)); y += lh;
    }
    y += b.g || 0;
  }
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor('#6A627C'); d.text(`Aula PAU · Inglés · ${i} / ${n}`, L, 822); }
  return d.output('blob');
}
const dlP = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null; let dl; dlP?.then(x => { dl = x; if (!x) document.body.classList.add('nodl'); });
const PARTE = { reading: 'Reading', use: 'Use of English', writing: 'Writing', examen: 'Examen' };
const fname = (u, what) => `${label(u)} - ${PARTE[what]}${D.nombre ? ' - ' + D.nombre.replace(/[^\p{L}\p{N} ]/gu, '') : ''}.pdf`;
/* ---------- enviar a mi teacher ----------
   Si la web que muestra el aula sabe enviar correos (contesta a «aula-pau:hola»), le pasa el PDF y ella lo manda.
   Si no, una página no puede adjuntar archivos a un correo: se guía al alumno en tres pasos. */
const TEACHER = 'pau.teaches@gmail.com', espera = {}; let host = null;
if (parent !== window && !window.claude) {
  addEventListener('message', e => {
    if (e.source !== parent || !e.data) return;
    if (e.data.tipo === 'aula-pau:puede-enviar') host = e.origin;
    if (e.data.tipo === 'aula-pau:resultado' && e.origin === host) espera[e.data.id]?.(e.data);
  });
  parent.postMessage({ tipo: 'aula-pau:hola', version: 1 }, '*');
}
async function enviar(what) {
  const { u } = cur, b = $('[data-a=enviar]'), n = D.nombre.trim();
  if (!n) { $('#nom').focus(); return toast('Escribe tu nombre para que tu teacher sepa de quién es.'); }
  if (!window.jspdf) return toast('No se ha podido cargar el generador de PDF. Usa «Copiar mi trabajo».');
  const f = fname(u, what), data = pdf(build(u, what));
  if (!host) return pasos(u, what, f, data);
  b.disabled = true; b.textContent = 'Enviando…';
  const id = Date.now() + '-' + Math.random().toString(36).slice(2), buf = await data.arrayBuffer();
  const x = await new Promise(ok => { espera[id] = ok; setTimeout(() => ok({ ok: false }), 45000); parent.postMessage({ tipo: 'aula-pau:enviar', id, unidad: label(u), parte: PARTE[what], nombre: n, archivo: f, pdf: buf }, host, [buf]); });
  delete espera[id];
  if (b.isConnected) { b.disabled = false; b.textContent = x.ok ? 'Enviado. Enviar otra vez' : 'Enviar a mi teacher'; }
  if (x.ok) return toast('Enviado a tu teacher.');
  if (cur?.u === u && $('#dlg')) pasos(u, what, f, data, 'No se ha podido enviar solo. Puedes mandarlo tú por correo:');
}
function pasos(u, what, f, data, aviso) {
  const as = encodeURIComponent(`Aula PAU · ${label(u)} · ${PARTE[what]} · ${D.nombre.trim()}`), tx = encodeURIComponent(`Hola, Pau:\n\nTe envío mi trabajo de ${label(u)} (${PARTE[what]}). Va en el PDF adjunto.\n\n${D.nombre.trim()}`);
  const file = new File([data], f, { type: 'application/pdf' }); let sh = false; try { sh = touch && !!navigator.canShare?.({ files: [file] }); } catch (e) {}
  const solo = origin === 'null' && !window.claude;   // en un marco aislado, Gmail web no funcionaría
  dialog(`<div class="env3"><h2>Enviar a mi teacher</h2>${aviso ? `<p>${aviso}</p>` : ''}<ol>
    <li><h3>Guarda el PDF</h3><div class="act"><button class="go dl" data-a="pdf" data-k="${what}">Descargar PDF</button><button class="nd" data-a="copy" data-k="${what}">Copiar mi trabajo</button></div></li>
    <li><h3>Abre un correo ya escrito</h3><div class="act"><a class="btn" href="mailto:${TEACHER}?subject=${as}&body=${tx}" target="_blank" rel="noopener">Mi app de correo</a>${solo ? '' : `<a class="btn" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(TEACHER)}&su=${as}&body=${tx}" target="_blank" rel="noopener noreferrer">Gmail</a>`}</div></li>
    <li><h3>Adjunta el PDF y pulsa enviar</h3><p class="fn">${esc(f)}</p></li></ol>
    ${sh ? '<p>En el móvil también puedes compartirlo con el PDF ya puesto. Elige tu correo y pega la dirección.</p><div class="act"><button data-a="compartir">Compartir el PDF</button></div>' : ''}
    <p>Dirección: <b>${TEACHER}</b></p><div class="act"><button data-a="dir">Copiar dirección</button><button data-a="sigue">Cerrar</button></div></div>`);
  ACT.compartir = async () => { try { await navigator.share({ files: [file], title: f }); } catch (e) { if (e.name !== 'AbortError') toast('Aquí no se puede compartir. Sigue los tres pasos.'); } };
}
async function download(what) {
  const { u } = cur, f = fname(u, what);
  if (!window.jspdf) return toast('No se ha podido cargar el generador de PDF. Usa «Copiar mi trabajo».');
  const data = pdf(build(u, what));
  if (dlP) {
    if (dl === undefined) { toast('Preparando la descarga…'); dl = await Promise.race([dlP, new Promise(r => setTimeout(() => r(null), 8000))]); }
    if (!dl) return toast('Aquí no se permiten descargas. Usa «Copiar mi trabajo» y pégalo en un documento.');
    try { await dl.save({ filename: f, data }); toast('PDF listo.'); } catch (e) { toast('No se ha guardado. Puedes intentarlo otra vez o copiar tu trabajo.'); }
  } else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = f; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast('PDF listo.'); }
}

/* ---------- acciones ---------- */
const uncheck = k => { delete st(cur.u.id).ok[k]; };
const show = v => { view = v; const r = $('.rd'); if (!r) return; r.dataset.v = v; lines(); $$('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === v)); };
const goTo = e => { if (e) e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
const drawKey = k => { const id = k.split(':')[1]; if (id[0] === 'q') { redraw(+id.slice(1)); art(); } else if (id === 'w') { const t = $('#wt').value; st(cur.u.id).w.t = t; pane(); } else { const x = gItems(cur.u).find(x => x[0] === id); $('#g_' + id).innerHTML = gHTML(cur.u, id, x[1], gn(id)); sum(); } };
function setPick(i) { pick = i; art(); if (i != null) { show('t'); scrollTo(0, $('.rd').getBoundingClientRect().top + scrollY - tp() - 8); } }
function choose(sn) {
  const i = pick, s = st(cur.u.id); s.r[i] = { ...s.r[i], e: sn.dataset.s.split(',').map(Number) }; uncheck('q' + i); save(); pick = null; art(); redraw(i); show('q'); goTo($('#q' + i)); toast('Frase guardada como justificación.');
}
const ACT = {
  iniciar: () => { const s = st(cur.u.id); s.ex = { fin: Date.now() + MIN * 6e4 }; save(); location.hash = cur.u.id + '-reading'; },
  entregar: () => { const u = cur.u, a = leftR(u), b = leftG(u), n = words(st(u.id).w.t), f = [a && `Bloque A: ${a} sin contestar.`, b && `Bloque B: ${b} sin contestar en la opción marcada.`, !st(u.id).w.c && 'Bloque C: no has marcado el tema (C1 o C2).', (n < 140 || n > 180) && `Bloque C: ${n} palabras (se piden entre 140 y 180).`].filter(Boolean); dialog(`<h2>¿Entregar el examen?</h2>${f.length ? f.map(x => `<p>${x}</p>`).join('') : '<p>Has contestado todo.</p>'}<p>Después no podrás cambiar tus respuestas.</p><div class="act"><button class="go" data-a="sigue">Seguir con el examen</button><button data-a="entregado">Entregar</button></div><p style="margin:14px 0 0"><a href="#inicio">Salir sin entregar</a> (el reloj sigue)</p>`); },
  entregado: () => entrega(cur.u), sigue: () => $('#dlg').close(),
  repetir: () => dialog('<h2>¿Repetir el simulacro?</h2><p>Se borran tus respuestas y tu nota. Descarga antes el PDF si lo quieres guardar.</p><div class="act"><button class="go" data-a="sigue">Cancelar</button><button data-a="denuevo">Borrar y repetir</button></div>'),
  denuevo: () => { const id = cur.u.id; delete D.u[id]; Object.keys(open).forEach(k => k.startsWith(id + ':') && delete open[k]); save(); location.hash === '#' + id ? route() : location.hash = id; },
  rub: (k, v) => { (st(cur.u.id).w.r ??= {})[k] = +v; save(); pane(); },
  mf: (k, v) => { const m = $('.mod'), on = m.dataset.f !== k; m.dataset.f = on ? k : ''; $$('[data-a=mf]', m).forEach(b => b.setAttribute('aria-pressed', on && b.dataset.k === k)); },
  curso: k => { D.curso = k; save(); home(); },
  view: k => { const y = scrollY; ACT.y ??= {}; ACT.y[view] = y; show(k); scrollTo(0, ACT.y[k] ?? $('.rd').offsetTop - tp()); },
  tool: k => { tool = +k; const g = getSelection(); if (touch && lastRange && !g.isCollapsed) markSel(); art(); },
  undo: () => { if (undo.length) { st(cur.u.id).hl = undo.pop(); save(); readingKeep(); } },
  clear: () => { const s = st(cur.u.id); if (!Object.keys(s.hl).length) return; undo.push(s.hl); s.hl = {}; save(); readingKeep(); toast('Subrayado quitado. Puedes deshacerlo.'); },
  mc: (k, v) => { const s = st(cur.u.id); s.r[k] = +v; uncheck('q' + k); save(); redraw(+k); },
  tf: (k, v) => { const s = st(cur.u.id); s.r[k] = { ...s.r[k], v: !!+v }; uncheck('q' + k); save(); redraw(+k); },
  pick: k => setPick(+k), nopick: () => { const i = pick; setPick(null); show('q'); goTo($('#q' + i)); },
  chk: k => { const id = k.split(':')[1], s = st(cur.u.id), q = id[0] === 'q'; if (q ? !doneQ(cur.u, +id.slice(1)) : !String(s.g[id] || '').trim()) return toast(q && cur.u.reading.q[id.slice(1)].k === 'tf' ? 'Elige true o false y la frase que lo justifica.' : 'Contesta primero.'); s.ok[id] = 1; save(); drawKey(k); },
  card: k => { open[k] = !open[k]; drawKey(k); },
  see: k => { show('t'); goTo($(`[data-s="${cur.u.reading.q[k].e[0].join()}"]`)); },
  all: () => { const s = st(cur.u.id), r = cur.tab === 'reading'; let n = 0; if (r) cur.u.reading.q.forEach((_, i) => doneQ(cur.u, i) ? s.ok['q' + i] = 1 : n++); else gItems(cur.u).forEach(([k]) => String(s.g[k] || '').trim() ? s.ok[k] = 1 : n++); save(); if (r) cur.u.reading.q.forEach((_, i) => redraw(i)); else pane(); if (n) toast(`He corregido lo contestado. Quedan ${n} sin responder.`); },
  self: (k, v) => { st(cur.u.id).self[k] = +v; save(); drawKey(cur.u.id + ':' + k); },
  set: k => { st(cur.u.id).set = +k; save(); pane(); },
  wc: k => { st(cur.u.id).w.c = k; save(); $$('[data-a=wc]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); },
  tema: k => { cur.t = +k; pane(); },
  gr: k => { cur.gr = +k; pane(); },
  prac: k => { st(cur.u.id).set = +k; save(); location.hash = cur.u.id + '-use'; },
  pdf: k => download(k), enviar: k => enviar(k),
  dir: async () => { try { await navigator.clipboard.writeText(TEACHER); toast('Dirección copiada.'); } catch (e) { toast('El navegador no ha permitido copiar.'); } },
  copy: async k => { try { await navigator.clipboard.writeText(plainDoc(build(cur.u, k))); toast('Copiado. Pégalo en un documento o en un mensaje.'); } catch (e) { toast('El navegador no ha permitido copiar.'); } }
};
const readingKeep = () => { art(); cur.u.reading.q.forEach((_, i) => redraw(i)); };
app.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) { ACT[b.dataset.a](b.dataset.k, b.dataset.v); const f = b.id || b.isConnected ? null : $(`[data-a="${b.dataset.a}"][data-k="${b.dataset.k}"]${b.dataset.v != null ? `[data-v="${b.dataset.v}"]` : ''}`); f?.focus({ preventScroll: true }); return; }
  if (cur?.tab !== 'reading') return;
  const sn = e.target.closest('.sn'); if (pick != null) { if (sn) choose(sn); return; }
  const w = e.target.closest('[data-w]'); if (w && getSelection().isCollapsed && Math.hypot(e.clientX - down?.[0], e.clientY - down?.[1]) < 5) { const c = +(w.className.slice(1) || 0); if (tool || c) paintWords([w], c === tool ? 0 : tool); }
});
app.addEventListener('keydown', e => { if (pick != null && e.target.matches('.sn') && [' ', 'Enter'].includes(e.key)) { e.preventDefault(); choose(e.target); } if (pick != null && e.key === 'Escape') ACT.nopick(); });
app.addEventListener('input', e => {
  const t = e.target, k = t.dataset.k, i = t.dataset.i; if (!i) return;
  if (i === 'nombre') { D.nombre = t.value; return save(); }
  const s = st(cur.u.id);
  if (i === 'notas') s.notas = t.value; if (i === 'w') { s.w.t = t.value; wcount(); } if (i === 'wk') (s.w.k ??= {})[k] = t.checked;
  if (i === 'r' || i === 'g') { const id = i === 'r' ? 'q' + k : k; s[i][k] = t.value; delete s.self[id]; if (s.ok[id]) { uncheck(id); t.parentElement.querySelector('.res')?.remove(); } sum(); }
  save();
});
app.addEventListener('keydown', e => { if (e.key === 'Enter' && ['r', 'g'].includes(e.target.dataset?.i) && !run(cur.u) && !e.target.readOnly) { const i = e.target.dataset.i, k = e.target.dataset.k; ACT.chk(`${cur.u.id}:${i === 'r' ? 'q' + k : k}`); $(i === 'r' ? '#a' + k : '#g-' + k)?.focus(); } });

/* ---------- rutas ---------- */
function route() {
  const h = location.hash.slice(1), m = h.match(/^([a-z]\d+)(?:-(\w+))?$/), t = h.match(/^tema-(\d+)$/), prev = cur; pick = null; undo = []; lastRange = null; $('#pill').hidden = true; ACT.y = {}; document.body.classList.remove('ex');
  if (m && U(m[1])) { const u = U(m[1]), tab = TABS(u).some(x => x[0] === m[2]) ? m[2] : u.sim ? TABS(u)[0][0] : u.reading ? 'reading' : TABS(u)[u.all && !u.tablas ? TABS(u).length - 1 : 0][0]; cur = { u, tab, hash: h }; view = 't'; unit(u, tab); if (prev?.u === u && !u.sim) { const y = $('.uh').offsetTop + $('.tabs').offsetTop - 60; scrollTo(0, prev.y != null && prev.hash === h ? prev.y : Math.min(scrollY, Math.max(0, y))); } else scrollTo(0, 0); document.title = `${label(u)} · Aula PAU Inglés`; }
  else if (t && TEMAS[t[1]]) { cur = { back: prev?.u && prev.tab === 'use' ? prev.hash : prev?.back }; temaPage(+t[1]); scrollTo(0, 0); }
  else { cur = null; home(); document.title = 'Aula PAU Inglés'; const s = h && document.getElementById(h); s && s !== app ? s.scrollIntoView() : scrollTo(0, 0); }
}
function start(d) {
  try { localStorage.removeItem(KEY); } catch (e) {}
  try { D = { ...D, ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }; } catch (e) {}
  if (d?.D) D = d.D; D.u ??= {};
  window.claude?.hot?.snapshot(() => ({ D })); addEventListener('hashchange', route); route(); window.__ok = true;
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
window.__aula = { forms, match, pdf, build, UNIDADES, st, U };
}
