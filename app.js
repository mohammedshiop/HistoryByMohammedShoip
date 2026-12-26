/* منطق منصة المذاكرة — التاريخ الوطني · الجزء الأول */
(() => {
  'use strict';
  const D = window.STUDY_DATA || { units: [], lessons: [] };
  const lessons = D.lessons.slice().sort((a, b) => a.order - b.order);
  const STORAGE_KEY = 'historyStudyProgress_v1';

  // ===== التقدم =====
  const loadProgress = () => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch (e) { return {}; }
  };
  let prog = loadProgress();
  prog.studied = prog.studied || {};
  prog.quiz = prog.quiz || {};
  prog.known = prog.known || {};
  const saveProgress = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prog)); } catch (e) {} };

  // ===== أدوات =====
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalize = v => String(v ?? '').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
  const arNum = n => Number(n).toLocaleString('ar-EG');
  const fmtPages = p => String(p || '').replace(/\s*[–-]\s*/g, ' إلى ').replace(/\s*,\s*/g, '، ');
  const unitTitle = id => { const u = D.units.find(u => u.id === id); return u ? `${u.no}: ${u.title}` : ''; };
  const lessonById = id => lessons.find(l => l.id === id);
  let toastTimer;
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); };

  const allQuestions = () => lessons.flatMap(l => (l.questions || []).map((q, i) => ({ ...q, _lesson: l, _i: i })));
  const allEvents = () => lessons.flatMap(l => (l.timeline || []).map((e, i) => ({ ...e, _lesson: l, _i: i, _sort: e.sort ?? parseSort(e.date) })));
  const allConcepts = () => lessons.flatMap(l => (l.concepts || []).map((c, i) => ({ ...c, _lesson: l, _i: i, _key: l.id + '::' + i })));
  function parseSort(date) {
    const s = String(date).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const m = s.match(/(\d{3,4})/);
    if (!m) return 0;
    let y = Number(m[1]);
    if (/ق\.?\s*م/.test(s)) y = -y;
    return y;
  }
  const lessonStatus = l => {
    const q = prog.quiz[l.id];
    if (prog.studied[l.id] || (q && q.best >= Math.ceil(q.total * 0.8))) return 'done';
    if (q && q.best > 0) return 'progress';
    return 'new';
  };
  function overallPercent() {
    if (!lessons.length) return 0;
    let total = 0, got = 0;
    lessons.forEach(l => {
      total += 100;
      let score = 0;
      if (prog.studied[l.id]) score += 50;
      const q = prog.quiz[l.id];
      if (q && q.total) score += Math.round((q.best / q.total) * 50);
      got += Math.min(100, score);
    });
    return Math.round(got / total * 100);
  }

  // ===== التنقل =====
  // كل شاشة تُسجَّل في تاريخ المتصفح، حتى يعمل زر الرجوع وإيماءة الرجوع على الهاتف.
  const stateKey = s => [s.view, s.lessonId || '', s.quizId || ''].join(':');
  const currentHistoryState = () => (history.state && typeof history.state === 'object') ? history.state : { view: 'home', scroll: 0 };
  const saveScroll = () => {
    const cur = currentHistoryState();
    try { history.replaceState({ ...cur, scroll: Math.round(window.scrollY) }, ''); } catch (e) {}
  };
  function showView(name, state) {
    const next = { view: name, lessonId: (state && state.lessonId) || null, quizId: (state && state.quizId) || null, scroll: 0 };
    const cur = currentHistoryState();
    history.replaceState({ ...cur, scroll: Math.round(window.scrollY) }, '');
    if (stateKey(cur) === stateKey(next)) history.replaceState(next, '');
    else history.pushState(next, '');
    applyView(next);
  }
  function applyView(state, fromHistory) {
    const name = state.view;
    $$('.view').forEach(v => { v.hidden = v.id !== 'view-' + name; });
    $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.nav === name || (name === 'lesson' && b.dataset.nav === 'lessons')));
    if (name === 'home') renderHome();
    if (name === 'lessons') renderLessons();
    if (name === 'timeline') renderTimeline();
    if (name === 'bank') renderBank();
    if (name === 'glossary') renderGlossary();
    if (name === 'lesson') {
      const l = lessonById(state.lessonId);
      if (l) renderLesson(l); else { renderLessons(); showView('lessons'); return; }
    }
    if (name === 'quiz') {
      renderQuizHub();
      const runner = $('#quizRunner');
      const l = state.quizId ? lessonById(state.quizId) : null;
      if (l) {
        runner.hidden = false;
        renderQuiz(runner, l, false);
        $$('#quizHub .quiz-card').forEach(c => c.classList.toggle('active', c.dataset.quizOpen === l.id));
      } else {
        runner.hidden = true;
      }
    }
    const y = typeof state.scroll === 'number' && state.scroll > 0 ? state.scroll : 0;
    if (fromHistory && y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
    else window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
  function openLesson(id) {
    const l = lessonById(id);
    if (!l) return;
    showView('lesson', { lessonId: l.id });
  }
  window.addEventListener('popstate', e => {
    const st = (e.state && typeof e.state === 'object') ? e.state : { view: 'home', scroll: 0 };
    applyView(st, true);
  });
  $$('[data-nav]').forEach(el => el.addEventListener('click', e => {
    e.preventDefault();
    const target = el.dataset.nav;
    if (target === 'lessons') { showView('lessons'); } else showView(target);
  }));

  // ===== الرئيسية =====
  function renderHome() {
    const pct = overallPercent();
    $('#topProgressValue').textContent = arNum(pct) + '٪';
    const qs = allQuestions().length, cs = allConcepts().length, evs = allEvents().length;
    $('#heroStats').innerHTML = `
      <div class="stat-card"><strong>${arNum(lessons.length)}</strong><span>درسًا في ٣ وحدات</span></div>
      <div class="stat-card gold"><strong>${arNum(D.meta.bookPages)}</strong><span>صفحة في الكتاب الرسمي</span></div>
      <div class="stat-card"><strong>${arNum(qs)}</strong><span>سؤالًا بالإجابة النموذجية</span></div>
      <div class="stat-card"><strong>${arNum(cs)}</strong><span>مصطلحًا ومفهومًا</span></div>
      <div class="stat-card"><strong>${arNum(evs)}</strong><span>حدثًا على الخط الزمني</span></div>
      <div class="stat-card gold"><strong>${arNum(pct)}٪</strong><span>نسبة إنجازك الحالية</span></div>`;
    $('#homeUnits').innerHTML = D.units.map(u => {
      const ul = lessons.filter(l => l.unit === u.id);
      return `<div class="unit-card">
        <span class="unit-no">${esc(u.no)}</span>
        <h3>${esc(u.title)}</h3>
        <p>${esc(u.desc)}</p>
        <ul class="unit-lessons">${ul.map(l => `<li><button type="button" data-open-lesson="${l.id}" class="${lessonStatus(l) === 'done' ? 'done' : ''}"><span>${esc(l.short || l.title)}</span><small>${lessonStatus(l) === 'done' ? '✓ مكتمل' : (l.pages || '')}</small></button></li>`).join('')}</ul>
      </div>`;
    }).join('');
    $$('#homeUnits [data-open-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.openLesson)));
  }

  // ===== قائمة الدروس =====
  function renderLessons() {
    $('#lessonsList').innerHTML = D.units.map(u => {
      const ul = lessons.filter(l => l.unit === u.id);
      return `<div class="unit-block">
        <div class="unit-banner"><span>${esc(u.no)}</span><h2>${esc(u.title)}</h2><small>${arNum(ul.length)} دروس</small></div>
        <div class="lesson-cards">${ul.map(l => {
          const st = lessonStatus(l);
          const label = st === 'done' ? '✓ مكتمل' : st === 'progress' ? 'قيد المذاكرة' : 'لم يبدأ';
          const qz = prog.quiz[l.id];
          return `<div class="lesson-card" role="button" tabindex="0" data-open-lesson="${l.id}">
            <div class="lc-top"><span class="lc-no">الدرس ${esc(l.order)}</span><span class="lc-status ${st === 'new' ? '' : st}">${label}${qz ? ' · ' + arNum(qz.best) + '/' + arNum(qz.total) : ''}</span></div>
            <h3>${esc(l.title)}</h3>
            <p>${esc(l.overview || '')}</p>
            <div class="lc-meta"><span class="chip">صفحات ${esc(fmtPages(l.pages))}</span><span class="chip">${arNum((l.sections || []).length)} أقسام شرح</span><span class="chip">${arNum((l.questions || []).length)} سؤالًا</span><span class="chip">${arNum((l.concepts || []).length)} مصطلحًا</span></div>
          </div>`;
        }).join('')}</div>
      </div>`;
    }).join('');
    $$('#lessonsList [data-open-lesson]').forEach(c => {
      c.addEventListener('click', () => openLesson(c.dataset.openLesson));
      c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLesson(c.dataset.openLesson); } });
    });
  }

  // ===== شاشة الدرس =====
  let currentLesson = null;
  function renderLesson(l) {
    currentLesson = l;
    const idx = lessons.indexOf(l);
    const prev = lessons[idx - 1], next = lessons[idx + 1];
    const toc = [
      ...(l.sections || []).map((s, i) => ({ id: 'sec-' + i, label: s.heading })),
      ...((l.concepts || []).length ? [{ id: 'sec-concepts', label: 'المصطلحات والمفاهيم' }] : []),
      ...(l.comparison ? [{ id: 'sec-compare', label: 'جدول المقارنة' }] : []),
      ...((l.timeline || []).length ? [{ id: 'sec-timeline', label: 'تواريخ مهمة' }] : []),
      ...((l.questions || []).length ? [{ id: 'sec-questions', label: 'أسئلة بنمط الامتحان' }] : []),
      ...((l.quiz || []).length ? [{ id: 'sec-quiz', label: 'اختبر نفسك' }] : [])
    ];
    const st = lessonStatus(l);
    $('#lessonSide').innerHTML = `
      <h4>${esc(unitTitle(l.unit))}</h4>
      <p class="side-title">${esc(l.title)}</p>
      <div class="side-pages">صفحات الكتاب: ${esc(fmtPages(l.pages))}</div>
      <ul class="side-toc">${toc.map((t, i) => `<li><button type="button" data-scroll="${t.id}" class="${i === 0 ? 'active' : ''}">${esc(t.label)}</button></li>`).join('')}</ul>
      <button type="button" class="btn ${st === 'done' ? 'ghost' : 'primary'}" style="width:100%;padding:9px 10px;font-size:12px" id="markStudied">${st === 'done' ? '✓ تمت مذاكرة الدرس' : 'علّم الدرس كمذاكرة'}</button>
      <div class="side-progress">تقدّمك في المنهج: ${arNum(overallPercent())}٪<div class="bar"><i style="width:${overallPercent()}%"></i></div></div>
      <div class="side-nav">
        ${prev ? `<button type="button" data-open-lesson="${prev.id}">→ الدرس السابق: ${esc(prev.short || prev.title)}</button>` : ''}
        ${next ? `<button type="button" data-open-lesson="${next.id}">الدرس التالي: ${esc(next.short || next.title)} ←</button>` : ''}
        <button type="button" data-nav-lessons="1">كل الدروس</button>
      </div>`;

    const main = $('#lessonMain');
    let html = `<header class="lesson-hero">
      <div class="crumbs"><span>${esc(unitTitle(l.unit))}</span><span>الدرس ${esc(l.order)}</span></div>
      <h1>${esc(l.title)}</h1>
      <span class="page-tag">الكتاب المدرسي: صفحات ${esc(fmtPages(l.pages))}</span>
      ${l.mainIdea ? `<div class="main-idea"><b>الفكرة الرئيسة للدرس</b>${esc(l.mainIdea)}</div>` : ''}
      ${(l.objectives || []).length ? `<div class="objectives"><h4>أهداف الدرس — بعد إتمامه يكون الطالب قادرًا على أن:</h4><ul>${l.objectives.map(o => `<li>${esc(o)}</li>`).join('')}</ul></div>` : ''}
    </header>`;

    (l.sections || []).forEach((s, i) => {
      html += `<section class="lesson-section" id="sec-${i}">
        <h2>${esc(s.heading)}</h2>
        ${(s.paras || []).map(p => `<p>${esc(p)}</p>`).join('')}
        ${(s.bullets || []).length ? `<ul class="sec-bullets">${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
        ${s.keybox ? `<div class="keybox"><b>خلاصة سريعة:</b> ${esc(s.keybox)}</div>` : ''}
      </section>`;
    });

    if ((l.concepts || []).length) {
      html += `<section class="lesson-section" id="sec-concepts">
        <h2>المصطلحات والمفاهيم الأساسية</h2>
        <div class="concepts-grid">${l.concepts.map(c => `<div class="concept"><b>${esc(c.term)}</b><p>${esc(c.def)}</p></div>`).join('')}</div>
      </section>`;
    }

    if (l.comparison) {
      const c = l.comparison;
      html += `<section class="lesson-section" id="sec-compare">
        <h2>${esc(c.title || 'جدول مقارنة')}</h2>
        <div class="table-wrap"><table><thead><tr>${c.cols.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${c.rows.map(r => `<tr>${r.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${c.note ? `<div class="keybox"><b>كيف تُستخدم في الامتحان:</b> ${esc(c.note)}</div>` : ''}
      </section>`;
    }

    if ((l.timeline || []).length) {
      html += `<section class="lesson-section" id="sec-timeline">
        <h2>تواريخ مهمة في هذا الدرس</h2>
        <div class="table-wrap"><table><thead><tr><th style="width:130px">التاريخ</th><th>الحدث</th><th>الدلالة</th></tr></thead>
        <tbody>${l.timeline.map(e => `<tr><td>${esc(e.date)}</td><td>${esc(e.event)}</td><td>${esc(e.note || '')}</td></tr>`).join('')}</tbody></table></div>
      </section>`;
    }

    if (l.examFocus) {
      html += `<section class="lesson-section" id="sec-focus">
        <h2>كيف يأتي هذا الدرس في الامتحان؟</h2>
        <p>${esc(l.examFocus)}</p>
      </section>`;
    }

    if ((l.questions || []).length) {
      html += `<section class="lesson-section" id="sec-questions">
        <h2>أسئلة بنمط «الامتحان» مع الإجابات النموذجية</h2>
        <p style="font-size:12.5px;color:#6d7b75">غطِّ الإجابة بيدك وحاول، ثم اضغط «اعرض الإجابة» وقارن.</p>
        ${l.questions.map((q, i) => qCardHtml(q, i, l)).join('')}
      </section>`;
    }

    if ((l.quiz || []).length) {
      html += `<section class="lesson-section" id="sec-quiz">
        <h2>اختبر نفسك في الدرس</h2>
        <div class="quiz-box" id="lessonQuiz"></div>
      </section>`;
    }
    main.innerHTML = html;

    const markBtn = $('#markStudied');
    if (markBtn) markBtn.addEventListener('click', () => {
      prog.studied[l.id] = !prog.studied[l.id];
      if (!prog.studied[l.id]) delete prog.studied[l.id];
      saveProgress(); toast(prog.studied[l.id] ? 'أحسنت! عُلِّم الدرس كمذاكرة' : 'أُلغي تعليم الدرس'); renderLesson(l); updateTopProgress();
    });
    $$('#lessonSide [data-open-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.openLesson)));
    $$('#lessonSide [data-nav-lessons]').forEach(b => b.addEventListener('click', () => showView('lessons')));
    $$('#lessonSide [data-scroll]').forEach(b => b.addEventListener('click', () => {
      const el = document.getElementById(b.dataset.scroll);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $$('#lessonSide [data-scroll]').forEach(x => x.classList.toggle('active', x === b));
    }));
    bindQToggle(main);
    if ((l.quiz || []).length) renderQuiz($('#lessonQuiz'), l, true);
  }
  function updateTopProgress() { $('#topProgressValue').textContent = arNum(overallPercent()) + '٪'; }

  function qCardHtml(q, i, l, showSource) {
    return `<div class="qcard">
      <span class="q-type">${esc(q.type)}</span>
      <p class="q-text">${esc(q.q)}</p>
      ${showSource && l ? `<div class="q-src">— ${esc(l.short || l.title)} · ص ${esc(fmtPages(l.pages))}</div>` : ''}
      <div class="q-body"><b style="color:#7a5326">الإجابة النموذجية:</b><br>${esc(q.a)}</div>
      <button type="button" class="q-toggle">اعرض الإجابة</button>
    </div>`;
  }
  function bindQToggle(root) {
    root.querySelectorAll('.qcard .q-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.qcard');
        card.classList.toggle('open');
        btn.textContent = card.classList.contains('open') ? 'أخفِ الإجابة' : 'اعرض الإجابة';
      });
    });
  }

  // ===== اختبار ذاتي =====
  function renderQuiz(container, l, embedded) {
    const qs = l.quiz || [];
    const prev = prog.quiz[l.id];
    container.innerHTML = `
      ${embedded ? '' : `<h2>${esc(l.title)}</h2><p class="runner-sub">${arNum(qs.length)} أسئلة اختيار من متعدد · ${esc(unitTitle(l.unit))}</p>`}
      <div class="quiz-questions">${qs.map((q, i) => `
        <div class="quiz-q" data-q="${i}">
          <h4><i>${arNum(i + 1)}.</i> ${esc(q.q)}</h4>
          ${q.options.map((o, j) => `<label class="quiz-opt" data-opt="${j}"><input type="radio" name="quiz-${l.id}-${embedded ? 'in' : 'hub'}-${i}" value="${j}"><span>${esc(o)}</span></label>`).join('')}
          <p class="quiz-why">${esc(q.why || '')}</p>
        </div>`).join('')}
      </div>
      <div class="quiz-actions">
        <button type="button" class="btn primary" data-quiz-submit>اعرض النتيجة</button>
        <button type="button" class="btn ghost" data-quiz-reset>أعد الاختبار</button>
        <span class="quiz-result" data-quiz-result>${prev ? `أفضل نتيجة سابقة: ${arNum(prev.best)} من ${arNum(prev.total)}` : ''}</span>
      </div>`;
    const submit = container.querySelector('[data-quiz-submit]');
    const reset = container.querySelector('[data-quiz-reset]');
    const res = container.querySelector('[data-quiz-result]');
    submit.addEventListener('click', () => {
      let score = 0, unanswered = 0;
      qs.forEach((q, i) => {
        const row = container.querySelector(`.quiz-q[data-q="${i}"]`);
        const chosen = row.querySelector('input:checked');
        row.classList.add('graded');
        if (chosen) {
          const j = Number(chosen.value);
          if (j === q.answer) score++;
          row.querySelectorAll('.quiz-opt').forEach(el => {
            const oj = Number(el.dataset.opt);
            if (oj === q.answer) el.classList.add('correct');
            else if (oj === j) el.classList.add('wrong');
          });
          row.querySelector('input:checked').disabled = true;
        } else { unanswered++; row.querySelector(`.quiz-opt[data-opt="${q.answer}"]`).classList.add('correct'); }
        row.querySelectorAll('input').forEach(inp => inp.disabled = true);
      });
      const pct = Math.round(score / qs.length * 100);
      const prevBest = prog.quiz[l.id] ? prog.quiz[l.id].best : 0;
      if (score > prevBest) { prog.quiz[l.id] = { best: score, total: qs.length }; saveProgress(); }
      res.className = 'quiz-result' + (pct >= 80 ? '' : ' fail');
      res.textContent = `نتيجتك: ${arNum(score)} من ${arNum(qs.length)} (${arNum(pct)}٪) — ${pct >= 80 ? 'ممتاز! أنت جاهز للانتقال للدرس التالي.' : 'راجع الشرح والأسئلة ثم أعد المحاولة حتى تصل إلى ٨٠٪.'}${unanswered ? ` (${arNum(unanswered)} سؤال بلا إجابة)` : ''}`;
      updateTopProgress();
      if (pct >= 80 && !prog.studied[l.id]) { prog.studied[l.id] = true; saveProgress(); toast('٨٠٪ أو أكثر — عُلِّم الدرس كمكتمل ✓'); }
    });
    reset.addEventListener('click', () => renderQuiz(container, l, embedded));
  }
  function renderQuizHub() {
    $('#quizHub').innerHTML = lessons.map(l => {
      const q = prog.quiz[l.id];
      return `<button type="button" class="quiz-card" data-quiz-open="${l.id}">
        <b>${esc(l.short || l.title)}</b>
        <small>${esc(unitTitle(l.unit))} · ${arNum((l.quiz || []).length)} أسئلة</small>
        <span class="score">${q ? `أفضل نتيجة: ${arNum(q.best)}/${arNum(q.total)}` : 'لم يُؤدَّ بعد'}</span>
      </button>`;
    }).join('');
    $$('#quizHub [data-quiz-open]').forEach(b => b.addEventListener('click', () => {
      const l = lessonById(b.dataset.quizOpen);
      showView('quiz', { quizId: l.id });
      const runner = $('#quizRunner');
      if (runner.scrollIntoView) runner.scrollIntoView({ block: 'start' });
      saveScroll();
    }));
  }

  // ===== الخط الزمني =====
  let timelineUnit = 'all';
  function renderTimeline() {
    $('#timelineFilters').innerHTML = [`<button type="button" class="filter-chip ${timelineUnit === 'all' ? 'active' : ''}" data-tl="all">كل الوحدات</button>`]
      .concat(D.units.map(u => `<button type="button" class="filter-chip ${timelineUnit === u.id ? 'active' : ''}" data-tl="${u.id}">${esc(u.no)}</button>`)).join('');
    $$('#timelineFilters [data-tl]').forEach(b => b.addEventListener('click', () => { timelineUnit = b.dataset.tl; renderTimeline(); }));
    const evs = allEvents().filter(e => timelineUnit === 'all' || e._lesson.unit === timelineUnit).sort((a, b) => a._sort - b._sort);
    $('#timelineList').innerHTML = evs.map(e => `<div class="tl-item">
      <div class="tl-date">${esc(e.date)}</div>
      <div class="tl-card">
        <h3>${esc(e.event)}</h3>
        <p>${esc(e.note || '')}</p>
        <div class="tl-meta"><button type="button" data-open-lesson="${e._lesson.id}">${esc(e._lesson.short || e._lesson.title)}</button><span class="chip">ص ${esc(fmtPages(e._lesson.pages))}</span></div>
      </div></div>`).join('');
    $$('#timelineList [data-open-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.openLesson)));
  }

  // ===== بنك الأسئلة =====
  function renderBank() {
    const unitSel = $('#bankUnit'), typeSel = $('#bankType');
    if (!unitSel.options.length) {
      unitSel.innerHTML = `<option value="all">كل الوحدات</option>` + D.units.map(u => `<option value="${u.id}">${esc(u.no)}</option>`).join('');
      const types = [...new Set(allQuestions().map(q => q.type))];
      typeSel.innerHTML = `<option value="all">كل أنواع الأسئلة</option>` + types.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
      $('#bankSearch').addEventListener('input', paintBank);
      unitSel.addEventListener('change', paintBank);
      typeSel.addEventListener('change', paintBank);
    }
    paintBank();
  }
  function paintBank() {
    const q = normalize($('#bankSearch').value), u = $('#bankUnit').value, t = $('#bankType').value;
    const items = allQuestions().filter(x =>
      (u === 'all' || String(x._lesson.unit) === u) &&
      (t === 'all' || x.type === t) &&
      (!q || normalize([x.q, x.a, x.type, x._lesson.title].join(' ')).includes(q)));
    $('#bankList').innerHTML = items.length ? `<p class="view-sub" style="margin:0 0 12px">عُرض ${arNum(items.length)} سؤالًا</p>` + items.map((x, i) => qCardHtml(x, i, x._lesson, true)).join('')
      : `<div class="empty">لا توجد أسئلة تطابق البحث.</div>`;
    bindQToggle($('#bankList'));
  }

  // ===== المصطلحات =====
  function renderGlossary() {
    const unitSel = $('#glossaryUnit');
    if (!unitSel.options.length) {
      unitSel.innerHTML = `<option value="all">كل الوحدات</option>` + D.units.map(u => `<option value="${u.id}">${esc(u.no)}</option>`).join('');
      $('#glossarySearch').addEventListener('input', paintGlossary);
      unitSel.addEventListener('change', paintGlossary);
    }
    paintGlossary();
  }
  function paintGlossary() {
    const q = normalize($('#glossarySearch').value), u = $('#glossaryUnit').value;
    const items = allConcepts().filter(c => (u === 'all' || String(c._lesson.unit) === u) && (!q || normalize(c.term + ' ' + c.def).includes(q)));
    const knownCount = items.filter(c => prog.known[c._key]).length;
    $('#glossaryList').innerHTML = items.length ? `<p class="view-sub" style="margin:0 0 4px;grid-column:1/-1">${arNum(items.length)} مصطلحًا · أتقنت ${arNum(knownCount)}</p>` + items.map(c => `<div class="gterm ${prog.known[c._key] ? 'known' : ''}">
        <h3>${esc(c.term)}<small>${esc(c._lesson.short || c._lesson.title)}</small></h3>
        <p>${esc(c.def)}</p>
        <div class="g-actions"><small>ص ${esc(fmtPages(c._lesson.pages))}</small><button type="button" class="known-btn" data-known="${esc(c._key)}">${prog.known[c._key] ? '✓ أتقنته' : 'علّم كمتقن'}</button></div>
      </div>`).join('') : `<div class="empty">لا توجد مصطلحات تطابق البحث.</div>`;
    $$('#glossaryList [data-known]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.known;
      if (prog.known[k]) delete prog.known[k]; else prog.known[k] = true;
      saveProgress(); paintGlossary();
    }));
  }

  // ===== بدء التشغيل =====
  showView('home');
})();
