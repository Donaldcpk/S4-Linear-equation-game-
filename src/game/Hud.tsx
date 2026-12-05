import { BookOpen, Lock, ScrollText, Star, Swords, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DUELS, isFinale, ROUND_NAME } from "./campaign";
import { TIER_LABEL, type Tier } from "./generate";
import { bossReady, chargeToSlope, skillDef, skillForDuel, unlockedBlades, SKILL_ORDER, type BladeSkill } from "./skills";
import { GraphSvg, lineOffscreen } from "./GraphSvg";
import { normalizeClassForm, normalizeClassNo, parseIdentity, studentKey } from "./identity";
import { attemptsToCsv, ERROR_FOCUS_LABEL, errorFocus, focusHint, formatWhen, ITEM_LABEL } from "./ledger";
import {
  BAND_LABEL,
  formatEq,
  formatLine,
  lineKind,
  parseFormula,
  parseNum,
  fmt,
  workings,
} from "./math";
import { activeDuel, activeRound, useGame, type GameState } from "./store";

function Stars({ n, of = 3 }: { n: number; of?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${n} 星，滿分 ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <Star key={i} className={i < n ? "size-4 fill-gold text-gold" : "size-4 text-line"} />
      ))}
    </span>
  );
}

function MuteButton() {
  const mute = useGame((s) => s.save.mute);
  const toggle = useGame((s) => s.toggleMute);
  const Icon = mute ? VolumeX : Volume2;
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={mute ? "打開聲音" : "關閉聲音"}>
      <Icon className="size-5" />
    </button>
  );
}

const TIERS: Tier[] = ["basic", "mid", "challenge"];

export function Title() {
  const identity = useGame((s) => s.identity);
  const progress = useGame((s) => s.progress);
  const tier = useGame((s) => s.tier);
  const setIdentity = useGame((s) => s.setIdentity);
  const setTier = useGame((s) => s.setTier);
  const startDuel = useGame((s) => s.startDuel);
  const startBoss = useGame((s) => s.startBoss);
  const setQuality = useGame((s) => s.setQuality);
  const quality = useGame((s) => s.save.quality ?? "fine");
  const startPractice = useGame((s) => s.startPractice);
  const openCodex = useGame((s) => s.openCodex);
  const openLedger = useGame((s) => s.openLedger);
  const starsOf = identity ? (progress[studentKey(identity)] ?? {}) : {};
  const bossOpen = bossReady(starsOf);
  const total = Object.values(starsOf).reduce((a, b) => a + b, 0);
  const [form, setForm] = useState(identity?.classForm ?? "");
  const [no, setNo] = useState(identity ? String(identity.classNo) : "");
  const [formBlur, setFormBlur] = useState(false);
  const [noBlur, setNoBlur] = useState(false);
  useEffect(() => {
    if (!identity) return;
    setForm(identity.classForm);
    setNo(String(identity.classNo));
  }, [identity]);
  const formOk = normalizeClassForm(form);
  const noOk = normalizeClassNo(no);

  function commit(nextForm: string, nextNo: string) {
    setIdentity(parseIdentity(nextForm, nextNo));
  }

  return (
    <div className="scroll-screen">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-5 py-8">
        <div className="flex items-start justify-between">
          <div className="seal" aria-hidden>
            斬
          </div>
          <MuteButton />
        </div>
        <header>
          <p className="font-mono text-xs tracking-widest text-gold">直線方程 · 第一人稱</p>
          <h1 className="mt-2 font-serif text-6xl font-black tracking-widest text-parchment">刃式</h1>
          <p className="mt-3 max-w-sm font-serif text-lg leading-relaxed text-parchment">
            出劍的軌跡，就是你寫下的直線。
          </p>
          <p className="mt-2 font-mono text-sm text-mute">y = mx + c　·　y = c　·　x = k</p>
        </header>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-ghost" onClick={openCodex}>
            <BookOpen className="size-4" />
            如何出劍
          </button>
          <button type="button" className="btn-ghost" onClick={openLedger}>
            <ScrollText className="size-4" />
            本機紀錄
          </button>
        </div>
        <section className="panel w-full" aria-label="報名">
          <h2 className="font-serif text-xl text-parchment">報名</h2>
          <p className="mt-1 text-sm text-mute">先寫班別和學號，才能拔劍。紀錄留在這部裝置。</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block text-sm text-mute">
              班別
              <input
                className="eq-input mt-1"
                value={form}
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={4}
                placeholder="4A"
                aria-label="班別"
                aria-invalid={formBlur && form.trim() !== "" && !formOk}
                onBlur={() => {
                  setFormBlur(true);
                  const next = normalizeClassForm(form);
                  if (next) {
                    setForm(next);
                    commit(next, no);
                  }
                }}
                onChange={(e) => {
                  setForm(e.target.value);
                  commit(e.target.value, no);
                }}
              />
            </label>
            <label className="block text-sm text-mute">
              學號
              <input
                className="eq-input mt-1"
                value={no}
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                placeholder="7"
                aria-label="學號"
                aria-invalid={noBlur && no.trim() !== "" && noOk == null}
                onBlur={() => setNoBlur(true)}
                onChange={(e) => {
                  setNo(e.target.value);
                  commit(form, e.target.value);
                }}
              />
            </label>
          </div>
          {formBlur && form.trim() !== "" && !formOk && (
            <p className="mt-2 text-sm text-cinnabar">班別寫成 4A 這樣。年級 1 到 6，班 A 到 F。</p>
          )}
          {noBlur && no.trim() !== "" && noOk == null && (
            <p className="mt-2 text-sm text-cinnabar">學號是 1 到 40，可以寫 7 或 07。</p>
          )}
          {identity ? (
            <p className="mt-3 font-mono text-sm text-gold">
              {identity.classForm} · {identity.classNo} 號，可以出劍。
            </p>
          ) : (
            <p className="mt-3 text-sm text-mute">填好班別和學號，武帖和道場才會打開。</p>
          )}
        </section>
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-serif text-xl text-parchment">道場</h2>
            <p className="font-mono text-xs text-mute">三個難度</p>
          </div>
          <p className="mb-2 font-mono text-xs text-mute">畫面</p>
          <div role="radiogroup" aria-label="畫面" className="mb-3 grid grid-cols-2 gap-2">
            <button type="button" className={quality === "fine" ? "chip chip-on w-full" : "chip w-full"} onClick={() => setQuality("fine")}>
              精緻
            </button>
            <button type="button" className={quality === "lite" ? "chip chip-on w-full" : "chip w-full"} onClick={() => setQuality("lite")}>
              流暢
            </button>
          </div>
          <div role="radiogroup" aria-label="道場難度" className="grid grid-cols-3 gap-2">
            {TIERS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={tier === id}
                className={tier === id ? "chip chip-on w-full" : "chip w-full"}
                onClick={() => setTier(id)}
              >
                {TIER_LABEL[id]}
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost mt-3 w-full" disabled={!identity} onClick={startPractice}>
            <Swords className="size-4" />
            道場練習
          </button>
        </section>
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-serif text-xl text-parchment">武帖</h2>
            <p className="font-mono text-xs text-mute">星 {total} / {DUELS.length * 3}</p>
          </div>
          <ol className="flex flex-col gap-2">
            {DUELS.map((duel, i) => {
              const unlocked = Boolean(identity) && (i === 0 || (starsOf[DUELS[i - 1].id] ?? 0) > 0);
              const stars = starsOf[duel.id] ?? 0;
              return (
                <li key={duel.id}>
                  <button
                    type="button"
                    className="roster"
                    disabled={!unlocked}
                    onClick={() => startDuel(i)}
                  >
                    <span className="font-mono text-xs text-mute">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block font-serif text-lg text-parchment">
                        {duel.name}
                        <span className="ml-2 text-sm text-gold">{duel.epithet}</span>
                      </span>
                      <span className="block truncate text-sm text-mute">
                        {duel.blurb}
                        {stars >= 2 && skillForDuel(duel.id) ? ` · ${skillForDuel(duel.id)?.name}` : ""}
                        {stars === 1 && skillForDuel(duel.id) ? " · 再一星入劍" : ""}
                      </span>
                    </span>
                    {unlocked ? <Stars n={stars} /> : <Lock className="size-4 text-mute" />}
                  </button>
                </li>
              );
            })}
          </ol>
          <button type="button" className="roster mt-2" disabled={!identity || !bossOpen} onClick={startBoss}>
            <span className="font-mono text-xs text-mute">10</span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block font-serif text-lg text-parchment">
                斷界
                <span className="ml-2 text-sm text-gold">總試</span>
              </span>
              <span className="block truncate text-sm text-mute">
                {bossOpen ? "八式都在劍上。什麼都會來。" : "八式都兩星，斷界才開。"}
              </span>
            </span>
            {bossOpen ? <Stars n={starsOf.boss ?? 0} /> : <Lock className="size-4 text-mute" />}
          </button>
        </section>
        <p className="text-center text-xs text-mute">{DUELS.length}場對決。斷界另算。</p>
      </div>
    </div>
  );
}

export function Codex() {
  const openTitle = useGame((s) => s.openTitle);
  const startDuel = useGame((s) => s.startDuel);
  const identity = useGame((s) => s.identity);
  const [m, setM] = useState(1);
  const [c, setC] = useState(0);
  return (
    <div className="scroll-screen">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-5 py-6">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-3xl text-parchment">如何出劍</h2>
          <button type="button" className="btn-ghost" onClick={openTitle}>
            返回
          </button>
        </div>
        <ul className="flex flex-col gap-2 text-sm text-parchment">
          <li><span className="text-gold">y = mx + c</span>　斜率 m，截距 c。</li>
          <li><span className="text-gold">y = c</span>　水平線。</li>
          <li><span className="text-gold">x = k</span>　垂直線。</li>
        </ul>
        <div className="veil-frame h-64">
          <GraphSvg player={{ m, c }} target={null} triangle draw={null} playerLive />
        </div>
        <label className="block text-sm text-mute">
          斜率 m　<span className="font-mono text-parchment">{formatEq(m, c)}</span>
          <input
            className="range"
            type="range"
            min={-3}
            max={3}
            step={0.5}
            value={m}
            aria-label="試斜率"
            onChange={(e) => setM(Number(e.target.value))}
          />
        </label>
        <label className="block text-sm text-mute">
          截距 c
          <input
            className="range"
            type="range"
            min={-3}
            max={3}
            step={0.5}
            value={c}
            aria-label="試截距"
            onChange={(e) => setC(Number(e.target.value))}
          />
        </label>
        <button type="button" className="btn-primary" disabled={!identity} onClick={() => startDuel(0)}>
          去會青竹
        </button>
        {!identity && <p className="text-center text-sm text-mute">回首頁填班別和學號，才能會青竹。</p>}
      </div>
    </div>
  );
}

function qiWidth(n: number) {
  return `${Math.max(0, Math.min(100, n))}%`;
}

function TopBar() {
  const phase = useGame((s) => s.phase);
  const mode = useGame((s) => s.mode);
  const duelIndex = useGame((s) => s.duelIndex);
  const roundIndex = useGame((s) => s.roundIndex);
  const playerQi = useGame((s) => s.playerQi);
  const enemyQi = useGame((s) => s.enemyQi);
  const streak = useGame((s) => s.streak);
  const combo = useGame((s) => s.combo);
  const tier = useGame((s) => s.tier);
  const identity = useGame((s) => s.identity);
  const leaving = useGame((s) => s.leaving);
  const askLeave = useGame((s) => s.askLeave);
  const cancelLeave = useGame((s) => s.cancelLeave);
  const openTitle = useGame((s) => s.openTitle);
  const duel = mode === "boss" ? { name: "斷界", epithet: "總試" } : (DUELS[duelIndex] ?? DUELS[0]);
  const practice = mode === "practice";
  return (
    <header className="hud-top">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-serif text-lg text-parchment">
            {practice ? "陪練" : duel.name}
            <span className="ml-2 text-sm text-gold">{practice ? TIER_LABEL[tier] : duel.epithet}</span>
          </p>
          <p className="font-mono text-xs text-mute">
            {identity ? `${identity.classForm} · ${identity.classNo}號 · ` : ""}
            {practice
              ? `連續一線 ${streak}`
              : mode === "boss"
                ? `${ROUND_NAME[roundIndex] ?? ""}　／　三`
              : isFinale(duelIndex)
                ? `${ROUND_NAME[roundIndex] ?? ""}　／　三　·　連擊 ${combo}/2`
                : `${ROUND_NAME[roundIndex] ?? ""}　／　三`}
          </p>
        </div>
        {leaving ? (
          <div className="flex gap-2">
            <button type="button" className="btn-ghost px-3" onClick={openTitle}>
              離開
            </button>
            <button type="button" className="btn-ghost px-3" onClick={cancelLeave}>
              留下
            </button>
          </div>
        ) : (
          <button type="button" className="btn-ghost px-3" onClick={phase === "brief" ? openTitle : askLeave}>
            返回
          </button>
        )}
      </div>
      {!practice && phase !== "brief" && (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Qi label="你的氣" value={playerQi} tone="gold" />
          <Qi label="敵氣" value={enemyQi} tone="cinnabar" />
        </div>
      )}
    </header>
  );
}

function Qi({ label, value, tone }: { label: string; value: number; tone: "gold" | "cinnabar" }) {
  return (
    <div>
      <div className="mb-1 flex justify-between font-mono text-xs text-mute">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="qi-track">
        <div className={tone === "gold" ? "qi-fill bg-gold" : "qi-fill bg-cinnabar"} style={{ width: qiWidth(value) }} />
      </div>
    </div>
  );
}

function BriefCard() {
  const duelIndex = useGame((s) => s.duelIndex);
  const mode = useGame((s) => s.mode);
  const beginAim = useGame((s) => s.beginAim);
  const identity = useGame((s) => s.identity);
  const progress = useGame((s) => s.progress);
  const duel = mode === "boss"
    ? { epithet: "總試", name: "斷界", blurb: "八式都在劍上。這一戰什麼都會來。", lesson: "認對招，再寫對線。" }
    : (DUELS[duelIndex] ?? DUELS[0]);
  const stars = identity ? (progress[studentKey(identity)] ?? {}) : {};
  const armed = unlockedBlades(stars).length > 0;
  return (
    <div className="brief-wrap">
      <article className="panel">
        <p className="font-mono text-xs tracking-widest text-gold">{duel.epithet}</p>
        <h2 className="mt-1 font-serif text-4xl text-parchment">{duel.name}</h2>
        <p className="mt-2 text-sm text-mute">{duel.blurb}</p>
        <p className="mt-3 font-mono text-sm text-gold">{duel.lesson}</p>
        {armed && mode !== "boss" && duelIndex > 0 && (
          <p className="mt-2 text-sm text-parchment">第三劍會抽一招已經兩星的舊式。先認招。</p>
        )}
        {mode === "boss" && <p className="mt-2 text-sm text-parchment">每一劍都要先點對招式。劍會自己找上對手。</p>}
        <button type="button" className="btn-primary mt-4" onClick={beginAim}>
          拔劍
        </button>
      </article>
    </div>
  );
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function targetVisible(s: GameState, now: number) {
  const round = activeRound(s);
  if (!round) return false;
  if (s.phase === "slash" || s.phase === "exchange" || s.phase === "victory" || s.phase === "defeat") return true;
  if (s.phase !== "aim") return false;
  if (round.ask === "plot") return false;
  if (round.reveal === "formula" || round.reveal === "graph") return true;
  if (round.reveal === "flash") return now < s.revealUntil;
  return false;
}

export function DuelScreen() {
  const phase = useGame((s) => s.phase);
  const guardResult = useGame((s) => s.guardResult);
  const showVeil = phase === "aim" || phase === "slash" || phase === "exchange" || phase === "guard" || phase === "victory" || phase === "defeat";
  const showDock = showVeil;
  const drawing = phase === "guard" && !guardResult;
  return (
    <div className="pointer-events-auto flex h-full min-h-0 flex-col">
      <div className="view">
        <TopBar />
        {phase === "brief" && <BriefCard />}
        {showVeil && phase !== "slash" && (
          <div className={drawing ? "veil-wrap live" : "veil-wrap"}>
            <div className="veil-frame">
              <LiveGraph />
            </div>
            <Legend />
          </div>
        )}
        <Callout />
      </div>
      {showDock && <Dock />}
    </div>
  );
}

function Legend() {
  const phase = useGame((s) => s.phase);
  const guardResult = useGame((s) => s.guardResult);
  const round = useGame(activeRound);
  const showJade = phase !== "guard" || guardResult != null;
  return (
    <div className="legend">
      {showJade && (
        <span>
          <i className="swatch bg-jade" />
          氣脈
        </span>
      )}
      <span>
        <i className="swatch bg-cinnabar" />
        你的劍
      </span>
      {round?.reveal === "points" && (
        <span>
          <i className="swatch bg-gold" />
          氣印
        </span>
      )}
    </div>
  );
}

function Callout() {
  const flash = useGame((s) => s.flash);
  if (!flash) return null;
  return <p className={`callout callout-${flash}`}>{BAND_LABEL[flash]}</p>;
}

function LiveGraph() {
  const mText = useGame((s) => s.mText);
  const cText = useGame((s) => s.cText);
  const phase = useGame((s) => s.phase);
  const slashT = useGame((s) => s.slashT);
  const showTriangle = useGame((s) => s.showTriangle);
  const revealUntil = useGame((s) => s.revealUntil);
  const round = useGame(activeRound);
  const pending = useGame((s) => s.pending);
  const guardLines = useGame((s) => s.guardLines);
  const guardStep = useGame((s) => s.guardStep);
  const guardResult = useGame((s) => s.guardResult);
  const guardDraw = useGame((s) => s.guardDraw);
  const submitGuard = useGame((s) => s.submitGuard);
  const mode = useGame((s) => s.mode);
  const duelLive = useGame(activeDuel);
  const blade = useGame((s) => s.blade);
  const castStroke = useGame((s) => s.castStroke);
  const freeform =
    (mode === "campaign" && Boolean(duelLive.freeform) && !round?.requiresSkill) ||
    (blade === "zhongshi" && round?.blade === "zhongshi");
  const dragCast = phase === "aim" && blade === "drag" && round?.blade === "drag";
  const flashRound = round?.reveal === "flash" && phase === "aim";
  const now = useNow(Boolean(flashRound));
  const m = parseNum(mText);
  const c = parseNum(cText);
  const kind = lineKind(round);
  const locked = phase === "slash" || phase === "exchange" || phase === "victory" || phase === "defeat";
  const pm = locked && pending ? pending.m : m;
  const pc = locked && pending ? pending.c : c;
  const px = locked && pending?.vertical != null ? pending.vertical : c;
  const player =
    kind === "v"
      ? px != null
        ? { m: 0, c: 0, vertical: px }
        : null
      : kind === "h"
        ? pc != null
          ? { m: 0, c: pc }
          : null
        : pm != null && pc != null
          ? { m: pm, c: pc }
          : null;
  const showTarget = round
    ? targetVisible(
        {
          ...useGame.getState(),
          phase,
          revealUntil,
        },
        flashRound ? now : Date.now(),
      )
    : false;
  const draw = phase === "slash" ? slashT : locked ? 1 : null;
  const target =
    round && showTarget
      ? round.vertical != null
        ? { m: 0, c: 0, vertical: round.vertical }
        : { m: round.m, c: round.c }
      : null;
  const attack = guardLines[guardStep] ?? null;
  const guarding = phase === "guard";
  const bare = freeform && !guarding;
  const graphPlayer = guarding ? guardDraw : player;
  const graphTarget = guarding ? (guardResult && attack ? attack : null) : target;
  return (
    <GraphSvg
      player={graphPlayer}
      target={graphTarget}
      points={!bare && !guarding && (phase === "aim" || locked) ? round?.points : undefined}
      triangle={!bare && !guarding && showTriangle && phase === "aim" && kind === "mc"}
      draw={guarding ? null : draw}
      playerLive={Boolean(graphPlayer) && !bare}
      plane={!bare}
      interactive={(guarding && !guardResult) || dragCast}
      onStrokeEnd={dragCast ? castStroke : submitGuard}
    />
  );
}

function Dock() {
  const phase = useGame((s) => s.phase);
  if (phase === "victory" || phase === "defeat") return <EndDock />;
  if (phase === "guard") return <GuardDock />;
  return <AimDock />;
}

function GuardDock() {
  const lines = useGame((s) => s.guardLines);
  const step = useGame((s) => s.guardStep);
  const result = useGame((s) => s.guardResult);
  const ack = useGame((s) => s.ackGuard);
  const mode = useGame((s) => s.mode);
  const duelIndex = useGame((s) => s.duelIndex);
  const line = lines[step];
  const eq = line ? formatLine(line.m, line.c, line.vertical) : "";
  return (
    <div className="dock">
      <div className="dock-scroll">
        <p className="font-serif text-lg text-parchment">對手出劍</p>
        {mode === "campaign" && duelIndex === 0 && (
          <p className="coach">畫出直線，就是預測對手的氣，避開這一劍。</p>
        )}
        {lines.length > 1 && <p className="font-mono text-xs text-gold">連擊 {step + 1}/{lines.length}</p>}
        <p className="text-center font-serif text-3xl text-parchment">{eq}</p>
        {!result && <p className="text-center text-sm text-mute">在氣幕上畫出這條線。</p>}
        {result === "dodge" && <p className="text-center font-serif text-2xl text-jade">避開。</p>}
        {result === "cut" && <p className="text-center font-serif text-2xl text-cinnabar">被斬中。</p>}
      </div>
      <button type="button" className="btn-primary" disabled={!result} onClick={ack}>
        {result ? "繼續" : "畫線"}
      </button>
    </div>
  );
}

function applyKey(prev: string, key: string, formula: boolean) {
  if (key === "刪") return prev.slice(0, -1);
  if (key === "−") {
    if (formula) return prev.endsWith("-") ? prev.slice(0, -1) : `${prev}-`;
    return prev.startsWith("-") ? prev.slice(1) : `-${prev}`;
  }
  if (key === ".") {
    if (formula) return prev.endsWith(".") ? prev : `${prev}.`;
    if (prev.includes(".")) return prev;
    return `${prev || "0"}.`;
  }
  return prev + key;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "−", "0", ".", "/", "刪"];

function SkillBar() {
  const mode = useGame((s) => s.mode);
  const phase = useGame((s) => s.phase);
  const blade = useGame((s) => s.blade);
  const charge = useGame((s) => s.charge);
  const round = useGame(activeRound);
  const identity = useGame((s) => s.identity);
  const progress = useGame((s) => s.progress);
  const selectBlade = useGame((s) => s.selectBlade);
  const setCharge = useGame((s) => s.setCharge);
  const setM = useGame((s) => s.setM);
  const strike = useGame((s) => s.strike);
  const stars = identity ? (progress[studentKey(identity)] ?? {}) : {};
  const open = unlockedBlades(stars);
  const timer = useRef<number | null>(null);
  const started = useRef(0);
  if (mode === "practice" || phase !== "aim" || open.length === 0) return null;
  const need = Boolean(round?.requiresSkill);

  function stopHold() {
    const held = performance.now() - started.current;
    if (timer.current != null) window.clearInterval(timer.current);
    timer.current = null;
    const state = useGame.getState();
    if (held > 220 && state.blade === "charge" && state.phase === "aim") state.strike();
  }

  function startHold(id: BladeSkill) {
    selectBlade(id);
    if (skillDef(id).cast !== "charge") return;
    started.current = performance.now();
    if (timer.current != null) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      const next = Math.min(1, (performance.now() - started.current) / 900);
      setCharge(next);
      setM(fmt(chargeToSlope(next)));
    }, 40);
  }

  return (
    <div className="skill-dock">
    <div className="skill-bar" role="toolbar" aria-label="招式">
      {SKILL_ORDER.filter((s) => open.includes(s.id)).map((s) => {
        const on = blade === s.id;
        return (
          <button
            key={s.id}
            type="button"
            className={on ? "skill-btn on" : "skill-btn"}
            aria-pressed={on}
            onPointerDown={(e) => {
              if (s.cast !== "charge") return;
              e.currentTarget.setPointerCapture(e.pointerId);
              startHold(s.id);
            }}
            onPointerUp={() => stopHold()}
            onPointerCancel={() => {
              if (timer.current != null) window.clearInterval(timer.current);
              timer.current = null;
            }}
            onClick={() => {
              if (s.cast === "charge") return;
              if (on && s.cast === "tap") strike();
              else {
                selectBlade(s.id);
                if (s.id === "xie") setM("1");
                if (s.id === "heng") setM("0");
              }
            }}
          >
            <span className="block font-serif text-base">{s.name}</span>
            <span className="block font-mono text-xs text-mute">{s.wall}</span>
          </button>
        );
      })}
    </div>
      {need && !blade && <p className="skill-note">先點對招式。劍會自己找上對手。</p>}
      {blade && round?.blade && blade !== round.blade && <p className="skill-note">這招對不上。</p>}
      {blade === "charge" && round?.blade === "charge" && (
        <div className="charge-wrap">
          <div className="charge-track">
            <div className="charge-fill" style={{ width: `${Math.round(charge * 100)}%` }} />
          </div>
          <p className="font-mono text-xs text-gold">按住蓄力 · 斜率 {fmt(chargeToSlope(charge))}</p>
        </div>
      )}
    </div>
  );
}

function AimDock() {
  const phase = useGame((s) => s.phase);
  const mText = useGame((s) => s.mText);
  const cText = useGame((s) => s.cText);
  const showTriangle = useGame((s) => s.showTriangle);
  const hintUsed = useGame((s) => s.hintUsed);
  const setM = useGame((s) => s.setM);
  const setC = useGame((s) => s.setC);
  const toggleTriangle = useGame((s) => s.toggleTriangle);
  const strike = useGame((s) => s.strike);
  const peek = useGame((s) => s.peek);
  const continueRound = useGame((s) => s.continueRound);
  const mode = useGame((s) => s.mode);
  const round = useGame(activeRound);
  const last = useGame((s) => s.lastGrade);
  const playerQi = useGame((s) => s.playerQi);
  const combo = useGame((s) => s.combo);
  const duelIndex = useGame((s) => s.duelIndex);
  const revealUntil = useGame((s) => s.revealUntil);
  const flashRound = round?.reveal === "flash" && phase === "aim";
  const now = useNow(Boolean(flashRound));
  const m = parseNum(mText);
  const c = parseNum(cText);
  const kind = lineKind(round);
  const blade = useGame((s) => s.blade);
  const charge = useGame((s) => s.charge);
  const duel = useGame(activeDuel);
  const matched = Boolean(blade && round?.blade === blade);
  const freeform =
    (mode === "campaign" && Boolean(duel.freeform) && !round?.requiresSkill) || (matched && blade === "zhongshi");
  const entry: "mc" | "h" | "v" | "c" =
    matched && blade === "shu" ? "v" : matched && blade === "heng" ? "h" : matched && (blade === "xie" || blade === "charge") ? "c" : kind === "v" ? "v" : kind === "h" ? "h" : "mc";
  const dragCast = matched && blade === "drag";
  const needSkill = Boolean(round?.requiresSkill) && blade !== round?.blade;
  const written = parseFormula(mText);
  const ready =
    phase === "aim" &&
    !needSkill &&
    !dragCast &&
    (freeform ? written != null : entry === "mc" ? m != null && c != null : c != null);
  const off =
    kind === "v"
      ? c != null && lineOffscreen(0, 0, c)
      : kind === "h"
        ? c != null && lineOffscreen(0, c)
        : m != null && c != null && lineOffscreen(m, c);
  const locked = phase !== "aim";
  const shown = freeform
    ? mText.trim()
    : entry === "v"
      ? c != null
        ? formatLine(0, 0, c)
        : "x = k"
      : entry === "h"
        ? c != null
          ? formatLine(0, c)
          : "y = c"
        : entry === "c"
          ? c != null
            ? formatEq(blade === "charge" ? chargeToSlope(charge) : 1, c)
            : blade === "charge"
              ? "按住蓄力"
              : "y = x + c"
        : m != null && c != null
          ? formatEq(m, c)
          : "y = mx + c";
  const yours = freeform
    ? mText.trim() || "—"
    : kind === "v"
      ? c != null
        ? formatLine(0, 0, c)
        : "—"
      : kind === "h"
        ? c != null
          ? formatLine(0, c)
          : "—"
        : m != null && c != null
          ? formatEq(m, c)
          : "—";
  const [focus, setFocus] = useState<"m" | "c">(kind === "mc" ? "m" : "c");
  const teach = mode === "campaign" && duelIndex === 0;

  function press(key: string) {
    if (freeform || (entry === "mc" && focus === "m")) setM(applyKey(mText, key, freeform));
    else setC(applyKey(cText, key, false));
  }

  let continueLabel = "下一劍";
  if (phase === "exchange" && mode === "practice") continueLabel = "下一式";
  else if (phase === "exchange" && mode !== "practice") {
    continueLabel = playerQi <= 0 ? "倒下" : "對方出劍";
  }

  return (
    <form
      className="dock"
      onSubmit={(e) => {
        e.preventDefault();
        if (phase === "aim") strike();
        else if (phase === "exchange") continueRound();
      }}
    >
      <SkillBar />
      <div className="dock-scroll">
      {round && phase === "aim" && <p className="text-sm leading-relaxed text-parchment">{round.prompt}</p>}
      {teach && phase === "aim" && <p className="coach">輸入數字，就是向對手揮劍。</p>}
      {flashRound && (
        <p className="font-mono text-xs text-jade">
          {now < revealUntil ? `還亮著 ${Math.ceil((revealUntil - now) / 1000)} 秒` : "已隱。"}
        </p>
      )}
      {phase === "slash" && <p className="font-serif text-lg text-parchment">出劍。</p>}
      {phase === "exchange" && last && round && (
        <div className="flex flex-col gap-2">
          <p className="font-serif text-2xl text-parchment">
            {BAND_LABEL[last.band]}
            <span className="ml-3 font-mono text-sm text-gold">準度 {last.score}</span>
          </p>
          <p className="text-sm leading-relaxed text-parchment">{last.comment}</p>
          {focusHint(errorFocus(last, round.vertical != null)) && (
            <p className="text-sm text-gold">{focusHint(errorFocus(last, round.vertical != null))}</p>
          )}
          {mode === "campaign" && (
            <p className="font-mono text-xs text-mute">
              敵氣 −{last.damage}　你的氣 −{last.counter}
              {isFinale(duelIndex) ? `　連擊 ${combo}/2` : ""}
            </p>
          )}
          <div className="text-sm leading-relaxed text-gold">
            {workings(round.m, round.c, round.points, round.vertical).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <p className="font-mono text-xs text-mute">你的式 {yours}</p>
        </div>
      )}

      {phase === "aim" && !freeform && (
        <>
          <p className={`text-center font-serif text-2xl sm:text-3xl ${ready ? "text-parchment" : "text-mute"}`}>
            {shown}
          </p>
          {off && <p className="text-center text-sm text-cinnabar">這條線跑出氣幕了。</p>}
          {!dragCast && (
          <>
          <div className={entry === "mc" ? "grid grid-cols-2 gap-2" : "grid grid-cols-1 gap-2"}>
            {entry === "mc" && (
              <Field
                label="斜率 m"
                value={mText}
                disabled={locked}
                active={focus === "m"}
                onFocus={() => setFocus("m")}
                onChange={setM}
              />
            )}
            <Field
              label={entry === "v" ? "x" : entry === "h" ? "y" : "截距 c"}
              value={cText}
              disabled={locked}
              active={kind !== "mc" || focus === "c"}
              onFocus={() => setFocus("c")}
              onChange={setC}
            />
          </div>
          <Keypad onKey={press} />
          <div className="flex gap-2 overflow-x-auto">
            {entry === "mc" && (
              <button type="button" className={showTriangle ? "chip chip-on" : "chip"} onClick={toggleTriangle}>
                斜率三角
              </button>
            )}
            {round?.reveal === "flash" && (
              <button type="button" className="chip" onClick={peek} disabled={hintUsed}>
                再看一眼 −8 氣
              </button>
            )}
          </div>
          </>
          )}
          {dragCast && <p className="text-center text-sm text-parchment">在氣幕上拖出這一劍。</p>}
        </>
      )}
      {phase === "aim" && freeform && (
        <>
          <input
            className="eq-input w-full text-center font-serif text-2xl"
            value={mText}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="公式"
            onChange={(e) => setM(e.target.value)}
          />
          <Keypad onKey={press} />
        </>
      )}
      </div>

      {phase === "aim" ? (
        <button type="submit" className="btn-primary" disabled={!ready}>
          出劍
        </button>
      ) : phase === "exchange" ? (
        <button type="submit" className="btn-primary">
          {continueLabel}
        </button>
      ) : (
        <button type="button" className="btn-primary" disabled>
          出劍
        </button>
      )}
    </form>
  );
}

function Keypad({ onKey }: { onKey: (key: string) => void }) {
  return (
    <div className="keypad">
      {KEYS.map((key) => (
        <button key={key} type="button" className="key" onClick={() => onKey(key)}>
          {key}
        </button>
      ))}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  disabled,
  active,
  onFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  active: boolean;
  onFocus: () => void;
}) {
  return (
    <div className={active ? "field field-on" : "field"}>
      <span className="font-mono text-xs text-mute">{label}</span>
      <input
        className="eq-input"
        inputMode="text"
        autoComplete="off"
        placeholder="0"
        aria-label={label}
        value={value}
        disabled={disabled}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function EndDock() {
  const phase = useGame((s) => s.phase);
  const mode = useGame((s) => s.mode);
  const duel = useGame(activeDuel);
  const duelIndex = useGame((s) => s.duelIndex);
  const earned = useGame((s) => s.earnedStars);
  const playerQi = useGame((s) => s.playerQi);
  const history = useGame((s) => s.history);
  const startDuel = useGame((s) => s.startDuel);
  const startBoss = useGame((s) => s.startBoss);
  const openTitle = useGame((s) => s.openTitle);
  const identity = useGame((s) => s.identity);
  const progress = useGame((s) => s.progress);
  const win = phase === "victory";
  const boss = mode === "boss";
  const next = !boss && duelIndex + 1 < DUELS.length ? duelIndex + 1 : null;
  const learned = skillForDuel(duel.id);
  const starsNow = identity ? (progress[studentKey(identity)] ?? {}) : {};
  const justArmed = Boolean(win && learned && earned >= 2);
  const needAnother = Boolean(win && learned && earned < 2);
  const gateOpen = bossReady(starsNow);
  const reason =
    playerQi <= 0 ? "你的氣盡了。把剛才那幾式再寫一次。" : "三劍過後，對手還站著。看著正解，再來一場。";
  return (
    <div className="dock">
      <div className="dock-scroll">
        <p className="font-serif text-3xl text-parchment">{win ? "破" : "未破"}</p>
        {win ? (
          <>
            <Stars n={earned} />
            <p className="text-sm leading-relaxed text-parchment">{duel.lesson}</p>
            {mode === "campaign" && playerQi >= 80 && <p className="text-sm text-gold">氣幾乎沒損。這就是一線。</p>}
            {justArmed && learned && <p className="text-sm text-gold">{learned.name}／{learned.wall} 已入劍。</p>}
            {needAnother && <p className="text-sm text-parchment">一星還未入劍。再戰到兩星。</p>}
            {justArmed && gateOpen && <p className="text-sm text-gold">八式齊了。斷界已開。</p>}
          </>
        ) : (
          <p className="text-sm leading-relaxed text-parchment">{reason}</p>
        )}
        <ul className="flex flex-col gap-1 text-sm text-mute">
          {history.map((row, i) => (
            <li key={`${row.answer}-${i}`}>
              {ROUND_NAME[i] ?? `第${i + 1}劍`} · {BAND_LABEL[row.band]} · 準度 {row.score}
            </li>
          ))}
        </ul>
        {win && next == null && <p className="text-center text-sm text-gold">七式已盡。直線在你劍上。</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn-ghost w-full" onClick={() => (boss ? startBoss() : startDuel(duelIndex))}>
          再戰
        </button>
        {win && gateOpen && !boss ? (
          <button type="button" className="btn-primary" onClick={startBoss}>
            斷界
          </button>
        ) : win && next != null ? (
          <button type="button" className="btn-primary" onClick={() => startDuel(next)}>
            下一場
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={openTitle}>
            {win && next == null ? "回府" : "武帖"}
          </button>
        )}
      </div>
    </div>
  );
}

export function LedgerScreen() {
  const attempts = useGame((s) => s.attempts);
  const openTitle = useGame((s) => s.openTitle);
  const clearLedger = useGame((s) => s.clearLedger);
  const [filter, setFilter] = useState("all");
  const [confirmClear, setConfirmClear] = useState(false);
  const [note, setNote] = useState("");
  const forms = Array.from(new Set(attempts.map((row) => row.classForm))).sort();
  const rows = filter === "all" ? attempts : attempts.filter((row) => row.classForm === filter);
  const recent = [...rows].reverse().slice(0, 40);

  function download() {
    const csv = attemptsToCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "刃式紀錄.csv";
    link.click();
    URL.revokeObjectURL(url);
    setNote("已匯出這部裝置上的紀錄。");
  }

  async function copyCsv() {
    try {
      await navigator.clipboard.writeText(attemptsToCsv(rows));
      setNote("已複製。可貼到試算表。");
    } catch {
      setNote("這部裝置不讓複製。請改用匯出。");
    }
  }

  return (
    <div className="scroll-screen">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-5 py-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-3xl text-parchment">本機紀錄</h2>
          <button type="button" className="btn-ghost" onClick={openTitle}>
            返回
          </button>
        </div>
        <p className="text-sm leading-relaxed text-mute">
          班別、學號和每一劍的結果只留在這部裝置，不會上傳。老師可匯出 CSV，再放到學校自己的系統。
        </p>
        <label className="block text-sm text-mute">
          只看班別
          <select
            className="eq-input mt-1"
            aria-label="篩選班別"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">全部</option>
            {forms.map((form) => (
              <option key={form} value={form}>
                {form}
              </option>
            ))}
          </select>
        </label>
        <p className="font-mono text-xs text-mute">
          {rows.length} 筆{rows.length > recent.length ? `，下面列出最近 ${recent.length} 筆` : ""}
        </p>
        {recent.length === 0 ? (
          <p className="font-serif text-lg text-parchment">這部裝置還沒有出劍紀錄。</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recent.map((row) => (
              <li key={row.id} className="border border-line bg-ink px-3 py-2">
                <p className="font-mono text-xs text-mute">
                  {formatWhen(row.at)} · {row.classForm} {row.classNo}號 · {row.mode === "campaign" ? "武帖" : "道場"}
                  {row.tier ? ` · ${TIER_LABEL[row.tier]}` : ""} · {row.duelName} · {row.roundLabel}
                </p>
                <p className="mt-1 text-sm text-parchment">{row.prompt}</p>
                <p className="mt-1 font-mono text-xs text-gold">
                  {ITEM_LABEL[row.item]} · {BAND_LABEL[row.band]} · 準度 {row.score} · {ERROR_FOCUS_LABEL[row.errorFocus]}
                  {row.assessed ? "" : " · 非評核"}
                </p>
                <p className="mt-1 text-xs text-mute">
                  你的式 {row.studentAnswer} · 正解 {row.correctAnswer}
                </p>
              </li>
            ))}
          </ul>
        )}
        {note && <p className="text-sm text-gold">{note}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-primary" disabled={rows.length === 0} onClick={download}>
            匯出
          </button>
          <button type="button" className="btn-ghost" disabled={rows.length === 0} onClick={() => void copyCsv()}>
            複製
          </button>
        </div>
        {confirmClear ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-parchment">會清掉這部裝置上全部出劍紀錄。星級還在。</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  clearLedger();
                  setConfirmClear(false);
                  setNote("紀錄已清掉。");
                }}
              >
                確定清除
              </button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmClear(false)}>
                留下
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn-ghost" disabled={attempts.length === 0} onClick={() => setConfirmClear(true)}>
            清除本機紀錄
          </button>
        )}
      </div>
    </div>
  );
}
