// 이지보이 전용 제안 페이지 (2026-12-14 민우님) — case-a 제안서 + 이지보이님 발매곡 30곡 지금·예상 변화. 데이터: scripts/tmp/ez-rows.json(대시보드 최근 30일)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const SRC = "case-a-p3x8v2/index.html", OUT = "case-ez-k4w9q2";
const { rows, st, end } = JSON.parse(readFileSync("C:/Users/이민우/scripts/tmp/ez-rows.json", "utf8"));
const CP = 6.0, CPR = 6.0 * (10.5 + 6.25) / 48.25,   // 12/14 민우님: 지금은 인접권(본인 100%, ×6원) 표시 / 인수 후 예상은 인접권을 넘기므로 아티스트 몫(저작권+실연권, ×약 2.1원)
  nf = (n) => Math.round(n).toLocaleString("ko-KR");
const man = (w) => w >= 10000 ? `${nf(w / 10000)}만 원` : `${nf(Math.round(w / 1000) * 1000)}원`;
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const LO = { pk: 862, af: 276 }, MID = { pk: 3406, af: 1048 };   // 카디코기 사례 곡당 하루: 가장 낮은 곡 / 중간 곡 (집중 마케팅 한 달 · 11월)
const sorted = [...rows].sort((a, b) => (b.now || 0) - (a.now || 0)), N = rows.length, HIT = Math.ceil(N / 2);
const now = rows.reduce((a, r) => a + (r.now || 0), 0);
const sc = (k, lvl) => sorted.reduce((a, r, i) => a + (i < HIT ? Math.max(r.now || 0, lvl[k]) : (r.now || 0)), 0);
const S = { lo: { pk: sc("pk", LO), af: sc("af", LO) }, mid: { pk: sc("pk", MID), af: sc("af", MID) } };
const mon = (v) => man(v * 30 * CP), monA = (v) => man(v * 30 * CPR);
const tile = (l, v, d, c = "") => `<div class="tile"><div class="tl">${l}</div><div class="tv ${c}">${v}</div><div class="td">${d}</div></div>`;
const tr = sorted.map((r, i) => `<tr><td style="color:var(--muted)">${i + 1}</td><td>${r.t}</td><td style="color:var(--muted)">${r.rel || ""}</td><td style="text-align:right">${r.cum == null ? "-" : nf(r.cum) + "회"}</td><td style="text-align:right"><b>${nf(r.now || 0)}회</b></td></tr>`).join("");
const sec = `<div id="ez"></div><h3>🎧 이지보이님 발매곡 ${N}곡 — 지금과 예상 변화</h3>
<div class="card" style="padding:18px 20px">
<div class="tiles">${tile("지금 하루 조회수 (전곡 합계)", nf(now) + "회", `최근 30일 평균 · ${md(st)}~${md(end)}`)}${tile("지금 인접권 수입", "월 약 " + mon(now), "조회수 × 약 6원 · 추정")}${tile("가장 많이 듣는 곡", sorted[0].t.replace(/\s*\(.*\)$/, ""), `하루 ${nf(sorted[0].now)}회`)}</div>
<div class="pb" style="font-size:14px;line-height:1.8">위 사례에서 마케팅한 <b>6곡</b>은 집중 마케팅 한 달 동안 곡 하나당 <b>하루 862회 ~ 8,494회</b>를 기록했습니다.<br>이 6곡 중 <b>가장 적게 오른 곡</b>과 <b>가운데 곡</b>의 수준을 이지보이님 곡에 적용했습니다.<br>${N}곡이 모두 오른다고 보지 않고, <b>절반(${HIT}곡)만 그 수준까지 오르고 나머지는 지금 그대로</b>라고 가정했습니다.</div>
<table class="ezt" style="margin-top:12px"><thead><tr><th></th><th>집중 마케팅 한 달 <span class="ml">(아티스트 몫)</span></th><th>그다음 달부터 <span class="ml">(아티스트 몫)</span></th></tr></thead><tbody>
<tr><td>지금<div class="ml">인접권까지 본인 보유</div></td><td>하루 ${nf(now)}회<br>월 약 ${man(now * 30 * (CP + CPR))}<div class="ml">인접권 약 ${mon(now)} + 저작권·실연권 약 ${monA(now)}</div></td><td>—</td></tr>
<tr><td><b>사례 최저 곡 기준</b><div class="ml">6곡 중 가장 적게 오른 곡<br>하루 862회 → 이후 276회</div></td><td>하루 약 ${nf(S.lo.pk)}회<br><b class="upc">월 약 ${monA(S.lo.pk)}</b></td><td>하루 약 ${nf(S.lo.af)}회<br><b class="upc">월 약 ${monA(S.lo.af)}</b></td></tr>
<tr><td><b>사례 중간 곡 기준</b><div class="ml">6곡 중 가운데 곡<br>하루 3,406회 → 이후 1,048회</div></td><td>하루 약 ${nf(S.mid.pk)}회<br><b class="upc">월 약 ${monA(S.mid.pk)}</b></td><td>하루 약 ${nf(S.mid.af)}회<br><b class="upc">월 약 ${monA(S.mid.af)}</b></td></tr>
</tbody></table>
<div class="ml" style="margin-top:8px">'지금'은 이지보이님이 받는 인접권+저작권·실연권, 마케팅 후 금액은 인접권을 넘긴 뒤 <b>이지보이님이 받는 저작권+실연권</b>입니다(조회수 1회당 인접권 약 6원, 저작권+실연권 약 2.1원 · 추정) · 오르는 곡이 많아지면 더 커집니다. 결과를 보장하는 숫자는 아닙니다.</div>
</div>
<div class="card" style="padding:14px 16px"><h2>곡별 지금 하루 조회수 (최근 30일 평균 · ${md(st)}~${md(end)})</h2>
<div style="overflow-x:auto"><table class="ezt ezl"><thead><tr><th>#</th><th>곡</th><th>발매일</th><th style="text-align:right">누적 조회수</th><th style="text-align:right">지금 하루</th></tr></thead><tbody>${tr}</tbody></table></div>
<div class="ml" style="margin-top:6px">유튜브 아트트랙(Topic) 공개 조회수 기준 · 매일 0시 기록값의 하루 증가분 평균</div></div>
<div class="card hero"><div class="hb" style="font-size:20px">전곡을 함께 키워 보면 어떨까요</div><div class="hs" style="font-size:13.5px">곡별 계약 조건과 진행 일정은 만나서 함께 정하겠습니다.</div></div>`;
let h = readFileSync(SRC, "utf8");
const rep = (a, b) => { if (!h.includes(a)) throw new Error("못 찾음: " + a.slice(0, 40)); h = h.replace(a, b); };
rep("<title>제안 · 인접권 인수 + 마케팅</title>", "<title>이지보이님 · 인접권 인수 + 마케팅 제안</title>");
rep("<h1>음원 인접권 인수 · 마케팅 협업 제안서</h1>", `<h1>음원 인접권 인수 · 마케팅 협업 제안서 <span style="color:var(--muted);font-size:15px;font-weight:500">· 이지보이님께</span></h1>`);
rep(`<div class="card hero"><div class="hl">`, `<div class="ml" style="margin:-8px 0 12px">👉 이지보이님 발매곡 ${N}곡의 지금과 예상 변화는 <a href="#ez" style="color:#e8b84a">맨 아래</a>에 정리했습니다.</div><div class="card hero"><div class="hl">`);
const a = h.indexOf(`<div class="card hero"><div class="hb" style="font-size:20px">발매하신 곡 목록만 알려 주세요</div>`), b = h.indexOf("</div></div>", a) + 12;
if (a < 0) throw new Error("마무리 카드 못 찾음"); h = h.slice(0, a) + sec + h.slice(b);
rep("</style>", "  .ezt { width:100%; border-collapse:collapse; font-size:14px; } .ezt th { color:var(--muted); font-weight:500; text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); font-size:12.5px; } .ezt td { padding:9px 10px; border-bottom:1px solid var(--line); vertical-align:top; line-height:1.55; } .ezl td { padding:6px 10px; font-size:13px; } .upc { color:var(--up); }\n</style>");
mkdirSync(OUT, { recursive: true }); writeFileSync(OUT + "/index.html", h);
console.log("저장", OUT, JSON.stringify({ now: Math.round(now), lo: S.lo, mid: S.mid, monNow: mon(now), nowAll: man(now * 30 * (CP + CPR)), loPk: monA(S.lo.pk), loAf: monA(S.lo.af), midPk: monA(S.mid.pk), midAf: monA(S.mid.af) }));