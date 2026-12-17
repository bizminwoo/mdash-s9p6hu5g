// (12/17 민우님: 회사명 표기 삭제, 광고 조회수 제외) 쿼터뮤직 가창자 섭외 제안서용 마케팅 실적 자료 — 2026-12-17 민우님 "재네가 쓰기 좋게 재네 입장에서 필요한 정보로 새로".
// 인수·지분·수익·좋아요 구매 등 내부 정보는 절대 넣지 않는다. 유튜브뮤직(Topic) 조회수 기준, 광고 기간 포함(마케팅 성과).
// 사용: node build-qm-portfolio.mjs [--alias]   (--alias: 아티스트·곡명 가명 처리 버전)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = dirname(fileURLToPath(import.meta.url));
const ALIAS = process.argv.includes("--alias");
const OUT = join(ROOT, ALIAS ? "qm-portfolio-a7k3" : "qm-portfolio-r9x2");
const songs = JSON.parse(readFileSync(join(ROOT, "songs.json"), "utf8"));
const S = JSON.parse(readFileSync(join(ROOT, "data", "snapshots.json"), "utf8"));
const T = JSON.parse(readFileSync(join(ROOT, "data", "trending.json"), "utf8"));
const vid = (u) => (u.match(/(?:v=|youtu\.be\/)([\w-]{11})/) || [])[1];
const first = {}; for (const s of S.snapshots) if (s.stats && !first[s.date]) first[s.date] = s;
const dates = Object.keys(first).sort(); const LAST = dates[dates.length - 1];
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const f = (n) => Math.round(n).toLocaleString("ko-KR");
const daily = (id, d) => { const a = first[d]?.stats[id], b = first[add(d, 1)]?.stats[id]; return a && b && b.views >= a.views ? b.views - a.views : null; };
const best = {}; for (const [d, arr] of Object.entries(T.chartDates || {})) for (const e of arr) if (!best[e.id] || e.pos < best[e.id].pos) best[e.id] = { pos: e.pos, d };
const byId = Object.fromEntries(songs.map((s) => [vid(s.url), s]));
let aliasN = 0; const aliasMap = {};
const name = (id) => { const t = byId[id]?.title || id; if (!ALIAS) return t.replace(/\s*\((feat|Feat)\.[^)]*\)/g, ""); return (aliasMap[id] ||= `아티스트 ${String.fromCharCode(65 + aliasN)} - 곡 ${String.fromCharCode(65 + aliasN++)}`); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// 1) 신곡 발매 마케팅: 발매 후 30일(데이터 있는 날만) 누적·하루 최고·차트
const NEW = ["E4s8Gy1TpAw", "KFtR_-2fFVs", "E4iZhAJMf-A", "XKYp0bYquv4", "kao4k8QEo88", "aacJLrnNOYk", "lBfysK-tSrU", "d40YQAsL_cU", "Skywxm6bQKw"];
// 12/17 민우님: 광고로 생긴 조회수는 빼고(대시보드와 같은 방식: 그날 광고 조회수 기록만큼 차감)
const adOf = (id, d) => { const s = byId[id] || {}; return (s.adTrueviewByDay?.[d] ?? s.adViewsByDay?.[d] ?? 0); };
const nat = (id, d) => { const v = daily(id, d); return v == null ? null : Math.max(0, v - adOf(id, d)); };
const newRows = NEW.map((id) => { const s = byId[id]; let tot = 0, n = 0, mx = 0; for (let d = s.release; d < add(s.release, 30) && d < LAST; d = add(d, 1)) { const v = nat(id, d); if (v != null) { tot += v; n++; mx = Math.max(mx, v); } } return { id, rel: s.release, tot, n, mx, cur: first[LAST].stats[id]?.views || 0, ch: best[id] }; }).sort((a, b) => b.tot - a.tot);
// 2) 차트 진입 목록(내 곡만, 최고 순위순)
const chartRows = Object.entries(best).filter(([id]) => byId[id]).map(([id, b]) => ({ id, ...b })).sort((a, b) => a.pos - b.pos);
// 3) 기존 곡 재활성화: 마케팅 전 하루 평균(시작 전 데이터) vs 마케팅 기간 하루 평균 vs 최근 30일
const REV = [["-rFw4j4aqg0", "2026-09-01"], ["GAYhdUa2-q4", "2026-09-01"], ["HC61q5FWciY", "2026-09-01"], ["xZKpKdsJO2k", "2026-09-01"], ["FwQg1oq0ZwY", "2026-09-01"], ["crsPCJTNIgE", "2026-09-01"]];
// 이전 포트폴리오(build-case-study.mjs)와 같은 계산: 마케팅 전 = 첫 기록 누적 ÷ 발매 후 일수, 기간 평균은 광고일 제외
const isAd = (id, d) => { const g = byId[id] || {}; return g.adFrom && d >= g.adFrom && (!g.adTo || d <= g.adTo); };
const avg = (id, a, b) => { let t = 0, n = 0; for (let d = a; d <= b; d = add(d, 1)) { if (isAd(id, d)) continue; const v = daily(id, d); if (v != null) { t += v; n++; } } return n ? t / n : 0; };
const firstOf = (id) => dates.find((d) => first[d].stats[id]);
const beforeOf = (id) => { const d0 = firstOf(id); return first[d0].stats[id].views / Math.max(1, (Date.parse(d0) - Date.parse(byId[id].release)) / 864e5); };
const revRows = REV.map(([id]) => ({ id, before: beforeOf(id), peak: avg(id, "2026-09-22", "2026-10-21"), recent: avg(id, add(LAST, -30), add(LAST, -1)) }));
const sum = (k) => revRows.reduce((a, r) => a + r[k], 0);
const revTot = { before: sum("before"), peak: sum("peak"), recent: sum("recent") };
// 전곡 합계 일별 그래프(9/1 전 2주 ~ 마지막)
const g0 = "2026-08-18"; const gs = []; for (let d = g0; d < LAST; d = add(d, 1)) gs.push([d, REV.reduce((a, [id]) => a + (daily(id, d) || 0), 0)]);
const gmax = Math.max(...gs.map((x) => x[1]));
const W = 720, H = 180, bw = W / gs.length;
const bars = gs.map(([d, v], i) => `<rect x="${(i * bw).toFixed(1)}" y="${(H - (v / gmax) * H).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${((v / gmax) * H).toFixed(1)}" fill="${d < "2026-09-01" ? "#55607a" : "#3fb6ff"}"><title>${md(d)} ${f(v)}회</title></rect>`).join("");
const sx = gs.findIndex(([d]) => d === "2026-09-01") * bw;
const chartRowsShown = chartRows.slice(0, 10);
const top100 = newRows.filter((r) => r.tot >= 5e5).length;   // 12/17: 광고 조회수를 빼면 100만 이상은 1곡뿐이라 50만 기준

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>음원 마케팅 실적</title>
<style>body{margin:0;background:#0f1218;color:#e9edf5;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif}.page{max-width:820px;margin:0 auto;padding:28px 20px 60px}h1{font-size:26px;margin:0 0 6px}h2{font-size:19px;margin:34px 0 12px}.sub{color:#9aa4b8;font-size:14px;line-height:1.6}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:20px 0}.kpi{background:#1a2030;border:1px solid #2a3348;border-radius:14px;padding:16px}.kpi b{display:block;font-size:28px;color:#3fb6ff;margin:4px 0}.kpi span{color:#9aa4b8;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14px;background:#151a26;border-radius:12px;overflow:hidden}th,td{padding:10px 8px;border-bottom:1px solid #232b3d;text-align:right}th{color:#9aa4b8;font-weight:600;background:#1a2030}td:first-child,th:first-child{text-align:left}.up{color:#5fe3a1;font-weight:700}.note{color:#7f8aa1;font-size:12.5px;line-height:1.6;margin-top:10px}.card{background:#151a26;border:1px solid #232b3d;border-radius:14px;padding:16px;margin-top:12px}.rank{display:inline-block;min-width:44px;padding:3px 8px;border-radius:8px;background:#26314a;color:#ffd166;font-weight:800;text-align:center}</style></head><body><div class="page">
<h1>음원 마케팅 실적</h1>
<div class="sub">유튜브뮤직 음원(Topic) 조회수 기준 · ${md("2026-07-01")}~${md(LAST)} · 광고로 생긴 조회수 제외 · ${md(LAST)} 기준</div>
<div class="kpis">
<div class="kpi"><span>유튜브 인기 급상승 음악 차트 진입</span><b>${chartRows.length}곡</b><span>최고 ${chartRows[0].pos}위</span></div>
<div class="kpi"><span>발매 30일 50만 회 이상</span><b>${top100}곡</b><span>발매 첫 30일 누적 · 광고 조회수 제외</span></div>
<div class="kpi"><span>기존 곡 재활성화</span><b>${Math.round(revTot.peak / revTot.before)}배</b><span>하루 ${f(revTot.before)}회 → ${f(revTot.peak)}회</span></div>
</div>

<h2>① 신곡 발매 마케팅 — 발매 첫 30일</h2>
<table><tr><th>곡</th><th>발매</th><th>첫 30일 누적</th><th>하루 최고</th><th>인기 급상승 최고</th></tr>
${newRows.map((r) => `<tr><td>${esc(name(r.id))}</td><td>${md(r.rel)}</td><td class="up">${f(r.tot)}회${r.n < 30 ? `<br><span class="note">(${r.n}일)</span>` : ""}</td><td>${f(r.mx)}회</td><td>${r.ch ? `<span class="rank">${r.ch.pos}위</span>` : "-"}</td></tr>`).join("")}
</table>
<div class="note">발매일부터 30일 동안의 유튜브뮤직 조회수 합계와 하루 최고 조회수이며, 광고 집행으로 생긴 조회수는 날짜별로 빼고 계산했습니다. 발매 30일이 아직 안 된 곡은 지금까지의 일수를 괄호에 적었습니다.</div>

<h2>② 유튜브 인기 급상승 음악 차트 기록</h2>
<table><tr><th>곡</th><th>최고 순위</th><th>기록일</th></tr>
${chartRowsShown.map((r) => `<tr><td>${esc(name(r.id))}</td><td><span class="rank">${r.pos}위</span></td><td>${md(r.d)}</td></tr>`).join("")}
</table>
<div class="note">유튜브 인기 급상승 음악 차트(한국)를 매일 기록한 값 중 최고 순위입니다. 하루 한 번 기록이라 실제 최고 순위는 더 높았을 수 있습니다.</div>

<h2>③ 기존 곡 재활성화 — 마케팅 전후</h2>
<div class="sub">발매 후 하루 조회수가 곡당 수십 회였던 기존 곡 6곡에 9/1부터 마케팅을 진행했습니다.</div>
<div class="card"><svg viewBox="0 0 ${W} ${H + 24}" width="100%"><g>${bars}</g><line x1="${sx}" x2="${sx}" y1="0" y2="${H}" stroke="#ffd166" stroke-dasharray="4 3"/><text x="${sx + 6}" y="14" fill="#ffd166" font-size="13">마케팅 시작 9/1</text><text x="0" y="${H + 18}" fill="#7f8aa1" font-size="12">${md(g0)}</text><text x="${W}" y="${H + 18}" fill="#7f8aa1" font-size="12" text-anchor="end">${md(add(LAST, -1))}</text></svg>
<div class="note">6곡 합계 하루 조회수 · 회색 = 마케팅 전, 파랑 = 마케팅 후</div></div>
<table style="margin-top:12px"><tr><th>곡</th><th>마케팅 전 하루</th><th>집중 마케팅 한 달 하루</th><th>최근 30일 하루</th><th>변화</th></tr>
${revRows.map((r) => `<tr><td>${esc(name(r.id))}</td><td>${f(r.before)}회</td><td class="up">${f(r.peak)}회</td><td>${f(r.recent)}회</td><td class="up">${Math.round(r.peak / r.before)}배</td></tr>`).join("")}
<tr><th>합계</th><th>${f(revTot.before)}회</th><th>${f(revTot.peak)}회</th><th>${f(revTot.recent)}회</th><th>${Math.round(revTot.peak / revTot.before)}배</th></tr></table>
<div class="note">집중 마케팅 한 달 = 9/22~10/21. 마케팅을 줄인 뒤인 최근 30일에도 마케팅 전보다 ${Math.round(revTot.recent / revTot.before)}배 높은 수준을 유지하고 있습니다.</div>

<h2>진행 방식</h2>
<div class="card sub">· 유튜브뮤직 음원(Topic) 중심 광고 집행과 노출 최적화<br>· 발매 초기 집중 → 반응 좋은 곡 추가 집행<br>· 곡별 하루 조회수·차트를 매일 추적해 집행량 조정</div>
<div class="note">모든 수치는 유튜브뮤직 공개 조회수를 매일 같은 시각에 기록한 값입니다(${md(LAST)} 기준).${ALIAS ? " 아티스트·곡명은 가명입니다." : ""}</div>
</div></body></html>`;
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "index.html"), html);
console.log("완료", OUT, "| 신곡", newRows.length, "| 차트", chartRows.length, "| 재활성화 배수", Math.round(revTot.peak / revTot.before), "| 최근", Math.round(revTot.recent / revTot.before));
