// 매시간 실행 → 각 곡의 총 조회수/좋아요를 수집해 저장하고 index.html(대시보드) 갱신 (ai.html 은 2026-12-07 중단)
// 조회수 수집: YT_API_KEY 환경변수가 있으면 YouTube 공식 Data API(배치), 없으면 yt-dlp(로컬 PC 폴백)
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { navHtml } from "./nav.mjs";
import { slimDashboard } from "./page-data.mjs";
import { readJsonStrict, writeJsonAtomic, writeTextAtomic } from "./safe-io.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(ROOT, "data", "snapshots.json");
const TEMPLATE = join(ROOT, "dashboard.template.html");
const OUTPUT = join(ROOT, "index.html");
// 🤖 AI 음원 대시보드 — 내 곡과 같은 템플릿·같은 형식이지만 데이터셋이 완전히 분리돼 있다
const AI_SONGS_FILE = join(ROOT, "ai-songs.json");
const AI_DATA_FILE = join(ROOT, "data", "ai-snapshots.json");
const AI_OUTPUT = join(ROOT, "ai.html");
// 💛 좋아요 구매 이력 — 대시보드 그래프에 "구매한 날"을 표시하기 위한 목록
// 저장소 파일(likes-purchases.json)이 원본. 주 PC에서 돌 때는 구매봇 장부에서 새 기록을 합쳐 넣는다.
const BUYS_FILE = join(ROOT, "likes-purchases.json");
const BUY_LEDGERS = ["C:/snshelper-bot/likes_purchased.json"];

function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function localTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${localDate(d)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const vidOf = (u) => (u.match(/[?&]v=([\w-]{11})/) || u.match(/youtu\.be\/([\w-]{11})/) || [])[1];
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

// 여러 곡의 조회수/좋아요를 한 번에 — YouTube Data API (50개씩 배치, 호출당 1유닛)
async function fetchStatsAPI(ids) {
  const key = process.env.YT_API_KEY;
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${chunk.join(",")}&key=${key}`);
    if (!res.ok) throw new Error(`Data API HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const d = await res.json();
    for (const item of d.items || []) {
      out[item.id] = { views: num(item.statistics?.viewCount), likes: num(item.statistics?.likeCount), comments: num(item.statistics?.commentCount) };
    }
  }
  return out;
}

// yt-dlp 폴백 (로컬 PC 전용 — config.mjs 가 있을 때만)
async function fetchStatsYtdlp(ids, urlOf) {
  const { YTDLP } = await import("./config.mjs");
  const out = {};
  for (const id of ids) {
    try {
      const line = execFileSync(YTDLP,
        ["--skip-download", "--no-warnings", "--print", "%(view_count)s\t%(like_count)s\t%(comment_count)s", urlOf(id)],
        { encoding: "utf8", timeout: 120000,
          env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" } }).trim();
      const [views, likes, comments] = line.split("\t");
      out[id] = { views: num(views), likes: num(likes), comments: num(comments) };
    } catch (e) {
      console.log(`  ✗ 실패: ${id} — ${String(e.message).split("\n")[0]}`);
    }
  }
  return out;
}

// 수집 결과를 데이터셋에 반영 — 날짜별 스냅샷(그날 첫 수집으로 고정) + 시간별 칸(그 시간 첫 수집만) + 현재값
function applyStats(db, stats) {
  const today = localDate();
  const idx = db.snapshots.findIndex((s) => s.date === today);
  if (idx >= 0) {
    // 오늘 기준값은 유지하고 신규 곡 기준값만 추가 (locked 스냅샷도 이 규칙으로 보호된다)
    for (const [vid, s] of Object.entries(stats)) {
      if (!db.snapshots[idx].stats[vid]) db.snapshots[idx].stats[vid] = s;
    }
  } else {
    db.snapshots.push({ date: today, time: localTime(), stats });
  }
  db.current = { time: localTime(), stats };
  db.snapshots.sort((a, b) => (a.date < b.date ? -1 : 1));

  // 시간별 스냅샷 — "어제 동시간대" 비교용 (조회수만. 지우지 않고 계속 쌓는다 — 아래 ★ 참고. 화면에 넣을 때만 page-data.mjs 가 필요한 날짜를 골라 넣는다)
  // 같은 시간에 여러 번 실행돼도 "그 시간의 첫 수집"만 기록 → 시간대 비교 기준이 일정하고,
  // 5분 예약이 누락되면 25분/45분 백업 실행이 그 시간 칸을 자동으로 채움
  const hh = String(new Date().getHours()).padStart(2, "0");
  db.hourly = db.hourly || {};
  const hcur = (db.hourly[today] = db.hourly[today] || {});
  if (!hcur[hh]) {
    hcur[hh] = Object.fromEntries(
      Object.entries(stats).filter(([, s]) => s.views != null).map(([vid, s]) => [vid, s.views]));
    // 수집된 "분"도 기록 → 대시보드가 정각(H:00) 값으로 비례 환산할 때 사용
    db.hourlyMin = db.hourlyMin || {};
    (db.hourlyMin[today] = db.hourlyMin[today] || {})[hh] = new Date().getMinutes();
  }
  // ★ 데이터는 절대 지우지 않는다 (2026-08-30 민우님 지시).
  //   예전엔 시간별 데이터를 8일만 남기고 지워서, 「가끔」 발매일 시간별 기록이 사라진 적이 있다.
  //   보관 기간 정리 로직 전부 제거 — 앞으로 쌓이기만 한다.
}

// 좋아요 구매 이력 { 영상id: ["YYYY-MM-DD", ...] } 을 읽고, 구매봇 장부가 있으면 새 기록을 합친다.
// GitHub Actions 처럼 장부가 없는 환경에서는 저장소 파일만 읽고 끝낸다.
function loadLikesBuys() {
  let buys = {}, buysBroken = false;
  if (existsSync(BUYS_FILE)) {
    // 파일이 깨져 있으면 이번 회차는 구매 표시 없이 그리기만 하고, 파일은 덮어쓰지 않는다 (2026-12-07)
    try { buys = JSON.parse(readFileSync(BUYS_FILE, "utf8")) || {}; }
    catch (e) { buys = {}; buysBroken = true; console.log(`  ⚠ likes-purchases.json 이 깨져 있음 — 덮어쓰지 않고 건너뜀: ${e.message}`); }
  }
  // 항목 형식: { at: "좋아요가 다 들어온 완료일", from: "주문 접수일(다르면)" }
  // 예전 형식(문자열)도 그대로 읽는다.
  for (const k of Object.keys(buys)) {
    buys[k] = (buys[k] || []).map((e) => (typeof e === "string" ? { at: e } : e)).filter((e) => e && e.at);
  }
  let added = 0;
  for (const led of BUY_LEDGERS) {
    if (!existsSync(led)) continue;
    try {
      const rows = JSON.parse(readFileSync(led, "utf8"))?.purchased || [];
      for (const r of rows) {
        if (!r?.v || !r?.at) continue;
        const list = (buys[r.v] = buys[r.v] || []);
        if (!list.some((e) => e.at === r.at)) { list.push({ at: r.at }); added++; }
      }
    } catch { /* 장부가 깨져 있어도 대시보드 생성은 계속 */ }
  }
  if (added && !buysBroken) {
    for (const k of Object.keys(buys)) buys[k].sort((a, b) => (a.at < b.at ? -1 : 1));
    writeJsonAtomic(BUYS_FILE, buys, 1);
    console.log(`  💛 좋아요 구매 이력 ${added}건 새로 반영`);
  }
  return buys;
}

// 대시보드 템플릿의 자리표시자 채우기 (데이터 + 상단 탭 + 제목)
// 데이터는 전체가 아니라 '화면이 실제로 쓰는 부분만 남긴 사본'을 넣는다 (page-data.mjs, 2026-12-07 — 원본 db·data 파일은 그대로)
function fillPage(tpl, db, { nav, h1, title }) {
  return tpl
    .replace("/*__DATA__*/ null", () => JSON.stringify(slimDashboard(db)))
    .replace("<!--__NAV__-->", () => nav)
    .replace("<!--__H1__-->", () => h1)
    .replace("<!--__PAGETITLE__-->", () => title);
}

// 🤖 AI 음원 대시보드: ai-songs.json → data/ai-snapshots.json → ai.html
// 내 곡 대시보드와 같은 템플릿을 쓰지만 데이터가 분리돼 있어 합계가 서로 섞이지 않는다.
async function buildAi(renderOnly, tpl) {
  const songs = existsSync(AI_SONGS_FILE)
    ? JSON.parse(readFileSync(AI_SONGS_FILE, "utf8"))
        .map((e) => (typeof e === "string" ? { url: e } : e))
        .filter((e) => e && typeof e.url === "string" && vidOf(e.url))
    : [];

  let db = { songs: {}, snapshots: [] };
  db = readJsonStrict(AI_DATA_FILE, db);

  for (const { url, title, share, adViews, pending } of songs) {
    const vid = vidOf(url);
    db.songs[vid] = { ...(db.songs[vid] || {}), url,
      ...(title ? { title } : {}), share: share == null ? 1 : share };
    if (adViews) db.songs[vid].adViews = true; else delete db.songs[vid].adViews;
    if (pending) db.songs[vid].pending = true; else delete db.songs[vid].pending;
  }
  // ai-songs.json 에서 지운 곡은 목록에서 빠진다 (과거 스냅샷 수치는 그대로 남음)
  const keep = new Set(songs.map((e) => vidOf(e.url)));
  for (const vid of Object.keys(db.songs)) if (!keep.has(vid)) delete db.songs[vid];

  if (!renderOnly && songs.length) {
    const ids = songs.map((e) => vidOf(e.url));
    const urlOf = (id) => songs[ids.indexOf(id)].url;
    console.log(`[${localTime()}] AI 음원 ${songs.length}곡 수집...`);
    const stats = process.env.YT_API_KEY ? await fetchStatsAPI(ids) : await fetchStatsYtdlp(ids, urlOf);
    for (const [vid, s] of Object.entries(stats)) {
      console.log(`  ✓ ${db.songs[vid]?.title || vid}  (조회 ${s.views?.toLocaleString() ?? "?"}, 좋아요 ${s.likes?.toLocaleString() ?? "?"})`);
    }
    const missing = ids.filter((id) => !stats[id]);
    if (missing.length) console.log(`  ⚠ 수집 실패: ${missing.join(", ")}`);
    applyStats(db, stats);
    writeJsonAtomic(AI_DATA_FILE, db);
  }

  db.likesBuys = loadLikesBuys();   // 화면 표시용 (data/ai-snapshots.json 에는 저장 안 됨)
  writeTextAtomic(AI_OUTPUT, fillPage(tpl, db, {
    nav: navHtml("ai.html"),
    h1: "🤖 AI 음원 대시보드 · 유튜브뮤직",
    title: "AI 음원 대시보드 · 유튜브뮤직",
  }));
}

async function main() {
  const renderOnly = process.argv.includes("--render");

  const songs = JSON.parse(readFileSync(join(ROOT, "songs.json"), "utf8"))
    .map((e) => (typeof e === "string" ? { url: e } : e))
    .filter((e) => e && typeof e.url === "string" && vidOf(e.url));

  const MKT_FILE = join(ROOT, "marketing.json");
  let marketing = [];
  if (existsSync(MKT_FILE)) {
    marketing = JSON.parse(readFileSync(MKT_FILE, "utf8"))
      .map((e) => (typeof e === "string" ? { url: e } : e))
      .filter((e) => e && typeof e.url === "string" && vidOf(e.url));
  }

  let db = { songs: {}, snapshots: [] };
  // 깨진 파일이면 여기서 오류로 끝난다 (빈 데이터로 시작해 기록을 덮어쓰지 않게, 2026-12-07)
  db = readJsonStrict(DATA_FILE, db);

  // songs.json 의 제목/수익비율(share)/광고플래그(adViews)/보류플래그(pending)/광고기간(adFrom·adTo)을 항상 반영
  for (const { url, title, share, adViews, pending, pendingUntil, endFrom, pinUntil, release, adFrom, adTo, adViewsByDay, adVerificationPending, dist, distBefore, bottom, adShade, payout, recv, payee, adTrueviewByDay, adImprByDay, hidden, curDist } of songs) {
    const vid = vidOf(url);
    db.songs[vid] = { ...(db.songs[vid] || {}), url,
      ...(title ? { title } : {}), share: share == null ? 1 : share };
    // 내 곡도 hidden:true 면 수집은 계속하고 화면에서만 뺀다 (2026-11-19 카디코기 Needy 솔로·Walking on Frozen)
    if (hidden) db.songs[vid].hidden = true; else delete db.songs[vid].hidden;
    if (adViews) db.songs[vid].adViews = true; else delete db.songs[vid].adViews;
    if (pending) db.songs[vid].pending = true; else delete db.songs[vid].pending;
    if (pendingUntil) db.songs[vid].pendingUntil = pendingUntil; else delete db.songs[vid].pendingUntil;
    if (endFrom) db.songs[vid].endFrom = endFrom; else delete db.songs[vid].endFrom;   // 그 날짜부터 합계·수익 제외 (12/10 이든하)
    if (pinUntil) db.songs[vid].pinUntil = pinUntil; else delete db.songs[vid].pinUntil;
    // 광고 집행 기간 — 그 기간 조회수는 합계·수익에서 뺀다 (adTo 없으면 진행 중)
    if (adFrom) db.songs[vid].adFrom = adFrom; else delete db.songs[vid].adFrom;
    if (adTo) db.songs[vid].adTo = adTo; else delete db.songs[vid].adTo;
    // 부분 광고 조회 차감표 — 그날 증가분에서 광고분만 빼고 합계·수익에 넣는다 (2026-09-13)
    if (adViewsByDay) db.songs[vid].adViewsByDay = adViewsByDay; else delete db.songs[vid].adViewsByDay;
    if (adVerificationPending) db.songs[vid].adVerificationPending = true; else delete db.songs[vid].adVerificationPending;
    if (release) db.songs[vid].release = release;   // 발매일 (신곡 비교의 기준점)
    if (dist) db.songs[vid].dist = dist; else delete db.songs[vid].dist;   // 유통사 (2026-09-15)
    if (distBefore) db.songs[vid].distBefore = distBefore; else delete db.songs[vid].distBefore;   // 유통사 이전 기록 {until, dist} (2026-10-26)
    if (bottom) db.songs[vid].bottom = true; else delete db.songs[vid].bottom;
    if (recv != null) db.songs[vid].recv = recv; else delete db.songs[vid].recv;   // 유통사에서 실제로 받는 비율 (2026-11-17 ssf soundz 곡: 다날 100% 수령, 50% 정산)
    if (payee) db.songs[vid].payee = payee; else delete db.songs[vid].payee;   // 정산받는 아티스트 이름
    if (curDist) db.songs[vid].curDist = curDist; else delete db.songs[vid].curDist;   // 지금 유통사(표시 전용, 정산 계산엔 안 씀) — 2026-12-18 이지보이 유통사별 묶음
    if (payout) db.songs[vid].payout = payout; else delete db.songs[vid].payout;   // 내가 정산해줘야 하는 몫 — 수익에서만 차감 (2026-10-12)   // 목록 맨 아래 고정 (2026-10-05)
    if (Array.isArray(adShade) && adShade.length) db.songs[vid].adShade = adShade; else delete db.songs[vid].adShade;
    // 광고 조회수(구글 TrueView) 날짜별 — '광고 곡 조회수 구분' 표 전용, 합계·수익 계산엔 안 씀 (2026-10-19)
    // 광고 노출 날짜별 — 총/광고/실제 구분의 광고분 (2026-10-27, TrueView 대신. 실측상 공개 조회수 광고분과 거의 같음)
    if (adImprByDay) db.songs[vid].adImprByDay = adImprByDay; else delete db.songs[vid].adImprByDay;
    if (adTrueviewByDay) db.songs[vid].adTrueviewByDay = adTrueviewByDay; else delete db.songs[vid].adTrueviewByDay;   // 그래프 광고 음영 전용 (합계·수익 계산엔 안 씀, 2026-10-05)
  }
  // 마케팅 트랙 반영 + marketing.json 에서 빠진 트랙은 목록에서 제거
  // hidden:true (2026-11-13 민우님: "추적은 계속하고 대시보드에서만 빼") — 수집·기록은 하고 화면에만 안 나온다
  for (const { url, title, start, hidden } of marketing) {
    const vid = vidOf(url);
    db.songs[vid] = { ...(db.songs[vid] || {}), url, ...(title ? { title } : {}),
      marketing: true, ...(start ? { start } : {}) };
    if (hidden) db.songs[vid].hidden = true; else delete db.songs[vid].hidden;
  }
  const mktVids = new Set(marketing.map((e) => vidOf(e.url)));
  for (const [vid, s] of Object.entries(db.songs)) {
    if (s.marketing && !mktVids.has(vid)) delete db.songs[vid];
  }
  // songs.json 에서 지운 곡은 목록에서도 빠진다 (과거 스냅샷 수치는 그대로 남음).
  // 예전엔 이 정리가 없어서 지운 곡이 화면에 계속 남아 있었다.
  const ownVids = new Set(songs.map((e) => vidOf(e.url)));
  for (const [vid, s] of Object.entries(db.songs)) {
    if (!s.marketing && !ownVids.has(vid)) delete db.songs[vid];
  }

  if (!renderOnly) {
    const today = localDate();
    const all = [...songs, ...marketing];
    const ids = all.map((e) => vidOf(e.url));
    const urlOf = (id) => all[ids.indexOf(id)].url;
    console.log(`[${localTime()}] ${songs.length}곡 + 마케팅 ${marketing.length}트랙 수집 (${process.env.YT_API_KEY ? "Data API" : "yt-dlp"})...`);

    const stats = process.env.YT_API_KEY ? await fetchStatsAPI(ids) : await fetchStatsYtdlp(ids, urlOf);
    for (const [vid, s] of Object.entries(stats)) {
      const name = db.songs[vid]?.title || vid;
      console.log(`  ✓ ${name}  (조회 ${s.views?.toLocaleString() ?? "?"}, 좋아요 ${s.likes?.toLocaleString() ?? "?"})`);
    }
    const missing = ids.filter((id) => !stats[id]);
    if (missing.length) console.log(`  ⚠ 수집 실패: ${missing.join(", ")}`);

    applyStats(db, stats);
    // 임시 파일에 쓴 뒤 이름 바꾸기 — 쓰는 중 꺼져도 snapshots.json 이 안 깨진다 (safe-io.mjs)
    writeJsonAtomic(DATA_FILE, db);
  }
  // 화면에는 hidden 트랙을 빼고 그린다 (데이터 파일엔 그대로 남음)
  for (const [vid, s] of Object.entries(db.songs)) if (s.hidden) delete db.songs[vid];

  // index.html (대시보드) 생성
  const tpl = readFileSync(TEMPLATE, "utf8");
  // 최근 하루 곡별 표시 전용. 기존 adViewsByDay/합산/수익 정책과 분리한다.
  const adReportFile = join(ROOT, "data", "recent-day-ad-verification.json");
  db.recentDayAdVerification = existsSync(adReportFile)
    ? JSON.parse(readFileSync(adReportFile, "utf8")) : {};
  db.likesBuys = loadLikesBuys();   // 화면 표시용 (data/snapshots.json 에는 저장 안 됨)
  writeTextAtomic(OUTPUT, fillPage(tpl, db, {
    nav: navHtml("index.html"),
    h1: "🎵 내 음원 대시보드 · 유튜브뮤직",
    title: "내 음원 대시보드 · 유튜브뮤직",
  }));

  // ai.html (AI 음원 = 종이별 125곡) 수집·생성은 2026-12-07 중단, 2026-12-14 민우님 지시("종이별 다 삭제")로 ai.html·ai-songs.json·data/ai-snapshots.json 을 지웠다.
  // buildAi 함수는 남아 있지만 파일이 없어 다시 켜도 동작하지 않는다(복구는 git 기록).
  // await buildAi(renderOnly, tpl);

  // 마케팅 BEP 페이지는 2026-09-10 민우님 지시로 삭제됨 (experiments.json 데이터는 보존)

  console.log(`[완료] 저장: data/snapshots.json,  페이지: index.html`);
}

await main();
