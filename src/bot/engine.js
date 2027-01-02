/**
 * Wilder bot engine — vendored from the final design (design/handoff/design-source/Main.dc.html,
 * the WBot class) and kept as plain JavaScript on purpose: it is a large, tuned state machine and a
 * manual rewrite would risk changing its behaviour (DECISIONS.md). Changes from the design:
 *   - ES module; content comes from configureWilder() (CMS Bot studio + site content) instead of
 *     hard-coded tour/FAQ/resumes/skills/section lists;
 *   - real timings; idle/sleep thresholds, activity weights, per-section vehicles and activities,
 *     travel up/down and "return to line" follow the Bot studio settings;
 *   - the chat contact flow sends through the host (POST /api/v1/contact) and reports failures;
 *   - the résumé picker links to the real download; debug-only menu items removed.
 * Typed surface for TypeScript callers: ./engine.d.ts
 */
class WBotBase {
  constructor(p) { this.props = p || {}; this.state = {}; }
  setState(o) { const n = typeof o === 'function' ? o(this.state) : o; if (n) Object.assign(this.state, n); if (this.onChange) this.onChange(); }
}
let SECS = ['home', 'about', 'skills', 'projects', 'creative', 'journey', 'events', 'certificates', 'press', 'blog', 'resume', 'contact'];
const SECH = 836, S = 0.78, FLOOR = 854, AVY = Math.round(FLOOR - 197 * S);
let OFF = {}; SECS.forEach((k, i) => { OFF[k] = i * SECH; });
let LABELS = {'home': 'Home', 'about': 'About', 'skills': 'Skills', 'projects': 'Projects', 'creative': 'Creative', 'journey': 'Journey', 'events': 'Events', 'certificates': 'Certificates', 'press': 'Press', 'blog': 'Blog', 'resume': 'Resume', 'contact': 'Contact'};
const SPOT = { x: 60, y: AVY };
/* ---------- site configuration (supplied from the CMS: Bot studio + content) ---------- */
let CFG = { playAfter: 8, doodleAfter: 60, partyAfter: 60, sleepAfterParty: 120, travelDown: true, travelUp: false, recall: true, arrival: {}, acts: {}, secActs: {}, weights: {}, off: {}, greet: '', idleLines: [], sleepLine: '', secLines: {}, travelLines: [], themeMenu: true };
const VEH = { Lift: 'elev', 'Rope swing': 'swing', 'Fireman pole': 'pole', Bike: 'bike', Parachute: 'para', Skateboard: 'skate', Balloons: 'balloon' };
/** Applies the site's content to the engine. Call before creating a WBot. */
/** The idle timeline from the Bot studio, in seconds since the visitor last did something. */
export function idleTimeline(cfg) {
  const doodle = cfg.doodleAfter;
  const vr = doodle + cfg.partyAfter;
  return { doodle, vr, sleep: vr + cfg.sleepAfterParty };
}
/** Which idle activity should be running now ('doodle' → 'vr' → 'sleep'), or null while he is still free to wander. `on(act)` says whether an act is switched on. */
export function idleTarget(idle, cfg, on) {
  const t = idleTimeline(cfg);
  return on('sleep') && idle >= t.sleep ? 'sleep' : on('vr') && idle >= t.vr ? 'vr' : on('tap') && idle >= t.doodle ? 'doodle' : null;
}

export function configureWilder(c) {
  if (c.secs && c.secs.length) {
    SECS = c.secs.map((s) => s.id);
    LABELS = {}; c.secs.forEach((s) => { LABELS[s.id] = s.label; });
    OFF = {}; SECS.forEach((k, i) => { OFF[k] = i * SECH; });
  }
  if (c.tour) TOUR = c.tour.filter((t) => SECS.indexOf(t.sec) >= 0).map((t) => Object.assign({ x: t.focus ? 960 : 860, y: AVY }, t));
  if (c.qa) QA = c.qa;
  if (c.pokes && c.pokes.length) POKES = c.pokes;
  if (c.resumes) RESUMES = c.resumes;
  if (c.evidence) EVID = c.evidence;
  if (c.freeActs) FREE = c.freeActs;
  PREFS0 = Object.assign({}, PREFS0, { sound: !!c.sound });
  CFG = Object.assign({}, CFG, c.cfg || {});
}

const TV_T = { elev: 2.0, swing: 1.9, pole: 1.4, bike: 1.8, para: 2.3, balloon: 2.4, skate: 1.8, plane: 2.8 };
const TV_POSE = { swing: 'hang', para: 'hang2', balloon: 'hold1', pole: 'hug', bike: 'sit', skate: 'surf', plane: 'wave' };
const PARK = { x: 60, y: AVY };
let TOUR = [
  { sec: 'home', x: 840, y: AVY, pose: 'wave', text: "Hi, I'm Wilder, the cartoon version of Dubbaka Sathwik. I'm a CSIT student at MVSR Engineering College in Hyderabad, and I build full-stack apps." },
  { sec: 'about', x: 860, y: AVY, pose: 'point', text: "Away from the keyboard I'm the NSS Digital Co-Lead and an IEEE student member. I also do graphic design and video editing." },
  { sec: 'projects', x: 960, y: AVY, pose: 'point', focus: true, text: "These are my eight projects, from INTELLI-Query and Nexora-AI to the VaultFlow finance app. Have a look…" },
  { sec: 'projects', x: 960, y: AVY, pose: 'think', preview: false, text: "Every card has a live demo and a GitHub link. The highlighted words mark what I'm proudest of." },
  { sec: 'contact', x: 820, y: AVY, pose: 'jump', text: "That's the quick tour! I'm open to internships. Use the contact form below, or ask me anything about my work." }
];
let QA = [
  { label: 'What has he built?', a: 'Eight projects so far, from INTELLI-Query to the VaultFlow finance app. Taking you to Projects now.', go: 'projects' },
  { label: 'Open to internships?', a: "Yes! I'm open to internships and freelance work. The contact form is right here.", go: 'contact' },
  { label: 'Leadership?', a: "I'm the NSS Digital Co-Lead at MVSR and an IEEE student member.", go: 'about' },
  { label: 'Anything else?', a: 'I do graphic design and video editing too. Have a look at the Creative section for my designs and edits.', go: null }
];
let POKES = ['Hey! That tickles 😆', 'Psst… check out my Projects', "I'm awake, I'm awake!", 'Ouch! Gently 😅', 'Want a tour? Open my menu 😉', 'Boop received.'];
const BUSY = { tap: 'Shh, I am tapping the page! 👆', fetch: "Shh, Byte's chasing the ball! 🎾", code: "Shh… I'm in the middle of a commit!", game: 'Nooo, I was about to win! 🎮', coffee: 'Careful, hot coffee! ☕', peek: 'Boo! 👀', stroll: 'Just stretching my legs.' };
const WAKE = { doodle: 'Oh hi! Just playing with the doodles 😄', vr: 'Oh! You\'re back. Lights on! 💡', sleep: "I wasn't sleeping… honest 😴" };
const wakeLine = (a) => (a === 'sleep' && CFG.sleepLine) || WAKE[a];
const LABEL = { tap: 'tapping around the page', fetch: 'playing fetch with Byte', travel: 'travelling to a new section', wake: 'waking up, stretching', code: 'coding at his desk', game: 'playing a mobile game', coffee: 'on a coffee break', peek: 'peeking from below', stroll: 'taking a stroll', doodle: 'playing with the doodles', vr: 'dark mode + VR party', sleep: 'asleep in bed' };
let FREE = ['code', 'game', 'coffee', 'peek', 'stroll', 'tap'];
const IDLE_RANK = { doodle: 1, vr: 2, sleep: 3 };
const MAXACT = { tap: 16000, fetch: 22000, code: 30000, game: 20000, coffee: 16000, peek: 12000, stroll: 10000, travel: 9000, wake: 8000 };

const MAXGAME = 240000;
const MEMKEY = 'wilder.memory.v1';
let PREFS0 = { sound: false, timeOn: false, pet: false, doodles: true, quiet: false, reduced: false, voice: false };
const TOG = [
  ['sound', '🔊 Sound', 'Little beeps for pokes, games, badges'],
  ['doodles', '✨ Background doodles', 'Floating sketches behind the page'],
  ['quiet', '🤫 Quiet mode', 'No chatty speech bubbles'],
  ['reduced', '🐢 Reduced motion', 'Calmer: no wandering, quick trips'],
  ['voice', '🗣 Spoken voice', 'Coming later']
];
const TODS = ['auto', 'morning', 'afternoon', 'evening', 'night'];
const TOD_IC = { morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙' };
const TOD_NAME = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' };
const BADGES = [
  { id: 'hello', ic: '👋', label: 'First hello' }, { id: 'back', ic: '🔁', label: 'Came back' },
  { id: 'poker', ic: '👉', label: '10 pokes' }, { id: 'tourist', ic: '🗺', label: 'Took the tour' },
  { id: 'catcher', ic: '🎯', label: 'Beat him at Catch' }, { id: 'seeker', ic: '🙈', label: 'Found him' },
  { id: 'dancer', ic: '💃', label: 'Dance round 4' }, { id: 'match', ic: '🧭', label: 'Matched a role' },
  { id: 'hire', ic: '✉️', label: 'Sent a message' }
];
const SND = {
  poke: [[880, .07], [660, .07]], click: [[700, .04]], catch: [[990, .06], [1320, .09]], botcatch: [[330, .09, 'square']],
  win: [[523, .1], [659, .1], [784, .1], [1047, .2]], lose: [[392, .12], [330, .12], [262, .22]],
  bark: [[440, .06, 'square'], [300, .09, 'square']], badge: [[784, .08], [1175, .16]], whoosh: [[220, .14, 'triangle'], [440, .14, 'triangle']],
  m0: [[523, .16]], m1: [[659, .16]], m2: [[784, .16]], m3: [[988, .16]]
};
const DOODS = ['★', '✦', '♥', '◆', '☁', '✎', '{ }', '</>'];
const SPOTS = [
  { x: 150, ic: '🪴', name: 'plant' }, { x: 340, ic: '📦', name: 'box' }, { x: 540, ic: '🛋️', name: 'sofa' },
  { x: 740, ic: '🗄️', name: 'cabinet' }, { x: 940, ic: '🌳', name: 'tree' }
];
const MOVES = [{ k: 'wave', label: '👋 Wave' }, { k: 'jump', label: '⬆ Jump' }, { k: 'point', label: '👉 Point' }, { k: 'stretch', label: '🙆 Stretch' }];
let RESUMES = [
  { id: 'fs', title: 'Full Stack Developer Intern Resume', sub: 'Internships · AI-powered apps and scalable web solutions' },
  { id: 'cv', title: 'Curriculum Vitae (CV)', sub: 'Academic profile, projects, NSS service and more' }
];
let EVID = {
  python: 'Skills: Python, AI Hiring Assistant', javascript: 'INTELLI-Query, Nexora-AI, FoodFlow Connect', react: 'Nexora-AI, MedLens, FoodFlow Connect',
  node: 'Skills: Node.js and Express, in 6 projects', mongodb: 'Nexora-AI, Cobra Core, News Without the Noise', sql: 'INTELLI-Query (SQL.js), Skills: MySQL',
  design: 'Posters and graphic design with Canva', video: 'Video editing with CapCut and Canva', leadership: 'NSS Digital Co-Lead, IEEE student member',
  ai: 'INTELLI-Query, Nexora-AI, AI Hiring Assistant', llm: 'AI Hiring Assistant (LLaMA 3.1), Gemini-powered apps', java: 'Skills: Java',
  'full-stack': '8 projects built', communication: 'Organised Vision Genix and a college hackathon', photoshop: 'Vision Genix poster'
};
const SYN = { js: 'javascript', reactjs: 'react', 'node.js': 'node', nodejs: 'node', ui: 'design', premiere: 'video', 'video editing': 'video', ml: 'ai',
  'machine learning': 'ai', genai: 'llm', mongo: 'mongodb', 'full stack': 'full-stack', fullstack: 'full-stack', lead: 'leadership', graphic: 'design', editing: 'video', 'graphic design': 'design' };
const GAPW = ['typescript', 'docker', 'aws', 'kotlin', 'flutter', 'pytorch', 'tensorflow', 'kubernetes', 'django', 'fastapi', 'flask', 'next.js', 'vue',
  'angular', 'excel', 'power bi', 'tableau', 'after effects', 'illustrator', 'user research', 'prototyping', 'c++', 'golang', 'rust', 'testing', 'devops'];
const ROLES = [
  { label: 'Full-stack intern', req: ['javascript', 'react', 'node', 'python', 'mongodb'] },
  { label: 'Frontend intern', req: ['javascript', 'react', 'design', 'typescript'] },
  { label: 'Python backend intern', req: ['python', 'node', 'mongodb', 'sql', 'docker'] },
  { label: 'UI/UX designer', req: ['design', 'user research', 'prototyping'] },
  { label: 'Video editor', req: ['video', 'design', 'after effects'] },
  { label: 'AI/ML intern', req: ['python', 'ai', 'llm', 'pytorch'] }
];
const CF_FIELDS = { 0: { k: 'name', label: "What's your name?", ph: 'e.g. Priya from Acme' }, 1: { k: 'email', label: 'Your email, so he can reply', ph: 'you@company.com' }, 3: { k: 'msg', label: 'Your message', ph: 'What would you like to build together?' } };
const REASONS = ['Internship', 'Freelance project', 'Collaboration', 'Just saying hi'];

export class WBot extends WBotBase {
  constructor(p) {
    super(p);
    this.state = { mode: 'boot', act: null, phase: '', pos: PARK, dur: 1.25, walk: false, flip: false, pose: 'idle',
      desk: { x: 1240, y: AVY, on: false, front: false, dur: 0 }, userDark: false, vrDark: false, quip: '', poked: false, dizzy: false, surf: false,
      offset: 0, live: false, cur: null, idle: 0, step: 0, chars: 0, text: '', preview: false, msgs: [], botTyping: false,
      emo: '', home: 'out', house: { x: -260, on: false, dur: 0 }, door: false, lit: false, gone: false, bed: { x: -360, on: false, dur: 0 }, sleeper: false, travel: null, avIdx: 0, engine: '' };
    const t0 = Date.now();
    this.seq = []; this.last = t0; this.pokes = []; this.nextFree = t0 + 9000; this.nextHi = 0; this.nextFidget = t0 + 5000;
    this.away = false; this.nextAway = 0; this.nextHire = 0; this.tvI = 0; this.gesture = null; this.lastFree = null;
    this.epoch = 0; this.anchor = 0; this.off = 0; this.dead = false; this.stale = 0; this.recovered = 0; this.errs = []; this.lastErr = 0;
    this.safeMode = false; this.reactN = 0; this.chatN = 0; this.miss = 0;
    this.mem = this.loadMem(); this.gameN = 0;
    Object.assign(this.state, PREFS0, this.mem.set || {}, { voice: false, timeOn: false, game: null, xp: null, tab: 'live', toast: '', todOv: 'auto', badgesN: this.mem.badges.length, cf: null, match: null, matchQ: '', resumePick: null, dogHop: 0 });
    this.actAt = t0; this.moveAt = t0; this.homeAt = t0; this.introAt = t0; this.dizzyAt = t0;
  }
  componentDidMount() {
    this.mem.visits = (this.mem.visits || 0) + 1; this.mem.last = Date.now(); this.saveMem();
    this.bg = setTimeout(() => { if (!this.dead) this.safe(() => { this.badge('hello'); if (this.mem.visits > 1) this.badge('back'); }, 'badge'); }, 7000);
    this.boot = setTimeout(() => { if (!this.dead) this.safe(() => this.intro(), 'intro'); }, 900);
    this.tk = setInterval(() => { if (!this.dead) this.safe(() => this.tick(), 'tick'); }, 500);
    this.vis = () => { if (typeof document !== 'undefined' && !document.hidden && !this.dead) this.safe(() => this.watchdog(), 'visible'); };
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', this.vis);
  }
  componentWillUnmount() {
    this.dead = true; this.epoch++;
    this.cancelSeq();
    [this.et, this.aw, this.pt2, this.pk, this.dz, this.boot, this.qt, this.sf, this.bt, this.tt, this.bg].forEach(clearTimeout);
    try { if (this.ac && this.ac.close) this.ac.close(); } catch { /* ignore */ }
    clearInterval(this.tk);
    if (typeof document !== 'undefined' && document.removeEventListener && this.vis) document.removeEventListener('visibilitychange', this.vis);
  }

  /* ---------- engine core: one action at a time, latest wins ---------- */
  viewIdx() { const v = Math.round((Number(this.off) || 0) / SECH); return Math.max(0, Math.min(SECS.length - 1, v)); }
  setOff(v, extra) { if (v !== this.off) { this.offAt = Date.now(); if (!this.fromHost && this.hostNav) { try { this.hostNav(Math.round(v / SECH)); } catch { /* ignore */ } } } this.off = v; this.setState(Object.assign({ offset: v }, extra || {})); }
  locOK() { return !!this.gesture || this.viewIdx() === this.anchor; }
  // Every delayed step belongs to the action that scheduled it. If a newer action began, or the
  // viewer is no longer in the section the action started in, the step is dropped.
  later(fn, ms) {
    const e = this.epoch;
    const id = setTimeout(() => {
      this.seq = this.seq.filter(t => t !== id);
      if (this.dead) return;
      if (e !== this.epoch || !this.locOK()) { this.stale++; return; }
      this.safe(fn, 'step');
    }, ms);
    this.seq.push(id);
  }
  cancelSeq() { this.seq.forEach(clearTimeout); this.seq = []; clearInterval(this.iv); }
  // Start a new action: reject everything the old one had pending and reset what it left behind.
  begin(kind, o) {
    o = o || {};
    const st = this.state;
    this.epoch++;
    this.cancelSeq();
    [this.qt, this.et, this.pk, this.dz, this.bt, this.sf, this.pt2, this.aw].forEach(clearTimeout);
    this.gesture = null;
    const idx = o.anchor != null ? Math.max(0, Math.min(SECS.length - 1, o.anchor)) : this.viewIdx();
    this.anchor = idx; this.actAt = Date.now();
    const p = { menu: false, act: null, phase: '', pose: 'idle', emo: '', quip: '', poked: false, dizzy: false, surf: false, walk: false, flip: false,
      travel: null, sleeper: false, live: false, avIdx: idx, text: '', chars: 0, botTyping: false, preview: false, game: null, ball: { x: 0, y: 0, dur: 0, on: false }, dogAt: null,
      desk: Object.assign({}, st.desk, { on: false, front: false, dur: 0.5 }) };
    if (st.home === 'out') p.gone = false;
    if (!o.keepBed && st.bed && st.bed.x > 0) p.bed = { x: -360, on: true, dur: 1.1 };
    if (!o.keepVr) p.vrDark = false;
    if (o.mode) p.mode = o.mode;
    this.setOff(idx * SECH, p);
  }
  // Last resort after an error or a stuck state: back to a calm idle in the current section.
  hardReset(why) {
    if (this.dead) return;
    const st = this.state, inHome = st.home === 'in', idx = this.viewIdx();
    this.epoch++; this.cancelSeq(); this.gesture = null;
    [this.qt, this.et, this.pk, this.dz, this.bt, this.sf, this.pt2, this.aw].forEach(clearTimeout);
    this.anchor = idx; this.actAt = Date.now();
    this.setOff(idx * SECH, { mode: st.mode === 'chat' ? 'chat' : 'free', act: null, phase: '', pose: 'idle', emo: '', quip: '', poked: false, dizzy: false, surf: false, walk: false, flip: false,
      travel: null, sleeper: false, preview: false, live: false, avIdx: idx, text: '', chars: 0, botTyping: false, vrDark: false, game: null,
      desk: { x: 1240, y: AVY, on: false, front: false, dur: 0 }, bed: { x: -360, on: false, dur: 0 },
      home: inHome ? 'in' : 'out', house: { x: -260, on: false, dur: 0 }, door: false, lit: inHome, gone: inHome,
      pos: inHome ? st.pos : PARK, dur: 0.4 });
    this.nextFree = Date.now() + 6000;
    if (!inHome && why === 'error') this.quip('Oops, tripped! Back on my feet 😅', 2200);
  }
  safe(fn, label) {
    try { return fn(); } catch (err) { this.recover(err, label); }
  }
  recover(err, label) {
    if (this.dead) return;
    try { console.warn('[Wilder] recovered from an error in ' + (label || 'action'), err); } catch { /* ignore */ }
    const now = Date.now();
    this.errs = this.errs.filter(t => now - t < 20000).concat(now);
    this.recovered++; this.lastErr = now;
    if (this.errs.length >= 4) this.safeMode = true;
    try { this.hardReset('error'); } catch { /* never throw out of recovery */ }
  }
  watchdog() {
    if (this.dead) return;
    const now = Date.now(), st = this.state;
    if (!st.pos || !isFinite(st.pos.x) || !isFinite(st.pos.y) || !isFinite(this.off)) { this.hardReset('bad-position'); return; }
    const lim = MAXACT[st.act];
    if (st.act && lim && now - this.actAt > lim) { this.hardReset('stuck-action'); return; }
    if ((st.home === 'going' || st.home === 'coming') && now - this.homeAt > 12000) { this.hardReset('stuck-home'); return; }
    if (st.mode === 'intro' && now - this.introAt > 30000) { this.toFree(); return; }
    if (st.walk && now - this.moveAt > 7000) this.setState({ walk: false, flip: false });
    if (st.dizzy && now - this.dizzyAt > 4500) this.setState({ dizzy: false });
    if (st.gone && st.home === 'out' && st.mode !== 'game' && st.act !== 'sleep' && !this.gesture && !st.travel) this.setState({ gone: false });
    if (this.safeMode && now - this.lastErr > 60000) { this.safeMode = false; this.errs = []; }
    // he must always be in the section the viewer is looking at
    if (st.mode === 'free' && st.home === 'out' && !this.gesture && !st.travel && this.viewIdx() !== st.avIdx) {
      if (++this.miss >= 2) { this.miss = 0; this.travel(this.viewIdx(), st.avIdx); }
    } else this.miss = 0;
  }
  engineText() { return 'dropped ' + this.stale + ' old step' + (this.stale === 1 ? '' : 's') + ' · recovered ' + this.recovered + (this.safeMode ? ' · SAFE MODE' : ''); }

  f() { return 1; }
  freeGap() { return (CFG.playAfter * 1000) * (0.9 + Math.random() * 0.6); }

  moveTo(pos, dur, then, noflip) {
    if (!pos || !isFinite(pos.x) || !isFinite(pos.y)) pos = PARK;
    const p = this.state.pos || PARK;
    const moving = Math.abs(pos.x - p.x) + Math.abs(pos.y - p.y) > 4;
    const d = dur || Math.max(0.6, Math.min(2.6, Math.hypot(pos.x - p.x, pos.y - p.y) / 380));
    this.moveAt = Date.now();
    this.setState({ pos, dur: d, walk: moving, flip: moving && !noflip && pos.x < p.x });
    this.later(() => { this.setState({ walk: false, flip: false }); if (then) then(); }, moving ? d * 1000 : 30);
  }
  quip(text, ms) {
    if (this.state.quiet) return;
    clearTimeout(this.qt);
    this.setState({ quip: text });
    this.qt = setTimeout(() => { if (!this.dead) this.setState({ quip: '' }); }, ms || 2600);
  }
  emote(e, ms) {
    clearTimeout(this.et);
    this.setState({ emo: e });
    if (ms) this.et = setTimeout(() => { if (!this.dead) this.setState({ emo: '' }); }, ms);
  }
  // A short reaction (wave, point, jump...). Only the latest reaction gets to reset the pose.
  react(pose, emo, line, ms) {
    const id = ++this.reactN;
    if (pose) this.setState({ pose });
    if (emo) this.emote(emo, ms || 1800);
    if (line) this.quip(line, ms || 1800);
    if (pose) this.later(() => { if (this.reactN === id) this.setState({ pose: 'idle' }); }, ms || 1800);
  }
  say(text, after) {
    clearInterval(this.iv);
    const e = this.epoch;
    this.setState({ text, chars: 0 });
    this.iv = setInterval(() => {
      if (this.dead || e !== this.epoch) { clearInterval(this.iv); return; }
      const c = this.state.chars + 2;
      if (c >= text.length) { clearInterval(this.iv); this.setState({ chars: text.length }); if (after) this.safe(after, 'say'); }
      else this.setState({ chars: c });
    }, 24);
  }

  /* ---------- behaviour engine ---------- */
  tick() {
    if (this.dead) return;
    this.watchdog();
    this.tickX();
    const st = this.state;
    const idle = (Date.now() - this.last) / 1000;
    const eng = this.engineText();
    if (Math.floor(idle) !== st.idle || eng !== st.engine) this.setState({ idle: Math.floor(idle), engine: eng });
    if (st.mode !== 'free' || st.dizzy || st.home !== 'out' || this.gesture || this.safeMode || st.reduced) return;
    const f = this.f();
    const on = (a) => CFG.acts[a] !== false;
    const target = idleTarget(idle / f, CFG, on);
    if (target && (IDLE_RANK[target] || 0) > (IDLE_RANK[st.act] || 0)) { this.runAct(target); return; }
    if (!target && !st.act && !st.walk && Date.now() > this.nextFree) {
      // activities allowed in this section (Bot studio), weighted by frequency
      const here = CFG.secActs[SECS[this.viewIdx()]];
      const allowed = FREE.filter(a => a !== this.lastFree && CFG.acts[a] !== false && (!here || here.indexOf(a) >= 0));
      if (!allowed.length) { this.nextFree = Date.now() + this.freeGap(); return; }
      const bag = [];
      allowed.forEach((a) => { for (let w = 0; w < (CFG.weights[a] || 2); w++) bag.push(a); });
      const pick = bag[Math.floor(Math.random() * bag.length)];
      this.lastFree = pick; this.runAct(pick); return;
    }
    if (!target && !st.act && !st.walk && st.pose === 'idle' && Date.now() > this.nextFidget && Date.now() < this.nextFree - 2500) {
      const F = ['scratch', 'stretch', 'look', 'tap', 'watch'];
      const fp = F[Math.floor(Math.random() * F.length)];
      this.nextFidget = Date.now() + 4500 + Math.random() * 4000;
      const IL = CFG.idleLines || [], rl = IL.length ? IL[Math.floor(Math.random() * IL.length)] : null;
      const lines = { watch: rl || 'Hmm, is it lunch yet? ⌚', stretch: 'Mmm… 🙆', scratch: rl || 'Hmm, what was I doing?' };
      this.react(fp, null, lines[fp] && Math.random() < 0.5 ? lines[fp] : null, 1900);
    }
  }
  activity() {
    this.last = Date.now();
    const a = this.state.act;
    if (IDLE_RANK[a]) this.wake(a);
  }
  wake(a) {
    if (a === 'sleep') { this.wakeUp(); return; }
    this.begin('wake');
    this.nextFree = Date.now() + this.freeGap();
    this.react('wave', 'happy', wakeLine(a) || 'Oh, hi!', 2400);
    this.walkBack(2600);
  }
  wakeUp() {
    this.begin('wake', { keepBed: true });
    this.setState({ act: 'wake', dur: 0.4, pose: 'stretch' });
    this.emote('sleepy', 2000); this.quip(wakeLine('sleep'), 2600);
    this.later(() => {
      this.setState({ pose: 'idle' });
      this.moveTo({ x: 500, y: AVY }, 1.1, () => {
        this.setState({ bed: { x: -360, on: true, dur: 1.1 } });
        this.later(() => this.endAct(), 1150);
      });
    }, 2000);
  }
  endAct() {
    this.begin('idle');
    this.nextFree = Date.now() + this.freeGap();
    this.walkBack();
  }
  // After any activity (coffee, game, coding, party…) he walks back to his usual spot.
  walkBack(wait) {
    const st = this.state, p = st.pos || PARK;
    if (st.gone || st.home !== 'out' || st.mode !== 'free') return;
    if (Math.abs(p.x - PARK.x) + Math.abs(p.y - PARK.y) <= 8) return;
    this.later(() => {
      const s2 = this.state;
      if (s2.act || s2.gone || s2.home !== 'out' || s2.mode !== 'free') return;
      this.moveTo(PARK, null);
    }, wait || 700);
  }
  runAct(name) {
    const keepVr = name === 'sleep' && !!this.state.vrDark;
    this.begin('act', { keepVr });
    this.setState({ act: name, phase: 'go' });
    const done = (ms, line) => this.later(() => { this.endAct(); if (line) this.quip(line); }, ms);
    switch (name) {
      case 'code': {
        const y = AVY, dy = Math.round(68 * S);
        this.moveTo({ x: 1220, y }, 1.4, () => {
          this.setState({ phase: 'drag', desk: { x: 1400, y: y + dy, on: true, front: false, dur: 0 } });
          this.later(() => {
            this.moveTo({ x: 640, y }, 2.6, () => {
              this.setState({ phase: 'sit', desk: { x: 640 - Math.round(40 * S), y: y + dy, on: true, front: true, dur: 0.6 } });
              this.later(() => { this.setState({ phase: 'type' }); this.quip('Time to ship something 💻', 2200); }, 700);
              done(15000, 'git push ✅ Done!');
            }, true);
            this.setState({ desk: { x: 640 + Math.round(150 * S), y: y + dy, on: true, front: false, dur: 2.6 } });
          }, 80);
        });
        break;
      }
      case 'game':
        this.moveTo({ x: 420, y: AVY }, 1.3, () => {
          this.setState({ phase: 'play' });
          this.later(() => this.quip('New high score! 🎮', 2200), 6500);
          done(11000);
        });
        break;
      case 'coffee':
        this.moveTo({ x: 560, y: AVY }, 1.3, () => {
          this.setState({ phase: 'sip' });
          this.later(() => this.quip('Coffee break ☕', 2000), 900);
          done(9000);
        });
        break;
      case 'peek':
        this.moveTo({ x: 700, y: 920 }, 1.1, () => {
          this.moveTo({ x: 700, y: 832 }, 0.7, () => {
            this.setState({ phase: 'peek' });
            this.later(() => this.quip('👀', 1500), 500);
            this.later(() => { this.setState({ phase: 'go' }); this.moveTo({ x: 700, y: 920 }, 0.6, () => this.moveTo(PARK, 1.4, () => this.endAct())); }, 4200);
          });
        });
        break;
      case 'stroll': {
        const x = 220 + Math.round(Math.random() * 700);
        this.moveTo({ x, y: AVY }, 2.2, () => {
          this.setState({ pose: 'think' });
          this.later(() => { this.setState({ pose: 'idle' }); this.moveTo(PARK, 2.2, () => this.endAct()); }, 1600);
        });
        break;
      }
      case 'fetch': {
        if (!this.state.pet) { this.endAct(); break; }
        const dogY = AVY + Math.round(197 * S) - 66, floorY = AVY + Math.round(197 * S) - 16, mouthY = dogY + 14;
        let n = 0;
        const throwOnce = () => {
          const px = this.state.pos.x, hx = px + Math.round(118 * S), hy = AVY + Math.round(96 * S);
          const tx = 600 + Math.round(Math.random() * 380), back = Math.max(4, px - 70);
          this.setState({ pose: 'point', ball: { x: hx, y: hy, dur: 0, on: true, fly: false }, dogAt: null });
          this.quip(['Byte! Fetch! 🎾', 'Go get it! 🐶', 'Last one, Byte!'][n] || 'Fetch!', 1400);
          this.later(() => { this.setState({ ball: { x: tx, y: floorY, dur: 1.1, on: true, fly: true }, dogAt: { x: tx - 46, dur: 1.25 } }); this.snd('bark'); }, 260);
          this.later(() => this.setState({ pose: 'idle' }), 700);
          this.later(() => this.setState({ dogAt: { x: back, dur: 1.4, back: true }, ball: { x: back + 2, y: mouthY, dur: 1.4, on: true, fly: false } }), 1600);
          this.later(() => {
            n++; this.emote('happy', 1000);
            if (n < 3) { throwOnce(); return; }
            this.setState({ ball: { x: 0, y: 0, dur: 0, on: false }, dogAt: null, pose: 'jump' });
            this.quip('Good boy, Byte! 🦴', 1800); this.badge('fetch');
            done(1500);
          }, 3150);
        };
        this.moveTo({ x: 240, y: AVY }, null, () => { this.setState({ phase: 'play' }); throwOnce(); });
        break;
      }
      case 'doodle':
      case 'tap':
        this.tapAround();
        break;
      case 'vr':
        this.moveTo({ x: 910, y: 72 }, 1.6, () => {
          this.setState({ phase: 'reach' });
          this.later(() => { this.setState({ vrDark: true }); this.quip('Lights off… 😎', 1800); }, 700);
          this.later(() => { this.setState({ phase: 'go' }); this.moveTo({ x: 470, y: AVY }, 1.5, () => this.setState({ phase: 'dance' })); }, 1700);
        });
        break;
      case 'sleep':
        this.setState({ bed: { x: -360, on: true, dur: 0 } });
        this.later(() => this.setState({ bed: { x: 230, on: true, dur: 1.1 } }), 60);
        this.moveTo({ x: 470, y: AVY }, null, () => {
          this.setState({ pose: 'stretch' }); this.emote('sleepy', 0); this.quip('*yawn*… bedtime 😴', 1800);
          this.later(() => {
            this.setState({ pose: 'idle' });
            this.moveTo({ x: 300, y: AVY - 12 }, 0.7, () => { this.setState({ gone: true, dur: 0.45, sleeper: true, phase: 'sleep' }); this.emote('', 0); }, true);
          }, 1900);
        });
        break;
    }
  }
  dizzy() {
    this.begin('dizzy');
    this.dizzyAt = Date.now();
    this.setState({ dizzy: true });
    this.quip('Okay okay, I\'m dizzy 😵‍💫', 2400);
    this.later(() => this.setState({ dizzy: false }), 2600);
  }


  /* ---------- host glue (Main portfolio) ---------- */
  hostSync(idx) {
    if (this.dead) return;
    idx = Math.max(0, Math.min(SECS.length - 1, idx | 0));
    const from = this.viewIdx();
    if (idx === from) return;
    let st = this.state;
    if (st.mode === 'intro') { this.toFree(); st = this.state; }
    this.fromHost = true; this.setOff(idx * SECH, { avIdx: idx }); this.fromHost = false;
    const free = st.mode === 'free' && st.home === 'out' && !st.gone && !this.silent;
    // an activity in progress (coding, game, coffee...) simply carries on at the new section's base
    const allowed = idx < from ? CFG.travelUp : CFG.travelDown;
    if (!free || (st.act && st.act !== 'travel') || !allowed || CFG.off[SECS[idx]]) { this.anchor = idx; if (this.hostShown) this.hostShown(idx, 0); return; }
    this.activity(); this.travel(idx, from);
    if (this.hostShown) this.hostShown(idx, 780);
  }
  tapAround() {
    let n = 0;
    const one = () => {
      const tx = 220 + Math.random() * 1080, ty = 150 + Math.random() * 500;
      this.moveTo({ x: Math.max(60, Math.min(1120, tx - 190)), y: AVY }, null, () => {
        this.setState({ phase: 'tap', pose: 'point' });
        this.later(() => { this.setState({ tap: { x: tx, y: ty, k: Date.now(), n: ((this.state.tap && this.state.tap.n) || 0) + 1 } }); if (this.hostTap) { try { this.hostTap(tx, ty); } catch { /* ignore */ } } }, 450);
        this.later(() => { n++; if (n < 3) { this.setState({ phase: 'go', pose: 'idle' }); one(); } else { this.endAct(); } }, 1300);
      });
    };
    one();
  }
  /* ---------- user input ---------- */
  pt(e) {
    const el = typeof document !== 'undefined' ? document.getElementById('wb-stage') : null;
    if (!el || !e) return null;
    const r = el.getBoundingClientRect();
    const s = r.width / 1440 || 1;
    const x = (e.clientX - r.left) / s, y = (e.clientY - r.top) / s;
    return isFinite(x) && isFinite(y) ? { x, y } : null;
  }
  onMove(e) {
    this.curP = this.pt(e);
    this.activity();
    clearTimeout(this.aw);
    if (this.away) {
      this.away = false;
      const s0 = this.state;
      if (s0.mode === 'free' && s0.home === 'out' && !s0.act && !s0.walk && !s0.gone && !s0.travel) this.react('jump', 'happy', "Yay, you're back! 🎉", 1800);
    }
    if (this.raf) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    this.raf = raf(() => {
      this.raf = null;
      if (this.dead) return;
      this.safe(() => {
        this.setState({ cur: this.curP });
        const st = this.state, c = this.curP;
        if (!c || st.mode !== 'free' || st.act || st.walk || st.dizzy || st.travel || st.home !== 'out' || st.gone || Date.now() < this.nextHi) return;
        const hx = st.pos.x + 75 * S, hy = st.pos.y + 60 * S;
        if (Math.hypot(c.x - hx, c.y - hy) < 130) { this.nextHi = Date.now() + 9000; this.react('wave', 'happy', 'Hi there! 👋', 1800); }
      }, 'cursor');
    });
  }
  onLeave() {
    this.setState({ cur: null });
    clearTimeout(this.aw);
    this.aw = setTimeout(() => {
      if (this.dead) return;
      const st = this.state;
      if (st.mode === 'free' && st.home === 'out' && !st.act && !st.gone && !st.travel && Date.now() > this.nextAway) {
        this.nextAway = Date.now() + 20000; this.away = true;
        this.quip('Where are you going? 🥺', 2400); this.emote('sad', 2400);
      }
    }, 700);
  }
  onWheel(e) {
    this.activity();
    const st = this.state;
    if (st.mode !== 'free' || st.home !== 'out') return;
    const max = (SECS.length - 1) * SECH;
    if (!this.gesture) {
      const from = this.viewIdx();
      const p0 = st.travel ? SPOT : st.pos;
      this.begin('scroll', { anchor: from });
      this.gesture = { off0: from * SECH, pos0: p0, from };
    }
    const off = Math.max(0, Math.min(max, (Number(this.off) || 0) + (Number(e && e.deltaY) || 0)));
    this.setOff(off, { live: true, walk: false });
    clearTimeout(this.sf);
    const ep = this.epoch;
    this.sf = setTimeout(() => { if (!this.dead && ep === this.epoch) this.safe(() => this.settle(), 'settle'); }, 320);
  }
  settle() {
    const g = this.gesture; this.gesture = null;
    if (!g) return;
    const idx = this.viewIdx();
    this.setOff(idx * SECH, { live: false });
    if (idx === g.from) { this.anchor = idx; this.nextFree = Date.now() + 4000; return; }
    this.travel(idx, g.from);
  }
  travel(idx, from) {
    const n = Math.abs(idx - from), dir = idx > from ? 'down' : 'up';
    const list = dir === 'down' ? ['elev', 'swing', 'pole', 'bike', 'para', 'skate'] : ['elev', 'swing', 'bike', 'balloon', 'skate'];
    const pref = VEH[CFG.arrival[SECS[idx]]];
    const mode = n >= 2 ? 'plane' : pref && (dir === 'down' ? pref !== 'balloon' : pref !== 'pole' && pref !== 'para') ? pref : list[(this.tvI++) % list.length];
    const st0 = this.state, x0 = st0.pos.x, y0 = st0.pos.y;
    const sec = LABELS[SECS[idx]], sl = (o) => Object.assign({ mode: 'slide', dir, n, out: false }, o);
    this.begin('travel', { anchor: idx });
    this.setState({ act: 'travel', phase: 'slide', pos: { x: x0, y: y0 }, dur: 0, walk: false, flip: false, travel: sl({ sl: 'pre' }) });
    this.snd('whoosh');
    // 1) he walks off to the left and fades while the old line fades out
    this.later(() => this.setState({ pos: { x: -240, y: y0 }, dur: 0.6, walk: true, flip: true, travel: sl({ sl: 'exit' }) }), 40);
    const T = this.state.reduced ? 0.3 : TV_T[mode];
    const L = { elev: '🔔 Ding! Next floor: ' + sec, swing: 'Wheee! 🌿 Welcome to ' + sec, pole: 'Fireman style! 🚒 This is ' + sec, bike: 'Beep beep! 🚲 ' + sec + ', coming up', para: 'Geronimo! 🪂 Landed in ' + sec, balloon: 'Going up! 🎈 Back to ' + sec, skate: 'Kickflip! 🛹 Here’s ' + sec, plane: 'Whoa, you skipped ' + n + ' sections! ✈️ Flew straight to ' + sec };
    // 2) the new section's line is ready: he arrives by lift, rope, pole, bike, parachute, balloons, skateboard or plane
    this.later(() => this.setState({ phase: mode, pos: SPOT, dur: 0, walk: false, flip: false, travel: { mode, dir, n, out: false, sl: 'hold' } }), 780);
    this.later(() => { this.setState({ travel: { mode, dir, n, out: false } }); this.emote('happy', 0); }, 800);
    this.later(() => { this.setState({ travel: { mode, dir, n, out: true } }); this.quip(this.arrivalLine(SECS[idx], L[mode], n), 2600); }, 800 + T * 1000);
    this.later(() => { this.setState({ travel: null, act: null, phase: '', walk: false }); this.emote('', 0); this.last = Date.now(); this.nextFree = Date.now() + this.freeGap(); }, 800 + T * 1000 + (mode === 'plane' ? 2100 : 1350));
  }
  // CMS lines: the section's own arrival line wins; the general travel lines are mixed in with the vehicle's line
  arrivalLine(id, vehicleLine, n) {
    const own = CFG.secLines && CFG.secLines[id];
    if (own) return own;
    const tl = CFG.travelLines || [];
    if (n < 2 && tl.length && Math.random() < 0.34) return tl[Math.floor(Math.random() * tl.length)];
    return vehicleLine;
  }
  travelBy(k) {
    const st = this.state;
    if (st.home !== 'out') return;
    const from = this.viewIdx();
    let to = from + k;
    if (k === 3 && to > SECS.length - 1) to = from - 3;
    to = Math.max(0, Math.min(SECS.length - 1, to));
    if (st.mode !== 'free') this.toFree();
    if (to === from) { this.quip(k > 0 ? "That's the last section!" : "We're already at the top!", 1800); return; }
    this.travel(to, from);
  }
  poke(e) {
    if (e && e.stopPropagation) e.stopPropagation();
    const st = this.state;
    if (st.menu) { this.setState({ menu: false }); return; }
    if (st.mode === 'free' && st.home === 'out' && !st.travel && !st.gone) this.setState({ menu: true });
    if (st.mode !== 'free' || st.home !== 'out' || st.gone || st.travel || st.act === 'wake') return;
    const a = st.act;
    if (IDLE_RANK[a]) { this.last = Date.now(); this.wake(a); return; }
    this.last = Date.now();
    this.mem.pokes = (this.mem.pokes || 0) + 1; this.saveMem(); if (this.mem.pokes >= 10) this.badge('poker');
    this.snd('poke');
    const now = Date.now();
    this.pokes = this.pokes.filter(t => now - t < 3000).concat(now);
    if (this.pokes.length >= 5) { this.pokes = []; this.dizzy(); return; }
    this.setState({ poked: true });
    clearTimeout(this.pk); this.pk = setTimeout(() => { if (!this.dead) this.setState({ poked: false }); }, 460);
    if (a) { this.emote('grumpy', 1800); this.quip(BUSY[a] || 'Hey!'); return; }
    this.emote('surprised', 0);
    clearTimeout(this.et); this.et = setTimeout(() => { if (!this.dead) this.emote('happy', 1400); }, 500);
    this.quip(POKES[Math.floor(Math.random() * POKES.length)]);
  }

  /* ---------- his house ---------- */
  toggleHome() {
    const h = this.state.home;
    if (h === 'out') this.goHome(); else if (h === 'in') this.comeOut();
  }
  goHome() {
    this.begin('home');
    this.homeAt = Date.now();
    this.setState({ mode: 'free', home: 'going', house: { x: -260, on: true, dur: 0 }, door: false, lit: false });
    this.later(() => this.setState({ house: { x: 20, on: true, dur: 0.95 } }), 60);
    this.moveTo({ x: 250, y: AVY }, null, () => {
      this.setState({ pose: 'wave' }); this.emote('happy', 0); this.quip('Meet you soon! 👋', 2000);
      this.later(() => {
        this.setState({ pose: 'idle', door: true });
        this.moveTo({ x: 20, y: AVY }, 1.0, () => {
          this.setState({ gone: true, dur: 0.45 }); this.emote('', 0);
          this.later(() => this.setState({ door: false }), 500);
          this.later(() => this.setState({ lit: true }), 900);
          this.later(() => this.setState({ house: { x: -260, on: true, dur: 0.95 } }), 2600);
          this.later(() => this.setState({ home: 'in', house: { x: -260, on: false, dur: 0 } }), 3600);
        });
      }, 2100);
    });
  }
  comeOut() {
    this.begin('home');
    this.homeAt = Date.now();
    this.setState({ home: 'coming', lit: true, door: false, gone: true, pos: { x: 20, y: AVY }, dur: 0, house: { x: -260, on: true, dur: 0 } });
    this.later(() => this.setState({ house: { x: 20, on: true, dur: 0.95 } }), 60);
    this.later(() => this.setState({ door: true }), 1100);
    this.later(() => this.setState({ gone: false, dur: 0.4, lit: false }), 1450);
    this.later(() => this.moveTo({ x: 250, y: AVY }, 1.0, () => {
      this.setState({ door: false, pose: 'jump' }); this.emote('happy', 2600);
      this.quip("I'm back! Did you miss me? 😄", 2600);
      this.later(() => this.setState({ pose: 'idle', house: { x: -260, on: true, dur: 0.95 } }), 1800);
      this.later(() => { this.setState({ home: 'out', house: { x: -260, on: false, dur: 0 } }); this.last = Date.now(); this.nextFree = Date.now() + 6000; this.moveTo(PARK); }, 2900);
    }), 1900);
  }

  /* ---------- guide: intro, tour, chat ---------- */
  intro() {
    this.begin('intro', { anchor: 0, mode: 'intro' });
    this.introAt = Date.now();
    this.setState({ step: 0 });
    const g = this.greet();
    this.moveTo(PARK, 1.25, () => { this.setState({ pose: 'wave' }); this.emote('happy', 2600); this.say(g + (TOUR.length && QA.length ? " Want a 40-second tour of my portfolio, or would you rather ask me something?" : TOUR.length ? ' Want a 40-second tour of my portfolio?' : QA.length ? ' Want to ask me something about his work?' : ' Have a look around!'), () => this.later(() => { if (this.state.mode === 'intro') { this.toFree(); this.quip("No rush. I'll be around 😊"); } }, 12000)); });
  }
  startTour() { this.go(0); }
  go(i) {
    const s = TOUR[i];
    if (!s) return;
    this.begin('tour', { anchor: Math.max(0, SECS.indexOf(s.sec)), mode: 'tour' });
    this.setState({ step: i, preview: !!s.preview });
    if (i === TOUR.length - 1) this.badge('tourist');
    this.moveTo({ x: s.x, y: s.y }, 1.25, () => {
      this.setState({ pose: s.pose });
      this.say(s.text, () => {
        if (s.focus) { this.later(() => this.next(), 1200); return; }
        if (this.props.autoplay !== false && i < TOUR.length - 1) this.later(() => this.next(), 2600);
      });
    });
  }
  next() { if (this.state.step < TOUR.length - 1) this.go(this.state.step + 1); }
  back() { if (this.state.step > 0) this.go(this.state.step - 1); }
  toFree() {
    this.begin('free', { mode: 'free' });
    this.last = Date.now(); this.nextFree = Date.now() + 6000;
    this.moveTo(PARK, 1.25);
  }
  openChat() {
    this.begin('chat', { mode: 'chat' });
    this.setState({ msgs: this.state.msgs.length ? this.state.msgs : [{ me: false, text: "Ask me anything about Wilder's work, skills or availability." }] });
    this.moveTo(PARK, 1.25);
  }
  // The newest question wins: an answer still on its way for an older one is thrown away.
  ask(q) {
    if (this.state.mode !== 'chat') return;
    clearTimeout(this.bt);
    const id = ++this.chatN, ep = this.epoch;
    const msgs = this.state.msgs.concat([{ me: true, text: q.label }]).slice(-5);
    this.setState({ msgs, botTyping: true, pose: 'think' });
    this.bt = setTimeout(() => {
      if (this.dead || ep !== this.epoch || id !== this.chatN) { this.stale++; return; }
      this.safe(() => {
        const idx = q.go ? SECS.indexOf(q.go) : -1;
        this.setState({ botTyping: false, msgs: this.state.msgs.concat([{ me: false, text: q.a }]).slice(-5), pose: q.go ? 'point' : 'talk' });
        if (idx >= 0) { this.anchor = idx; this.setOff(idx * SECH, { live: false, avIdx: idx }); }
        this.bt = setTimeout(() => { if (!this.dead && ep === this.epoch && id === this.chatN) this.setState({ pose: 'idle' }); }, 1800);
      }, 'answer');
    }, 1100);
  }

  /* ================= extras: prefs, memory, time, sound ================= */
  loadMem() {
    const d = { visits: 0, name: '', badges: [], last: 0, pokes: 0, set: {} };
    try { const r = typeof localStorage !== 'undefined' ? localStorage.getItem(MEMKEY) : null; const m = r ? JSON.parse(r) : null; if (m && typeof m === 'object') return Object.assign(d, m, { badges: Array.isArray(m.badges) ? m.badges : [] }); } catch { /* storage blocked */ }
    return d;
  }
  saveMem() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(MEMKEY, JSON.stringify(this.mem)); } catch { /* ignore */ } }
  forgetMe() {
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(MEMKEY); } catch { /* ignore */ }
    this.mem = { visits: 1, name: '', badges: [], last: Date.now(), pokes: 0, set: {} };
    this.setState(Object.assign({ badgesN: 0, memV: Date.now() }, PREFS0));
    this.toast('Memory cleared. Nice to meet you… again 👋');
    this.react('wave', 'happy', null, 1600);
  }
  badge(id) {
    if (!this.mem || this.mem.badges.indexOf(id) >= 0) return;
    const b = BADGES.find(x => x.id === id); if (!b) return;
    this.mem.badges.push(id); this.saveMem();
    this.setState({ badgesN: this.mem.badges.length });
    this.toast('🏅 Badge unlocked: ' + b.ic + ' ' + b.label);
    this.snd('badge');
  }
  toast(t) {
    clearTimeout(this.tt);
    this.setState({ toast: t });
    this.tt = setTimeout(() => { if (!this.dead) this.setState({ toast: '' }); }, 2800);
  }
  setPref(k) {
    if (k === 'voice') { this.toast('Spoken voice is coming in a later update 🗣'); return; }
    const v = !this.state[k];
    this.mem.set = Object.assign({}, this.mem.set, { [k]: v }); this.saveMem();
    this.setState({ [k]: v });
    if (k === 'sound' && v) this.snd('badge', true);
    if (k === 'reduced' && v && this.state.mode === 'free') this.endAct();
    if (k === 'timeOn') this.toast(v ? 'Time of day on: ' + TOD_IC[this.todNow(true)] + ' ' + TOD_NAME[this.todNow(true)] : 'Time of day off');
    if (k === 'pet' && v && this.state.home === 'out') { this.toast('Byte says woof! 🐶'); this.snd('bark'); }
  }
  setTod(t) { this.setState({ todOv: t, timeOn: true }); this.mem.set = Object.assign({}, this.mem.set, { timeOn: true }); this.saveMem(); }
  todNow() {
    const o = this.state.todOv;
    if (o && o !== 'auto') return o;
    const h = new Date().getHours();
    return h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
  }
  greet() {
    const n = this.mem.name, v = this.mem.visits;
    const g = this.state.timeOn ? { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Burning the midnight oil' }[this.todNow()] : 'Hello';
    return v > 1 ? g + (n ? ', ' + n : '') + '! Welcome back, visit #' + v + ' 😄' : (CFG.greet || g + "! I'm Wilder 👋");
  }
  snd(kind, force) {
    if (!force && !this.state.sound) return;
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      this.ac = this.ac || new AC();
      const ac = this.ac; if (ac.state === 'suspended' && ac.resume) ac.resume();
      let t = ac.currentTime;
      (SND[kind] || SND.click).forEach(([f, d, type]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.03); t += d * 0.9;
      });
    } catch { /* audio is optional */ }
  }
  tickX() {
    const st = this.state;
    if (st.mode === 'game' && Date.now() - this.actAt > MAXGAME) { this.toFree(); return; }
    if (false) {
      this.badge('night');
      if (st.mode === 'free' && !st.act && !st.walk && st.home === 'out' && Date.now() > (this.nextYawn || 0)) {
        this.nextYawn = Date.now() + 90000;
        if (this.nextYawn && (Date.now() - this.last) > 8000) this.react('stretch', 'sleepy', "It's late… 🌙 don't stay up too long!", 2400);
      }
    }
  }
  callTo(i, e) {
    const st = this.state;
    if (this.gesture) return;
    if (st.home !== 'out') { if (st.home === 'in') this.comeOut(); return; }
    const pt = this.pt(e);
    const tx = pt ? Math.max(20, Math.min(1340, Math.round(pt.x - 60))) : PARK.x;
    const from = st.avIdx, view = this.viewIdx();
    this.setState({ xp: null });
    if (from !== i || view !== i) { this.begin('call', { mode: 'free', anchor: from }); this.travel(i, from); return; }
    this.begin('call', { mode: 'free', anchor: i });
    this.last = Date.now(); this.nextFree = Date.now() + 9000;
    this.emote('surprised', 600); this.quip('Coming! 🏃', 1200);
    this.moveTo({ x: tx, y: AVY }, null, () => this.react('wave', 'happy', "I'm here! 👋", 1600));
  }
  // a quiet "line click" after each scroll: puts him back on his line when he is idle
  scrollRecall() {
    const st = this.state;
    if (!CFG.recall) return;
    if (this.dead || this.gesture || st.gone || st.home !== 'out' || st.mode !== 'free') return;
    if (st.travel || st.act === 'travel') return;
    // the visitor is active: stop any game/coding/coffee and stand on the line
    if (st.act) { this.begin('idle'); }
    this.nextFree = Math.max(this.nextFree || 0, Date.now() + 8000);
    const i = this.viewIdx();
    if (this.hostShown) this.hostShown(i, 0);
    const x = Math.max(20, Math.min(1340, Math.round(st.pos && st.pos.x != null ? st.pos.x : PARK.x)));
    const cur = this.state.pos;
    if (cur && Math.abs(cur.y - AVY) < 2 && cur.x >= 20 && cur.x <= 1340 && this.state.pose === 'idle') return;
    this.anchor = i;
    this.moveTo({ x, y: AVY }, null, () => {});
  }
  dogPoke() {
    if (this.state.home !== 'out') return;
    this.snd('bark'); this.setState({ dogHop: Date.now() });
    this.toast('Byte: Woof! 🐶');
    if (this.state.mode === 'free' && !this.state.act) this.react('point', 'happy', 'That’s Byte, my robot pup 🐶', 2000);
  }

  /* ================= games ================= */
  gameOK() {
    if (this.state.home !== 'out') { this.toast('Press Show Wilder at the top first'); return false; }
    return true;
  }
  upd(o) { const s = this.state.game; if (s) this.setState({ game: Object.assign({}, s, o) }); }
  startCatch() {
    if (!this.gameOK()) return;
    this.setState({ xp: null });
    this.begin('game', { mode: 'game' });
    const gid = ++this.gameN;
    this.setState({ game: { kind: 'catch', gid, you: 0, bot: 0, items: [], end: Date.now() + 20000, over: false, line: 'Click the doodles before I grab them!' } });
    this.moveTo({ x: 520, y: AVY }, 0.8);
    let nid = 0;
    const spawn = () => {
      const s = this.state.game; if (!s || s.gid !== gid || s.over) return;
      if (Date.now() >= s.end) { this.endCatch(); return; }
      const live = s.items.filter(i => Date.now() - i.born < 2900);
      if (live.length < 6) live.push({ id: ++nid, x: Math.round(150 + Math.random() * 880), y: Math.round(120 + Math.random() * 520), ic: DOODS[Math.floor(Math.random() * DOODS.length)], born: Date.now() });
      this.upd({ items: live });
      this.later(spawn, 620);
    };
    spawn();
    const bot = () => {
      const s = this.state.game; if (!s || s.gid !== gid || s.over) return;
      const p = this.state.pos;
      const it = s.items.slice().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (it) {
        this.moveTo({ x: Math.max(20, Math.min(1000, it.x - 55)), y: Math.max(90, Math.min(AVY, it.y - 70)) }, 0.6, () => {
          const s2 = this.state.game; if (!s2 || s2.gid !== gid || s2.over) return;
          if (s2.items.some(i => i.id === it.id)) { this.upd({ bot: s2.bot + 1, items: s2.items.filter(i => i.id !== it.id) }); this.snd('botcatch'); this.emote('happy', 600); }
        }, true);
      }
      this.later(bot, 1500 + Math.random() * 600);
    };
    this.later(bot, 1300);
  }
  catchHit(id) {
    const s = this.state.game; if (!s || s.kind !== 'catch' || s.over) return;
    if (!s.items.some(i => i.id === id)) return;
    this.upd({ you: s.you + 1, items: s.items.filter(i => i.id !== id) });
    this.snd('catch'); this.emote('surprised', 500);
  }
  endCatch() {
    const s = this.state.game; if (!s) return;
    const win = s.you > s.bot, tie = s.you === s.bot;
    this.upd({ over: true, items: [], line: win ? 'You win ' + s.you + '–' + s.bot + '! I demand a rematch 😤' : tie ? 'A tie, ' + s.you + '–' + s.bot + '! Rematch?' : 'I win ' + s.bot + '–' + s.you + '! 😎 Try again?' });
    this.moveTo({ x: 520, y: AVY }, 0.9, () => {
      this.setState({ pose: win ? 'idle' : 'jump' }); this.emote(win ? 'sad' : 'happy', 2400);
    });
    if (win) this.badge('catcher');
    this.snd(win ? 'win' : 'lose');
  }
  startHide() {
    if (!this.gameOK()) return;
    this.setState({ xp: null });
    this.begin('game', { mode: 'game' });
    const gid = ++this.gameN, spot = Math.floor(Math.random() * SPOTS.length);
    this.setState({ game: { kind: 'hide', gid, phase: 'count', spot, tries: 3, wrong: [], peek: false, over: false, line: 'Close your eyes… 3' } });
    this.setState({ pose: 'shy' }); this.emote('happy', 0);
    this.later(() => this.upd({ line: 'Close your eyes… 2' }), 900);
    this.later(() => this.upd({ line: 'Close your eyes… 1' }), 1800);
    this.later(() => {
      this.setState({ gone: true, dur: 0.35, pose: 'idle' }); this.snd('whoosh');
      this.later(() => {
        this.setState({ pos: { x: SPOTS[spot].x - 20, y: AVY }, dur: 0 });
        this.upd({ phase: 'seek', line: 'Ready or not! Where am I? 3 tries.' });
        this.later(() => this.upd({ peek: true, line: 'Psst… something is peeking out 👀' }), 9000);
      }, 400);
    }, 2700);
  }
  hideHit(i) {
    const s = this.state.game; if (!s || s.kind !== 'hide' || s.phase !== 'seek') return;
    if (s.wrong.indexOf(i) >= 0) return;
    if (i === s.spot) {
      this.upd({ phase: 'found', over: true, line: 'You found me! 🎉 Behind the ' + SPOTS[i].name + '.' });
      this.setState({ gone: false, dur: 0.3 }); this.react('jump', 'surprised', null, 1600);
      this.badge('seeker'); this.snd('win');
      return;
    }
    const t = s.tries - 1; this.snd('click');
    if (t <= 0) {
      this.upd({ tries: 0, wrong: s.wrong.concat(i), phase: 'lost', over: true, line: 'Ha! I was behind the ' + SPOTS[s.spot].name + ' 😜' });
      this.setState({ gone: false, dur: 0.3 }); this.react('jump', 'happy', null, 1600); this.snd('lose');
    } else this.upd({ tries: t, wrong: s.wrong.concat(i), line: 'Not behind the ' + SPOTS[i].name + '. ' + t + ' tr' + (t === 1 ? 'y' : 'ies') + ' left.' });
  }
  startDance() {
    if (!this.gameOK()) return;
    this.setState({ xp: null });
    this.begin('game', { mode: 'game' });
    const gid = ++this.gameN;
    this.setState({ game: { kind: 'dance', gid, round: 1, seq: [Math.floor(Math.random() * 4)], input: 0, phase: 'show', best: 0, over: false, lit: -1, line: 'Watch my moves, then copy them!' } });
    this.moveTo({ x: 520, y: AVY }, 0.8, () => this.danceRound(gid));
  }
  danceRound(gid) {
    const s = this.state.game; if (!s || s.gid !== gid) return;
    const seq = s.seq.concat([Math.floor(Math.random() * 4)]);
    this.upd({ seq, input: 0, phase: 'show', lit: -1, line: 'Round ' + s.round + ': watch!' });
    seq.forEach((m, j) => {
      this.later(() => { this.setState({ pose: MOVES[m].k }); this.upd({ lit: m }); this.snd('m' + m); }, 750 * j + 500);
      this.later(() => { this.setState({ pose: 'idle' }); this.upd({ lit: -1 }); }, 750 * j + 1100);
    });
    this.later(() => this.upd({ phase: 'you', line: 'Your turn! Copy ' + seq.length + ' moves.' }), 750 * seq.length + 650);
  }
  danceHit(m) {
    const s = this.state.game; if (!s || s.kind !== 'dance' || s.phase !== 'you') return;
    this.snd('m' + m); this.setState({ pose: MOVES[m].k });
    this.later(() => this.setState({ pose: 'idle' }), 380);
    if (m !== s.seq[s.input]) {
      this.upd({ phase: 'out', over: true, line: 'Oops, wrong move! You cleared ' + (s.round - 1) + ' round' + (s.round === 2 ? '' : 's') + '.' });
      this.emote('grumpy', 2000); this.snd('lose'); return;
    }
    const n = s.input + 1;
    if (n < s.seq.length) { this.upd({ input: n }); return; }
    const done = s.round;
    this.upd({ input: n, phase: 'ok', best: done, line: 'Nailed it! 🔥' });
    this.emote('happy', 1200);
    if (done >= 4) this.badge('dancer');
    if (done >= 6) { this.upd({ phase: 'won', over: true, line: 'You copied my whole routine! 🏆' }); this.setState({ pose: 'jump' }); this.snd('win'); return; }
    const gid = s.gid;
    this.later(() => { this.upd({ round: done + 1 }); this.danceRound(gid); }, 1000);
  }

  /* ================= recruiter helpers ================= */
  openXp(k) {
    if (this.state.mode === 'game' || this.state.mode === 'tour' || this.state.mode === 'intro') this.toFree();
    if (this.state.mode === 'chat') this.toFree();
    const o = { xp: k };
    if (k === 'contact') o.cf = { step: 0, name: this.mem.name || '', email: '', reason: '', msg: '', err: '' };
    if (k === 'match') o.match = null;
    if (k === 'resume') o.resumePick = null;
    this.setState(o);
    const L = { resume: 'Which résumé would you like? 📄', match: 'Tell me the role, I’ll check the fit 🧭', contact: 'Let’s write to him together ✉️' };
    if (this.state.home === 'out') this.react('point', 'happy', L[k], 2000);
  }
  closeXp() { this.setState({ xp: null }); }
  pickResume(id) {
    this.setState({ resumePick: id });
    this.snd('click');
    if (this.state.home === 'out') this.react('jump', 'happy', 'Here you go! 📄', 1600);
  }
  runMatch(role) {
    let req;
    if (role) req = role.req;
    else {
      const t = ' ' + String(this.state.matchQ || '').toLowerCase().replace(/[,/;|()]+/g, ' ') + ' ';
      const found = [];
      const add = (k) => { if (found.indexOf(k) < 0) found.push(k); };
      Object.keys(SYN).forEach(w => { if (t.indexOf(' ' + w + ' ') >= 0) add(SYN[w]); });
      Object.keys(EVID).concat(GAPW).forEach(w => { if (t.indexOf(' ' + w + ' ') >= 0) add(w); });
      req = found;
      if (!req.length) { this.setState({ match: { title: 'Hmm', pct: 0, verdict: 'Tell me the skills the role needs, e.g. “React intern with Firebase”.', hits: [], gaps: [], empty: true } }); return; }
    }
    const hits = req.filter(k => EVID[k]).map(k => ({ k, why: EVID[k] }));
    const gaps = req.filter(k => !EVID[k]).map(k => ({ k }));
    const pct = Math.round(hits.length / req.length * 100);
    const verdict = pct >= 75 ? 'Strong match' : pct >= 50 ? 'Good match, a few gaps' : 'Partial match';
    this.setState({ match: { title: role ? role.label : 'Your role', pct, verdict, hits, gaps, empty: false } });
    this.badge('match'); this.snd('click');
    if (this.state.home === 'out') this.react(pct >= 50 ? 'jump' : 'think', pct >= 50 ? 'happy' : '', pct >= 75 ? 'I’d be great at this! 💪' : pct >= 50 ? 'I can do most of this 🙂' : 'Some of this is new to me, but I learn fast!', 2200);
  }
  cfInput(v) { const c = this.state.cf; if (!c) return; const f = CF_FIELDS[c.step]; if (!f) return; this.setState({ cf: Object.assign({}, c, { [f.k]: String(v).slice(0, 600), err: '' }) }); }
  cfNext() {
    const c = this.state.cf; if (!c) return;
    let err = '';
    if (c.step === 0 && c.name.trim().length < 2) err = 'Please tell me your name.';
    if (c.step === 1 && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email.trim())) err = 'That email doesn’t look right.';
    if (c.step === 2 && !c.reason) err = 'Pick one.';
    if (c.step === 3 && c.msg.trim().length < 10) err = 'A little more detail, please (10+ characters).';
    if (err) { this.setState({ cf: Object.assign({}, c, { err }) }); if (this.state.home === 'out') this.emote('surprised', 900); return; }
    this.setState({ cf: Object.assign({}, c, { step: c.step + 1, err: '' }) });
    if (c.step === 0 && this.state.home === 'out') this.react('wave', 'happy', 'Nice to meet you, ' + c.name.trim().split(' ')[0] + '! 👋', 2000);
  }
  cfBack() { const c = this.state.cf; if (c && c.step > 0) this.setState({ cf: Object.assign({}, c, { step: c.step - 1, err: '' }) }); }
  cfReason(r) { const c = this.state.cf; if (c) this.setState({ cf: Object.assign({}, c, { reason: r, err: '' }) }); }
  cfSend() {
    const c = this.state.cf; if (!c || c.step !== 4 || c.sending) return;
    if (!this.hostSend) return;
    this.setState({ cf: Object.assign({}, c, { sending: true, err: '' }) });
    Promise.resolve(this.hostSend({ name: c.name.trim(), email: c.email.trim(), reason: c.reason, message: c.msg.trim() })).then((r) => {
      if (this.dead) return;
      const cur = this.state.cf; if (!cur) return;
      if (!r || !r.ok) { this.setState({ cf: Object.assign({}, cur, { sending: false, err: (r && r.message) || 'Could not send. Please try again.' }) }); if (this.state.home === 'out') this.emote('sad', 1600); return; }
      this.mem.name = c.name.trim().split(' ')[0]; this.saveMem();
      this.setState({ cf: Object.assign({}, cur, { step: 5, sending: false }) });
      this.badge('hire'); this.snd('win');
      if (this.state.home === 'out') this.react('jump', 'love', 'Sent! He’ll reply by email 💌', 2400);
    });
  }

  computeX(v) {
    const st = this.state, g = st.game, now = Date.now();
    const tod = this.todNow();
    const x = {};
    // he stands on his section's orange line and scrolls with it, in step with the page
    const ride = 0;
    const riding = false;
    if (riding) { x.av = { x: v.av.x, y: v.av.y + ride, dur: st.live ? 0.25 : (st.walk ? v.av.dur : 1.1) }; x.avCls = v.avCls + ' ride' + (st.live ? ' rlive' : ''); }
    for (let k = 0; k < SECS.length; k++) x['ledge' + k] = (e) => this.callTo(k, e);
    const b = st.ball || { on: false };
    x.ballCls = 'ball' + (b.on ? ' on' : '') + (b.fly ? ' fly' : '');
    x.ball = { x: b.x || 0, y: (b.y || 0) + ride, dur: riding && !b.dur ? (st.live ? 0.25 : 1.1) : (b.dur || 0) };
    x.pgClass = v.pgClass + (st.reduced ? ' rm' : '') + (st.doodles ? '' : ' nodz');
    x.todCls = 'todfx' + (st.timeOn ? ' ' + tod : '');
    x.todIc = TOD_IC[tod];
    x.tmCls = 'tmsw' + (st.timeOn ? ' on' : '');
    x.tmOn = String(!!st.timeOn);
    x.tmLabel = st.timeOn ? TOD_NAME[tod] : 'Time off';
    x.tmIc = st.timeOn ? TOD_IC[tod] : '🕒';
    x.toggleTime = () => this.setPref('timeOn');
    x.toastCls = 'toast' + (st.toast ? ' on' : '');
    x.toastText = st.toast || '';
    // pet
    const dogOn = false && st.home === 'out' && !st.gone && !st.travel && !(g && g.kind === 'hide' && !g.over);
    const da = st.dogAt;
    x.dogCls = 'dog' + (dogOn ? '' : ' off') + (st.walk || da ? ' run' : '') + (now - (st.dogHop || 0) < 700 ? ' hop' : '') + ((da ? da.back : (st.pos.x - 70) < 10) ? ' flip' : '') + (riding ? ' ride' : '');
    x.dogJump = !!st.travel;
    const vi = st.avIdx, busySec = st.home !== 'out' || st.mode === 'game' || !!st.travel;
    x.secUpCls = 'secnav up' + (vi <= 0 || busySec ? ' dis' : '');
    x.secDnCls = 'secnav dn' + (vi >= SECS.length - 1 || busySec ? ' dis' : '');
    x.secUpLabel = vi > 0 ? LABELS[SECS[vi - 1]] : '';
    x.secDnLabel = vi < SECS.length - 1 ? LABELS[SECS[vi + 1]] : '';
    x.secPrev = () => { this.last = Date.now(); this.travelBy(-1); };
    x.secNext = () => { this.last = Date.now(); this.travelBy(1); };
    x.dog = { x: da ? da.x : Math.max(4, Math.min(1080, st.pos.x - 70)), y: AVY + Math.round(197 * S) - 66 + ride, dur: st.travel ? 0 : st.live && riding ? 0.25 : da ? da.dur : st.walk ? 1.5 : riding ? 1.1 : 1.5 };
    x.dogPoke = () => this.dogPoke();
    // click menu next to the bot
    const by = (x.av ? x.av.y : v.av.y), bx = v.av.x, open = (fn) => () => { this.setState({ menu: false }); this.last = Date.now(); fn(); };
    x.menuOn = !!st.menu && st.mode === 'free' && st.home === 'out' && !st.travel;
    x.menuPos = { x: bx > 640 ? bx - 238 : bx + 138, y: Math.max(70, Math.min(430, by - 40)) };
    x.menuClose = () => this.setState({ menu: false });
    { const tp = st.tap; x.tapOn = !!tp; x.tapCls = 'wbtap ' + (tp && tp.n % 2 ? 'a' : 'b'); x.tapPos = tp ? { x: tp.x, y: tp.y } : { x: 0, y: 0 }; x.lineClick = (e) => this.callTo(this.viewIdx(), e); x.lineCls = 'wbfl' + (st.travel && !st.travel.out ? ' off' : ''); }
    const mi = (ic, label, run, cls) => ({ ic, label, cls: 'bm' + (cls ? ' ' + cls : ''), run: open(run) });
    x.menuItems = [
      QA.length ? mi('💬', 'Chat with me', () => this.openChat()) : null,
      mi('🎯', 'Doodle Catch', () => this.startCatch()),
      mi('🙈', 'Hide and Seek', () => this.startHide()),
      mi('💃', 'Dance-off', () => this.startDance()),
      RESUMES.length ? mi('📄', 'Résumé butler', () => this.openXp('resume')) : null,
      mi('🧭', 'Match me to a role', () => this.openXp('match')),
      mi('✉️', 'Contact helper', () => this.openXp('contact')),
      mi(st.home === 'in' ? '🏠' : '🏠', st.home === 'in' ? 'Call Wilder out' : 'Send Wilder home', () => this.toggleHome(), 'sep'),
      CFG.themeMenu === false ? null : mi(this.hostIsDark && this.hostIsDark() ? '☀️' : '🌙', this.hostIsDark && this.hostIsDark() ? 'Switch to light mode' : 'Switch to dark mode', () => { const d = !(this.hostIsDark && this.hostIsDark()); if (this.hostSetDark) this.hostSetDark(d); this.setState({ userDark: false, vrDark: false }); this.emote('surprised', 1500); this.quip(d ? 'Who turned off the lights?! 😱' : 'Ahh, so bright! ☀️', 2000); }),
      mi(st.sound ? '🔊' : '🔇', 'Sound: ' + (st.sound ? 'on' : 'off'), () => this.setPref('sound')),
      mi('🤫', 'Quiet mode: ' + (st.quiet ? 'on' : 'off'), () => this.setPref('quiet'))].filter(Boolean);
    // games
    x.inGame = st.mode === 'game' && !!g;
    x.catchItems = g && g.kind === 'catch' && !g.over ? g.items.map(i => ({ x: i.x, y: i.y, ic: i.ic, cls: 'ci' + (now - i.born > 2200 ? ' fade' : ''), hit: () => this.catchHit(i.id) })) : [];
    x.spots = g && g.kind === 'hide' ? SPOTS.map((s, i) => ({ x: s.x, ic: s.ic, cls: 'spot' + (g.wrong.indexOf(i) >= 0 ? ' no' : '') + (g.peek && i === g.spot && g.phase === 'seek' ? ' peek' : '') + (g.phase === 'count' ? ' wait' : ''), hit: () => this.hideHit(i) })) : [];
    let hud = { title: '', line: '', a: '', b: '', pct: 0, showTimer: false, showDance: false };
    if (g) {
      hud.line = g.line;
      if (g.kind === 'catch') { hud.title = '🎯 Doodle Catch'; hud.a = 'You ' + g.you; hud.b = 'Wilder ' + g.bot; hud.showTimer = !g.over; hud.pct = Math.max(0, Math.min(100, Math.round((g.end - now) / 200))); }
      if (g.kind === 'hide') { hud.title = '🙈 Hide and Seek'; hud.a = 'Tries ' + '♥'.repeat(g.tries) + '♡'.repeat(3 - g.tries); hud.b = g.phase === 'seek' ? 'Click a hiding spot' : ''; }
      if (g.kind === 'dance') { hud.title = '💃 Dance-off'; hud.a = 'Round ' + g.round; hud.b = g.phase === 'you' ? (g.input + ' / ' + g.seq.length) : 'Best ' + g.best; hud.showDance = true; }
    }
    x.hud = hud;
    x.danceBtns = g && g.kind === 'dance' ? MOVES.map((m, i) => ({ label: m.label, cls: 'sb dm' + (g.lit === i ? ' lit' : '') + (g.phase === 'you' ? '' : ' wait'), run: () => this.danceHit(i) })) : [];
    const again = g ? { catch: () => this.startCatch(), hide: () => this.startHide(), dance: () => this.startDance() }[g.kind] : null;
    x.hudActs = g ? (g.over ? [{ label: 'Play again', cls: 'sb acc', run: again }, { label: 'Done', cls: 'sb', run: () => this.toFree() }] : [{ label: 'Quit', cls: 'sb', run: () => this.toFree() }]) : [];
    if (st.mode === 'game') x.nowLabel = 'playing ' + (hud.title.slice(3) || 'a game') + ' with you';
    // helpers
    x.xpResume = st.xp === 'resume'; x.xpMatch = st.xp === 'match'; x.xpContact = st.xp === 'contact';
    x.closeXp = () => this.closeXp();
    x.resumes = RESUMES.map(r => ({ title: r.title, sub: r.sub, cls: 'rcard' + (st.resumePick === r.id ? ' on' : ''), run: () => this.pickResume(r.id) }));
    const rp = st.resumePick ? RESUMES.find(r => r.id === st.resumePick) : null;
    x.resumeNote = rp ? (rp.href ? 'Picked: ' + rp.title + '.' : 'Picked: ' + rp.title + '. This PDF is not uploaded yet.') : 'Pick one and Wilder hands it over.';
    x.resumeHref = rp && rp.href ? rp.href : '';
    x.roles = ROLES.map(r => ({ label: r.label, cls: 'chip' + (st.match && st.match.title === r.label ? ' on' : ''), run: () => this.runMatch(r) }));
    x.matchQ = st.matchQ || '';
    x.matchInput = (e) => this.setState({ matchQ: e && e.target ? String(e.target.value).slice(0, 200) : '' });
    x.matchGo = () => this.runMatch(null);
    x.matchKey = (e) => { if (e && e.key === 'Enter') this.runMatch(null); };
    x.hasMatch = !!st.match;
    x.matchRes = st.match || { title: '', pct: 0, verdict: '', hits: [], gaps: [], empty: true };
    x.matchHasGaps = !!(st.match && st.match.gaps.length);
    x.matchHasHits = !!(st.match && st.match.hits.length);
    const c = st.cf || { step: 0, name: '', email: '', reason: '', msg: '', err: '' };
    const fld = CF_FIELDS[c.step];
    x.cfNotMsg = c.step !== 3; x.cfNotDone = c.step !== 5; x.cfNotReview = c.step !== 4;
    x.cfIsField = !!fld; x.cfIsMsg = c.step === 3; x.cfIsReason = c.step === 2; x.cfIsReview = c.step === 4; x.cfIsDone = c.step === 5;
    x.cf = { label: fld ? fld.label : '', ph: fld ? fld.ph : '', val: fld ? c[fld.k] : '', err: c.err, stepTxt: 'Step ' + Math.min(c.step + 1, 5) + ' of 5', hasErr: !!c.err, first: (c.name || '').split(' ')[0], sending: !!c.sending };
    x.cfBar = Math.round(Math.min(c.step, 5) / 5 * 100);
    x.cfInput = (e) => this.cfInput(e && e.target ? e.target.value : '');
    x.cfKey = (e) => { if (e && e.key === 'Enter' && c.step !== 3) this.cfNext(); };
    x.cfNext = () => this.cfNext(); x.cfBack = () => this.cfBack(); x.cfSend = () => this.cfSend();
    x.cfCanBack = c.step > 0 && c.step < 5;
    x.reasons = REASONS.map(r => ({ label: r, cls: 'chip' + (c.reason === r ? ' on' : ''), run: () => this.cfReason(r) }));
    x.cfRows = [{ k: 'Name', v: c.name }, { k: 'Email', v: c.email }, { k: 'About', v: c.reason }, { k: 'Message', v: c.msg }];
    // side tabs
    const tab = st.tab || 'live';
    x.tabs = [['live', 'Live'], ['play', 'Play'], ['help', 'Help'], ['set', 'Settings']].map(([k, l]) => ({ label: l, cls: 'tab' + (tab === k ? ' on' : ''), run: () => this.setState({ tab: k }) }));
    x.tabLive = tab === 'live'; x.tabPlay = tab === 'play'; x.tabHelp = tab === 'help'; x.tabSet = tab === 'set';
    x.games = [
      { ic: '🎯', title: 'Doodle Catch', sub: '20 seconds. Click doodles before Wilder grabs them.', run: () => this.startCatch() },
      { ic: '🙈', title: 'Hide and Seek', sub: 'He hides behind something. You get 3 guesses.', run: () => this.startHide() },
      { ic: '💃', title: 'Dance-off', sub: 'Copy his moves. The routine grows each round.', run: () => this.startDance() }];
    x.helps = [
      { ic: '📄', title: 'Résumé butler', sub: 'Pick the résumé that fits your role.', run: () => this.openXp('resume') },
      { ic: '🧭', title: 'Match me to a role', sub: 'See how his skills fit your opening.', run: () => this.openXp('match') },
      { ic: '✉️', title: 'Contact helper', sub: 'Write to him step by step.', run: () => this.openXp('contact') },
      { ic: '💬', title: 'Ask Wilder', sub: 'Quick answers about his work.', run: () => { if (this.state.home === 'out') this.openChat(); else this.toast('Press Show Wilder at the top first'); } }];
    x.toggles = TOG.map(([k, l, sub]) => ({ label: l, sub, cls: 'tog' + (st[k] ? ' on' : '') + (k === 'voice' ? ' dis' : ''), run: () => this.setPref(k) }));
    x.todChips = TODS.map(t => ({ label: t === 'auto' ? 'Auto' : TOD_IC[t] + ' ' + TOD_NAME[t], cls: 'chip' + ((st.todOv || 'auto') === t ? ' on' : ''), run: () => this.setTod(t) }));
    x.showTod = !!st.timeOn;
    x.memLine = 'Visit #' + this.mem.visits + (this.mem.name ? ' · remembers you as ' + this.mem.name : '') + ' · stored only in this browser';
    x.forgetMe = () => this.forgetMe();
    x.badgeLine = (this.mem.badges.length) + ' / ' + BADGES.length + ' badges';
    x.badges = BADGES.map(b => ({ ic: b.ic, label: b.label, cls: 'bdg' + (this.mem.badges.indexOf(b.id) >= 0 ? ' got' : '') }));
    return x;
  }

  renderVals() {
    try { return this.compute(); }
    catch (err) { this.recover(err, 'render'); try { return this.compute(); } catch { return this.lastVals || {}; } }
  }
  compute() {
    const v0 = this.compute2();
    const v = Object.assign(v0, this.computeX(v0));
    const wrap = (fn) => (...a) => { if (this.dead) return; try { return fn(...a); } catch (err) { this.recover(err, 'handler'); } };
    Object.keys(v).forEach(k => {
      if (typeof v[k] === 'function') v[k] = wrap(v[k]);
      else if (Array.isArray(v[k])) v[k].forEach(it => { if (it && typeof it === 'object') ['run', 'ask', 'hit'].forEach(m => { if (typeof it[m] === 'function') it[m] = wrap(it[m]); }); });
    });
    this.lastVals = v;
    return v;
  }
  compute2() {
    const st = this.state, mode = st.mode, act = st.act, ph = st.phase;
    const typing = st.chars < st.text.length;
    const guideTalk = typing && (mode === 'intro' || mode === 'tour');
    const cls = ['av'];
    let actCls = [];
    if (act === 'code') actCls = ph === 'drag' ? ['drag'] : ph === 'sit' ? ['sit'] : ph === 'type' ? ['sit', 'type'] : [];
    if (act === 'game' && ph === 'play') actCls = ['sit', 'game'];
    if (act === 'coffee' && ph === 'sip') actCls = ['coffee'];
    if (act === 'doodle' || act === 'tap') actCls = ph === 'tap' ? ['point'] : [];
    if (act === 'vr') actCls = ph === 'reach' ? ['point'] : ph === 'dance' ? ['vr', 'dance'] : [];
    if (act === 'sleep' && ph === 'sleep') actCls = ['sleep'];
    if (act === 'peek' && ph === 'peek') actCls = ['peek'];
    const tv = st.travel;
    const tvCls = tv ? ['tv', 'tv-' + tv.mode, tv.dir].concat(tv.out ? ['out'] : (TV_POSE[tv.mode] ? [TV_POSE[tv.mode]] : []), tv.sl ? ['sl-' + tv.sl] : []) : [];
    if (st.walk) cls.push('walk');
    if (tv && !tv.out) cls.push(...tvCls);
    else if (tv && tv.out) cls.push(...tvCls);
    if (tv) { /* travel owns the pose */ }
    else if (st.dizzy) cls.push('dizzy');
    else if (actCls.length) cls.push(...actCls);
    else if (st.surf && !st.walk) cls.push('surf');
    else if (!st.walk && st.pose !== 'idle' && st.pose !== 'talk') cls.push(st.pose);
    if (guideTalk || st.pose === 'talk' || (st.quip && !actCls.includes('sleep'))) cls.push('talk');
    if (st.poked) cls.push('poked');
    if (st.flip) cls.push('flip');
    if (st.emo) cls.push('e-' + st.emo);
    if (st.gone) cls.push('gone');

    // eyes follow the cursor
    let eye = { x: 0, y: 0 }, tilt = 0;
    if (st.cur) {
      const hx = st.pos.x + 75 * S, hy = st.pos.y + 58 * S;
      const dx = st.cur.x - hx, dy = st.cur.y - hy, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 120);
      eye = { x: +(dx / d * 2.4 * k * (st.flip ? -1 : 1)).toFixed(2), y: +(dy / d * 2.2 * k).toFixed(2) };
      if (!actCls.length && !st.dizzy) tilt = +Math.max(-7, Math.min(7, dx / 70)).toFixed(1);
    }

    // bubble: guide text or a quick quip
    const isGuide = (mode === 'intro' || mode === 'tour') && !st.walk && st.text.length > 0;
    const isQuip = !isGuide && !!st.quip && mode !== 'chat' && !st.gone;
    const bubLeft = st.pos.x > 620;
    // Above his head (owner request): beside him it covered the text being read. Near the top of
    // the stage there is no room above, so it goes beside him as before.
    // The bubble sizes itself to its text (CSS); `x` is its centre, kept on stage for its widest
    // size, and `ax` is how far his head is from that centre, so the tail still points at him.
    const maxW = isGuide ? 320 : 280, headX = st.pos.x + Math.round(78 * S), headY = st.pos.y - 10;
    const room = headY > (isGuide ? 300 : 150);
    const cx = Math.max(8 + maxW / 2, Math.min(1432 - maxW / 2, headX));
    const bub = room
      ? { x: cx, y: headY, up: true, ax: headX - cx }
      : { x: bubLeft ? st.pos.x - (isGuide ? 338 : 250) : st.pos.x + 128, y: Math.max(76, Math.min(780, st.pos.y - (isGuide ? 110 : 40))), up: false, ax: 0 };
    let acts = [];
    if (mode === 'intro' && !typing) acts = [
      TOUR.length ? { label: 'Yes, show me', cls: 'sb acc', run: () => this.startTour() } : null,
      QA.length ? { label: 'Ask a question', cls: 'sb', run: () => this.openChat() } : null,
      { label: 'Just let me look', cls: 'sb', run: () => this.toFree() }].filter(Boolean);
    if (mode === 'tour') {
      const last = st.step === TOUR.length - 1;
      if (st.step > 0) acts.push({ label: 'Back', cls: 'sb', run: () => this.back() });
      if (!last) acts.push({ label: 'Next', cls: 'sb pri', run: () => this.next() });
      if (last && QA.length) acts.push({ label: 'Ask a question', cls: 'sb acc', run: () => this.openChat() });
      acts.push({ label: last ? 'Finish' : 'End tour', cls: 'sb', run: () => this.toFree() });
    }

    const sc = (k) => 'sec' + (mode === 'tour' && TOUR[st.step].sec === k ? ' hl' : '');
    const labels = LABELS;
    const near = SECS.reduce((b, k) => Math.abs(OFF[k] - st.offset) < Math.abs(OFF[b] - st.offset) ? k : b, 'home');
    const s = TOUR[st.step] || {};
    const f = this.f(), idle = st.idle;
    const TL = idleTimeline(CFG);
    const rule = (label, T, key) => {
      const pct = Math.min(100, Math.round(idle / (T * f) * 100));
      return { label, when: (this.props.demoSpeed === false ? T / 60 + ' min' : T * f + ' s'), pct: mode === 'free' ? pct : 0, cls: 'rule' + (act === key ? ' hit' : '') };
    };
    const trig = (label, a) => ({ label, run: () => { if (this.state.home !== 'out') return; if (this.state.mode !== 'free') this.toFree(); setTimeout(() => { if (!this.dead) this.safe(() => this.runAct(a), 'trigger'); }, 60); } });
    const nowLabel = st.home === 'in' ? 'at home (switched off)' : st.home === 'going' ? 'heading home' : st.home === 'coming' ? 'stepping out of his house' : mode === 'intro' ? 'saying hello' : mode === 'tour' ? 'giving the tour' : mode === 'chat' ? 'answering questions' :
      st.dizzy ? 'dizzy 😵' : act ? LABEL[act] : st.walk ? 'walking' : 'hanging out, watching your cursor';
    const dz = act === 'doodle' && ph === 'juggle';
    const desk = st.desk;

    return {
      pgClass: 'pg',
      nav: SECS.map(k => ({ label: labels[k], cls: near === k ? 'on' : '' })),
      offset: st.offset, trackCls: st.live ? 'track live' : 'track',
      secCls: SECS.reduce((o, k) => { o[k] = sc(k); return o; }, {}),
      floorLabel: (tv && tv.dir === 'up' ? '▲ ' : '▼ ') + (st.avIdx + 1) + ' · ' + LABELS[SECS[st.avIdx]].toUpperCase().slice(0, 5),
      skipN: tv ? tv.n : 2,
      crateCls: 'pc' + (mode === 'tour' && s.focus ? ' focus' : ''),
      showPreview: st.preview,
      dzCls: { a: 'dz' + (dz ? ' play' : ''), b: 'dz' + (dz ? ' play b' : ''), c: 'dz' + (dz ? ' play c' : '') },
      lightsCls: 'lights' + (act === 'vr' && ph === 'dance' ? ' on' : ''),
      deskCls: 'desk' + (desk.on ? ' on' : '') + (desk.front ? ' front' : '') + (act === 'code' && ph === 'type' ? ' typing' : ''),
      desk,
      avCls: cls.join(' '), av: { x: st.pos.x, y: st.pos.y, dur: st.dur }, eye, tilt,
      poke: (e) => this.poke(e),
      onMove: (e) => this.onMove(e),
      onLeave: () => this.onLeave(),
      houseCls: 'house' + (st.door ? ' open' : '') + (st.lit ? ' lit' : ''), house: st.house,
      bedCls: 'bed' + (st.sleeper ? ' zz' : ''), bed: st.bed,
      homeCls: 'hsw' + (st.home === 'out' || st.home === 'coming' ? ' on' : '') + (st.home === 'going' || st.home === 'coming' ? ' busy' : ''),
      homeOn: String(st.home === 'out' || st.home === 'coming'),
      toggleHome: () => { this.last = Date.now(); this.toggleHome(); },
      hireHover: () => {
        const s1 = this.state;
        if (s1.mode !== 'free' || s1.home !== 'out' || s1.act || s1.walk || s1.gone || Date.now() < this.nextHire) return;
        this.nextHire = Date.now() + 8000;
        this.react('point', 'happy', 'Yes! Click that one 😄', 2000);
      },
      petOn: () => {
        clearTimeout(this.pt2);
        this.pt2 = setTimeout(() => {
          const s1 = this.state;
          if (s1.mode !== 'free' || s1.home !== 'out' || s1.gone || IDLE_RANK[s1.act] || s1.dizzy) return;
          this.emote('love', 2600);
          this.react(s1.act ? null : 'shy', null, ['Aww 🥰', "Hehe, that's nice", "You're my favourite visitor 💛"][Math.floor(Math.random() * 3)], 2200);
        }, 1100);
      },
      petOff: () => clearTimeout(this.pt2),
      onWheel: (e) => this.onWheel(e),
      toggleDark: () => {
        this.activity();
        const d = !this.state.userDark;
        this.setState({ userDark: d });
        const s1 = this.state;
        if (s1.mode === 'free' && s1.home === 'out' && !s1.gone) { this.emote('surprised', 1500); this.quip(d ? 'Who turned off the lights?! 😱' : 'Ahh, so bright! ☀️', 2000); }
      },
      bubCls: 'bub ' + (bub.up ? 'up' : bubLeft ? 'l' : 'r') + (isQuip ? ' q' : '') + (isGuide || isQuip ? '' : ' hide'), bub,
      stepLabel: mode === 'tour' ? 'Tour ' + (st.step + 1) + ' / ' + TOUR.length : 'Guide',
      typed: isGuide ? st.text.slice(0, st.chars) : st.quip, typing: isGuide && typing,
      acts, inTour: mode === 'tour',
      dots: TOUR.map((_, i) => ({ cls: i === st.step ? 'on' : '' })),
      inChat: mode === 'chat', closeChat: () => this.toFree(),
      msgs: st.msgs.map(m => ({ cls: m.me ? 'msg me' : 'msg bot', text: m.text })),
      botTyping: st.botTyping,
      qs: QA.map(q => ({ label: q.label, ask: () => this.ask(q) })),
      nowLabel, idleS: mode === 'free' ? idle : 0,
      rules: [rule('Taps around the page', TL.doodle, 'doodle'), rule('Switches to dark mode, VR party', TL.vr, 'vr'), rule('Falls asleep', TL.sleep, 'sleep')],
      trigs: [trig('💻 Code at desk', 'code'), trig('🎮 Mobile game', 'game'), trig('☕ Coffee', 'coffee'), trig('👀 Peek', 'peek'), trig('🚶 Stroll', 'stroll'), trig('✨ Doodles', 'doodle'), trig('🕶 VR + dark', 'vr'), trig('😴 Sleep', 'sleep'),
        { label: '🗺 Tour', run: () => { if (this.state.home === 'out') this.intro(); } }, { label: '💬 Chat', run: () => { if (this.state.home === 'out') this.openChat(); } },
        { label: '⬇ Next section', run: () => this.travelBy(1) }, { label: '⬆ Previous', run: () => this.travelBy(-1) },
        { label: '✈ Skip 3 (plane)', run: () => this.travelBy(3) },
        { label: '🥰 Pet him', run: () => { if (this.state.home === 'out' && !this.state.gone) { this.emote('love', 2600); this.quip('Aww 🥰', 2000); } } },
        { label: st.home === 'in' ? '🏠 Come out' : '🏠 Go home', run: () => this.toggleHome() }],
      engineNote: this.engineText(),
      speedNote: ''
    };
  }
}


