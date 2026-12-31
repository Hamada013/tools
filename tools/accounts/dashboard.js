/* Children's accounts dashboard. The builder apps are published on the same site
 * (hamada013.github.io/<app>/), so their saved progress is readable here. This page only reads it.
 * Children with the same name in different apps are shown as one child; different spellings can be
 * linked by hand. For each child: every app's report alone, or all apps together, and PDFs.
 *
 * The clinic's online database (speech-cloud.js): once the therapist signs in with Google, every child saved there
 * (with their 6-digit number) and their assessments show here by themselves, joined to this device's accounts by name.
 *
 * «ملف الطفل» files from other devices (the apps' share button, and assessment forms on the speech website)
 * are imported here and kept on this device: their progress shows beside this device's, labelled with who
 * recorded it, and assessments show in their own section. A newer file from the same device replaces the older.
 *
 * Adding a future app: add one entry to APPS with its storage key, its address and a read() that
 * turns one saved child into { level, sessions: [{ date, kind, source, skills: { id: {correct,total} } }], plan }. */
(() => {
    'use strict';
    // The back arrow returns to the menu that opened the reports: the address it passes as ?back=
    // (any page on this site, or a local preview), else the same-site page it came from, remembered
    // for this tab; without one it opens this repository's menu. No other site's address is written here.
    (() => {
        const back = document.querySelector('.dash-back'), KEY = 'dash-return';
        const allowed = url => /^https?:$/.test(url.protocol) && (url.origin === location.origin || /^(localhost|127\.0\.0\.1)$/.test(url.hostname));
        let from = '';
        try {
            const params = new URLSearchParams(location.search), given = params.get('back');
            if (given && allowed(new URL(given))) from = new URL(given).href;
            if (params.has('back')) { params.delete('back'); history.replaceState(history.state, '', location.pathname + (params.size ? '?' + params : '') + location.hash); }
        } catch {}
        try { const ref = !from && document.referrer && new URL(document.referrer); if (ref && ref.origin === location.origin && ref.pathname !== location.pathname) from = ref.href; } catch {}
        try { if (from) sessionStorage.setItem(KEY, from); else from = sessionStorage.getItem(KEY) || ''; } catch {}
        if (back && from) back.href = from;
    })();
    const LEVELS = { easy: 'سهل', moderate: 'متوسط', advanced: 'متقدم' };
    // قبل الكلمة and كلام وطلاقة: their 16 sessions (green done, purple assessment) and the therapist's checks before 6, 10, 14.
    function sessionStrip(program, kind) {
        if (!program) return ''; const s = program.sessions || {}, c = program.checks || {};
        const done = Object.values(s).filter(x => x?.date).length; if (!done && !Object.keys(c).length) return '';
        const checkText = n => kind === 'ff' ? (c[n]?.value != null ? `تقييم ${c[n].value}` : '') : (c[n] ? 'فحص' : '');
        return `<div class="dash-road"><h4 class="dash-sub">الجلسات <small>${done} من 16${Object.keys(c).length ? ` · ${Object.keys(c).length} فحص` : ''}</small></h4><ol>${Array.from({ length: 16 }, (_, i) => { const n = i + 1, type = s[n]?.date ? (n === 1 || n === 16 ? 'review' : 'learn') : 'todo';
            return `<li data-type="${type}" title="الجلسة ${n}${s[n]?.date ? ' · ' + String(s[n].date).slice(0, 10) : ''}${checkText(n) ? ' · ' + checkText(n) : ''}"><span>${n}</span></li>`; }).join('')}</ol></div>`;
    }
    // كلمة's road map: one dot per training day (green done, gold review, red repeat), the last 20.
    function vocRoad(map) {
        const days = (map?.list || []).filter(day => day.done).slice(-20);
        if (!days.length) return '';
        const name = day => day.type === 'review' ? 'مراجعة' : day.type === 'repeat' ? `اليوم ${day.n} · نعيد` : `اليوم ${day.n}`; // كلمة and جملة
        const reviews = days.filter(day => day.type === 'review'), missed = reviews.reduce((sum, day) => sum + (day.wrong?.length || 0), 0);
        return `<div class="dash-road"><h4 class="dash-sub">خريطة الطريق <small>${days.filter(day => day.type !== 'review').length} يوم تدريب · ${reviews.length} مراجعة${missed ? ` · ${missed} رجعت للطريق` : ''}</small></h4>
            <ol>${days.map(day => `<li data-type="${day.type}" title="${name(day)} · ${String(day.done).slice(0, 10)}"><span>${day.type === 'review' ? 'م' : day.n}</span></li>`).join('')}</ol></div>`;
    }
    const sum = (list, field) => list.reduce((total, item) => total + (Number(item[field]) || 0), 0);
    // Skill totals for one session from records that carry their own domain (or the session's).
    const skillsOf = (records, fallbackDomain) => {
        const skills = {};
        for (const record of records || []) {
            const domain = record.domain || fallbackDomain; if (!domain || !(Number(record.total) > 0)) continue;
            const skill = skills[domain] ||= { correct: 0, total: 0 }; skill.correct += Number(record.correct) || 0; skill.total += Number(record.total) || 0;
        }
        return skills;
    };
    const APPS = [
        { id: 'voc', logo: '../../vocabulary-builder/icons/icon-192.png', name: 'كلمة', color: '#0284c7', key: 'vocabulary-builder-v1', url: '../../vocabulary-builder/', goals: '../../vocabulary-builder/assets/intervention-goals.js',
            skills: { receptive: 'الفهم', expressive: 'التعبير' },
            lines: [['الفهم', '#0284c7', s => s.kind === 'assessment' ? percentOf(s.skills.receptive) : null], ['التعبير', '#1a7f4b', s => s.kind === 'assessment' ? percentOf(s.skills.expressive) : null]],
            sources: { workplace: 'مساحة العمل', test: 'اختبار الفهم', rapid: 'اختبار التسمية', matching: 'المطابقة', memory: 'الذاكرة', where: 'وين؟', lesson: 'الدروس' },
            // 2026-12-01: the app's road map (training days, review every 4 days, missed words come back).
            table: account => progressChart(account) + vocRoad(account.roadmap),
            read: child => ({ level: child.level, plan: child.intervention || null, roadmap: child.roadmap || null,
                sessions: (child.sessions || []).filter(s => !s.partial && s.lang !== 'en').map(s => ({ date: s.date || s.started, kind: s.kind, source: s.source, skills: skillsOf(s.records, s.domain), raw: s })) }) },
        { id: 'senb', logo: '../../sentences-builder/assets/icons/icon-192.png', name: 'جملة', color: '#7c3aed', key: 'sentences-builder-v1', url: '../../sentences-builder/', goals: '../../sentences-builder/assets/intervention-goals.js',
            skills: { receptive: 'فهم الجمل', expressive: 'التعبير بالجمل' },
            sources: { workplace: 'لوحة الجمل', comprehension: 'اختبار الفهم', expressive: 'اختبار التعبير', game: 'البطاقة الناقصة', repetition: 'التكرار' },
            // 2026-12-01: جملة's road map too (same strip as كلمة).
            table: account => vocRoad(account.roadmap),
            read: child => ({ level: child.level || child.senb?.level, plan: child.senb?.intervention || null, roadmap: child.senb?.roadmap || null,
                sessions: (child.senb?.sessions || []).filter(s => !s.partial).map(s => ({ date: s.date || s.startedAt, kind: s.kind, source: s.source || s.mode || s.activity, skills: skillsOf(s.records), raw: s })) }) },
        { id: 'taffaha', logo: '../../syllables-builder/assets/icons/icon-192.png', name: 'مقطع', color: '#059669', key: 'syllables-builder-v1', url: '../../syllables-builder/', goals: '../../syllables-builder/assets/intervention-goals.js',
            // The sound train: eight stations, shown here as four skills. Every measured session counts (kind assessment); what the
            // child says at home is not marked (ok: null) and does not count. attempts are the answers from before 2026-12-27.
            skills: { units: 'الكلمات والمقاطع', rhyme: 'القافية', edges: 'أول وآخر صوت', phonemes: 'جمع الأصوات وفصلها وتبديلها' },
            sources: { road: 'القطار', practice: 'تدريب', test: 'اختبار' },
            lines: [['الكلمات والمقاطع', '#2f5fb3', s => percentOf(s.skills.units)], ['القافية', '#1a7f4b', s => percentOf(s.skills.rhyme)], ['أول وآخر صوت', '#c2478a', s => percentOf(s.skills.edges)], ['الأصوات', '#6745ab', s => percentOf(s.skills.phonemes)]],
            table: account => progressChart(account),
            read: child => {
                const groups = new Map(), SKILL = { sentence: 'units', syllable: 'units', rhyme: 'rhyme', first: 'edges', last: 'edges' };
                const count = (session, station, ok) => { const skill = session.skills[SKILL[station] || 'phonemes'] ||= { correct: 0, total: 0 }; skill.total++; if (ok) skill.correct++; };
                for (const attempt of child.taffaha?.attempts || []) {
                    if (!attempt.completed) continue;
                    const id = attempt.sessionId || attempt.date?.slice(0, 10), right = attempt.correct && attempt.firstTry;
                    const session = groups.get(id) || { date: attempt.date, kind: 'assessment', source: 'test', by: attempt.by, skills: {}, raw: { records: [] } };
                    count(session, attempt.mode === 'count' ? 'syllable' : 'blend', right);
                    session.raw.records.push({ key: attempt.wordId, domain: attempt.mode, correct: right ? 1 : 0, total: 1, count: attempt.count });
                    groups.set(id, session);
                }
                const now = (child.taffaha?.sessions || []).filter(s => s.records?.length).map(s => { const session = { date: s.date, kind: s.records.some(r => r.ok != null) ? 'assessment' : 'practice', source: s.mode, by: s.by, skills: {}, raw: s }; for (const r of s.records) if (r.ok != null) count(session, r.s, r.ok === 1); return session; });
                return { level: child.level || child.taffaha?.level, plan: child.taffaha?.intervention || null, sessions: [...groups.values(), ...now] };
            } },
        { id: 'arabicsounds', logo: '../../arabic-sounds/icons/icon-192.png', name: 'أصواتي العربية', color: '#d97706', key: 'arabicsounds-children-v1', url: '../../arabic-sounds/', goals: '../../arabic-sounds/assets/intervention-goals.js',
            skills: { pair: 'تمييز أصوات الكلام', 'ling-detection': 'اكتشاف أصوات لينغ', 'ling-identification': 'التعرف على أصوات لينغ', matching: 'المطابقة', memory: 'الذاكرة' },
            sources: { pair: 'تمييز أصوات الكلام', 'ling-detection': 'اكتشاف أصوات لينغ', 'ling-identification': 'التعرف على أصوات لينغ', matching: 'المطابقة', memory: 'الذاكرة' },
            table: account => vocRoad(account.roadmap),
            read: child => soundRead(child, 'arabicsounds') },
        { id: 'auditory-rehabilitation', logo: '../../non-speech-sounds-rehab/icons/icon-192.png', name: 'أصوات من حولي', color: '#0891b2', key: 'auditory-rehabilitation-children-v1', url: '../../non-speech-sounds-rehab/', goals: '../../non-speech-sounds-rehab/assets/intervention-goals.js',
            skills: { detection: 'اكتشاف الصوت', discrimination: 'التمييز السمعي', identification: 'التعرف على الصوت', duration: 'طويل وقصير', memory: 'الذاكرة' },
            sources: { detection: 'اكتشاف الصوت', discrimination: 'التمييز السمعي', identification: 'التعرف على الصوت', duration: 'طويل وقصير', memory: 'الذاكرة' },
            table: account => vocRoad(account.roadmap),
            read: child => soundRead(child, 'auditory-rehabilitation') },
        { id: 'follow', logo: '../../follow-direction/assets/icon-192.png', name: 'اتبع التعليمات', color: '#16a34a', key: 'follow-direction-children-v1', url: '../../follow-direction/', goals: ['../../follow-direction/assets/bank.js', '../../follow-direction/assets/intervention-goals.js'],
            skills: { one: 'حركة واحدة', objects: 'أشياء مألوفة', attributes: 'لون وحجم', quantity: 'واحد واثنان وثلاثة', function: 'استخدام الأشياء', space: 'المكان', two: 'حركتان بالترتيب', order: 'أشياء بالترتيب', play: 'خطوتان في اللعب', condition: 'إذا…', three: 'ثلاث خطوات' },
            sources: { practice: 'التدريب', screen: 'الفرز' },
            // Answers count when done without help; the plan is the therapist's intervention plan (goal bank in the app).
            // 2026-12-01: its road (days reached, «نعيد» days added after reviews).
            table: account => { const p = account.child?.program; if (!p?.done) return ''; const days = new Set(Object.keys(p.done).map(k => Number(k.split(':')[0]))); if (!days.size) return ''; return `<div class="dash-road"><h4 class="dash-sub">الطريق <small>${days.size} يوم${p.extra?.length ? ` · ${p.extra.length} يوم «نعيد»` : ''}${p.rounds?.length ? ` · الجولة ${p.rounds.length + 1}` : ''}</small></h4><ol>${[...days].sort((a, b) => a - b).map(d => `<li data-type="learn"><span>${d + 1}</span></li>`).join('')}</ol></div>`; },
            read: child => {
                const skillOf = item => String(item || '').replace(/[-_]?\d+$/, '');
                const sessions = (child.sessions || []).filter(s => s.ended).map(s => {
                    const skills = {};
                    for (const r of s.results || []) { if (r.outcome === 'skip') continue; const k = skills[skillOf(r.item)] ||= { correct: 0, total: 0 }; k.total++; if (r.outcome === 'independent') k.correct++; }
                    return { date: s.finished || s.started, kind: s.mode === 'screen' ? 'assessment' : 'practice', source: s.mode, skills, raw: s };
                });
                return { level: null, plan: child.intervention || null, sessions };
            } },
        { id: 'aural', logo: '../../aural-rehabilitation-/icons/icon-192.png', name: 'التأهيل السمعي', color: '#0369a1', key: 'aural-rehabilitation-children-v1', url: '../../aural-rehabilitation-/', goals: ['../../aural-rehabilitation-/assets/lessons.js', '../../aural-rehabilitation-/assets/intervention-goals.js'],
            skills: { 'b-routines': 'روتين اليوم', 'b-mess': 'الفوضى', 'b-move': 'يلّا نتحرّك', 'my-house': 'بيتي', 'my-kitchen': 'مطبخي', transport: 'مواصلات', buses: 'الباصات', animals: 'الحيوانات', pets: 'قطط وكلاب', body: 'جسمي', faces: 'وجوه ومشاعر', food: 'طعامنا', fruits: 'فواكه وخضار', zoo: 'حديقة الحيوان', monkeys: 'القرود', birds: 'الطيور', nature: 'الطبيعة', bugs: 'الحشرات', ocean: 'البحر', sharks: 'القرش والحوت', clothes: 'الملابس', hats: 'القبّعات والأحذية', colours: 'الألوان', shapes: 'الأشكال والأعداد', jobs: 'المهن', fire: 'رجال الإطفاء', family: 'عائلتي', hobbies: 'هواياتنا', tales: 'الحكايات الخيالية', pony: 'سامي يركب المهر', shop: 'سامي يتسوّق', picnic: 'سيران عند النهر', birthday: 'عيد ميلاد سامي' },
            sources: { station: 'محطة' },
            // Each station play is one entry in child.aural.log ({t, l: lesson, v: level, s: station, pct}).
            read: child => {
                const log = child.aural?.log || [], days = new Map();
                for (const play of log) {
                    const day = new Date(play.t).toISOString().slice(0, 10), session = days.get(day) || { date: new Date(play.t).toISOString(), kind: 'assessment', source: 'station', skills: {}, raw: { records: [] } };
                    const skill = session.skills[play.l] ||= { correct: 0, total: 0 }; skill.total += 100; skill.correct += play.pct || 0;
                    session.raw.records.push(play); days.set(day, session);
                }
                const played = [...new Set(log.map(play => `${play.l}.${play.v}`))];
                return { level: null, plan: child.intervention || (played.length ? { goals: played.map(key => ({ prefix: key })) } : null), sessions: [...days.values()] };
            } },
        { id: 'articulation', logo: '../../speech-sound-arctic-/icons/icon-192.png', name: 'تدريب النطق', color: '#e11d48', key: 'articulation-children-v1', url: '../../speech-sound-arctic-/',
            // The goal file reads the plan engine's patterns, so the engine runs first.
            goals: ['../../speech-sound-arctic-/assets/therapy.js', '../../speech-sound-arctic-/assets/intervention-goals.js'],
            skills: { syllables: 'المقاطع', words: 'الكلمات', phrases: 'العبارات', sentences: 'الجمل', stories: 'القصص', approaches: 'المناهج' },
            sources: { syllables: 'المقاطع', words: 'الكلمات', phrases: 'العبارات', sentences: 'الجمل', stories: 'القصص', approaches: 'المناهج' },
            // The app keeps a summary with each child (its assets/clinic.js): the therapist-graded sessions by part, and
            // every sound by level for the table below. Home practice is shown apart and never counts here.
            read: child => ({ level: null, plan: child.intervention || null, sessions: (child.summary?.sessions || []).map(s => ({ date: s.date, kind: 'assessment', source: s.part, skills: { [s.part]: { correct: s.percent ?? 0, total: 100 } }, raw: s })) }),
            table: account => articulationTable(account) },
        { id: 'english-artic', logo: '../../English-speech-artic/icons/icon-192.png', name: 'Speech Sounds', color: '#0284c7', key: 'english-artic-children-v1', url: '../../English-speech-artic/',
            // English articulation (General American): the same plan engine and summary as تدريب النطق, sounds by id (p, th, s+C…).
            goals: ['../../English-speech-artic/assets/therapy.js', '../../English-speech-artic/assets/intervention-goals.js'],
            skills: { syllables: 'Syllables', words: 'Words', phrases: 'Phrases', sentences: 'Sentences', stories: 'Stories', approaches: 'Approaches' },
            sources: { syllables: 'Syllables', words: 'Words', phrases: 'Phrases', sentences: 'Sentences', stories: 'Stories', approaches: 'Approaches' },
            read: child => ({ level: null, plan: child.intervention || null, sessions: (child.summary?.sessions || []).map(s => ({ date: s.date, kind: 'assessment', source: s.part, skills: { [s.part]: { correct: s.percent ?? 0, total: 100 } }, raw: s })) }),
            table: account => articulationTable(account) },
        { id: 'bw', logo: '../../before-the-word/icons/icon-192.png', name: 'قبل الكلمة', color: '#2f7d8c', key: 'before-word-children-v1', url: '../../before-the-word/', goals: '../../before-the-word/assets/intervention-goals.js',
            // Prelinguistic skills: 16 sessions; sessions 1 and 16 are probe assessments (✓ 2, ◐ 1, ✗ 0).
            skills: { A: 'الانتباه', B: 'اتباع الإشارة', C: 'المشاركة', D: 'التقليد', E: 'تبادل الأدوار', F: 'الإشارات', G: 'الأصوات' },
            sources: { session: 'جلسة', assessment: 'تقييم' },
            table: account => sessionStrip(account.program, 'bw'),
            read: child => ({ level: null, plan: child.bw?.intervention || null, program: { sessions: child.bw?.sessions || {}, checks: child.bw?.checks || {} },
                sessions: Object.values(child.bw?.sessions || {}).filter(s => s.date && !s.skipped).map(s => {
                    const skills = {};
                    if (s.probes) for (const [id, v] of Object.entries(s.probes)) { const k = skills[id[0]] ||= { correct: 0, total: 0 }; k.correct += v; k.total += 2; }
                    for (const b of s.blocks || []) { const k = skills[b.skill] ||= { correct: 0, total: 0 }; for (const v of b.trials || []) { k.correct += v; k.total += 2; } }
                    return { date: s.date, kind: s.probes ? 'assessment' : 'session', source: s.probes ? 'assessment' : 'session', skills, raw: s };
                }) }) },
        { id: 'fluency', logo: '../../fluency-flow/assets/icons/icon-192.png', name: 'كلام وطلاقة', color: '#3d7a6a', key: 'fluency-children-v1', url: '../../fluency-flow/kids.html', goals: '../../fluency-flow/assets/kids/intervention-goals.js',
            // Young children's mode: 16 sessions of smooth-speech games (✓ 2, ◐ 1, ✗ 0) and the parents' daily 0–9 rating.
            skills: { B: 'التنفس', T: 'كلام السلحفاة', O: 'البداية السهلة', P: 'كلام سلس بالصور' },
            sources: { session: 'جلسة', assessment: 'تقييم' },
            table: account => sessionStrip(account.program, 'ff'),
            read: child => ({ level: null, plan: child.ff?.intervention || null, program: { sessions: child.ff?.sessions || {}, checks: child.ff?.checks || {} },
                sessions: Object.values(child.ff?.sessions || {}).filter(s => s.date && !s.skipped).map(s => {
                    const skills = {};
                    for (const b of s.blocks || []) { const k = skills[b.skill] ||= { correct: 0, total: 0 }; for (const v of b.trials || []) { k.correct += v; k.total += 2; } }
                    return { date: s.date, kind: s.test ? 'assessment' : 'session', source: s.test ? 'assessment' : 'session', skills, raw: s };
                }) }) },
        { id: 'songs', logo: '../../songs-builder/assets/icons/icon-192.png', name: 'يلا نغني', color: '#c026d3', key: 'songs-children-v1', url: '../../songs-builder/', goals: '../../songs-builder/assets/intervention-goals.js',
            // Songs with picture cards. Where the song stops for a word, the word counts as right when the child gave it without
            // a hint, with the card or aloud. Listening without stops is a session, not a test.
            skills: { tap: 'الكلمة بالبطاقة', said: 'الكلمة بصوته' },
            sources: { words: 'إكمال الكلمة', sing: 'الأغنية' },
            lines: [['متابعة الأغنية', '#2f7fd6', s => s.raw.watched ?? null], ['الكلمة بالبطاقة', '#b7791f', s => percentOf(s.skills.tap)], ['الكلمة بصوته', '#c026d3', s => percentOf(s.skills.said)]],
            table: account => progressChart(account),
            read: child => ({ level: null, plan: child.intervention || null, sessions: (child.sessions || []).map(s => {
                const skills = {}, words = s.records || [];
                for (const r of words) { const k = skills[r.how === 'said' ? 'said' : 'tap'] ||= { correct: 0, total: 0 }; k.total++; if (r.outcome === 'independent') k.correct++; }
                return { date: s.date, kind: words.length ? 'assessment' : 'practice', source: words.length ? 'words' : 'sing', by: s.by, skills, raw: s };
            }) }) },
        { id: 'naming', logo: '../../whats-my-name/assets/icons/icon-192.png', name: 'ما اسمي؟', color: '#6745ab', key: 'naming-children-v1', url: '../../whats-my-name/', goals: '../../whats-my-name/assets/intervention-goals.js',
            // The name of a picture through its clues. In practice the therapist marks how the name came; the clue answers are counted
            // by the app (right at the first try). The test has no clues: named, or known without its name.
            skills: { alone: 'يسمّي وحده', helped: 'الاسم مع التلميحات', clues: 'جواب التلميح', known: 'يعرف الصورة' },
            sources: { road: 'الطريق', practice: 'تدريب', test: 'اختبار' },
            lines: [['يسمّي وحده', '#2f5fb3', s => percentOf(s.skills.alone)], ['الاسم مع التلميحات', '#1a7f4b', s => percentOf(s.skills.helped)], ['جواب التلميح', '#c2478a', s => percentOf(s.skills.clues)]],
            table: account => progressChart(account),
            read: child => ({ level: child.level, plan: child.intervention || null, sessions: (child.sessions || []).filter(s => s.records?.length).map(s => {
                const skills = {}, add = (id, right) => { const k = skills[id] ||= { correct: 0, total: 0 }; k.total++; if (right) k.correct++; };
                for (const r of s.records) {
                    if (r.how || r.result) add('alone', r.how === 'alone' || r.result === 1);
                    if (r.how) add('helped', r.how !== 'together'); if (r.result) add('known', r.result < 3);
                    for (const [, missed] of r.clues || []) add('clues', !missed);
                }
                return { date: s.date, kind: 'assessment', source: s.mode, by: s.by, skills, raw: s };
            }) }) },
    ];
    // Progress by date for an app with `lines` (name, colour, one session → 0–100 or null): the last 12 sessions of the
    // chosen period, one line each, with the dashed 80% line. The PDF draws the same data (progressDrawing).
    const percentOf = skill => skill?.total ? Math.round(skill.correct / skill.total * 100) : null;
    const progressOf = account => { const list = account.sessions.filter(inPeriod).slice(-12); return { list, rows: list.length ? (account.app.lines || []).map(([name, color, value]) => ({ name, color, values: list.map(value) })) : [] }; };
    const latest = row => row.values.filter(v => v != null).at(-1);
    function progressChart(account) {
        const { list, rows } = progressOf(account); if (!list.length) return '';
        const W = 640, H = 260, L = 62, R = 32, T = 16, B = 42, x = i => list.length < 2 ? (L + W - R) / 2 : L + i * (W - L - R) / (list.length - 1), y = v => T + (100 - v) * (H - T - B) / 100, day = s => date(s.date).slice(0, 5), every = Math.ceil(list.length / 6);
        const grid = [0, 20, 40, 60, 80, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"${v === 80 ? ' data-goal' : ''}/><text x="${L - 8}" y="${y(v)}" dominant-baseline="central" text-anchor="end"${v === 80 ? ' data-goal' : ''}>${v}%</text>`).join('');
        const days = list.map((s, i) => i % every && i !== list.length - 1 ? '' : `<text x="${x(i)}" y="${H - 10}" text-anchor="middle">${day(s)}</text>`).join('');
        const lines = rows.map(row => { const points = row.values.map((v, i) => v == null ? null : [x(i).toFixed(1), y(v).toFixed(1)]).filter(Boolean); return `<g style="--line:${row.color}">${points.length > 1 ? `<path d="M${points.map(p => p.join(' ')).join('L')}"/>` : ''}${points.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5"/>`).join('')}</g>`; }).join('');
        return `<figure class="dash-progress"><h4 class="dash-sub">التقدم حسب التاريخ</h4><svg viewBox="0 0 ${W} ${H}" dir="ltr" aria-hidden="true">${grid}${days}${lines}</svg>
            <figcaption>${rows.map(row => `<span><i style="--line:${row.color}"></i>${row.name} <b dir="ltr">${latest(row) == null ? '—' : latest(row) + '%'}</b></span>`).join('')}<span><i data-goal></i>هدف <b dir="ltr">80%</b></span></figcaption>
            <div class="dash-sr"><table><caption>التقدم حسب التاريخ</caption><tr><th>التاريخ</th>${rows.map(row => `<th>${row.name}</th>`).join('')}</tr>${list.map((s, i) => `<tr><td>${date(s.date)}</td>${rows.map(row => `<td>${row.values[i] == null ? 'لم يُقس' : row.values[i] + '%'}</td>`).join('')}</tr>`).join('')}</table></div></figure>`;
    }
    // The same chart on a PDF page's canvas: left/top/width/height of the plot in pixels.
    function progressDrawing(c, text, account, left, top, width, height) {
        const { list, rows } = progressOf(account), x = i => list.length < 2 ? left + width / 2 : left + i * width / (list.length - 1), y = v => top + (100 - v) * height / 100, every = Math.ceil(list.length / 6);
        for (const v of [0, 20, 40, 60, 80, 100]) { c.strokeStyle = v === 80 ? '#64748b' : '#e2e8f0'; c.lineWidth = v === 80 ? 3 : 2; c.setLineDash(v === 80 ? [14, 10] : []); c.beginPath(); c.moveTo(left, y(v)); c.lineTo(left + width, y(v)); c.stroke(); text(`${v}%`, left - 14, y(v), 19, '#587082', 'right', v === 80 ? 800 : 600); }
        c.setLineDash([]); list.forEach((s, i) => { if (!(i % every) || i === list.length - 1) text(date(s.date).slice(0, 5), x(i), top + height + 30, 19, '#587082', 'center', 600); });
        for (const row of rows) {
            c.strokeStyle = c.fillStyle = row.color; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); let started = false;
            row.values.forEach((v, i) => { if (v == null) return; if (started) c.lineTo(x(i), y(v)); else c.moveTo(x(i), y(v)); started = true; }); c.stroke();
            row.values.forEach((v, i) => { if (v == null) return; c.fillStyle = row.color; c.beginPath(); c.arc(x(i), y(v), 9, 0, 7); c.fill(); });
        }
        let right = left + width;
        for (const row of rows) { const label = `${row.name} ${latest(row) == null ? '—' : `\u2066${latest(row)}%\u2069`}`; c.fillStyle = row.color; c.beginPath(); c.arc(right - 10, top + height + 74, 9, 0, 7); c.fill(); text(label, right - 30, top + height + 74, 21, '#18394b', 'right', 700); right -= c.measureText(label).width + 70; }
    }
    // تدريب النطق: each sound by level as a colour grid (green reached 80% twice, gold working, dash not practised),
    // the latest test, the error patterns and home practice, from the app's own summary of the child.
    const ARTIC_LEVELS = [['syllables', 'مقاطع'], ['words', 'كلمات'], ['phrases', 'عبارات'], ['sentences', 'جمل'], ['stories', 'قصص']];
    function articulationTable(account) {
        const s = account.child?.summary; if (!s) return '';
        const letters = Object.keys(s.sounds || {}).filter(letter => ARTIC_LEVELS.some(([part]) => s.sounds[letter][part]));
        const cell = c => !c ? '<td data-state="none">—</td>' : `<td data-state="${c.reached ? 'done' : 'now'}"><b dir="ltr">${c.percent ?? '—'}%</b><small>${c.sessions} ${c.sessions === 1 ? 'جلسة' : 'جلسات'}</small></td>`;
        const table = letters.length ? `<div class="dash-artic-wrap"><table class="dash-artic"><thead><tr><th scope="col">الصوت</th>${ARTIC_LEVELS.map(([, name]) => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${letters.map(letter => `<tr><th scope="row">${esc(letter)}</th>${ARTIC_LEVELS.map(([part]) => cell(s.sounds[letter][part])).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="dash-note">لا توجد جلسات مصحّحة بعد.</p>';
        const test = s.test ? `<p class="dash-artic-line">آخر اختبار نطق ${date(s.test.date)}${s.test.percent != null ? ` · <b dir="ltr">${s.test.percent}%</b>` : ''}${s.test.errors?.length ? ` · يحتاج تدريباً: <span class="dash-artic-letters">${s.test.errors.map(esc).join(' ')}</span>` : ''}</p>` : '';
        const patterns = Object.values(s.patterns || {}).map(p => `<span class="dash-artic-pattern" data-state="${p.reached ? 'done' : 'now'}">${esc(p.name)} <b dir="ltr">${p.percent ?? '—'}%</b></span>`).join('');
        const home = s.home?.sessions ? `<p class="dash-artic-line">تدريب البيت (لا يدخل في النسب): ${s.home.sessions} ${s.home.sessions === 1 ? 'جلسة' : 'جلسات'} · صح ${s.home.right} · مرة ثانية ${s.home.again}${s.home.last ? ` · آخرها ${date(s.home.last)}` : ''}</p>` : '';
        return `<h4 class="dash-sub">الأصوات والمستويات</h4>${test}${table}${patterns ? `<div class="dash-artic-patterns">${patterns}</div>` : ''}${home}`;
    }
    // The two sound apps keep sessions per app (child.soundApps[app]); only tests have right/wrong answers.
    function soundRead(child, app) {
        const own = child.soundApps?.[app] || {};
        return { level: child.level, plan: own.intervention || null, roadmap: own.details?.road || null,
            sessions: (own.sessions || []).filter(s => !s.partial).map(s => ({ date: s.date, kind: s.kind, source: s.skill,
                skills: s.kind === 'assessment' ? { [s.skill]: { correct: s.records.filter(r => r.correct).length, total: s.records.length } } : {}, raw: s })) };
    }

    // An app shown by its logo, ringed in its colour. Screen readers hear the name; a press shows it in a small bubble.
    const badge = (app, size = 'm') => `<span class="dash-logo" data-size="${size}" style="--app:${app.color}" data-name="${app.name}"><img src="${app.logo}" alt="" decoding="async"><span class="dash-sr">${app.name}</span></span>`;
    let tipTimer = 0;
    function showTip(target) {
        const name = target?.dataset.name; if (!name) return;
        let tip = document.getElementById('dash-tip');
        if (!tip) { tip = document.createElement('div'); tip.id = 'dash-tip'; tip.className = 'dash-tip'; tip.setAttribute('aria-hidden', 'true'); document.body.append(tip); }
        tip.textContent = name; tip.style.setProperty('--app', getComputedStyle(target).getPropertyValue('--app'));
        const r = target.getBoundingClientRect(); tip.style.left = `${r.left + r.width / 2}px`; tip.style.top = `${r.top - 8}px`; tip.dataset.show = '';
        clearTimeout(tipTimer); tipTimer = setTimeout(() => delete tip.dataset.show, 1400);
    }
    document.addEventListener('pointerdown', event => showTip(event.target.closest?.('.dash-logo')), { passive: true });
    document.addEventListener('focusin', event => showTip(event.target.querySelector?.(':scope > .dash-logo')));

    // ---- Reading every app ----
    const normalizeName = name => String(name || '').normalize('NFKC').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
    const LINKS_KEY = 'speech-dashboard-links-v1', LOCK_KEY = 'speech-dashboard-therapist', IMPORTS_KEY = 'speech-dashboard-imports-v1', DEVICE_KEY = 'speech-device-id-v1';
    const store = { get: (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }, set: (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } } };
    // كلمة can also be played in English (2026-12-31): its English sessions, plan and road are shown as a report of their own.
    const twin = {};
    const english = app => twin[app.id] ||= { ...app, name: `${app.name} بالإنكليزية`, twin: true };
    function readAll(app, child) {
        const out = [{ app, child, tag: '', read: app.read(child) }], mine = app.id === 'voc' ? (child.sessions || []).filter(s => s.lang === 'en') : [];
        if (mine.length || child.en?.roadmap?.list?.length) {
            const own = { ...child, sessions: mine.map(({ lang, ...rest }) => rest), intervention: child.en?.intervention || null, roadmap: child.en?.roadmap || null };
            if (!out[0].read.sessions.length && !(child.roadmap?.list || []).length) out.length = 0; // only English so far
            out.push({ app: english(app), child: own, tag: ':en', read: app.read(own) });
        }
        for (const { read } of out) read.sessions = read.sessions.filter(s => s.date).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
        return out;
    }
    function accounts() {
        const out = [];
        for (const app of APPS) {
            const data = store.get(app.key, null);
            for (const child of data?.children || []) {
                if (!child?.id || child.role === 'admin' || data.deletedChildren?.[child.id]) continue;
                let all; try { all = readAll(app, child); } catch { continue; }
                for (const one of all) out.push({ ref: `${app.id}:${child.id}${one.tag}`, app: one.app, id: child.id, name: child.name || 'بدون اسم', created: child.created, child: one.child, from: null, ...one.read });
            }
        }
        // Progress from other devices' child files; this device's own files are already shown above.
        const here = (() => { try { return localStorage.getItem(DEVICE_KEY); } catch { return null; } })();
        for (const { file } of imports()) {
            if (file.device === here) continue;
            for (const entry of file.accounts) {
                const app = APPS.find(item => item.id === entry.app), child = entry.child; if (!app) continue;
                let all; try { all = readAll(app, child); } catch { continue; }
                for (const one of all) out.push({ ref: `file:${file.device}:${app.id}:${child.id}${one.tag}`, app: one.app, id: child.id, name: child.name || file.child.name, created: child.created, child: one.child, from: { ...file.recorder, exported: file.exported, device: file.device }, ...one.read });
            }
        }
        return out;
    }
    // ---- «ملف الطفل» files ----
    const ROLES = { therapist: 'المعالج', parents: 'الأهل', other: 'معالج آخر' };
    const sourceLabel = from => from ? [ROLES[from.role] || 'جهاز آخر', from.name].filter(Boolean).join(' · ') : 'هذا الجهاز';
    const imports = () => store.get(IMPORTS_KEY, []).filter(entry => entry?.file?.format === 'speech-child-file');
    const validSection = section => section && typeof section.title === 'string' && Array.isArray(section.items) && section.items.every(item => item && typeof item.label === 'string' && typeof item.value === 'string');
    function checkFile(file) {
        if (file?.format !== 'speech-child-file' || file.version !== 1) throw Error('ليس ملف طفل من التطبيقات.');
        if (typeof file.device !== 'string' || !file.device || typeof file.child?.name !== 'string' || !file.child.name.trim() || Number.isNaN(Date.parse(file.exported))) throw Error('ملف الطفل غير مكتمل.');
        if (!Array.isArray(file.accounts) || !file.accounts.every(entry => entry && typeof entry.app === 'string' && entry.child && typeof entry.child.id === 'string')) throw Error('بيانات التطبيقات في الملف غير صالحة.');
        if (!Array.isArray(file.assessments) || !file.assessments.every(a => a && typeof a.form === 'string' && typeof a.title === 'string' && Array.isArray(a.sections) && a.sections.every(validSection))) throw Error('بيانات التقييم في الملف غير صالحة.');
        file.recorder = { role: ROLES[file.recorder?.role] ? file.recorder.role : 'other', name: String(file.recorder?.name || '').slice(0, 60) };
        return file;
    }
    // One entry per device, child and kind (apps, or one assessment form and date): a newer file replaces it.
    const fileId = file => [file.device, normalizeName(file.child.name), file.accounts.length ? 'apps' : file.assessments.map(a => `${a.form}@${a.date || ''}`).join(',')].join('|');
    async function importFiles(list) {
        const saved = imports(), notes = [];
        for (const input of list) {
            try {
                if (input.size > 8e6) throw Error('الملف كبير جداً.');
                const file = checkFile(JSON.parse(await input.text())), id = fileId(file), old = saved.findIndex(entry => entry.id === id);
                if (old >= 0 && Date.parse(saved[old].file.exported) > Date.parse(file.exported)) { notes.push(`${file.child.name}: لدينا ملف أحدث من نفس الجهاز.`); continue; }
                const entry = { id, received: new Date().toISOString(), file };
                if (old >= 0) saved[old] = entry; else saved.push(entry);
                notes.push(`${file.child.name}: ${old >= 0 ? 'حُدّث' : 'أضيف'} (${sourceLabel(file.recorder)}).`);
            } catch (error) { notes.push(`${input.name}: ${error instanceof SyntaxError ? 'ليس ملف طفل.' : error.message}`); }
        }
        if (!store.set(IMPORTS_KEY, saved)) notes.push('تعذّر الحفظ: مساحة التخزين على هذا الجهاز ممتلئة.');
        return notes;
    }
    function removeImport(id) { store.set(IMPORTS_KEY, imports().filter(entry => entry.id !== id)); }
    // ---- The clinic's online database ----
    const cloud = { user: null, children: [], assessments: new Map(), records: new Map(), devices: [], error: '', busy: false };
    async function refreshCloud() {
        const C = window.SpeechCloud; if (!C || !cloud.user) return;
        cloud.busy = true; cloud.error = '';
        try {
            const list = await C.children(), [all, recs, devs] = await Promise.all([Promise.all(list.map(child => C.assessments(child.id).catch(() => []))), Promise.all(list.map(child => C.records(child.id).catch(() => []))), C.devices().catch(() => [])]);
            cloud.children = list; cloud.assessments = new Map(list.map((child, index) => [child.id, all[index]])); cloud.records = new Map(list.map((child, index) => [child.id, recs[index]])); cloud.devices = devs;
        } catch (error) { cloud.error = C.explain(error); }
        cloud.busy = false; if (isOpen()) route();
    }
    // Assessments from imported files, each with its child's name and its source.
    const assessments = () => imports().flatMap(({ file }) => file.assessments.map((a, index) => ({ ...a, ref: `${fileId(file)}#${index}`, name: a.child?.name || file.child.name, from: { ...file.recorder, exported: file.exported } })));
    // One child = accounts with the same name, plus accounts the therapist linked by hand.
    const sessionKey = item => item && typeof item === 'object' ? String(item.id ?? item.started ?? item.startedAt ?? item.date ?? item.at ?? '') : '';
    const whoDid = (session, account) => session.by || account.from?.role || 'therapist';
    function children() {
        const list = accounts(), links = store.get(LINKS_KEY, {}), groups = new Map();
        const root = ref => { const seen = new Set(); while (links[ref] && !seen.has(ref)) { seen.add(ref); ref = links[ref]; } return ref; };
        const byName = new Map();
        for (const account of list) { const key = normalizeName(account.name); if (!byName.has(key)) byName.set(key, account.ref); }
        for (const account of list) {
            const anchor = links[account.ref] ? root(account.ref) : byName.get(normalizeName(account.name));
            const group = groups.get(anchor) || { key: anchor, accounts: [] };
            group.accounts.push(account); groups.set(anchor, group);
        }
        // Assessments join the child with the same name; a child with only an assessment gets their own card.
        for (const a of assessments()) {
            const named = [...groups.values()].find(group => group.accounts.some(account => normalizeName(account.name) === normalizeName(a.name)));
            const group = named || groups.get(`assess:${normalizeName(a.name)}`) || { key: `assess:${normalizeName(a.name)}`, accounts: [], name: a.name };
            (group.assessments ||= []).push(a); groups.set(group.key, group);
        }
        // Children in the clinic's database: joined to the board with the same name, or a board of their own.
        for (const child of cloud.children) {
            const named = [...groups.values()].find(group => !group.cloud && (group.accounts.some(account => normalizeName(account.name) === normalizeName(child.name)) || normalizeName(group.name) === normalizeName(child.name)));
            const group = named || { key: `cloud:${child.id}`, accounts: [], name: child.name };
            group.cloud = child; group.name = child.name;
            // Progress the apps sent from other devices (this computer's own apps are already shown above).
            for (const rec of cloud.records.get(child.id) || []) {
                const app = APPS.find(item => item.id === rec.app); if (!app || rec.device === cloud.user?.uid) continue;
                let all; try { all = readAll(app, rec.child); } catch { continue; }
                // Who did each session: the app marks sessions done with the therapist mode open (speech-sync _by).
                const by = rec.child?._by || {}; for (const one of all) for (const x of one.read.sessions) x.by = by[sessionKey(x.raw)] || null;
                for (const one of all) group.accounts.push({ ref: `cloud:${child.id}:${rec.id}${one.tag}`, app: one.app, id: rec.child.id, name: child.name, created: rec.child.created, child: one.child, from: { role: rec.role, name: rec.label, exported: rec.updated }, ...one.read });
            }
            for (const a of cloud.assessments.get(child.id) || []) (group.assessments ||= []).push({ ...a, ref: `cloud:${child.id}:${a.id}`, name: child.name, from: { role: 'therapist', name: a.examiner || '', exported: a.saved } });
            groups.set(group.key, group);
        }
        return [...groups.values()].map(group => ({ ...group, assessments: group.assessments || [], name: group.cloud?.name || group.accounts[0]?.name || group.name,
            last: Math.max(0, ...group.accounts.flatMap(a => a.sessions.map(s => Date.parse(s.date) || 0)), ...(group.assessments || []).map(a => Date.parse(a.date) || 0)) }))
            .sort((a, b) => b.last - a.last || a.name.localeCompare(b.name, 'ar'));
    }
    function link(ref, toRef) { const links = store.get(LINKS_KEY, {}); links[ref] = toRef; store.set(LINKS_KEY, links); }
    function unlink(ref) { const links = store.get(LINKS_KEY, {}); delete links[ref]; for (const [from, to] of Object.entries(links)) if (to === ref) delete links[from]; links[ref] = ref; store.set(LINKS_KEY, links); }

    // ---- Goal banks: each app's own intervention-goals.js, loaded on demand (needs the app online once) ----
    const goalBanks = new Map();
    function goalBank(app) {
        // `goals` is one file, or several run together (e.g. a lessons file and the goal file that reads it).
        if (!goalBanks.has(app.id)) goalBanks.set(app.id, Promise.all([].concat(app.goals).map(url => fetch(url).then(response => response.ok ? response.text() : Promise.reject()))).then(parts => parts.join(';\n'))
            .then(code => { const sandbox = {}; new Function('globalThis', 'window', 'self', 'module', code)(sandbox, sandbox, sandbox, undefined); return sandbox.InterventionGoals || null; })
            .catch(() => null));
        return goalBanks.get(app.id);
    }
    // A goal's value: the therapist's rating when newer than the last measured session, else the app's estimate.
    function goalStates(bank, plan, child) {
        if (!bank || !plan?.goals?.length) return null;
        if (bank.migrate) plan = { ...plan, goals: bank.migrate(plan.goals).goals }; // goals with older names
        if (plan.goals.some(goal => goal.prefix)) plan = { ...plan, goals: plan.goals.flatMap(goal => goal.prefix ? bank.GOALS.flatMap(long => long.short).filter(item => item.id.startsWith(goal.prefix + '.')).map(item => ({ id: item.id })) : [goal]) };
        let estimates = {}; try { estimates = bank.estimate?.(child) || {}; } catch {}
        const rows = plan.goals.filter(goal => bank.short(goal.id)).map(goal => {
            const est = estimates[goal.id], manualAt = goal.history?.at?.(-1)?.date;
            const manualFirst = goal.rating != null && (!est?.last || (manualAt && manualAt >= est.last));
            const percent = manualFirst ? goal.rating : est?.percent ?? goal.rating ?? null;
            const achieved = goal.achieved || est?.achieved || null;
            return { id: goal.id, text: bank.short(goal.id).text, long: bank.short(goal.id).long?.title, percent, achieved, by: manualFirst ? 'therapist' : est ? 'app' : null };
        });
        const done = rows.filter(row => row.achieved), working = rows.filter(row => !row.achieved);
        const suggested = (bank.suggest?.(plan.goals.map(goal => goal.id), done.map(row => row.id)) || []).map(id => ({ id, text: bank.short(id)?.text || id }));
        return { done, working, suggested, percent: rows.length ? Math.round(sum(rows, 'percent') / rows.length) : 0 };
    }

    // ---- Periods and totals ----
    const PERIODS = { all: ['الكل', Infinity], quarter: ['٣ أشهر', 92], month: ['٣٠ يوماً', 30], week: ['٧ أيام', 7] };
    let period = 'all';
    const inPeriod = session => PERIODS[period][1] === Infinity || Date.now() - Date.parse(session.date) <= PERIODS[period][1] * 864e5;
    function totals(account) {
        const sessions = account.sessions.filter(inPeriod), tests = sessions.filter(s => s.kind === 'assessment');
        const skills = Object.fromEntries(Object.keys(account.app.skills).map(id => { const parts = tests.map(s => s.skills[id]).filter(Boolean); const total = sum(parts, 'total'); return [id, { correct: sum(parts, 'correct'), total, percent: total ? Math.round(sum(parts, 'correct') / total * 100) : null }]; }));
        return { sessions: sessions.length, tests: tests.length, skills, last: sessions.at(-1)?.date || null, recent: tests.slice(-6).reverse() };
    }
    const date = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB').format(d); };
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const scoreOf = session => { const parts = Object.values(session.skills); const total = sum(parts, 'total'); return total ? Math.round(sum(parts, 'correct') / total * 100) : null; };

    // ---- Screens ----
    const $ = selector => document.querySelector(selector);
    const isOpen = () => { try { return localStorage.getItem(LOCK_KEY) === 'on'; } catch { return false; } };
    function setOpen(on) { try { on ? localStorage.setItem(LOCK_KEY, 'on') : localStorage.removeItem(LOCK_KEY); } catch {} route(); }
    let current = null, view = 'all';
    function route() {
        const open = isOpen();
        $('#dash-gate').hidden = open; $('#dash-lock').hidden = !open; $('#dash-cloud').hidden = !open || !window.SpeechCloud;
        $('#dash-list').hidden = !open || !!current; $('#dash-child').hidden = !open || !current;
        if (!open) { $('#dash-gate input').value = ''; $('#dash-gate input').focus(); return; }
        if (current) renderChild(); else renderList();
    }
    // ---- The children list: built for 100+ children. It opens on «يحتاج انتباهك», not on everyone. ----
    let filter = 'attention';
    const DAY = 864e5;
    function statusOf(child) {
        const now = Date.now(), idle = child.last ? Math.floor((now - child.last) / DAY) : null;
        const until = child.cloud?.until ? Date.parse(child.cloud.until) : null;
        const tests = child.accounts.flatMap(a => a.sessions.filter(s => s.kind === 'assessment'));
        const parts = tests.flatMap(s => Object.values(s.skills)), total = sum(parts, 'total');
        const avg = total ? Math.round(sum(parts, 'correct') / total * 100) : null;
        const flags = [];
        if (until != null && until < now) flags.push({ rank: 0, tone: 'clay', text: 'انتهى الحساب' });
        if (idle != null && idle >= 7) flags.push({ rank: 1, tone: 'clay', text: `لم يتدرّب منذ ${idle} يوماً`, idle });
        if (until != null && until >= now && until - now <= 14 * DAY) flags.push({ rank: 2, tone: 'amber', text: `ينتهي بعد ${Math.ceil((until - now) / DAY)} أيام` });
        if (child.cloud && until == null) flags.push({ rank: 3, tone: 'amber', text: 'الحساب بلا مدة' });
        if (avg != null && avg >= 80) flags.push({ rank: 4, tone: 'sage', text: 'وصل إلى 80%: هدف جديد؟' });
        return { idle, avg, flags, active: idle != null && idle < 7, expiring: flags.some(f => f.rank === 0 || f.rank === 2), inactive: flags.some(f => f.rank === 1) };
    }
    const FILTERS = { attention: ['يحتاج انتباهك', c => c.status.flags.length], active: ['نشط هذا الأسبوع', c => c.status.active], inactive: ['لم يتدرّب منذ 7 أيام', c => c.status.inactive], expiring: ['ينتهي حسابه', c => c.status.expiring], all: ['الكل', () => true] };
    // Per-app numbers for the list: each app's average on tests, and its sessions.
    function appStats(child) {
        const byApp = new Map(); for (const a of child.accounts) { const list = byApp.get(a.app.id) || []; list.push(a); byApp.set(a.app.id, list); }
        return [...byApp.values()].map(list => {
            const tests = list.flatMap(a => a.sessions.filter(x => x.kind === 'assessment')), parts = tests.flatMap(x => Object.values(x.skills)), total = sum(parts, 'total');
            return { app: list[0].app, sessions: list.reduce((n, a) => n + a.sessions.length, 0), pct: total ? Math.round(sum(parts, 'correct') / total * 100) : null };
        });
    }
    // Rows with several apps show one app at a time and move to the next every 3 seconds (paused on hover or focus,
    // and still when the device asks for reduced motion).
    let tickerTimer = null;
    function startTickers() {
        // One timer for the page: the list re-renders often, so restarting it here would keep it from ever firing.
        if (tickerTimer || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        tickerTimer = setInterval(() => {
            if (!document.getElementById('dash-children')?.isConnected || $('#dash-list').hidden) return;
            document.querySelectorAll('.dash-ticker:not([data-count="0"]):not([data-count="1"])').forEach(ticker => {
                if (ticker.closest('.dash-row:hover, .dash-row:focus-visible')) return;
                const ticks = [...ticker.querySelectorAll('.dash-tick')], on = ticks.findIndex(t => !t.hasAttribute('data-off'));
                const next = (on + 1) % ticks.length;
                ticks[on].setAttribute('data-off', ''); ticks[on].dataset.leaving = '';
                setTimeout(() => delete ticks[on].dataset.leaving, 400);
                ticks[next].removeAttribute('data-off');
            });
        }, 3000);
    }
    function renderList() {
        const raw = $('#dash-search').value.trim(), query = normalizeName(raw), digits = raw.replace(/\D/g, '');
        const all = children().map(child => ({ ...child, status: statusOf(child) }));
        const found = all.filter(child => !raw || normalizeName(child.name).includes(query) || (digits.length >= 2 && String(child.cloud?.code || '').includes(digits)));
        if (filter === 'attention' && !all.some(FILTERS.attention[1])) filter = 'all';
        const list = (raw ? found : found.filter(FILTERS[filter][1])).sort((a, b) => filter === 'attention' && !raw
            ? (a.status.flags[0]?.rank ?? 9) - (b.status.flags[0]?.rank ?? 9) || (b.status.flags[0]?.idle || 0) - (a.status.flags[0]?.idle || 0) : 0);
        $('#dash-count').textContent = `${all.length} طفل`;
        let tabs = $('#dash-filters');
        if (!tabs) { tabs = document.createElement('nav'); tabs.id = 'dash-filters'; tabs.className = 'dash-filters'; tabs.setAttribute('aria-label', 'تصفية الأطفال'); $('#dash-search').after(tabs); }
        tabs.hidden = !!raw;
        tabs.innerHTML = Object.entries(FILTERS).map(([id, [label, test]]) => `<button type="button" data-filter="${id}" aria-pressed="${filter === id}" data-tone="${id === 'inactive' || id === 'expiring' ? 'warn' : ''}">${label} <b>${all.filter(test).length}</b></button>`).join('');
        tabs.querySelectorAll('[data-filter]').forEach(button => { button.onclick = () => { filter = button.dataset.filter; renderList(); }; });
        const line = $('#dash-cloud-line'); line.hidden = !window.SpeechCloud; line.dataset.state = cloud.error ? 'error' : cloud.user ? 'on' : 'off';
        line.textContent = cloud.error || (cloud.user ? (cloud.busy ? 'جارٍ التحميل من قاعدة بيانات العيادة…' : `متصل بقاعدة بيانات العيادة · ${cloud.children.length} طفل محفوظ`) : 'سجّل الدخول بحساب العيادة (زر السحابة) لعرض ما حُفظ في قاعدة البيانات.');
        $('#dash-children').replaceChildren(...list.map((child, index) => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'dash-row'; button.setAttribute('role', 'listitem');
            button.style.animationDelay = `${Math.min(index, 12) * 30}ms`;
            const flag = child.status.flags[0], apps = appStats(child);
            button.innerHTML = `<span class="dash-row-name"><b>${esc(child.name)}</b><small>${child.cloud?.code ? `<bdi dir="ltr">${esc(window.SpeechCloud.formatCode(child.cloud.code))}</bdi> · ` : ''}${child.last ? 'آخر جلسة ' + date(child.last) : 'لا جلسات بعد'}</small></span>
                ${flag ? `<span class="dash-flag" data-tone="${flag.tone}">${esc(flag.text)}</span>` : '<span></span>'}
                <span class="dash-ticker" data-count="${apps.length}" aria-label="${esc(apps.map(x => `${x.app.name} ${x.pct == null ? 'لا اختبارات' : x.pct + '%'}`).join('، '))}">${apps.map((x, i) => `<span class="dash-tick" style="--app:${x.app.color}"${i ? ' data-off' : ''} aria-hidden="true">${badge(x.app, 's')}<span class="dash-tick-text"><b>${esc(x.app.name)}</b><small>${x.sessions} جلسة${apps.length > 1 ? ` · ${i + 1}/${apps.length}` : ''}</small></span><span class="dash-tick-bar"><i style="width:${x.pct ?? 0}%"></i><em></em></span><strong>${x.pct == null ? '—' : x.pct + '<small>%</small>'}</strong></span>`).join('') || `<span class="dash-tick"><span class="dash-tick-text"><small>${child.assessments.length ? 'تقييم فقط' : 'لا تطبيقات بعد'}</small></span></span>`}</span>`;
            button.onclick = () => { current = child.key; view = 'all'; route(); window.scrollTo(0, 0); };
            return button;
        }));
        startTickers();
        $('#dash-empty').hidden = !!list.length;
        // 2026-12-01: when each device last sent progress (from the records it uploaded); 3+ days shows in amber.
        const lastSync = id => { let last = ''; for (const list of cloud.records.values()) for (const r of list || []) if (r.device === id && String(r.updated || '') > last) last = r.updated; return last; };
        const devBox = $('#dash-devices'); devBox.hidden = !cloud.user;
        if (cloud.user) {
            devBox.innerHTML = `<summary>الأجهزة المرتبطة بالعيادة (${cloud.devices.length})</summary><ul>${cloud.devices.map(d => `<li><span><b>${esc(d.label || 'جهاز')}</b><small>${esc(ROLES[d.role] || '')} · ${d.all ? 'كل الأطفال' : `${(d.children || []).length} طفل`} · ${date(d.joined)}</small>${(() => { const last = lastSync(d.id); if (!last) return '<small class="dash-sync-old">لم يُزامن بعد</small>'; const days = Math.floor((Date.now() - Date.parse(last)) / 864e5); return `<small class="${days >= 3 ? 'dash-sync-old' : 'dash-sync-ok'}">آخر مزامنة: ${date(last)}${days >= 3 ? ` · منذ ${days} أيام` : ''}</small>`; })()}</span><button type="button" class="dash-icon" data-remove-device="${esc(d.id)}" aria-label="فصل ${esc(d.label || 'الجهاز')}" title="فصل الجهاز">${TRASH}</button></li>`).join('')}</ul>`;
            devBox.querySelectorAll('[data-remove-device]').forEach(button => twoTaps(button, async () => { await window.SpeechCloud.removeDevice(button.dataset.removeDevice); await refreshCloud(); }, 'اضغط مرة أخرى لفصل الجهاز'));
        }
        $('#dash-empty').textContent = !all.length ? 'لا يوجد أطفال بعد. اضغط + لإضافة طفل.' : raw ? 'لا يوجد اسم أو رقم مطابق.' : 'لا أحد في هذه القائمة الآن.';
    }
    const bar = (label, value, color, detail) => `<div class="dash-bar"><span class="dash-bar-label">${esc(label)}</span><span class="dash-bar-track"><i style="width:${value ?? 0}%;background:${color}"></i><em class="dash-goal-mark" title="معيار النجاح 80%"></em></span><b dir="ltr">${value == null ? '—' : value + '%'}</b>${detail ? `<small>${detail}</small>` : ''}</div>`;
    // The full report of one app, as the app itself shows it: the plan by long-term goal, every short goal with its
    // value against the 80% criterion (therapist rating 20/40/60/80 or the app's estimate), suggested next goals,
    // and every session with who did it. Read-only: ratings are changed inside the app (therapist mode).
    async function fullReport(account, child) {
        const t = totals(account), app = account.app, bank = await goalBank(app), goals = goalStates(bank, account.plan, account.child);
        const role = account.from?.role || 'therapist', who = ROLES[role] || 'المعالج';
        const meter = row => { const v = row.percent; return `<span class="dash-meter" aria-label="${v == null ? 'لم يُقيّم' : v + '%'}">${[20, 40, 60, 80].map(step => `<i data-on="${v != null && v >= step}"></i>`).join('')}</span>`; };
        const goalRow = (row, state) => `<li class="dash-goal" data-state="${state}"><span class="dash-goal-text">${esc(row.text)}${row.achieved ? `<small>تحقق ${date(row.achieved)}</small>` : row.by ? `<small>${row.by === 'app' ? 'تقدير التطبيق من الجلسات' : 'تقييم المعالج'}</small>` : ''}</span>${state === 'suggested' ? '<b class="dash-goal-tag">مقترح</b>' : `${meter(row)}<b>${row.percent == null ? '—' : row.percent + '%'}</b>`}</li>`;
        let plan = '';
        if (goals) {
            const groups = new Map();
            for (const [state, rows] of [['done', goals.done], ['working', goals.working], ['suggested', goals.suggested]]) for (const row of rows) {
                const long = bank.short(row.id)?.long; const key = long?.id || '—';
                const group = groups.get(key) || { title: long?.title || 'أهداف أخرى', text: long?.text || '', rows: [] }; group.rows.push([row, state]); groups.set(key, group);
            }
            plan = `<div class="dash-plan"><header><h4>خطة التدخل</h4><span class="dash-plan-pct"><b>${goals.percent}%</b> الإنجاز · ${goals.done.length} تحققت · ${goals.working.length} قيد العمل</span></header>
                <p class="dash-plan-rule">يتحقق الهدف عند 80% أو أكثر في 3 جلسات متتالية.</p>
                ${[...groups.values()].map(g => `<section class="dash-long"><h5>${esc(g.title)}</h5>${g.text ? `<p>${esc(g.text)}</p>` : ''}<ul>${g.rows.map(([row, state]) => goalRow(row, state)).join('')}</ul></section>`).join('')}</div>`;
        } else plan = account.plan?.goals?.length ? '<p class="dash-note">افتح التطبيق مرة مع الإنترنت لعرض أهدافه هنا.</p>' : '<p class="dash-note">لا توجد خطة تدخل بعد. تُبنى الخطة داخل التطبيق في وضع المعالج.</p>';
        const sessions = account.sessions.filter(inPeriod).slice().reverse();
        const history = sessions.length ? `<details class="dash-history"${sessions.length <= 8 ? ' open' : ''}><summary>كل الجلسات <small>(${sessions.length})</small></summary><table><thead><tr><th>التاريخ</th><th>النشاط</th><th>من</th><th>النتيجة</th></tr></thead><tbody>${sessions.map(x => `<tr><td>${date(x.date)}</td><td>${esc(app.sources[x.source] || (x.kind === 'assessment' ? 'اختبار' : 'تدريب'))}</td><td><span class="dash-who" data-role="${whoDid(x, account)}">${ROLES[whoDid(x, account)] || 'المعالج'}</span></td><td dir="ltr">${scoreOf(x) == null ? '—' : scoreOf(x) + '%'}</td></tr>`).join('')}</tbody></table></details>` : '';
        return `<section class="dash-app dash-full" style="--app:${app.color}"><header><h3 class="dash-app-title">${badge(app, 'l')}<span>تقرير ${esc(app.name)}</span></h3><span class="dash-source" data-from="${account.from ? role : 'here'}">${esc(sourceLabel(account.from))}</span>${account.level ? `<span class="dash-level" data-level="${account.level}">${LEVELS[account.level] || account.level}</span>` : ''}
            <button type="button" class="dash-pdf" data-app-pdf="${esc(account.ref)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6m-3-3 3 3 3-3"/></svg>PDF</button><a href="${app.url}" class="dash-open">فتح التطبيق</a></header>
            <div class="dash-stats"><div><strong>${t.sessions}</strong><span>جلسات</span></div><div><strong>${t.tests}</strong><span>اختبارات</span></div><div><strong>${t.last ? date(t.last) : '—'}</strong><span>آخر جلسة</span></div></div>
            ${Object.entries(app.skills).map(([id, label]) => bar(label, t.skills[id].percent, app.color, t.skills[id].total ? `<bdi dir="ltr">${t.skills[id].correct} / ${t.skills[id].total}</bdi>` : 'لم يُقيّم')).join('')}${app.table ? app.table(account) : ''}
            ${plan}${history}</section>`;
    }
    async function appSection(account) {
        const t = totals(account), app = account.app;
        const bank = await goalBank(app), goals = goalStates(bank, account.plan, account.child);
        const goalList = (state, title, rows, extra = row => row.percent == null ? 'لم يُقيّم' : `${row.percent}%${row.by === 'app' ? ' · تقدير' : ''}`) => rows.length ? `<div class="dash-goals" data-state="${state}"><h4>${title} <small>(${rows.length})</small></h4>${rows.map(row => `<p><span>${esc(row.text)}</span><b>${state === 'suggested' ? 'مقترح' : extra(row)}</b></p>`).join('')}</div>` : '';
        return `<section class="dash-app" style="--app:${app.color}"><header><h3 class="dash-app-title">${badge(app, 'l')}${app.twin ? `<span>${esc(app.name)}</span>` : ''}</h3><span class="dash-source" data-from="${account.from ? account.from.role : 'here'}">${esc(sourceLabel(account.from))}${account.from ? ' · ' + date(account.from.exported) : ''}</span>${account.level ? `<span class="dash-level" data-level="${account.level}">${LEVELS[account.level] || account.level}</span>` : ''}<a href="${app.url}" class="dash-open">فتح التطبيق</a></header>
            <div class="dash-stats"><div><strong>${t.sessions}</strong><span>جلسات</span></div><div><strong>${t.tests}</strong><span>اختبارات</span></div><div><strong>${t.last ? date(t.last) : '—'}</strong><span>آخر جلسة</span></div></div>
            ${Object.entries(app.skills).map(([id, label]) => bar(label, t.skills[id].percent, app.color, t.skills[id].total ? `<bdi dir="ltr">${t.skills[id].correct} / ${t.skills[id].total}</bdi>` : 'لم يُقيّم')).join('')}${app.table ? app.table(account) : ''}
            ${t.recent.length ? `<h4 class="dash-sub">آخر الاختبارات</h4><ul class="dash-recent">${t.recent.map(s => `<li><span>${date(s.date)}</span><span>${esc(app.sources[s.source] || 'اختبار')}</span><b dir="ltr">${scoreOf(s) ?? '—'}%</b></li>`).join('')}</ul>` : ''}
            ${goals ? `<h4 class="dash-sub">أهداف خطة التدخل · ${goals.percent}%</h4>${goalList('working', 'نعمل عليها الآن', goals.working)}${goalList('done', 'تحققت', goals.done)}${goalList('suggested', 'مقترحة', goals.suggested)}` : account.plan?.goals?.length ? '<p class="dash-note">افتح التطبيق مرة مع الإنترنت لعرض أهدافه هنا.</p>' : '<p class="dash-note">لا توجد خطة تدخل في هذا التطبيق.</p>'}
        </section>`;
    }
    const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
    // One assessment from the speech website: its sections with each answered question.
    const assessmentSection = a => `<section class="dash-app dash-assessment" style="--app:#475569"><header><h3>${esc(a.title)}</h3><span class="dash-source" data-from="${a.from.role}">${esc(sourceLabel(a.from))}</span><span class="dash-level">${a.date ? date(a.date) : date(a.from.exported)}</span>${a.ref.startsWith('cloud:') ? `<button type="button" class="dash-icon dash-danger" data-remove-assessment="${esc(a.ref)}" aria-label="حذف هذا التقييم من قاعدة البيانات" title="حذف من قاعدة البيانات">${TRASH}</button>` : ''}</header>
        ${a.sections.filter(section => section.items.length).map(section => `<details><summary>${esc(section.title)} <small>(${section.items.length})</small></summary><dl>${section.items.map(item => `<div><dt>${esc(item.label)}</dt><dd>${esc(item.value).replace(/\n/g, '<br>')}</dd></div>`).join('')}</dl></details>`).join('')}</section>`;
    // ---- Board tools for the clinic's database ----
    const APP_IDS = ['voc', 'senb', 'taffaha', 'follow', 'arabicsounds', 'auditory-rehabilitation', 'articulation', 'english-artic', 'bw', 'fluency', 'aural', 'songs', 'naming'];
    // Two taps for anything that deletes: the first turns the button red for three seconds.
    function twoTaps(button, action, again = 'اضغط مرة أخرى للتأكيد') {
        button.onclick = async () => {
            if (!button.dataset.armed) { button.dataset.armed = '1'; const old = button.title; button.title = again; button.setAttribute('aria-label', again); setTimeout(() => { if (button.isConnected) { delete button.dataset.armed; button.title = old; button.setAttribute('aria-label', old); } }, 3000); return; }
            button.disabled = true; try { await action(); } catch (error) { cloud.error = window.SpeechCloud.explain(error); route(); }
        };
    }
    function cloudTools(child) {
        if (!cloud.user || !window.SpeechCloud) return '';
        if (!child.cloud) return `<div class="dash-cloud-tools"><p>هذا الطفل ليس في قاعدة بيانات العيادة بعد.</p><button type="button" class="dash-pill" data-cloud-create>حفظ في قاعدة البيانات وإعطاؤه رقماً</button></div>`;
        const apps = child.cloud.apps || [];
        return `<div class="dash-cloud-tools"><div class="dash-cloud-apps" role="group" aria-label="التطبيقات التي يظهر فيها الطفل"><span>يظهر في:</span>${APP_IDS.map(id => { const app = APPS.find(item => item.id === id); return `<button type="button" class="dash-pill" style="--app:${app.color}" data-app-toggle="${id}" aria-pressed="${apps.includes(id)}" aria-label="${app.name}">${badge(app)}</button>`; }).join('')}</div>
            <div class="dash-cloud-apps${genderOf(child.cloud.gender) ? '' : ' dash-need'}"><span>صبي أو بنت:</span>${genderButtons(child.cloud.gender)}</div>
            <div class="dash-cloud-apps${child.cloud.until ? '' : ' dash-need'}" role="group" aria-label="مدة حساب الطفل"><span>مدة الحساب:</span>${[3, 6, 9, 12].map(m => `<button type="button" class="dash-pill" data-months="${m}" aria-pressed="${child.cloud.months === m}">${m} أشهر</button>`).join('')}
                <small class="dash-until" data-state="${!child.cloud.until ? 'none' : Date.parse(child.cloud.until) < Date.now() ? 'ended' : 'ok'}">${!child.cloud.until ? 'اختر المدة ليفتح الأهل التطبيقات' : Date.parse(child.cloud.until) < Date.now() ? `انتهت في ${date(child.cloud.until)} · مقفل حتى التجديد` : `صالح حتى ${date(child.cloud.until)}`}</small></div>
            <div class="dash-cloud-actions"><button type="button" class="dash-pill" data-share-parents>مشاركة مع الأهل</button><button type="button" class="dash-icon dash-danger" data-cloud-remove aria-label="حذف ${esc(child.name)} من قاعدة البيانات" title="حذف من قاعدة البيانات">${TRASH}</button></div></div>`;
    }
    function wireCloudTools(host, child) {
        const C = window.SpeechCloud; if (!C || !cloud.user) return;
        host.querySelector('[data-cloud-create]')?.addEventListener('click', async event => { event.currentTarget.disabled = true; try { await C.createChild({ name: child.name }); await refreshCloud(); } catch (error) { cloud.error = C.explain(error); route(); } });
        host.querySelectorAll('[data-app-toggle]').forEach(button => { button.onclick = async () => {
            const apps = new Set(child.cloud.apps || []); apps.has(button.dataset.appToggle) ? apps.delete(button.dataset.appToggle) : apps.add(button.dataset.appToggle);
            button.setAttribute('aria-pressed', String(apps.has(button.dataset.appToggle)));
            try { await C.setApps(child.cloud.id, [...apps]); await refreshCloud(); } catch (error) { cloud.error = C.explain(error); route(); }
        }; });
        host.querySelectorAll('[data-gender]').forEach(button => { button.onclick = async () => { button.disabled = true; try { await C.setGender(child.cloud.id, button.dataset.gender); await refreshCloud(); } catch (error) { cloud.error = C.explain(error); route(); } }; });
        host.querySelectorAll('[data-months]').forEach(button => { button.onclick = async () => { button.disabled = true; try { await C.setUntil(child.cloud, Number(button.dataset.months)); await refreshCloud(); } catch (error) { cloud.error = C.explain(error); route(); } }; });
        const share = host.querySelector('[data-share-parents]'); if (share) share.onclick = () => shareDialog(child.cloud);
        const remove = host.querySelector('[data-cloud-remove]'); if (remove) twoTaps(remove, async () => { await C.removeChild(child.cloud.id); current = null; await refreshCloud(); route(); }, `اضغط مرة أخرى لحذف ${child.name} من قاعدة البيانات`);
        host.querySelectorAll('[data-remove-assessment]').forEach(button => { const [, childId, id] = button.dataset.removeAssessment.split(':'); twoTaps(button, async () => { await C.removeAssessment(childId, id); await refreshCloud(); }); });
    }
    // «مشاركة مع الأهل»: a clear message for the parents, in Arabic or English (switch in the window). Every item is on its
    // own line; the child's number stands alone as six plain digits, so Arabic text around it can never flip it.
    const NAME_EN = { voc: 'Vocabulary Builder', senb: 'Sentence Builder', taffaha: 'Sound Train', follow: 'Follow Directions', arabicsounds: 'My Arabic Sounds', 'auditory-rehabilitation': 'Sounds Around Me', articulation: 'Arabic Articulation', 'english-artic': 'Speech Sounds', aural: 'Aural Rehabilitation', songs: 'Yalla Sing', naming: "What's My Name?" };
    // One private link signs the parents in by itself (2026-12-26): the link is a random key, with no name or number, and it
    // stands alone on its line without any invisible mark (WhatsApp took such a mark into the address: «404»).
    const APPS_PAGE = 'https://hamada013.github.io/apps/';
    function parentMessage(child, apps, lang, link) {
        const until = date(child.until), names = apps.map(app => lang === 'en' ? (NAME_EN[app.id] || app.name) : app.name).join(lang === 'en' ? ', ' : '، ');
        return lang === 'en'
            ? [`${child.name}: your page from the clinic`, '', 'Open this link, there is nothing to type:', '', link, '', `Inside: ${names}. New apps appear there by themselves.`, 'The link is private: please do not pass it on.', `Valid until: ${until}`].join('\n')
            : [`صفحة ${child.name} من العيادة`, '', 'افتحوا هذا الرابط، ولا حاجة إلى كتابة أي شيء:', '', link, '', `فيها: ${names}. وكل تطبيق جديد يظهر فيها وحده.`, 'الرابط خاص بكم، فلا ترسلوه إلى أحد.', `صالح حتى: ${until}`].join('\n');
    }
    let qrLibrary;
    const loadQR = () => qrLibrary ||= new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = 'vendor/qrcode.js'; script.onload = () => resolve(window.qrcode); script.onerror = reject; document.head.append(script); });
    async function qrSvg(text) { const qrcode = await loadQR(), qr = qrcode(0, 'M'); qr.addData(unescape(encodeURIComponent(text))); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
    async function shareDialog(child) {
        if (!joinBox) { joinBox = document.createElement('dialog'); joinBox.className = 'dash-print-dialog dash-join'; joinBox.dir = 'rtl'; document.body.append(joinBox); }
        const apps = (child.apps || []).map(id => APPS.find(app => app.id === id)).filter(Boolean);
        if (!apps.length || !child.until) {
            joinBox.innerHTML = `<h2>مشاركة مع الأهل</h2><p>${!apps.length ? 'اختر أولاً التطبيقات التي يظهر فيها الطفل' : 'اختر أولاً مدة الحساب (3 أو 6 أو 9 أو 12 شهراً)'}.</p><footer><button type="button" data-done>حسناً</button></footer>`;
            joinBox.querySelector('[data-done]').onclick = () => joinBox.close(); joinBox.showModal(); return;
        }
        joinBox.innerHTML = '<h2>مشاركة مع الأهل</h2><p>جارٍ التجهيز…</p>'; joinBox.showModal();
        try {
            let lang = 'ar';
            const link = `${APPS_PAGE}?k=${await window.SpeechCloud.ticket(child)}`, qr = await qrSvg(link).catch(() => '');
            const draw = () => {
                const text = parentMessage(child, apps, lang, link);
                joinBox.innerHTML = `<h2>مشاركة مع الأهل · ${esc(child.name)}</h2>
                    <div class="dash-lang" role="group" aria-label="لغة الرسالة"><button type="button" data-lang="ar" aria-pressed="${lang === 'ar'}">العربية</button><button type="button" data-lang="en" aria-pressed="${lang === 'en'}" lang="en">English</button></div>
                    <div class="dash-share-link">${qr ? `<div class="dash-qr" role="img" aria-label="رمز QR للرابط">${qr}</div>` : ''}<div><p>${lang === 'en' ? 'Private link: opens only this child’s page, no typing.' : 'رابط خاص: يفتح صفحة الطفل فقط دون كتابة. أو امسح الرمز بكاميرا الهاتف.'}</p><code dir="ltr">${esc(link)}</code>
                        <div class="dash-share-actions"><a class="dash-wa" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">${lang === 'en' ? 'WhatsApp' : 'واتساب'}</a><button type="button" data-copy-link>${lang === 'en' ? 'Copy link' : 'نسخ الرابط'}</button></div></div></div>
                    <details class="dash-share-text"><summary>${lang === 'en' ? 'Full message' : 'الرسالة كاملة'}</summary><pre class="dash-join-message" dir="${lang === 'en' ? 'ltr' : 'rtl'}" lang="${lang}">${esc(text)}</pre></details>
                    <footer>${navigator.share ? `<button type="button" data-share>${lang === 'en' ? 'Share' : 'مشاركة'}</button>` : ''}<button type="button" data-copy>${lang === 'en' ? 'Copy' : 'نسخ النص'}</button><button type="button" data-done>${lang === 'en' ? 'Done' : 'تم'}</button></footer>`;
                joinBox.querySelectorAll('[data-lang]').forEach(button => { button.onclick = () => { lang = button.dataset.lang; draw(); }; });
                joinBox.querySelector('[data-share]')?.addEventListener('click', () => navigator.share({ text }).catch(() => {}));
                joinBox.querySelector('[data-copy]').onclick = async event => { try { await navigator.clipboard.writeText(text); event.target.textContent = lang === 'en' ? 'Copied' : 'نُسخ'; } catch {} };
                joinBox.querySelector('[data-done]').onclick = () => joinBox.close();
                joinBox.querySelector('[data-copy-link]').onclick = async event => { try { await navigator.clipboard.writeText(link); event.target.textContent = lang === 'en' ? 'Copied' : 'نُسخ'; } catch {} };
            };
            draw();
        } catch (error) {
            joinBox.innerHTML = `<h2>مشاركة مع الأهل</h2><p class="dash-print-error">${esc(window.SpeechCloud.explain(error))}</p><footer><button type="button" data-done>إغلاق</button></footer>`;
            joinBox.querySelector('[data-done]').onclick = () => joinBox.close();
        }
    }
    // Boy or girl by picture (2026-12-03): saved with the clinic child; the apps use it to speak to the child.
    const faceOf = girl => `<svg viewBox="0 0 64 64" class="dash-gender-face" aria-hidden="true">${girl?'<path d="M11 34c0-18 9-26 21-26s21 8 21 26v20H11z" fill="#7a4f35" stroke="#22445a" stroke-width="2.6" stroke-linejoin="round"/>':''}<circle cx="32" cy="36" r="18" fill="#f6d1b4" stroke="#22445a" stroke-width="2.6"/><path d="${girl?'M14 34c2-14 10-17 18-17s16 3 18 17c-8-2-13-5-18-10-5 5-10 8-18 10z':'M14 33c0-14 8-19 18-19s18 5 18 19c-5-1-7-4-8-8-6 3-14 3-20 0-1 4-3 7-8 8z'}" fill="#7a4f35" stroke="#22445a" stroke-width="2.6" stroke-linejoin="round"/><circle cx="25" cy="38" r="2.6" fill="#22445a"/><circle cx="39" cy="38" r="2.6" fill="#22445a"/><path d="M26 45q6 5 12 0" fill="none" stroke="#22445a" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="43" r="3" fill="#f2a7b8"/><circle cx="44" cy="43" r="3" fill="#f2a7b8"/></svg>`;
    const genderOf = value => /^(f|girl|أنث|انث|بنت)/i.test(value || '') ? 'female' : /^(m|boy|ذكر|صبي|ولد)/i.test(value || '') ? 'male' : '';
    const genderButtons = value => `<div class="dash-gender" role="group" aria-label="صبي أو بنت">${[['male', 'صبي'], ['female', 'بنت']].map(([id, name]) => `<button type="button" data-gender="${id}" aria-pressed="${genderOf(value) === id}">${faceOf(id === 'female')}<span>${name}</span></button>`).join('')}</div>`;
    // «إضافة طفل» (+ beside the list title): the only place a child is made. It gets a number at once; then choose its
    // apps and account period on its board, and share the parents' message.
    let addBox;
    function addChildDialog() {
        if (!addBox) { addBox = document.createElement('dialog'); addBox.className = 'dash-print-dialog dash-join'; addBox.dir = 'rtl'; document.body.append(addBox); }
        if (!cloud.user || !window.SpeechCloud) {
            addBox.innerHTML = '<h2>إضافة طفل</h2><p>سجّل الدخول بحساب العيادة أولاً (زر السحابة في الأعلى).</p><footer><button type="button" data-done>حسناً</button></footer>';
            addBox.querySelector('[data-done]').onclick = () => addBox.close(); addBox.showModal(); return;
        }
        addBox.innerHTML = `<h2>إضافة طفل</h2><form class="dash-add-form"><label for="dash-new-name">اسم الطفل</label><input id="dash-new-name" maxlength="60" autocomplete="off" dir="auto" required>${genderButtons()}<p class="dash-print-error" role="alert" hidden></p>
            <footer><button type="submit">إضافة</button><button type="button" data-done>إلغاء</button></footer></form>`;
        const form = addBox.querySelector('form'), input = form.querySelector('input'), error = form.querySelector('[role=alert]');
        addBox.querySelector('[data-done]').onclick = () => addBox.close();
        let gender = '';
        form.querySelectorAll('[data-gender]').forEach(button => { button.onclick = () => { gender = button.dataset.gender; form.querySelectorAll('[data-gender]').forEach(other => other.setAttribute('aria-pressed', String(other === button))); error.hidden = true; }; });
        form.onsubmit = async event => {
            event.preventDefault();
            const name = input.value.normalize('NFKC').replace(/\s+/g, ' ').trim();
            if (!name) { error.textContent = 'اكتب اسم الطفل.'; error.hidden = false; input.focus(); return; }
            if (!gender) { error.textContent = 'اختر صبي أو بنت.'; error.hidden = false; return; }
            form.querySelector('[type=submit]').disabled = true;
            try {
                const made = await window.SpeechCloud.createChild({ name, gender }); await refreshCloud();
                const group = children().find(child => child.cloud?.id === made.id); addBox.close();
                if (group) { current = group.key; view = 'all'; } route(); window.scrollTo(0, 0);
            } catch (e) { error.textContent = window.SpeechCloud.explain(e); error.hidden = false; form.querySelector('[type=submit]').disabled = false; }
        };
        addBox.showModal(); input.focus();
    }
    // A join code for a device: the therapist's own iPad (all children) or a parents' device (chosen children).
    let joinBox;
    async function joinDialog({ all = false, children: ids = [], role = 'parents', who = '', apps = [] }) {
        if (!joinBox) { joinBox = document.createElement('dialog'); joinBox.className = 'dash-print-dialog dash-join'; joinBox.dir = 'rtl'; document.body.append(joinBox); }
        joinBox.innerHTML = '<h2>ربط جهاز</h2><p>جارٍ إنشاء الرمز…</p>'; joinBox.showModal();
        try {
            const { code, expires } = await window.SpeechCloud.makeJoinCode({ all, children: ids, role });
            const first = APPS.find(app => app.id === (apps[0] || 'voc')), link = new URL(first.url + '?join=' + code, location.href).href;
            joinBox.innerHTML = `<h2>ربط جهاز${who ? ' · ' + esc(who) : all ? ' المعالج' : ''}</h2>
                <p>افتح هذا الرابط على الجهاز (أرسله عبر واتساب أو AirDrop)، أو اكتب الرمز في زر السحابة داخل أي تطبيق. يكفي الربط مرة واحدة لكل التطبيقات على الجهاز.</p>
                <p class="dash-join-code" dir="ltr">${code.replace(/^(.{4})/, '$1-')}</p><p class="dash-note">صالح حتى ${date(expires.toISOString())} · ${all ? 'كل الأطفال' : 'هذا الطفل فقط'}</p>
                <p class="dash-join-link" dir="ltr">${esc(link)}</p>
                <footer>${navigator.share ? '<button type="button" data-share>مشاركة الرابط</button>' : ''}<button type="button" data-copy>نسخ الرابط</button><button type="button" data-done>تم</button></footer>`;
            joinBox.querySelector('[data-share]')?.addEventListener('click', () => navigator.share({ title: 'ربط الجهاز بالعيادة', text: `رمز الربط: ${code}`, url: link }).catch(() => {}));
            joinBox.querySelector('[data-copy]').onclick = async event => { try { await navigator.clipboard.writeText(link); event.target.textContent = 'نُسخ'; } catch {} };
        } catch (error) { joinBox.innerHTML = `<h2>ربط جهاز</h2><p class="dash-print-error">${esc(window.SpeechCloud.explain(error))}</p><footer><button type="button" data-done>إغلاق</button></footer>`; }
        joinBox.querySelector('[data-done]').onclick = () => joinBox.close();
    }
    // ---- Usage time (2026-11-26): how long the child used the apps, from each device's progress (_usage) ----
    const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const minutesText = seconds => { const m = Math.round(seconds / 60); if (m < 1) return seconds ? 'أقل من دقيقة' : '٠'; const h = Math.floor(m / 60), r = m % 60; return h ? `${h} س${r ? ` ${r} د` : ''}` : `${m} د`; };
    const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    function usageOf(child) {
        const out = []; // { app, role, day, seconds }
        for (const rec of (child.cloud && cloud.records.get(child.cloud.id)) || []) {
            let data = null; try { data = JSON.parse(rec.data || 'null'); } catch {}
            for (const [day, seconds] of Object.entries(data?._usage || {})) out.push({ app: rec.app, role: rec.role === 'parents' ? 'parents' : 'clinic', day, seconds: Number(seconds) || 0 });
        }
        return out;
    }
    function usageSection(child) {
        const all = usageOf(child); if (!all.length) return '';
        const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 6 + i); return d; });
        const keys = days.map(dayKey), week = all.filter(u => keys.includes(u.day));
        const total = week.reduce((n, u) => n + u.seconds, 0), byDay = keys.map(k => week.filter(u => u.day === k)), max = Math.max(60, ...byDay.map(list => list.reduce((n, u) => n + u.seconds, 0)));
        const used = byDay.filter(list => list.some(u => u.seconds >= 60)).length;
        const home = week.filter(u => u.role === 'parents').reduce((n, u) => n + u.seconds, 0), clinic = total - home;
        const perApp = Object.entries(week.reduce((m, u) => ({ ...m, [u.app]: (m[u.app] || 0) + u.seconds }), {})).sort((a, b) => b[1] - a[1]);
        const bars = byDay.map((list, i) => {
            const h = list.filter(u => u.role === 'parents').reduce((n, u) => n + u.seconds, 0), c = list.reduce((n, u) => n + u.seconds, 0) - h, hp = h / max * 100, cp = c / max * 100;
            return `<div class="dash-use-day" role="img" aria-label="${DAYS_AR[days[i].getDay()]}: ${minutesText(h + c)}${h ? `، في البيت ${minutesText(h)}` : ''}"><span class="dash-use-num">${h + c ? minutesText(h + c) : ''}</span><span class="dash-use-bar"><i class="home" style="height:${hp}%"></i><i class="clinic" style="height:${cp}%"></i></span><b>${DAYS_AR[days[i].getDay()]}</b><small dir="ltr">${days[i].getDate()}/${days[i].getMonth() + 1}</small></div>`;
        }).join('');
        const apps = perApp.map(([id, seconds]) => { const app = APPS.find(a => a.id === id); return `<li>${app ? `<img class="dash-use-logo" src="${app.logo}" alt="" width="30" height="30" style="--app:${app.color}">` : ''}<span>${esc(app?.name || id)}</span><b>${minutesText(seconds)}</b></li>`; }).join('');
        const allTime = all.reduce((n, u) => n + u.seconds, 0);
        return `<section class="dash-use" aria-labelledby="dash-use-title"><h3 id="dash-use-title">وقت الاستخدام · آخر ٧ أيام</h3>
            <div class="dash-use-stats"><div><b>${minutesText(total)}</b><span>هذا الأسبوع</span></div><div><b>${used} من ٧</b><span>أيام تدرّب فيها</span></div><div><b>${minutesText(home)}</b><span>في البيت (الأهل)</span></div><div><b>${minutesText(clinic)}</b><span>مع المعالج</span></div></div>
            <div class="dash-use-chart">${bars}</div>
            <p class="dash-use-key"><i class="home"></i>في البيت <i class="clinic"></i>مع المعالج</p>
            ${apps ? `<ul class="dash-use-apps">${apps}</ul>` : ''}
            <p class="dash-note">يُحسب الوقت حين يكون حساب الطفل مفتوحاً والتطبيق على الشاشة ويُستخدم؛ يتوقف بعد دقيقتين دون لمس. المجموع منذ البداية: ${minutesText(allTime)}.</p></section>`;
    }
    // One line per app: sessions by who did them, the average, and a small trend of the last tests.
    function ledger(child) {
        const byApp = new Map(); for (const a of child.accounts) { const list = byApp.get(a.app.id) || []; list.push(a); byApp.set(a.app.id, list); }
        const missing = child.cloud ? (child.cloud.apps || []).filter(id => !byApp.has(id)) : [];
        if (!byApp.size && !missing.length && !(child.cloud && cloud.user)) return '';
        const rows = [...byApp.values()].map(list => {
            const app = list[0].app, sessions = list.flatMap(a => a.sessions.map(s => ({ ...s, role: whoDid(s, a) })));
            const tests = sessions.filter(s => s.kind === 'assessment').sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
            const parts = tests.flatMap(s => Object.values(s.skills)), total = sum(parts, 'total'), pct = total ? Math.round(sum(parts, 'correct') / total * 100) : null;
            const by = role => sessions.filter(s => s.role === role).length, th = by('therapist') + by('other'), pa = by('parents');
            const points = tests.slice(-8).map(scoreOf).filter(v => v != null);
            const line = points.length > 1 ? points.map((v, i) => `${(i / (points.length - 1) * 68 + 1).toFixed(1)} ${(22 - v / 100 * 20).toFixed(1)}`).join(' L') : '';
            return `<button type="button" class="dash-ledger-row" style="--app:${app.color}" data-ledger="${list.length === 1 ? list[0].ref : 'all'}">${badge(app, 's')}<span><b>${esc(app.name)}</b><small>${sessions.length} جلسة${th ? ` · المعالج ${th}` : ''}${pa ? ` · الأهل ${pa}` : ''}</small></span>
                <svg class="dash-spark" viewBox="0 0 70 24" aria-hidden="true">${line ? `<path d="M${line}"/>` : '<path class="dash-spark-none" d="M1 20H69"/>'}</svg><strong>${pct == null ? '—' : pct + '<small>%</small>'}</strong></button>`;
        });
        const waiting = missing.map(id => APPS.find(app => app.id === id)).filter(Boolean).map(app => `<div class="dash-ledger-row" data-waiting style="--app:${app.color}">${badge(app, 's')}<span><b>${esc(app.name)}</b><small>أضيف · لا جلسات بعد</small></span></div>`);
        return `<section class="dash-ledger" aria-label="التطبيقات"><header><h3>التطبيقات</h3>${child.cloud && cloud.user ? '<button type="button" class="dash-add-app-btn" data-add-app aria-expanded="false">+ تطبيق</button>' : ''}</header>${rows.join('')}${waiting.join('')}</section>`;
    }
    async function renderChild() {
        const child = children().find(entry => entry.key === current);
        if (!child) { current = null; route(); return; }
        const host = $('#dash-child'), accountsShown = view === 'all' ? child.accounts : child.accounts.filter(a => a.ref === view);
        const others = accounts().filter(a => !child.accounts.some(own => own.ref === a.ref));
        host.innerHTML = `<div class="dash-child-head"><button type="button" class="dash-icon" data-back aria-label="كل الأطفال" title="كل الأطفال"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button><h2 id="dash-child-name">${esc(child.name)}</h2>${child.cloud?.code ? `<span class="dash-code" title="رقم الطفل">رقم الطفل <bdi dir="ltr">${esc(window.SpeechCloud.formatCode(child.cloud.code))}</bdi></span>` : ''}<button type="button" class="dash-print" data-print><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg>طباعة</button><button type="button" class="dash-delete" data-delete-child>${TRASH}حذف الطفل</button></div>
            ${ledger(child)}
            ${child.cloud && cloud.user ? `<div class="dash-add-app" hidden></div>` : ''}
            ${cloud.user ? `<details class="dash-settings"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>الحساب والمشاركة والتطبيقات</summary>${cloudTools(child)}</details>` : ''}
            ${usageSection(child)}
            <nav class="dash-tabs" aria-label="التطبيقات">${[['all', 'كل التطبيقات'], ...child.accounts.map(a => [a.ref, badge(a.app) + (a.from ? `<small>${esc(ROLES[a.from.role] || '')}</small>` : '')]), ...(child.assessments.length ? [['assess', 'التقييمات']] : [])].map(([id, label]) => `<button type="button" data-view="${id}" aria-pressed="${view === id}">${label}</button>`).join('')}</nav>
            <nav class="dash-periods" aria-label="الفترة">${Object.entries(PERIODS).map(([id, [label]]) => `<button type="button" data-period="${id}" aria-pressed="${period === id}">${label}</button>`).join('')}</nav>
            <div class="dash-sections">${view === 'all' || view === 'assess' ? child.assessments.map(assessmentSection).join('') : ''}${(await Promise.all((view === 'assess' ? [] : accountsShown).map(a => view === 'all' ? appSection(a) : fullReport(a, child)))).join('')}</div>
            <details class="dash-link"><summary>ربط حساب بنفس الطفل باسم مختلف</summary>
                ${others.length ? `<p>اختر حساب هذا الطفل في تطبيق آخر إن كُتب اسمه بشكل مختلف.</p><div class="dash-link-list">${others.map(a => `<button type="button" data-link="${a.ref}">${badge(a.app, 's')}${a.from ? '<small>' + esc(ROLES[a.from.role] || '') + '</small>' : ''}${esc(a.name)}</button>`).join('')}</div>` : '<p>لا توجد حسابات أخرى للربط.</p>'}
                ${child.accounts.length > 1 ? `<p>فك الربط:</p><div class="dash-link-list">${child.accounts.map(a => `<button type="button" data-unlink="${a.ref}">${badge(a.app, 's')}${esc(a.name)} ×</button>`).join('')}</div>` : ''}
            </details>`;
        host.querySelector('[data-back]').onclick = () => { current = null; route(); };
        wireCloudTools(host, child);
        host.querySelectorAll('[data-ledger]').forEach(row => { row.onclick = () => { view = row.dataset.ledger; renderChild(); host.querySelector('.dash-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
        const addBox = host.querySelector('.dash-add-app'), addButton = host.querySelector('[data-add-app]');
        if (addBox && addButton) addButton.onclick = () => {
            const have = new Set(child.cloud.apps || []), free = APP_IDS.filter(id => !have.has(id));
            addBox.innerHTML = free.length ? `<p>أضف تطبيقاً لـ ${esc(child.name)}: يظهر عند الأهل وحده.</p><div>${free.map(id => { const app = APPS.find(item => item.id === id); return `<button type="button" class="dash-pill" style="--app:${app.color}" data-add-id="${id}">${badge(app, 's')}${esc(app.name)}</button>`; }).join('')}</div>` : '<p>الطفل مضاف إلى كل التطبيقات.</p>';
            addBox.hidden = !addBox.hidden; addButton.setAttribute('aria-expanded', String(!addBox.hidden));
            addBox.querySelectorAll('[data-add-id]').forEach(button => { button.onclick = async () => { button.disabled = true; try { await window.SpeechCloud.setApps(child.cloud.id, [...have, button.dataset.addId]); await refreshCloud(); } catch (error) { cloud.error = window.SpeechCloud.explain(error); route(); } }; });
        };
        host.querySelectorAll('[data-view]').forEach(button => { button.onclick = () => { view = button.dataset.view; renderChild(); }; });
        host.querySelectorAll('[data-period]').forEach(button => { button.onclick = () => { period = button.dataset.period; renderChild(); }; });
        host.querySelectorAll('[data-link]').forEach(button => { button.onclick = () => { if (child.accounts[0]) link(button.dataset.link, child.accounts[0].ref); renderChild(); }; });
        host.querySelectorAll('[data-unlink]').forEach(button => { button.onclick = () => { unlink(button.dataset.unlink); if (button.dataset.unlink === child.key) current = null; route(); }; });
        host.querySelector('[data-print]').onclick = () => choosePrint(child);
        host.querySelector('[data-delete-child]').onclick = () => deleteDialog(child);
        host.querySelectorAll('[data-app-pdf]').forEach(button => { button.onclick = async () => {
            const list = child.accounts.filter(a => a.ref === button.dataset.appPdf); if (!list.length) return;
            button.disabled = true;
            try { const doc = await pdfFor(child, list); doc.save(`تقرير-${child.name.replace(/[^\p{L}\p{N}_-]/gu, '_')}-${list[0].app.name}.pdf`); } catch { button.textContent = 'تعذّر'; }
            finally { button.disabled = false; }
        }; });
    }

    // ---- Deleting a child (2026-11-30): one button, one confirmation, removes the child from everywhere this page sees ----
    // This computer's apps (marked deleted the same way the apps do it), imported «ملف الطفل» files, and the clinic's
    // database (progress, assessments, parents' sign-in and devices linked only to this child).
    function deletePlan(child) {
        const local = child.accounts.filter(a => !a.from), files = child.accounts.filter(a => a.ref.startsWith('file:'));
        const fileIds = imports().filter(entry => files.some(a => a.from?.device === entry.file.device) && normalizeName(entry.file.child?.name) === normalizeName(child.name)).map(entry => entry.id);
        return { local, fileIds, cloud: child.cloud || null };
    }
    let deleteBox;
    function deleteDialog(child) {
        if (!deleteBox) { deleteBox = document.createElement('dialog'); deleteBox.className = 'dash-print-dialog dash-delete-dialog'; deleteBox.dir = 'rtl'; document.body.append(deleteBox); }
        const plan = deletePlan(child), lines = [];
        if (plan.local.length) lines.push(`هذا الجهاز: ${[...new Set(plan.local.map(a => a.app.name))].join('، ')}`);
        if (plan.fileIds.length) lines.push(`ملفات مستوردة: ${plan.fileIds.length}`);
        if (plan.cloud) lines.push(`قاعدة بيانات العيادة${plan.cloud.code ? ` (رقم ${window.SpeechCloud.formatCode(plan.cloud.code)})` : ''}: كل التقدّم والتقييمات، ودخول الأهل`);
        const needCloud = plan.cloud && !cloud.user;
        deleteBox.innerHTML = `<h2>حذف ${esc(child.name)}؟</h2><p>سيُحذف نهائياً من:</p><ul class="dash-delete-list">${lines.map(line => `<li>${esc(line)}</li>`).join('') || '<li>لا شيء محفوظ لهذا الطفل.</li>'}</ul>
            ${needCloud ? '<p class="dash-print-error">سجّل الدخول بحساب العيادة (زر السحابة) أولاً ليُحذف من قاعدة البيانات أيضاً.</p>' : '<p>لا يمكن التراجع عن الحذف.</p>'}
            <p class="dash-print-error" data-error hidden></p>
            <footer><button type="button" data-go class="dash-danger-fill"${needCloud ? ' disabled' : ''}>حذف نهائياً</button><button type="button" data-cancel>إلغاء</button></footer>`;
        deleteBox.querySelector('[data-cancel]').onclick = () => deleteBox.close();
        deleteBox.querySelector('[data-go]').onclick = async event => {
            const go = event.currentTarget; go.disabled = true; go.textContent = 'جارٍ الحذف…';
            try {
                const now = new Date().toISOString();
                for (const a of plan.local) { const data = store.get(a.app.key, null); if (!data) continue; data.deletedChildren = { ...data.deletedChildren, [a.id]: now }; store.set(a.app.key, data); }
                for (const id of plan.fileIds) removeImport(id);
                if (plan.cloud) await window.SpeechCloud.removeChild(plan.cloud.id);
                deleteBox.close(); current = null;
                if (plan.cloud) await refreshCloud(); route(); window.scrollTo(0, 0);
            } catch (error) { const box = deleteBox.querySelector('[data-error]'); box.hidden = false; box.textContent = window.SpeechCloud?.explain?.(error) || 'تعذّر الحذف. أعد المحاولة.'; go.disabled = false; go.textContent = 'حذف نهائياً'; }
        };
        deleteBox.showModal();
    }
    // ---- Print: choose reports, each downloads as its own PDF ----
    let printDialog;
    function choosePrint(child) {
        if (!printDialog) {
            printDialog = document.createElement('dialog'); printDialog.className = 'dash-print-dialog'; printDialog.dir = 'rtl';
            printDialog.innerHTML = `<h2>طباعة التقارير</h2><p>اختر التقارير. كل تقرير يُنزَّل في ملف PDF منفصل.</p><div class="dash-print-list"></div><p class="dash-print-error" role="alert" hidden></p><footer><button type="button" data-go>تنزيل</button><button type="button" data-cancel>إلغاء</button></footer>`;
            document.body.append(printDialog); printDialog.querySelector('[data-cancel]').onclick = () => printDialog.close();
        }
        const choices = [['all', 'تقرير موحّد لكل التطبيقات'], ...child.accounts.map(a => [a.ref, `${badge(a.app, 's')} تقرير`])];
        printDialog.querySelector('.dash-print-list').innerHTML = choices.map(([id, label]) => `<button type="button" class="print-choice" data-choice="${id}" aria-pressed="true"><span class="print-tick" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg></span><span><b>${label}</b></span></button>`).join('');
        const go = printDialog.querySelector('[data-go]'), sync = () => { go.disabled = !printDialog.querySelector('[aria-pressed=true]'); };
        printDialog.querySelectorAll('[data-choice]').forEach(el => { el.onclick = () => { el.setAttribute('aria-pressed', String(el.getAttribute('aria-pressed') !== 'true')); sync(); }; }); sync();
        go.onclick = async () => {
            go.disabled = true; go.textContent = 'جاري التنزيل…'; printDialog.querySelector('.dash-print-error').hidden = true;
            try {
                for (const id of [...printDialog.querySelectorAll('[data-choice][aria-pressed=true]')].map(button => button.dataset.choice)) {
                    const list = id === 'all' ? child.accounts : child.accounts.filter(a => a.ref === id);
                    const doc = await pdfFor(child, list); doc.save(`تقرير-${child.name.replace(/[^\p{L}\p{N}_-]/gu, '_')}-${id === 'all' ? 'موحد' : list[0].app.name}-${date(new Date().toISOString()).replaceAll('/', '-')}.pdf`);
                    await new Promise(resolve => setTimeout(resolve, 900));
                }
                printDialog.close();
            } catch { const error = printDialog.querySelector('.dash-print-error'); error.textContent = 'تعذّر إنشاء التقرير. أعد المحاولة.'; error.hidden = false; }
            finally { go.disabled = false; go.textContent = 'تنزيل'; }
        };
        printDialog.showModal();
    }
    let pdfLibrary;
    const loadPDF = () => pdfLibrary ||= new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = 'vendor/jspdf.umd.min.js'; script.onload = () => resolve(window.jspdf.jsPDF); script.onerror = () => { pdfLibrary = null; reject(Error('PDF')); }; document.head.append(script); });
    async function pdfFor(child, list) {
        const jsPDF = await loadPDF(); await document.fonts.load('700 30px Cairo'); await document.fonts.ready;
        const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true }), W = 1240, H = 1754, M = 80, pages = [];
        let c, y;
        const text = (s, x, yy, size = 26, color = '#18394b', align = 'right', weight = 700) => { c.font = `${weight} ${size}px Cairo`; c.fillStyle = color; c.textAlign = align; c.direction = /[؀-ۿ]/.test(s) ? 'rtl' : 'ltr'; c.textBaseline = 'middle'; c.fillText(String(s), x, yy); };
        const box = (x, yy, w, h, fill, r = 18) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, yy, w, h, r); c.fill(); };
        const page = () => { const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); pages.push(canvas);
            box(M, 60, W - 2 * M, 170, '#f1f8fc'); text(list.length > 1 ? 'تقرير موحّد · ' + list.map(section => section.app.name).join(' · ') : `تقرير ${list[0].app.name}`, W - M - 28, 105, 24, '#0284c7'); text(child.name, W - M - 28, 160, 38); text(`${PERIODS[period][0]} · ${date(new Date().toISOString())}`, W - M - 28, 205, 21, '#587082', 'right', 600); y = 270; };
        const ensure = need => { if (y + need > H - 100) page(); };
        page();
        for (const account of list) {
            const t = totals(account), app = account.app, bank = await goalBank(app), goals = goalStates(bank, account.plan, account.child);
            ensure(330); text(account.from ? `${app.name} · ${sourceLabel(account.from)}` : app.name, W - M, y + 20, 34, app.color); if (account.level) text(LEVELS[account.level] || '', M, y + 20, 24, '#587082', 'left'); y += 60;
            [[t.sessions, 'جلسات'], [t.tests, 'اختبارات'], [t.last ? date(t.last) : '—', 'آخر جلسة']].forEach(([n, l], i) => { const x = W - M - 340 - i * 370; box(x, y, 340, 110, '#f7fafc'); text(n, x + 170, y + 40, 36, app.color, 'center'); text(l, x + 170, y + 85, 22, '#587082', 'center', 600); }); y += 140;
            for (const [id, label] of Object.entries(app.skills)) {
                ensure(80); const s = t.skills[id], track = W - 2 * M - 520, right = W - M - 300;
                text(label, W - M, y + 18, 24); box(right - track, y + 4, track, 28, '#eaf0f4', 14); if (s.percent) box(right - track, y + 4, Math.max(28, track * s.percent / 100), 28, app.color, 14);
                text(s.percent == null ? 'لم يُقيّم' : `${s.percent}%  (${s.correct}/${s.total})`, M, y + 18, 22, '#18394b', 'left'); y += 62;
            }
            if (progressOf(account).rows.length) { ensure(420); text('التقدم حسب التاريخ', W - M, y + 18, 24, app.color); progressDrawing(c, text, account, M + 80, y + 56, W - 2 * M - 110, 230); y += 400; }
            if (goals) for (const [state, title, rows, color] of [['working', 'نعمل عليها الآن', goals.working, '#c0392b'], ['done', 'تحققت', goals.done, '#2f7a52'], ['suggested', 'مقترحة', goals.suggested, '#a16207']]) {
                if (!rows.length) continue; ensure(70); text(`${title} (${rows.length})`, W - M, y + 18, 24, color); y += 44;
                for (const row of rows) { ensure(46); text(row.text.length > 70 ? row.text.slice(0, 68) + '…' : row.text, W - M - 20, y + 14, 21, '#18394b', 'right', 600); text(state === 'suggested' ? 'مقترح' : row.percent == null ? '—' : `${row.percent}%`, M, y + 14, 21, color, 'left'); y += 40; }
            }
            y += 30; c.strokeStyle = '#e2eef5'; c.lineWidth = 2; c.beginPath(); c.moveTo(M, y); c.lineTo(W - M, y); c.stroke(); y += 30;
        }
        pages.forEach((canvas, index) => { c = canvas.getContext('2d'); text(`${index + 1} / ${pages.length}`, W / 2, H - 50, 20, '#587082', 'center'); if (index) doc.addPage(); doc.addImage(canvas.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, 210, 297); });
        return doc;
    }

    // ---- Start ----
    document.addEventListener('DOMContentLoaded', () => {
        $('#dash-gate form').onsubmit = event => {
            event.preventDefault(); const value = $('#dash-gate input').value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
            if (value !== '013') { $('#dash-gate-error').hidden = false; $('#dash-gate input').select(); return; }
            $('#dash-gate-error').hidden = true; setOpen(true);
        };
        $('#dash-lock').onclick = () => { current = null; setOpen(false); };
        $('#dash-search').oninput = renderList;
        // Google sign-in for the clinic's database; two taps sign out.
        const cloudButton = $('#dash-cloud');
        const paint = () => { cloudButton.dataset.state = cloud.user ? 'on' : 'off'; const label = cloud.user ? `متصل بقاعدة بيانات العيادة (${cloud.user.email}) · اضغط مرتين لتسجيل الخروج` : 'تسجيل الدخول إلى قاعدة بيانات العيادة'; cloudButton.title = label; cloudButton.setAttribute('aria-label', label); };
        if (window.SpeechCloud) {
            window.SpeechCloud.onUser(user => { cloud.user = user; cloud.children = []; cloud.assessments = new Map(); cloud.records = new Map(); paint();
                // The apps on this computer share this sign-in: they send their progress too.
                try { const st = JSON.parse(localStorage.getItem('speech-sync-state-v1') || 'null'); if (user) localStorage.setItem('speech-sync-state-v1', JSON.stringify({ mode: 'owner' })); else if (st?.mode === 'owner') localStorage.removeItem('speech-sync-state-v1'); } catch {} if (user) refreshCloud(); else if (isOpen()) route(); });
            cloudButton.onclick = async () => {
                if (!cloud.user) { try { await window.SpeechCloud.signIn(); } catch (error) { cloud.error = window.SpeechCloud.explain(error); route(); } return; }
                if (!cloudButton.dataset.armed) { cloudButton.dataset.armed = '1'; setTimeout(() => delete cloudButton.dataset.armed, 3000); return; }
                delete cloudButton.dataset.armed; await window.SpeechCloud.signOut();
            };
            paint();
        }
        $('#dash-add-child').onclick = addChildDialog;
        // Back: to the page that opened the reports (the website's tools page), else the tools site.
        $('.dash-back')?.addEventListener('click', event => { if (history.length > 1 && document.referrer) { event.preventDefault(); history.back(); } });
        // Another tab (an app) saving progress refreshes the open screen.
        window.addEventListener('storage', event => { if ((APPS.some(app => app.key === event.key) || event.key === IMPORTS_KEY) && isOpen()) route(); });
        route();
    });
    window.SpeechDashboard = { APPS, accounts, children, goalStates, importFiles, imports, assessments, refreshCloud, cloud };
})();
