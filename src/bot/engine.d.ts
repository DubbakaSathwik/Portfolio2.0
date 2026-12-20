/**
 * Typed surface of the vendored Wilder engine (./engine.js). Only what the app uses is declared;
 * `WilderView` lists every value the overlay markup reads from `renderVals()`.
 */
type H = (e?: unknown) => void;
type Pt = { x: number; y: number };
type Run = { cls: string; label: string; run: H };

export type WilderView = {
  /* stage + avatar */
  av: Pt & { dur: number };
  avCls: string;
  tilt: number;
  eye: Pt;
  poke: H;
  lineCls: string;
  lineClick: H;
  floorLabel: string;
  tapOn: boolean;
  tapCls: string;
  tapPos: Pt;
  lightsCls: string;
  houseCls: string;
  house: { x: number; dur: number };
  bedCls: string;
  bed: { x: number; dur: number };
  deskCls: string;
  desk: Pt & { dur: number };
  skipN: number | string;
  /* speech, guide, chat */
  bubCls: string;
  bub: Pt & { up?: boolean; ax?: number };
  stepLabel: string;
  typed: string;
  typing: boolean;
  acts: Run[];
  inTour: boolean;
  dots: Array<{ cls: string }>;
  inChat: boolean;
  closeChat: H;
  msgs: Array<{ cls: string; text: string }>;
  botTyping: boolean;
  qs: Array<{ label: string; ask: H }>;
  /* menu, toast, home switch */
  menuOn: boolean;
  menuPos: Pt;
  menuClose: H;
  menuItems: Array<{ cls: string; ic: string; label: string; run: H }>;
  toastCls: string;
  toastText: string;
  homeCls: string;
  homeOn: string;
  toggleHome: H;
  petOn: H;
  petOff: H;
  /* games */
  inGame: boolean;
  hud: {
    title: string;
    line: string;
    a: string;
    b: string;
    pct: number | string;
    showTimer: boolean;
    showDance: boolean;
  };
  hudActs: Run[];
  catchItems: Array<Pt & { cls: string; ic: string; hit: H }>;
  spots: Array<{ x: number; cls: string; ic: string; hit: H }>;
  danceBtns: Run[];
  /* recruiter helpers */
  xpResume: boolean;
  xpMatch: boolean;
  xpContact: boolean;
  closeXp: H;
  resumes: Array<{ title: string; sub: string; cls: string; run: H }>;
  resumeNote: string;
  resumeHref: string;
  roles: Run[];
  matchQ: string;
  matchInput: H;
  matchKey: H;
  matchGo: H;
  hasMatch: boolean;
  matchRes: {
    title: string;
    pct: string | number;
    verdict: string;
    hits: Array<{ k: string; why: string }>;
    gaps: Array<{ k: string }>;
  };
  matchHasHits: boolean;
  matchHasGaps: boolean;
  cf: {
    stepTxt: string;
    label: string;
    ph: string;
    val: string;
    err: string;
    hasErr: boolean;
    first: string;
    sending: boolean;
  };
  cfBar: number;
  cfIsField: boolean;
  cfIsMsg: boolean;
  cfNotMsg: boolean;
  cfIsReason: boolean;
  cfIsReview: boolean;
  cfNotReview: boolean;
  cfIsDone: boolean;
  cfNotDone: boolean;
  cfCanBack: boolean;
  cfRows: Array<{ k: string; v: string }>;
  reasons: Run[];
  cfInput: H;
  cfKey: H;
  cfNext: H;
  cfBack: H;
  cfSend: H;
};

export type WilderConfig = {
  secs: Array<{ id: string; label: string }>;
  tour?: Array<{
    sec: string;
    x?: number;
    y?: number;
    pose: string;
    text: string;
    focus?: boolean;
    preview?: boolean;
  }>;
  qa?: Array<{ label: string; a: string; go: string | null }>;
  pokes?: string[];
  resumes?: Array<{ id: string; title: string; sub: string; href: string }>;
  evidence?: Record<string, string>;
  freeActs?: string[];
  sound?: boolean;
  cfg?: {
    playAfter: number;
    doodleAfter: number;
    partyAfter: number;
    sleepAfterParty: number;
    travelDown: boolean;
    travelUp: boolean;
    recall: boolean;
    arrival: Record<string, string>;
    acts: Record<string, boolean>;
    secActs: Record<string, string[]>;
    weights: Record<string, number>;
    off: Record<string, boolean>;
    greet: string;
    idleLines: string[];
    sleepLine: string;
    secLines: Record<string, string>;
    travelLines: string[];
    themeMenu: boolean;
  };
};

export function configureWilder(c: WilderConfig): void;
/** Seconds of idleness at which Wilder starts the doodles, the VR party and sleep (the Bot studio timeline). */
export function idleTimeline(cfg: { doodleAfter: number; partyAfter: number; sleepAfterParty: number }): {
  doodle: number;
  vr: number;
  sleep: number;
};
/** The idle activity that should run after `idle` seconds, or null while he is still free to wander. */
export function idleTarget(
  idle: number,
  cfg: { doodleAfter: number; partyAfter: number; sleepAfterParty: number },
  on: (act: string) => boolean,
): 'doodle' | 'vr' | 'sleep' | null;

export class WBot {
  constructor(props?: { demoSpeed?: boolean; autoplay?: boolean });
  state: { userDark: boolean; reduced: boolean; doodles: boolean; [k: string]: unknown };
  nextFree: number;
  silent: boolean;
  dead: boolean;
  onChange?: () => void;
  hostNav?: (i: number) => void;
  hostShown?: (i: number, delayMs: number) => void;
  hostIsDark?: () => boolean;
  hostSetDark?: (d: boolean) => void;
  hostTap?: (x: number, y: number) => void;
  hostSend?: (m: {
    name: string;
    email: string;
    reason: string;
    message: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  componentDidMount(): void;
  componentWillUnmount(): void;
  onMove(e: MouseEvent): void;
  onLeave(): void;
  hostSync(idx: number): void;
  viewIdx(): number;
  scrollRecall(): void;
  renderVals(): WilderView;
}
