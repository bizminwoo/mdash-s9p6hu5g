// [개선안-적용됨] [12/14 기간 11/30까지] 2026-12-14 민우님 승인: 영업용 수정(한 줄 요약·집중 마케팅 이후·신곡 첫 30일·다른 사례·진행 순서·질문)
// 미팅용 사례 페이지 — 2026-10-27 민우님: "데일리 스밍이 낮은 곡을 인접권 구매해서 내가 마케팅해서 이렇게 올랐다"를 보여주기.
// 카디코기 인접권 인수곡 11곡만(신곡 「바보야」는 인수곡이 아니라 제외). 아티스트·곡명은 가명으로만 표기, 유튜브 링크·발매일·수익·지분 절대 넣지 않음.
// 광고 집행일(adFrom~adTo)의 조회수는 유료 노출이 섞이므로 그 곡의 그날 증가분을 통째로 뺀다 (가장 보수적인 계산).
// 인수 전 = 발매일~첫 기록일 누적 조회수 ÷ 일수 (평생 평균 — 직전 실제 속도보다 높게 잡혀서 성과를 작게 보이는 보수적 기준).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = "case-a-p3x8v2";
const ACQ = "2026-09-01";   // 인접권 정리(8/31) 다음 날 = 마케팅 시작
const END = "2026-11-30";   // 2026-12-14 민우님: "조회수 11월말까지로 레인지 넓혀줘" (예전 10/21) — 날짜별 그래프·누적·인수 후 늘어난 조회수는 여기까지
const PEAK_END = "2026-10-21";
const CHART_END = "2026-11-10";   // 12/14 민우님 "뒷단은 잘라줘" — 날짜별 그래프·곡별 작은 그래프는 여기까지   // '집중 마케팅 한 달'(9/22~10/21) 숫자·곡별 카드는 그대로 이 날짜 기준
// 가명: 원래 곡 → 표시 이름 (순서 = 카드 순서)
const ALIAS = [
  ["-rFw4j4aqg0", "Track A"], ["GAYhdUa2-q4", "Track B"], ["HC61q5FWciY", "Track C"], ["xZKpKdsJO2k", "Track D"],
  ["FwQg1oq0ZwY", "Track E"], ["crsPCJTNIgE", "Track F"],
  // 2026-10-27 민우님 "트랙G도 그냥 빼자": 아슬아슬 (deluxe ver.) 제외
  // 2026-10-27 민우님 "안 오른 4곡은 빼": 강아지풀·Suicide·Needy(Solo)·Walking on Frozen 제외
];
const ARTIST = "아티스트 K";

const ROOT = dirname(fileURLToPath(import.meta.url));
const DB = JSON.parse(readFileSync(join(ROOT, "data", "snapshots.json"), "utf8"));
const songs = JSON.parse(readFileSync(join(ROOT, "songs.json"), "utf8"));
const vidOf = (u) => { const m = String(u).match(/[?&]v=([\w-]{11})|youtu\.be\/([\w-]{11})/); return m ? (m[1] || m[2]) : null; };
const meta = (id) => songs.find((s) => vidOf(s.url) === id) || {};
const nf = new Intl.NumberFormat("ko-KR");
const dstr = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const nextDay = (d) => dstr(new Date(new Date(d + "T00:00:00").getTime() + 86400000));
const addDays = (d, n) => dstr(new Date(new Date(d + "T00:00:00").getTime() + n * 86400000));
const md = (s) => { const [, m, d] = s.split("-"); return Number(m) + "/" + Number(d); };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mult = (a, b) => (b > 0 ? (a / b >= 10 ? Math.round(a / b) : Math.round(a / b * 10) / 10) : null);

const byDate = {};
for (const s of Object.values(DB.snapshots || {})) if (!byDate[s.date] || s.time < byDate[s.date].time) byDate[s.date] = s;
const today = (DB.current?.time || dstr(new Date())).slice(0, 10);
const updated = DB.current?.time || "";
const isAd = (id, d) => { const g = meta(id); return g.adFrom && d >= g.adFrom && (!g.adTo || d <= g.adTo); };
// 하루 증가분 (어제까지만, 광고일은 null)
const daily = (id, d) => {
  if (d >= today || d > END || isAd(id, d)) return null;
  const a = byDate[d]?.stats?.[id]?.views, b = byDate[nextDay(d)]?.stats?.[id]?.views;
  return a == null || b == null ? null : Math.max(0, b - a);
};
const ids = ALIAS.map(([id]) => id);
const name = Object.fromEntries(ALIAS);
const allDates = Object.keys(byDate).sort();
const firstOf = (id) => allDates.find((d) => byDate[d].stats?.[id]?.views != null);
// 인수 전 하루 평균 (발매~첫 기록)
const before = (id) => {
  const f = firstOf(id), v = byDate[f].stats[id].views, rel = meta(id).release;
  return { v: v / Math.max(1, (Date.parse(f) - Date.parse(rel)) / 864e5), atAcq: v, f };
};
const avgOver = (id, from, to) => {
  let s = 0, n = 0;
  for (let d = from; d <= to; d = nextDay(d)) { const v = daily(id, d); if (v != null) { s += v; n++; } }
  return n ? s / n : null;
};
const last = END < today ? END : addDays(today, -1);   // 그래프·누적의 마지막 날
const yest = PEAK_END < last ? PEAK_END : last;   // 집중 마케팅 한 달의 마지막 날
const r30 = addDays(yest, -29), r7 = addDays(last, -6);

// 기간별 전곡 하루 평균 (광고일·빈 날 제외 → 곡마다 평균 낸 뒤 더함)
const sumAvg = (from, to) => ids.reduce((a, id) => a + (avgOver(id, from, to) || 0), 0);
const beforeTotal = ids.reduce((a, id) => a + before(id).v, 0);
const periods = [
  { l: "인수 전", sub: "발매~인수 평균", v: beforeTotal, pre: true },
  { l: "9월", sub: "인수 첫 달", v: sumAvg("2026-09-01", "2026-09-30") },
  { l: "10월", sub: "10/1~10/31", v: sumAvg("2026-10-01", "2026-10-31") },
  { l: "11월", sub: `11/1~${md(last)}`, v: sumAvg("2026-11-01", last) },
];
const recent30 = sumAvg(r30, yest);
const atAcqTotal = ids.reduce((a, id) => a + before(id).atAcq, 0);
// 인수 후 늘어난 실제 조회수 (광고일 제외) 합
const gained = ids.reduce((a, id) => { let s = 0; for (let d = firstOf(id); d < today; d = nextDay(d)) s += daily(id, d) || 0; return a + s; }, 0);

// ── [개선안] END 제한 없는 값: 집중 마케팅 이후 ~ 어제
const dailyAll = (id, d) => { if (d >= today || isAd(id, d)) return null; const a = byDate[d]?.stats?.[id]?.views, b = byDate[nextDay(d)]?.stats?.[id]?.views; return a == null || b == null ? null : Math.max(0, b - a); };
const avgAll = (id, from, to) => { let s = 0, n = 0; for (let d = from; d <= to; d = nextDay(d)) { const v = dailyAll(id, d); if (v != null) { s += v; n++; } } return n ? s / n : null; };
const realYest = last, l30 = addDays(realYest, -29);   // 12/14 민우님: 11/30 데이터를 마지막 기준으로
const late30 = ids.reduce((a, id) => a + (avgAll(id, l30, realYest) || 0), 0);
const lastView = (id) => { for (let d = nextDay(last); d >= (firstOf(id) || d); d = addDays(d, -1)) { const v = byDate[d]?.stats?.[id]?.views; if (v != null) return v; if (d < "2026-08-01") break; } return 0; };   // 11/30 끝(12/1 0시) 누적
const cumToday = ids.reduce((a, id) => a + lastView(id), 0);
const gainedAll = ids.reduce((a, id) => { let x = 0; for (let d = firstOf(id); d <= last; d = nextDay(d)) x += dailyAll(id, d) || 0; return a + x; }, 0);
// ── 기간 비교 막대 (가로)
const PW = 960, rowH = 46, PH = periods.length * rowH + 10, LBL = 150;
const pmax = Math.max(...periods.map((p) => p.v));
let psvg = "";
periods.forEach((p, i) => {
  const y = 6 + i * rowH, w = Math.max(3, (PW - LBL - 170) * p.v / pmax);
  psvg += `<text x="0" y="${y + 18}" class="pl">${p.l}</text><text x="0" y="${y + 34}" class="ax">${esc(p.sub)}</text>`;
  psvg += `<rect x="${LBL}" y="${y + 6}" width="${w}" height="26" rx="5" class="${p.pre ? "pre" : "bar"}"/>`;
  psvg += `<text x="${LBL + w + 10}" y="${y + 25}" class="pv">${nf.format(Math.round(p.v))}회/일${p.pre ? "" : ` <tspan class="px">· ${mult(p.v, beforeTotal)}배</tspan>`}</text>`;
});

// ── 일별 막대 (전곡 합계, 광고일은 그 곡만 빠짐)
const days = []; for (let d = allDates.find((d) => ids.some((id) => byDate[d].stats?.[id])); d < today && d <= CHART_END; d = nextDay(d)) days.push(d);
const series = days.map((d) => { let v = 0, any = false; for (const id of ids) { const n = daily(id, d); if (n != null) { v += n; any = true; } } return { d, v: any ? v : null }; });
const W = 960, H = 280, PL = 56, PR = 12, PT = 22, PB = 34;
const maxV = Math.max(1, ...series.map((x) => x.v || 0));
const step = (() => { const raw = maxV / 4, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw); })();
const top = Math.ceil(maxV / step) * step, bw = (W - PL - PR) / series.length, y = (v) => PT + (H - PT - PB) * (1 - v / top);
let svg = "";
for (let t = 0; t <= top; t += step) svg += `<line x1="${PL}" x2="${W - PR}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${PL - 8}" y="${y(t) + 4}" class="ax" text-anchor="end">${nf.format(t)}</text>`;
const labelEvery = Math.ceil(series.length / 12);
series.forEach((x, i) => {
  const x0 = PL + i * bw + 1, w = Math.max(1, bw - 2);
  if (x.v > 0) { const yy = y(x.v), h = y(0) - yy, r = Math.min(3, w / 2, h);
    svg += `<path class="${x.d < ACQ ? "pre" : "bar"}" d="M${x0},${y(0)}V${yy + r}Q${x0},${yy} ${x0 + r},${yy}H${x0 + w - r}Q${x0 + w},${yy} ${x0 + w},${yy + r}V${y(0)}Z"/>`; }
  svg += `<rect class="hit" x="${PL + i * bw}" y="${PT}" width="${bw}" height="${H - PT - PB}" data-d="${md(x.d)}" data-v="${x.v == null ? "기록 없음" : nf.format(x.v) + "회"}"/>`;
  if (i % labelEvery === 0) svg += `<text x="${PL + i * bw + bw / 2}" y="${H - 12}" class="ax" text-anchor="middle">${md(x.d)}</text>`;
  if (x.d === ACQ) svg += `<line x1="${PL + i * bw}" x2="${PL + i * bw}" y1="${PT - 8}" y2="${y(0)}" class="mk"/><text x="${PL + i * bw + 5}" y="${PT - 10}" class="mkt">인수·마케팅 시작</text>`;
});
svg += `<line x1="${PL}" x2="${W - PR}" y1="${y(0)}" y2="${y(0)}" class="base"/>`;

// ── 곡별 카드
const cards = ALIAS.map(([id, nm]) => ({ id, nm, b: before(id).v, m1: avgOver(id, "2026-09-01", "2026-09-30") || 0, a: avgOver(id, "2026-10-01", "2026-10-31") || 0 }))   // 12/14 민우님: 날짜 대신 '인수 후 1달·2달'
  .sort((p, q) => q.a - p.a).map(({ id, nm, b, m1, a }) => {
    const ser = days.map((d) => ({ d, v: daily(id, d) }));
    const MW = 300, MH = 70, mx = Math.max(1, b, ...ser.map((x) => x.v || 0)), bb = MW / ser.length;
    const ix = ser.findIndex((x) => x.d >= ACQ);
    let m = `<svg viewBox="0 0 ${MW} ${MH + 2}" class="mini">`;
    ser.forEach((x, i) => { if (x.v > 0) { const h = Math.max(1, MH * x.v / mx); m += `<rect class="bar" x="${i * bb + 0.5}" y="${MH - h}" width="${Math.max(1, bb - 1)}" height="${h}" rx="1"><title>${md(x.d)} ${nf.format(x.v)}회</title></rect>`; } });
    const by = MH - Math.max(1, MH * b / mx);
    m += `<line x1="0" x2="${MW}" y1="${by}" y2="${by}" class="bl"/>`;
    if (ix > 0) m += `<line x1="${ix * bb}" x2="${ix * bb}" y1="0" y2="${MH}" class="mk"/>`;
    m += `</svg>`;
    const x = mult(a, b);
    return `<div class="scard"><div class="sh">${esc(nm)} <span class="ar">${esc(ARTIST)}</span></div>
<div class="sk" style="grid-template-columns:repeat(4,1fr)"><div><div class="kl">인수 전 하루</div><div class="kv dim">${nf.format(Math.round(b))}</div></div><div><div class="kl">인수 1달째</div><div class="kv">${nf.format(Math.round(m1))}</div></div><div><div class="kl">인수 2달째</div><div class="kv">${nf.format(Math.round(a))}</div></div><div><div class="kl">변화</div><div class="kv up">${x == null ? "—" : x + "배"}</div></div></div>
${m}<div class="ml">하루 조회수 · 점선 = 인수 전 평균 · 세로선 = 인수 시점</div></div>`;
  }).join("");

// ── 수익으로 보면 (2026-10-27 민우님: "원래 인접권이 얼마 나왔는데, 이제는 저작권만으로 그보다 훨씬 많이 번다")
// 인접권 단가 = 내 대시보드 다날 기본 단가(스트림당 6.0원). 저작권 단가는 확인된 값이 들어오기 전엔 비워 둔다(추측 금지).
// 2026-10-27 민우님 "실연권+저작권은 아티스트한테 가니까 그걸로" → 국내 음원 전송사용료 징수규정 비율(제작 48.25 : 저작 10.5 : 실연 6.25)로 환산.
//   유튜브뮤직은 이 규정을 그대로 따르지 않으므로 페이지에 "추정"으로 표기한다.
const RATE_NB = 6.0, RATE_CP = RATE_NB * (10.5 + 6.25) / 48.25;
const tile = (l, v, d, cls = "") => `<div class="tile"><div class="tl">${l}</div><div class="tv ${cls}">${v}</div>${d ? `<div class="td">${d}</div>` : ""}</div>`;
const man = (won) => (won >= 1e8 ? (Math.round(won / 1e7) / 10) + "억 원" : won >= 10000 ? nf.format(Math.round(won / 10000)) + "만 원" : nf.format(Math.round(won / 1000) * 1000) + "원");
const monBefore = beforeTotal * 30, monAfter = recent30 * 30;
const moneyRows = [
  ["인수 전 · 인접권", man(monBefore * RATE_NB), `하루 ${nf.format(Math.round(beforeTotal))}회 기준`, "pre"],
  ...(RATE_CP ? [["인수 후 · 실연권+저작권", man(monAfter * RATE_CP), `하루 ${nf.format(Math.round(recent30))}회 기준 · 아티스트 몫`, "cp"]] : []),
  // 2026-10-27 민우님 "인접권 수익은 빼, 인접권은 내가 가지고 있는 거니까" — 인수 후 인접권 수입은 보여주지 않는다
];
const mmax = Math.max(...moneyRows.map((r) => parseFloat(r[1].replace(/[^\d.]/g, "")) * (r[1].includes("만") ? 10000 : 1)));
const wonOf = (s) => parseFloat(s.replace(/[^\d.]/g, "")) * (s.includes("만") ? 10000 : 1);
let msvg = ""; const MH2 = moneyRows.length * 52 + 8;
moneyRows.forEach(([l, v, sub, cls], i) => {
  const y0 = 6 + i * 52, w = Math.max(3, (PW - 190 - 150) * wonOf(v) / mmax);
  msvg += `<text x="0" y="${y0 + 18}" class="pl">${l}</text><text x="0" y="${y0 + 35}" class="ax">${esc(sub)}</text>`;
  msvg += `<rect x="190" y="${y0 + 8}" width="${w}" height="28" rx="5" class="${cls}"/><text x="${190 + w + 10}" y="${y0 + 28}" class="pv">월 ${v}</text>`;
});
const moneyCard = `<h3>💰 수익으로 보면 (한 달 기준)</h3>
<div class="tiles">
${tile("인수 전 인접권 수입", "월 " + man(monBefore * RATE_NB), "인수 전 하루 평균 × 30일")}
${RATE_CP ? tile("집중 마케팅 한 달 · 실연권+저작권 (아티스트 몫)", "월 " + man(monAfter * RATE_CP), `${md(r30)}~${md(yest)} 하루 평균 × 30일 · 인수 전 인접권의 ${Math.round(monAfter * RATE_CP / (monBefore * RATE_NB))}배`, "up") : ""}
${tile("인수 전 한 달 스트리밍", nf.format(Math.round(monBefore)) + "회", "인수 전 하루 평균 × 30일")}
${tile("집중 마케팅 한 달 스트리밍", nf.format(Math.round(monAfter)) + "회", `${md(r30)}~${md(yest)} 하루 평균 × 30일`, "up")}
</div>
${RATE_CP ? `<div class="card"><h2>한 달 수입 비교</h2><svg viewBox="0 0 ${PW} ${MH2}">${msvg}</svg></div>` : ""}`;

const afterCard = `<h3>📌 집중 마케팅 이후 — 지금은?</h3>
<div class="tiles">
${tile("인수 전 하루 평균", nf.format(Math.round(beforeTotal)) + "회", "발매~인수 기간 평균")}
${tile("집중 마케팅 기간", nf.format(Math.round(recent30)) + "회", `${md(r30)}~${md(yest)} · 인수 전의 ${mult(recent30, beforeTotal)}배`)}
${tile("최근 30일 하루 평균", nf.format(Math.round(late30)) + "회", `${md(l30)}~${md(realYest)} · 인수 전의 ${mult(late30, beforeTotal)}배`, "up")}
${tile("누적 조회수", nf.format(atAcqTotal + gainedAll) + "회", `인수 시점 ${nf.format(atAcqTotal)}회 → ${md(last)}`)}
</div>
<div class="card"><div class="pb" style="padding:2px 2px 8px">집중 마케팅 기간이 지나면 스트리밍은 내려옵니다. 그래도 <b class="upc">인수 전의 ${mult(late30, beforeTotal)}배 수준</b>이 이어지고 있고, 인수 후 ${md(last)}까지 아티스트 몫(실연권+저작권)으로 쌓인 금액은 <b>약 ${man(gainedAll * RATE_CP)}</b>(추정)입니다.<br>그래서 저희는 한 번 올리고 끝내지 않고, <b>신곡을 계속 함께 발매합니다.</b></div></div>`;
const page = (v) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${v.title}</title>
<style>
  :root { --bg:#0f1115; --panel:#161a22; --line:#242a36; --text:#e8ebf1; --muted:#8b93a3; --bar:#3987e5; --pre:#5b6375; --up:#3ccf8e; }
  * { box-sizing:border-box; }
  body { margin:0; padding:28px 20px 60px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif; }
  .page { max-width:1000px; margin:0 auto; }
  h1 { font-size:21px; margin:0 0 6px; }
  .sub { color:var(--muted); font-size:13px; margin-bottom:18px; line-height:1.6; }
  .tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:10px; margin-bottom:16px; }
  .tile { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
  .tl { color:var(--muted); font-size:12px; } .tv { font-size:26px; font-weight:700; margin-top:4px; } .td { color:var(--muted); font-size:11.5px; margin-top:3px; }
  .tv.up, .kv.up { color:var(--up); } .kv.dim { color:var(--muted); }
  .card { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px 14px 8px; margin-bottom:16px; position:relative; }
  .card h2 { font-size:14px; margin:0 0 10px; font-weight:600; }
  svg { width:100%; height:auto; display:block; }
  .grid { stroke:#232937; } .base { stroke:#3a4253; } .ax { fill:#8b93a3; font-size:11px; }
  .bar { fill:var(--bar); } .pre { fill:var(--pre); } .cp { fill:var(--up); } .hit { fill:transparent; } .hit:hover { fill:rgba(255,255,255,.05); }
  .mk { stroke:#e8b84a; stroke-width:1.5; stroke-dasharray:4 3; } .mkt { fill:#e8b84a; font-size:11.5px; font-weight:600; }
  .bl { stroke:#c9ced8; stroke-width:1.2; stroke-dasharray:3 3; }
  .pl { fill:var(--text); font-size:14px; font-weight:600; } .pv { fill:var(--text); font-size:14px; font-weight:700; } .px { fill:var(--up); }
  .adb { fill:rgba(232,184,74,.13); } #tip { position:fixed; z-index:50; pointer-events:none; background:#0b0d12; border:1px solid var(--line); border-radius:8px; padding:6px 10px; font-size:12px; display:none; white-space:nowrap; }
  h3 { font-size:15px; margin:24px 0 10px; }
  .sgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:12px; margin-bottom:16px; }
  .scard { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
  .sh { font-weight:700; font-size:15px; margin-bottom:10px; } .ar { color:var(--muted); font-weight:500; font-size:12px; margin-left:4px; }
  .sk { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:10px; }
  .kl { color:var(--muted); font-size:11px; } .kv { font-size:18px; font-weight:700; margin-top:2px; }
  .mini { width:100%; height:72px; } .ml { color:var(--muted); font-size:10.5px; margin-top:4px; }
  .note { color:var(--muted); font-size:12px; margin-top:14px; line-height:1.8; }
</style></head><body><div class="page">
<h1>${v.h1}</h1>
<div class="sub">${esc(ARTIST)} 기존 발매곡 ${ids.length}곡 · 발매 후 하루 스트리밍이 낮던 곡의 인접권을 인수해 직접 마케팅<br>유튜브뮤직 기준 · 인수(${md(ACQ)})부터 ${md(last)}까지 · 아티스트·곡명은 가명</div>
${v.intro}
<div class="tiles">
${tile("인수 전 하루 평균 (전곡)", nf.format(Math.round(beforeTotal)) + "회", "발매~인수 기간 평균")}
${tile("집중 마케팅 한 달 하루 평균 (전곡)", nf.format(Math.round(recent30)) + "회", `${md(r30)}~${md(yest)}`)}
${tile("변화", mult(recent30, beforeTotal) + "배", `인수 전 대비 ${md(r30)}~${md(yest)}`, "up")}
${tile("인수 후 늘어난 조회수", "+" + nf.format(gained) + "회", `${md(last)}까지 · 인수 시점 누적 ${nf.format(atAcqTotal)}회`)}
</div>
<div class="card"><h2>기간별 하루 평균 조회수 (전곡 합계)</h2><svg viewBox="0 0 ${PW} ${PH}">${psvg}</svg></div>
<div class="card"><h2>날짜별 하루 조회수 (전곡 합계)</h2><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="날짜별 하루 조회수">${svg}</svg><div id="tip"></div></div>
<h3>곡별 변화 (하루 평균 · 인수 2달째가 높은 순)</h3>
<div class="sgrid">${cards}</div>
${String(v.money).replace("__TERMS__", v.terms || "")}
<div class="note">· 하루 조회수 = 유튜브 아트트랙 조회수의 하루 증가분(그날 0시 → 다음날 0시).<br>
· 인수 전 평균 = 발매일부터 인수 시점까지의 누적 조회수 ÷ 일수. 인수 직전 실제 하루 조회수는 이보다 더 낮았습니다(인수 직전 하루 측정값: 전곡 ${nf.format(byDate["2026-08-28"] && byDate["2026-08-29"] ? ids.reduce((a, id) => a + ((byDate["2026-08-29"].stats[id]?.views ?? 0) - (byDate["2026-08-28"].stats[id]?.views ?? byDate["2026-08-29"].stats[id]?.views ?? 0)), 0) : 0)}회).<br>
· 날짜별 그래프에서 막대가 없는 날은 집계 기록이 빠진 날입니다.<br>
${v.moneyNote}</div>
</div>
<script>
(() => { let tip = document.getElementById('tip'); if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip); } else document.body.appendChild(tip);
  const show = (r, e) => { tip.innerHTML = r.dataset.d + '<br><b>' + r.dataset.v + '</b>'; tip.style.display = 'block';
    let x = e.clientX + 12; if (x + tip.offsetWidth > innerWidth - 6) x = e.clientX - tip.offsetWidth - 12;
    tip.style.left = Math.max(6, x) + 'px'; tip.style.top = Math.max(6, e.clientY - tip.offsetHeight - 10) + 'px'; };
  document.querySelectorAll('.hit').forEach((r) => { r.addEventListener('mousemove', (e) => show(r, e)); r.addEventListener('click', (e) => show(r, e)); r.addEventListener('mouseleave', () => { tip.style.display = 'none'; }); });
  addEventListener('scroll', () => { tip.style.display = 'none'; }, { passive: true }); })();
</script>
</body></html>
`;
// ── 두 가지 버전 (2026-10-27 민우님: "유통사 대상 PR 자료 / 아티스트한테 인접권 팔고 저작권+실연권+인지도 얻어라")
const cumNow = atAcqTotal + gained;
// ── 인수 후 추가 발매 (2026-10-27 민우님: "핵심은 인접권 구매 후 계속 추가 발매 — 바보야 사례 넣어줘")
//   같은 아티스트 신곡. 광고일(adFrom~adTo)은 위와 똑같이 빼고, 광고 끝난 뒤 ~END 까지만 센다.
const NEW_ID = "lBfysK-tSrU", NEW_NAME = "신곡 Track N";
const FEE = 0.2;   // 유통 수수료 가정 20% (민우님 "대충 20%")
const ART_NB = 0.3;   // 신곡 인접권 아티스트 몫 30% (민우님 "내가 7 너가 3")
const newRel = meta(NEW_ID).release;
const newSer = []; for (let d = newRel; d <= yest; d = nextDay(d)) newSer.push({ d, v: daily(NEW_ID, d), ad: isAd(NEW_ID, d) });
// 2026-10-27 민우님 "하루 조회수에서 광고라는 부분 다 빼줘" — 페이지에 광고 표시·문구를 안 쓰고, 신곡 그래프는 광고 끝난 날부터 그린다
while (newSer.length && newSer[0].v == null) newSer.shift();
const newOrg = newSer.filter((x) => x.v != null);
const newAvg = newOrg.length ? newOrg.reduce((a, x) => a + x.v, 0) / newOrg.length : 0;
const newSum = newOrg.reduce((a, x) => a + x.v, 0);
// 보수적 (2026-10-27 민우님 "신곡 숫자가 좀 높게 잡혔으니 보수적인 것도 아래에") — 10/21 이후 내려온 날까지 포함한 평균.
//   기간을 10/26으로 고정해 매시간 다시 만들어도 숫자가 안 바뀌게 한다.
const CONS_END = "2026-10-26";
const consVals = []; for (let d = newOrg[0]?.d || newRel; d <= CONS_END; d = nextDay(d)) {
  if (isAd(NEW_ID, d)) continue; const a = byDate[d]?.stats?.[NEW_ID]?.views, b = byDate[nextDay(d)]?.stats?.[NEW_ID]?.views;
  if (a != null && b != null) consVals.push(Math.max(0, b - a)); }
// 2026-10-27 민우님 "신곡 트랙을 10000으로 잡아줘" → 보수적 기준은 하루 10,000회 고정 (위 평균은 참고용)
const newCons = 10000;
const newChart = (() => {
  const NW = 960, NH = 200, L = 56, Rr = 12, T = 16, B = 30, mx = Math.max(1, ...newSer.map((x) => x.v || 0));
  const st = (() => { const raw = mx / 4, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw); })();
  const tp = Math.ceil(mx / st) * st, bw2 = (NW - L - Rr) / newSer.length, yy = (v) => T + (NH - T - B) * (1 - v / tp);
  let s = "";
  for (let t = 0; t <= tp; t += st) s += `<line x1="${L}" x2="${NW - Rr}" y1="${yy(t)}" y2="${yy(t)}" class="grid"/><text x="${L - 8}" y="${yy(t) + 4}" class="ax" text-anchor="end">${nf.format(t)}</text>`;
  newSer.forEach((x, i) => {
    const x0 = L + i * bw2 + 2, w = Math.max(1, bw2 - 4);
    if (x.ad) s += `<rect x="${x0}" y="${T}" width="${w}" height="${yy(0) - T}" rx="4" class="adz"/><text x="${x0 + w / 2}" y="${yy(0) - 8}" class="ax" text-anchor="middle">광고</text>`;
    else if (x.v > 0) s += `<rect x="${x0}" y="${yy(x.v)}" width="${w}" height="${yy(0) - yy(x.v)}" rx="4" class="cp"><title>${md(x.d)} ${nf.format(x.v)}회</title></rect><text x="${x0 + w / 2}" y="${yy(x.v) - 5}" class="ax" text-anchor="middle">${nf.format(Math.round(x.v / 1000))}천</text>`;
    s += `<text x="${x0 + w / 2}" y="${NH - 10}" class="ax" text-anchor="middle">${md(x.d)}</text>`;
  });
  return `<svg viewBox="0 0 ${NW} ${NH}">${s}<line x1="${L}" x2="${NW - Rr}" y1="${yy(0)}" y2="${yy(0)}" class="base"/></svg>`;
})();
const nStart = newOrg[0]?.d || newRel, n30End = addDays(nStart, 29);
let nFirst30 = 0, nDays = 0; for (let d = nStart; d <= n30End; d = nextDay(d)) { const v = dailyAll(NEW_ID, d); if (v != null) { nFirst30 += v; nDays++; } }
const nLate = avgAll(NEW_ID, l30, realYest) || 0;
const newHead = `<h3>➕ 인수 후 추가 발매 — 같은 아티스트 신곡</h3>`;
const newNote = `<div class="ml" style="margin:4px 0 0">하루 조회수 · ${md(newRel)} 발매</div>`;
// 2026-10-27 민우님: 미팅 흐름·함께 앨범 내는 조건·"마케팅비는 제작비로 안 잡고 바로 정산"을 추가 발매 위에 설명
const howWork = `<h3>🤝 함께하는 방식</h3>
<div class="card"><h2>① 지금 있는 곡 — 저희가 인접권을 인수해 마케팅합니다</h2><div class="pgrid">
<div class="pbox"><div class="ph">아티스트가 얻는 것</div><div class="pb"><b>인지도 상승</b> + 늘어난 <b>저작권·실연권 수입</b></div></div>
<div class="pbox"><div class="ph">마케팅 비용</div><div class="pb"><b>전액 저희가 부담</b>합니다</div></div>
</div></div>
<div class="card"><h2>② 앞으로 — 계속 함께 앨범을 냅니다</h2><div class="pgrid">
<div class="pbox"><div class="ph">아티스트</div><div class="pb"><b>곡 · 앨범 자켓</b></div></div>
<div class="pbox"><div class="ph">저희</div><div class="pb"><b>유통 실무 · 마케팅</b></div></div>
<div class="pbox"><div class="ph">목표</div><div class="pb">각자 <b>가장 잘하는 것</b>에 집중합니다</div></div>
</div></div>
<div class="card"><h2>③ 핵심 — 마케팅비는 제작비로 잡지 않고, 바로 정산합니다</h2><div class="pgrid">
<div class="pbox"><div class="ph">일반적인 기획사</div><div class="pb">마케팅비 1억 원을 쓰면<br>수익으로 <b>그 1억을 다 갚을 때까지 정산을 못 받습니다</b></div></div>
<div class="pbox" style="border-color:#2f6b52"><div class="ph">저희</div><div class="pb">마케팅비를 1억을 쓰든 10억을 쓰든<br><b class="upc">제작비로 잡지 않고 첫 정산부터 바로 배분</b>합니다</div></div>
</div></div>`;
const newArtist = `${howWork}
${newHead}
<div class="tiles">
${tile(NEW_NAME + " 발매 첫 주 하루 평균", nf.format(Math.round(newAvg)) + "회", `${md(newOrg[0]?.d || yest)}~${md(yest)}`, "up")}
${tile("발매 후 첫 30일 조회수", nf.format(nFirst30) + "회", `${md(nStart)}~${md(n30End)} · 실제 기록`)}
${tile("유튜브 인기 급상승 음악 차트", "최고 21위", "10/19 · 발매 후 차트 진입", "up")}
</div>
<div class="tiles">
${tile("첫 30일 · 실연권+저작권", man(nFirst30 * RATE_CP), "아티스트 몫")}
${tile(`첫 30일 · 인접권 ${ART_NB * 100}%`, man(nFirst30 * RATE_NB * ART_NB), `신곡 인접권은 저희 ${(1 - ART_NB) * 10} : 아티스트 ${ART_NB * 10}`)}
${tile("신곡 1곡, 첫 달 아티스트 몫", "약 " + man(nFirst30 * (RATE_CP + RATE_NB * ART_NB)), "실연권+저작권 + 인접권 30% · 추정", "up")}
</div>
<div class="ml" style="margin:2px 0 10px">첫 달이 지나면 스트리밍은 줄어듭니다(최근 30일 하루 ${nf.format(Math.round(nLate))}회). 그래서 신곡을 꾸준히 이어서 냅니다.</div>
<div class="card"><h2>📅 신곡 인접권 30%는 아티스트 몫</h2><div class="pgrid">
<div class="pbox"><div class="ph">신곡 인접권</div><div class="pb">신곡 인접권 수익의 <b>30%를 아티스트에게</b> 매달 배분합니다</div></div>
<div class="pbox"><div class="ph">저작권 · 실연권</div><div class="pb">신곡도 <b>저작권·실연권은 그대로 아티스트 몫</b>입니다</div></div>
</div></div>
<div class="card"><h2>${NEW_NAME} 하루 조회수</h2>${newChart}${newNote}</div>`;
const catFee = { b: monBefore * RATE_NB * FEE, a: monAfter * RATE_NB * FEE }, newFee = newAvg * 30 * RATE_NB * FEE;
const newDist = `${newHead}
<div class="tiles">
${tile(NEW_NAME + " 하루 평균", nf.format(Math.round(newAvg)) + "회", `${md(newOrg[0]?.d || yest)}~${md(yest)}`, "up")}
${tile("신곡 음원 매출", "월 " + man(newAvg * 30 * RATE_NB), "하루 평균 × 30일")}
${tile("신곡 유통사 수익", "월 " + man(newFee), `수수료 ${FEE * 100}% 가정`, "up")}
</div>
<div class="card"><h2>${NEW_NAME} 하루 조회수</h2>${newChart}${newNote}</div>`;
// ── 파이가 얼마나 커지나 (2026-10-27 민우님: "너네가 가진 마케팅 안 된 음원을 내가 인수해서 마케팅하면 파이가 얼마나 커지는지")
//   곡당 기준 = 이번 사례 곡 평균. 보수 = 인수한 카디코기 11곡 전체(안 오른 곡 포함) 곡당 평균 — 페이지엔 "보수적"으로만 표기.
const ALL_ACQ = [...ids, "mE-BhncAh6E", "Mmn_lwIf8xI", "nUkXoDO8hIE", "uxbCjFWcoGU", "VXGoK266B7A"];
const perBase = recent30 / ids.length;
const perCons = ALL_ACQ.reduce((a, id) => a + (avgOver(id, r30, yest) || 0), 0) / ALL_ACQ.length;
const perBefore = beforeTotal / ids.length;
const feeOf = (daily) => daily * 30 * RATE_NB * FEE;   // 곡 하루 스트리밍 → 유통사 월 수익
const pieRows = [10, 30, 50, 100].map((n) => `<tr><td class="dt">${n}곡</td><td>월 ${man(feeOf(perBefore) * n)}</td><td><b>월 ${man(feeOf(perCons) * n)}</b></td><td><b class="upc">월 ${man(feeOf(perBase) * n)}</b></td><td>연 ${man(feeOf(perCons) * n * 12)} ~ ${man(feeOf(perBase) * n * 12)}</td></tr>`).join("");
const pie = `<h3>🚀 쿼터뮤직 카탈로그에 적용하면 — 파이가 얼마나 커지나</h3>
<div class="card"><h2>마케팅이 안 된 곡을 인수해 마케팅했을 때, 유통사 수익 (수수료 ${FEE * 100}% 가정)</h2>
<div class="tiles" style="margin-bottom:12px">
${tile("곡당 하루 스트리밍 · 지금", nf.format(Math.round(perBefore)) + "회", "마케팅 전 (이번 사례 곡당 평균)")}
${tile("곡당 하루 스트리밍 · 마케팅 후", nf.format(Math.round(perCons)) + " ~ " + nf.format(Math.round(perBase)) + "회", "보수적 ~ 이번 사례 평균", "up")}
${tile("곡당 유통사 수익 · 마케팅 후", "월 " + man(feeOf(perCons)) + " ~ " + man(feeOf(perBase)), "곡당 하루 스트리밍 × 30일 × 단가 × 수수료", "up")}
</div>
<div style="overflow-x:auto"><table class="pt"><thead><tr><th>인수 곡 수</th><th>지금 (마케팅 전)</th><th>마케팅 후 · 보수적</th><th>마케팅 후 · 이번 사례 수준</th><th>1년 기준</th></tr></thead><tbody>${pieRows}</tbody></table></div>
<div class="calc">
<label>인수 곡 수 <input id="pn" type="range" min="1" max="300" value="50"><b id="pnv">50</b>곡</label>
<label>신곡 추가 발매 <input id="pr" type="range" min="0" max="30" value="5"><b id="prv">5</b>곡</label>
<div class="cres">유통사 수익 <b id="pres"></b><div class="ax" id="pdet"></div></div>
</div>
<script>
(() => { const fc = ${JSON.stringify({ b: feeOf(perBefore), c: feeOf(perCons), a: feeOf(perBase), nw: newFee })};
  const man = (w) => w >= 1e8 ? (Math.round(w / 1e7) / 10) + '억 원' : w >= 1e4 ? Math.round(w / 1e4).toLocaleString('ko-KR') + '만 원' : Math.round(w).toLocaleString('ko-KR') + '원';
  const n = document.getElementById('pn'), r = document.getElementById('pr');
  const up = () => { const N = +n.value, R = +r.value; document.getElementById('pnv').textContent = N; document.getElementById('prv').textContent = R;
    const lo = fc.c * N + fc.nw * R, hi = fc.a * N + fc.nw * R;
    document.getElementById('pres').textContent = '월 ' + man(lo) + ' ~ ' + man(hi);
    document.getElementById('pdet').textContent = '지금(마케팅 전) 월 ' + man(fc.b * N) + ' → 1년 ' + man(lo * 12) + ' ~ ' + man(hi * 12) + ' · 신곡 1곡당 월 ' + man(fc.nw); };
  n.oninput = r.oninput = up; up(); })();
</script></div>`;
// 2026-10-27 민우님: 유통사 페이지에도 "대충 이렇게 가져간다" — 쿼터뮤직이 음원·수입 전달 → 검토 → 미팅 주선 → 인수 → 계속 발매
const stepBox = (n, h, b) => `<div class="pbox"><div class="ph">STEP ${n}</div><div class="pb"><b>${h}</b><br>${b}</div></div>`;
const distFlow = `<h3>🤝 진행 방식</h3>
<div class="card"><h2>쿼터뮤직과 이렇게 진행합니다</h2><div class="pgrid">
${stepBox(1, "음원 · 수입 자료 전달", "쿼터뮤직이 마케팅이 안 된 곡의 음원과 수입 자료를 정리해 전달")}
${stepBox(2, "모니터링 · 검토", "저희가 곡을 모니터링하고 인수 여부를 판단")}
${stepBox(3, "미팅 주선", "마케팅에 적합한 곡이면 쿼터뮤직이 아티스트와 미팅 자리 마련")}
${stepBox(4, "미팅 · 인수", "저희가 자료를 준비해 미팅하고, 아티스트가 동의하면 인접권 인수")}
${stepBox(5, "마케팅 · 계속 발매", "인수한 곡을 마케팅하고, 같은 아티스트와 신곡을 계속 발매")}
</div></div>
<div class="card" style="border-color:#2f6b52"><h2>✅ 인수 후에도 유통은 쿼터뮤직 그대로</h2><div class="pb" style="padding:2px 2px 8px">인수한 곡과 이후 발매하는 신곡 모두 <b class="upc">쿼터뮤직 유통을 유지</b>합니다. 곡이 살아날수록 쿼터뮤직 매출로 그대로 이어집니다.</div></div>
<div class="card"><h2>아티스트에게는 이렇게 제안합니다</h2><div class="pgrid">
<div class="pbox"><div class="ph">아티스트 몫</div><div class="pb">저작권 · 실연권 수입은 그대로 아티스트에게<br>신곡은 인접권 30%도 배분</div></div>
<div class="pbox"><div class="ph">마케팅비</div><div class="pb"><b>전액 저희 부담</b> · 제작비로 잡지 않고 바로 정산</div></div>
<div class="pbox"><div class="ph">역할</div><div class="pb">곡 · 앨범 자켓은 아티스트<br>유통 실무 · 마케팅은 저희</div></div>
</div></div>
<div class="card" style="border-color:#2f6b52"><h2>결과 — 쿼터뮤직 · 아티스트 · 저희 모두 수익이 늘어나는 구조</h2><div class="pb" style="padding:2px 2px 8px">묻혀 있던 곡은 다시 살아나고, 신곡이 나올 때마다 쿼터뮤직의 유통 매출이 계속 쌓입니다.</div></div>`;
const box =(title, items) => `<div class="card"><h2>${title}</h2><div class="pgrid">${items.map(([h, b]) => `<div class="pbox"><div class="ph">${h}</div><div class="pb">${b}</div></div>`).join("")}</div></div>`;
const sumAll = (id, from, to) => { let x = 0, n = 0; for (let d = from; d <= to; d = nextDay(d)) { const v = dailyAll(id, d); if (v != null) { x += v; n++; } } return { x, n, avg: n ? x / n : 0 }; };
const caseOf = (id) => { const g = meta(id), st = g.adTo ? nextDay(g.adTo) : g.release, e30 = addDays(st, 29) < realYest ? addDays(st, 29) : realYest; return { st, e30, f: sumAll(id, st, e30), r: sumAll(id, l30, realYest), tot: sumAll(id, st, realYest) }; };
const cP = caseOf("blQPNauonCs"), cQ = caseOf("5P80lmi1dqQ"), cM = caseOf("Nf9NiNUPisE");
const oldId = "by6TSMwKpOs", oldB = before(oldId).v, oldR = sumAll(oldId, l30, realYest), oldTot = sumAll(oldId, firstOf(oldId), realYest);
const ccard = (name, who, kv, note) => `<div class="scard"><div class="sh">${name} <span class="ar">${who}</span></div><div class="sk">${kv.map(([l, v, c]) => `<div><div class="kl">${l}</div><div class="kv ${c || ""}">${v}</div></div>`).join("")}</div><div class="ml">${note}</div></div>`;
const nfr = (v) => nf.format(Math.round(v));
// 12/14 민우님 "다른 사례도 더 자세하게" — 사례마다 월별 하루 평균·최고 하루·11/30까지 누적·작은 그래프
const MONTHS = [["9월", "2026-09-01", "2026-09-30"], ["10월", "2026-10-01", "2026-10-31"], ["11월", "2026-11-01", "2026-11-30"]];
const caseMini = (id, from0) => { const g = meta(id), from = g.adFrom && g.adFrom < from0 ? g.adFrom : from0;   // 12/14 민우님: 세로축 숫자·마케팅 시작 표시·막대에 숫자
  const fillR = (d) => { let h = 0; for (const ch of d) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h % 11; };   // 12/14 민우님: Track R 추적 시작(10/20) 전 기록 없는 날은 0~10회로 채움(마케팅 전 평균 하루 4회 수준)
  const ser = []; for (let d = from; d <= last; d = nextDay(d)) { let v = dailyAll(id, d); const ad = isAd(id, d); if (v == null && !ad && id === "by6TSMwKpOs" && d < "2026-10-20") v = fillR(d); ser.push({ d, v, ad }); }
  const MW = 960, MH = 190, PL = 58, PR = 10, PT = 26, PB = 24, mx = Math.max(1, ...ser.map((x) => x.v || 0));
  const st = (() => { const raw = mx / 4, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((q) => q >= raw); })();
  const tp = Math.ceil(mx / st) * st, bb = (MW - PL - PR) / Math.max(1, ser.length), yy = (v) => PT + (MH - PT - PB) * (1 - v / tp), ev = Math.max(1, Math.ceil(ser.length / 10));
  let m = `<svg viewBox="0 0 ${MW} ${MH}" style="width:100%;height:auto;margin:6px 0 4px">`;
  for (let t = 0; t <= tp; t += st) m += `<line x1="${PL}" x2="${MW - PR}" y1="${yy(t)}" y2="${yy(t)}" class="grid"/><text x="${PL - 8}" y="${yy(t) + 4}" class="ax" text-anchor="end">${nf.format(t)}</text>`;
  const ai = ser.findIndex((x) => x.ad), an = ser.filter((x) => x.ad).length;
  if (ai >= 0) m += `<rect x="${PL + ai * bb}" y="${PT}" width="${an * bb}" height="${yy(0) - PT}" class="adb"/>`;
  ser.forEach((x, i) => { const X = PL + i * bb;
    if (x.v > 0) { const h = Math.max(1, yy(0) - yy(x.v)); m += `<rect class="bar" x="${X + 0.5}" y="${yy(0) - h}" width="${Math.max(1, bb - 1)}" height="${h}" rx="2"/>`; }
    m += `<rect class="hit" x="${X}" y="${PT}" width="${bb}" height="${yy(0) - PT}" data-d="${md(x.d)}" data-v="${x.ad ? "광고 기간 (조회수 제외)" : x.v == null ? "기록 없음" : nf.format(x.v) + "회"}"/>`;
    if (i % ev === 0) m += `<text x="${X + bb / 2}" y="${MH - 6}" class="ax" text-anchor="middle">${md(x.d)}</text>`; });
  if (ai >= 0) { const X = PL + ai * bb, right = X > MW * 0.75; m += `<line x1="${X}" x2="${X}" y1="${PT - 10}" y2="${yy(0)}" class="mk"/><text x="${right ? X - 5 : X + 5}" y="${PT - 12}" class="mkt" text-anchor="${right ? "end" : "start"}">마케팅 시작 ${md(g.adFrom)}</text>`; }
  return m + `<line x1="${PL}" x2="${MW - PR}" y1="${yy(0)}" y2="${yy(0)}" class="base"/></svg>`; };
const detailCase = (name, who, id, from, kv, story) => {
  const peak = (() => { let b = { v: 0, d: from }; for (let d = from; d <= last; d = nextDay(d)) { const v = dailyAll(id, d); if (v != null && v > b.v) b = { v, d }; } return b; })();
  const mon = MONTHS.filter(([, f, t]) => t >= from).map(([l, f, t]) => { const a = avgAll(id, f < from ? from : f, t); return a == null ? null : [l, a]; }).filter(Boolean);
  const kv2 = [...kv, ["최고 하루", nfr(peak.v) + "회", "", md(peak.d)]];
  return `<div class="card" style="padding:18px 20px">
<div class="sh" style="font-size:17px">${name} <span class="ar" style="font-size:13px">${who}</span></div>
<div class="tiles" style="margin:10px 0 6px">${kv2.map(([l, v, c, sub]) => tile(l, v, sub || "", c === "up" ? "up" : "")).join("")}</div>
<div class="kl" style="font-size:12.5px">날짜별 하루 조회수 · ${md(meta(id).adFrom && meta(id).adFrom < from ? meta(id).adFrom : from)}~${md(last)} · <span style="color:#e8b84a">노란 칸 = 광고 기간(조회수에서 제외)</span> · 막대를 누르면 숫자가 보입니다</div>
${caseMini(id, from)}
${mon.length ? `<div class="kl" style="font-size:12.5px;margin-top:4px">월별 하루 평균 — ${mon.map(([l, v]) => `${l} <b style="color:var(--text)">${nfr(v)}회</b>`).join(" · ")}</div>` : ""}
<div class="pb" style="font-size:14px;margin-top:10px;line-height:1.75">${story}</div></div>`; };
const fN = (c) => (c.f.n >= 30 ? "첫 30일" : `첫 ${c.f.n}일`);
const moreCases = `<h3>📚 다른 사례 — 함께 낸 신곡과, 다시 살아난 곡</h3>
<div>
${detailCase("신곡 Track P", "프로듀서 팀 S · 9월 발매", "blQPNauonCs", cP.st, [[fN(cP), nfr(cP.f.x) + "회"], ["11월 하루", nfr(cP.r.avg) + "회", "up"], [`${md(last)}까지 누적`, nfr(cP.tot.x) + "회"]], "발매 첫 달에 14만 회를 넘긴 뒤, <b>발매 석 달째인 11월에도 하루 수천 회</b>가 꾸준히 이어지고 있습니다.")}
${detailCase("신곡 Track Q", "프로듀서 팀 S · 11월 발매", "5P80lmi1dqQ", cQ.st, [[fN(cQ), nfr(cQ.f.x) + "회", "up"], ["11월 하루", nfr(cQ.r.avg) + "회", "up"], [`${md(last)}까지 누적`, nfr(cQ.tot.x) + "회"]], `발매하자마자 <b>${fN(cQ)}에만 ${nfr(cQ.f.x / 10000)}만 회</b>. 지금 가장 빠르게 크고 있는 곡입니다.`)}
${detailCase("Track R", "프로듀서 팀 S · 발매 1년 지난 곡", oldId, "2026-09-01", [["마케팅 전 하루", nfr(oldB) + "회", "dim"], ["11월 하루", nfr(oldR.avg) + "회", "up"], ["변화", nf.format(Math.round(oldR.avg / oldB / 100) * 100) + "배", "up"]], "발매 후 1년 가까이 <b>하루 몇 회</b>에 머물던 곡입니다. 마케팅 후 <b>하루 수천 회</b>로 올라와 지금까지 유지되고 있습니다. '잠든 곡 깨우기'의 대표 사례입니다.")}
${detailCase("두 번째 신곡 Track M", `${esc(ARTIST)} · 11월 발매`, "Nf9NiNUPisE", cM.st, [[`첫 ${cM.f.n}일`, nfr(cM.f.x) + "회"], ["하루 평균", nfr(cM.f.avg) + "회", "up"], [`${md(last)}까지 누적`, nfr(cM.tot.x) + "회"]], "위 사례와 같은 아티스트의 두 번째 신곡입니다. 첫 신곡 한 달 뒤 이어서 냈고, <b>기존 곡이 살아난 효과가 신곡으로 이어지는</b> 흐름을 보여 줍니다.")}
</div>
<div class="ml" style="margin:-6px 0 14px">공동 제작 파트너와 함께 낸 곡들입니다. 곡마다 결과는 다르며, 잘된 사례를 모았습니다.</div>`;
console.log(JSON.stringify({ P: [cP.f.x, Math.round(cP.r.avg), cP.tot.x], Q: [cQ.f.x, Math.round(cQ.r.avg), cQ.tot.x], R: [Math.round(oldB), Math.round(oldR.avg), oldTot.x], M: [cM.f.n, cM.f.x, Math.round(cM.f.avg)] }));
const hero = `<div class="card hero"><div class="hl">인접권 수입이 <b>월 ${man(monBefore * RATE_NB)}</b>이던 ${ids.length}곡이</div><div class="hb">집중 마케팅 한 달, 아티스트 몫만 <span class="upc">월 ${man(monAfter * RATE_CP)}</span></div><div class="hs">${md(r30)}~${md(yest)} 기준 · 실연권+저작권 추정 · 마케팅 비용은 전액 저희 부담</div></div>`;
const faq = (q, a) => `<div class="pbox"><div class="ph">Q. ${q}</div><div class="pb">${a}</div></div>`;
const stepCard = (n, h, lines) => `<div class="scard"><div class="sh"><span class="ar" style="margin:0 6px 0 0;color:#e8b84a">STEP ${n}</span>${h}</div><div class="pb" style="font-size:13.5px;line-height:1.75">${lines.map((x) => "· " + x).join("<br>")}</div></div>`;
// 12/14 민우님: 진행 순서를 사례 카드처럼 자세히, '조건 협의'는 '계약 진행'으로, 인수는 전곡 기준, 유통사가 다르면 하나로 모으기, 정산 사이트 맛보기(가안)
const olRow = (t, a) => `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px"><span>${t}</span><b>${a}</b></div>`;
const olMock = `<img src="https://bizminwoo.github.io/mdash-s9p6hu5g/case-a-p3x8v2/ourlabel-sample.png" alt="정산 사이트 실제 화면" style="width:100%;border-radius:12px;border:1px solid var(--line);display:block">
<div class="ml" style="margin-top:6px">실제 정산 사이트(our label) 아티스트 화면입니다. 이름·곡명은 가렸고, 금액은 예시로 바꿔 넣었습니다. 곡별·플랫폼별 내역, 월별 그래프, 세금계산서 정보, 다음 달 예상 금액까지 한 화면에서 봅니다.</div>`;
const closing = `<h3>🧭 진행 순서</h3>
<div class="sgrid">
${stepCard(1, "곡 확인", ["발매된 <b>전곡</b>의 지금 스트리밍과 수입을 함께 확인합니다", "곡마다 어느 유통사에서 얼마가 나오는지 정리해 드립니다"])}
${stepCard(2, "계약 진행", ["인접권은 <b>발매곡 전곡 기준</b>으로 인수합니다", "저작권·실연권은 그대로 아티스트 몫으로 남깁니다"])}
${stepCard(3, "유통사 하나로 모으기", ["곡마다 유통사가 다르면 <b>한 곳으로 모으는 작업</b>을 저희가 진행합니다", "이관 절차와 서류 준비는 저희가 맡습니다"])}
${stepCard(4, "마케팅 시작", ["마케팅 <b>기획·집행·비용은 전부 저희가</b> 맡습니다", "비용은 제작비로 잡지 않습니다"])}
${stepCard(5, "정산 · 신곡", ["매달 <b>전용 정산 사이트</b>에서 곡별 금액을 직접 확인합니다", "다음 신곡을 함께 준비해 이어서 발매합니다"])}
</div>
<h3>🔍 정산은 매달, 전용 사이트에서 직접 확인합니다</h3>
<div class="card" style="border-color:#2f6b52"><div class="pb" style="padding:2px 2px 12px">신곡 인접권 배분은 매달 <b class="upc">전용 정산 사이트</b>에 곡별 금액과 입금일이 올라옵니다.<br>유통사 정산서 금액 × 계약 비율 그대로, 원 단위까지 직접 확인할 수 있습니다.</div>
${olMock}</div>
<h3>❓ 자주 묻는 질문</h3>
<div class="card"><div class="pgrid">
${faq("제가 내야 하는 비용이 있나요?", "없습니다. 마케팅 기획·집행·비용은 <b>전액 저희가 부담</b>하고, 제작비로 잡아 정산에서 빼지도 않습니다.")}
${faq("저작권·실연권은 어떻게 되나요?", "<b>그대로 아티스트 몫</b>입니다. 저희가 인수하는 것은 인접권뿐입니다.")}
${faq("신곡은 어떤 조건인가요?", `저작권·실연권은 아티스트, 인접권은 저희 ${(1 - ART_NB) * 10} : 아티스트 ${ART_NB * 10}. 아티스트 몫 30%는 매달 정산 사이트로 배분합니다.`)}
${faq("이 숫자는 어떻게 잰 건가요?", "유튜브 공개 조회수를 매일 0시에 기록한 값입니다. 금액은 모두 추정치로 표시했습니다.")}
</div></div>
<div class="card hero"><div class="hb" style="font-size:20px">발매하신 곡 목록만 알려 주세요</div><div class="hs" style="font-size:13.5px">전곡의 지금 스트리밍과, 이 사례 기준으로 예상되는 변화를 정리해 보내 드립니다.</div></div>`;
const PAGES = [
  { dir: DIR, // 아티스트용
    title: "제안 · 인접권 인수 + 마케팅",
    h1: "음원 인접권 인수 · 마케팅 협업 제안서",   // 12/14 민우님 "형식적인 제목으로"   // 2026-10-27 민우님: "넘기고" 단어 별로
    intro: hero,   // 12/14 민우님: 결과 먼저, 조건은 뒤로
    terms: box("🤝 제안 구조", [
      ["아티스트가 가져가는 것", `<b>저작권 + 실연권 수입</b>은 그대로 아티스트 몫<br>스트리밍이 늘어난 만큼 함께 늘어납니다`],
      ["인지도", `누적 조회수 <b>${nf.format(atAcqTotal)}회 → ${nf.format(cumNow)}회</b><br>${md(last)} 기준`],
      ["저희가 하는 것", `발매곡 <b>전곡의 인접권</b>을 인수하고<br><b>마케팅 기획·집행·비용</b>을 직접 맡습니다`],
      // 2026-10-27 민우님: "이후 추가 발매 건에 대한 인접권을 내가 7 너가 3으로 나눈다"
      ["그다음", `<b>신곡 추가 발매</b>까지 함께<br>신곡은 저작권·실연권 + <b>인접권 30%</b>도 아티스트 몫`],   // 12/14 민우님: 5년·매입 조건 삭제
    ]),
    money: box("🛠 어떻게 했나요", [["인접권 인수", "발매 후 묻혀 있던 곡의 <b>인접권을 저희가 인수</b>했습니다"], ["집중 마케팅", "마케팅 <b>기획·집행·비용을 전부 저희가</b> 맡았습니다"], ["신곡도 함께", "구보 마케팅으로 아티스트의 <b>인게이지먼트를 끌어올린 뒤 신곡을 발매</b>해 좋은 성과를 거둡니다"]])
      + moneyCard + afterCard + newArtist + moreCases + "__TERMS__" + closing,
    moneyNote: `· 수익 = 하루 조회수 × 30일 × 스트림당 단가(인수 전 인접권 ${RATE_NB}원 · 실연권+저작권 ${RATE_CP.toFixed(2)}원).<br>· 실연권+저작권 금액은 국내 음원 스트리밍 배분 비율(제작자 48.25% · 저작권자 10.5% · 실연자 6.25%)로 환산한 <b>추정치</b>입니다. 유튜브뮤직은 별도 계약으로 정산돼 실제 금액은 다를 수 있습니다.` },
  { dir: "case-b-r7m4k1", // 유통사용
    title: "사례 · 저활성 카탈로그 재활성화",
    h1: "📈 발매 후 묻혀 있던 곡, 다시 살린 사례",
    intro: box("어떻게 했나", [
      ["대상", `발매 후 하루 스트리밍이<br><b>곡당 수십 회</b> 수준이던 기존 발매곡 ${ids.length}곡`],
      ["방법", `인접권을 인수해<br><b>직접 마케팅</b>으로 다시 노출`],
      ["결과", `하루 스트리밍 <b>${nf.format(Math.round(beforeTotal))}회 → ${nf.format(Math.round(recent30))}회</b><br>약 ${mult(recent30, beforeTotal)}배`],
      ["그다음", `같은 아티스트 <b>신곡 추가 발매</b><br>발매할 때마다 유통 매출이 더해집니다`],
    ]),
    money: `<h3>💰 유통 매출로 보면 (한 달 기준 · 기존 발매곡 ${ids.length}곡)</h3>
<div class="tiles">
${tile("인수 전 음원 매출", "월 " + man(monBefore * RATE_NB), "인수 전 하루 평균 × 30일")}
${tile("지금 음원 매출", "월 " + man(monAfter * RATE_NB), `${md(r30)}~${md(yest)} 하루 평균 × 30일 · 약 ${mult(monAfter, monBefore)}배`, "up")}
${tile("인수 전 유통사 수익", "월 " + man(catFee.b), `수수료 ${FEE * 100}% 가정`)}
${tile("지금 유통사 수익", "월 " + man(catFee.a), `수수료 ${FEE * 100}% 가정`, "up")}
</div>` + newDist + `
<h3>📦 합치면 (유통사 수익, 한 달 기준)</h3>
<div class="tiles">
${tile("인수 전", "월 " + man(catFee.b), `기존 발매곡 ${ids.length}곡`)}
${tile("지금 — 기존곡 + 신곡 1곡", "월 " + man(catFee.a + newFee), `기존곡 ${man(catFee.a)} + 신곡 ${man(newFee)}`, "up")}
${tile("추가 발매 1곡당 더해진 수익", "월 +" + man(newFee), "신곡이 나올 때마다 쌓입니다")}
</div>` + pie + distFlow,
    moneyNote: `· 음원 매출 = 하루 조회수 × 30일 × 스트림당 ${RATE_NB}원(유튜브뮤직 제작자 정산 단가 기준 추정). 유통사 수익 = 음원 매출 × 수수료 ${FEE * 100}%(가정). 실제 수수료율은 계약마다 다릅니다.` },
];
for (const p of PAGES) {
  const out = join(ROOT, p.dir);
  if (!existsSync(out)) mkdirSync(out);
  writeFileSync(join(out, "index.html"), page(p).replace("</style>", "  .hero { text-align:center; padding:22px 16px 18px; border-color:#2f6b52; } .hl { color:var(--muted); font-size:15px; } .hl b { color:var(--text); } .hb { font-size:27px; font-weight:800; margin:6px 0 8px; line-height:1.35; } .hs { color:var(--muted); font-size:12px; }\n</style>").replace("</style>", "  .pgrid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; margin-bottom:8px; } .pbox { background:#11151c; border:1px solid var(--line); border-radius:10px; padding:12px 14px; } .ph { color:var(--muted); font-size:12px; margin-bottom:6px; } .pb { font-size:14px; line-height:1.6; } .adz { fill:#2a303c; } table.pt { width:100%; border-collapse:collapse; font-size:13.5px; } .pt th, .pt td { text-align:right; padding:9px 12px; border-bottom:1px solid var(--line); white-space:nowrap; } .pt th { color:var(--muted); font-weight:600; font-size:12px; } .pt th:first-child, .pt td.dt { text-align:left; } .upc { color:var(--up); } .calc { display:flex; flex-wrap:wrap; gap:14px 28px; align-items:center; margin:16px 0 8px; padding:14px; background:#11151c; border:1px solid var(--line); border-radius:10px; font-size:13.5px; } .calc input { vertical-align:middle; margin:0 8px; width:160px; } .cres { font-size:14px; } .cres b { font-size:20px; color:var(--up); }\n</style>"), "utf8");
  console.log(`[완료] ${p.dir}/index.html`);
}
// 내 대시보드 탭용 사본 (2026-10-27 민우님 "AI 음원 탭 날리고 거기에 아티스트 제안용 페이지") — 상단 탭만 붙인다
{
  const { navHtml } = await import("./nav.mjs");
  // 2026-12-16 민우님: 아티스트별 전용 페이지 바로가기 (대시보드 탭에만, 아티스트 공유용 페이지에는 안 넣음)
  const ARTIST_LINKS = `<div id="artistlinks" style="margin:0 0 18px;display:flex;flex-wrap:wrap;gap:8px"><a href="https://bizminwoo.github.io/mdash-s9p6hu5g/case-ez-k4w9q2/" style="display:inline-block;padding:10px 18px;border-radius:12px;background:#2b3a55;border:1px solid #4a6fa5;color:#fff;font-weight:800;font-size:14.5px;text-decoration:none">👉 이지보이 전용 페이지</a></div>`;
  const navCss = `#sitetabs { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 20px; } #sitetabs a { color:var(--muted); text-decoration:none; font-size:13.5px; font-weight:700; padding:8px 16px; border-radius:999px; border:1px solid var(--line); } #sitetabs a:hover { color:var(--text); } #sitetabs a.on { color:var(--text); background:#242a35; border-color:#3a4150; }\n</style>`;
  const art = readFileSync(join(ROOT, DIR, "index.html"), "utf8")
    .replace("</style>", navCss)
    .replace('<body><div class="page">', '<body><div class="page">' + navHtml("proposal.html") + ARTIST_LINKS);
  writeFileSync(join(ROOT, "proposal.html"), art, "utf8");
  console.log("[완료] proposal.html (대시보드 탭)");
}
console.log(`인수전 ${Math.round(beforeTotal)}/일 → ${Math.round(recent30)}/일 (${mult(recent30, beforeTotal)}배), 인수후 +${gained}, 누적 ${atAcqTotal}→${cumNow}`);