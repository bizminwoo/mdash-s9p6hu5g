// 유튜브 차트 "인기 급상승 뮤직비디오"(한국) 추적 → data/trending.json 저장 + trending.html 생성
// 차트 목록: charts.youtube.com 내부 API / 조회수: youtube.com 내부 API (yt-dlp 불필요, 전부 HTTP)
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { navHtml } from "./nav.mjs";
import { slimTrending, slimDetail } from "./page-data.mjs";
import { readJsonStrict, writeJsonAtomic, writeTextAtomic } from "./safe-io.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(ROOT, "data", "trending.json");
const TEMPLATE = join(ROOT, "trending.template.html");
const OUTPUT = join(ROOT, "trending.html");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const KEEP_DAYS = 14;   // 차트에서 빠진 뒤에도 이 기간 동안은 계속 수집 (차트아웃 후 추이 확인용)
const SNAP_DAYS = 120;  // 스냅샷 보관 기간

function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function localTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${localDate(d)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 차트 목록 (30곡: id, 순위, 제목, 아티스트, 발매일)
// 2026-11-21: 유튜브 차트 API가 11/20 02시부터 403(권한 없음)으로 막혀, 실패하면 kworb 음악 인기 급상승 표로 대신 받는다
// (kworb 는 유튜브 차트를 옮겨 오는 사이트라 몇십 분 늦음. 유튜브가 다시 열리면 자동으로 원래 방식 사용)
async function fetchChartKworb() {
  const html = await (await fetch("https://kworb.net/youtube/trending/kr.html", { headers: { "User-Agent": UA } })).text();
  const k = html.indexOf('<div class="music"');
  if (k < 0) throw new Error("kworb 음악 표를 찾지 못함");
  const dec = (t) => t.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const re = /<tr[^>]*><td>(\d+)<\/td><td>[^<]*<\/td><td class="text"><div><a href="https:\/\/(?:youtu\.be\/|www\.youtube\.com\/watch\?v=)([\w-]{11})"[^>]*>([^<]*)<\/a>/g;
  const list = [...html.slice(k).matchAll(re)].map(([, pos, id, title]) => ({ id, pos: +pos, title: dec(title), artist: "", release: null, src: "kworb" }));
  if (!list.length) throw new Error("kworb 음악 표가 비어 있음");
  return list;
}
async function fetchChart() {
  const res = await fetch("https://charts.youtube.com/youtubei/v1/browse?alt=json", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA,
      "Referer": "https://charts.youtube.com/charts/TrendingVideos/kr" },
    body: JSON.stringify({
      context: { client: { clientName: "WEB_MUSIC_ANALYTICS", clientVersion: "2.0", hl: "ko", gl: "KR", theme: "MUSIC" } },
      browseId: "FEmusic_analytics_charts_home",
      query: "perspective=CHART_DETAILS&chart_params_country_code=kr&chart_params_chart_type=TRENDING_VIDEOS",
    }),
  });
  if (!res.ok) throw new Error(`차트 API HTTP ${res.status}`);
  const data = await res.json();
  const found = [];
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o.videoViews)) found.push(o.videoViews);
    for (const k in o) walk(o[k]);
  })(data);
  const list = found.flat().filter((v) => v && v.id);
  if (!list.length) throw new Error("차트 응답에서 videoViews 를 찾지 못함 (응답 구조 변경?)");
  const p = (n) => String(n).padStart(2, "0");
  return list.map((v) => ({
    id: v.id,
    pos: v.chartEntryMetadata?.currentPosition ?? null,
    title: v.title || v.id,
    artist: (v.artists || []).map((a) => a.name).join(", ") || v.channelName || "",
    release: v.releaseDate ? `${v.releaseDate.year}-${p(v.releaseDate.month)}-${p(v.releaseDate.day)}` : null,
  })).sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));
}

// 영상 하나의 총 조회수 (+ 제목/채널 — 경쟁사 곡 메타 채우기용)
async function fetchViews(id) {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({
      context: { client: { clientName: "WEB", clientVersion: "2.20260101.00.00", hl: "ko", gl: "KR" } },
      videoId: id,
    }),
  });
  if (!res.ok) throw new Error(`player API HTTP ${res.status}`);
  const d = await res.json();
  const n = Number(d?.videoDetails?.viewCount);
  return { views: Number.isFinite(n) ? n : null,
    title: d?.videoDetails?.title || null, author: d?.videoDetails?.author || null };
}

// 여러 곡 조회수+제목 배치 조회 — YouTube Data API (YT_API_KEY 있을 때, 50개씩 1유닛)
async function fetchAllViewsAPI(ids) {
  const key = process.env.YT_API_KEY;
  const stats = {}, meta = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${chunk.join(",")}&key=${key}`);
    if (!res.ok) throw new Error(`Data API HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const d = await res.json();
    for (const item of d.items || []) {
      const n = Number(item.statistics?.viewCount);
      const lk = Number(item.statistics?.likeCount);
      const cm = Number(item.statistics?.commentCount);
      if (Number.isFinite(n)) stats[item.id] = { views: n, ...(Number.isFinite(lk) ? { likes: lk } : {}), ...(Number.isFinite(cm) ? { comments: cm } : {}) };
      meta[item.id] = { title: item.snippet?.title || null, author: item.snippet?.channelTitle || null };
    }
  }
  return { stats, meta };
}

// 상세추적 곡의 좋아요/댓글은 내부 API 로는 안 나온다 → 로컬 백업 수집 때는 yt-dlp 로 보충한다.
// (API 키가 있는 GitHub 수집에서는 쓰이지 않는 경로)
async function likesViaYtdlp(ids) {
  if (!ids.length) return {};
  const out = {};
  try {
    const { YTDLP } = await import("./config.mjs");
    if (!existsSync(YTDLP)) return out;
    for (const id of ids) {
      try {
        const line = execFileSync(YTDLP,
          ["--skip-download", "--no-warnings", "--print", "%(view_count)s	%(like_count)s	%(comment_count)s",
           `https://www.youtube.com/watch?v=${id}`],
          { encoding: "utf8", timeout: 120000,
            env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" } }).trim();
        const [v, l, c] = line.split("	").map((x) => (Number.isFinite(Number(x)) ? Number(x) : null));
        out[id] = { views: v, likes: l, comments: c };
      } catch { /* 한 곡 실패는 넘어간다 */ }
    }
  } catch { /* yt-dlp 없으면 그냥 조회수만 */ }
  return out;
}

// 동시 6개씩 조회수 수집 (meta = 제목/채널, 경쟁사 곡용) — API 키 없을 때 폴백
async function fetchAllViews(ids, likeIds = []) {
  if (process.env.YT_API_KEY) return fetchAllViewsAPI(ids);
  const stats = {}, meta = {};
  let i = 0;
  async function worker() {
    while (i < ids.length) {
      const id = ids[i++];
      try {
        const r = await fetchViews(id);
        if (r.views != null) stats[id] = { views: r.views };
        meta[id] = r;
      } catch (e) {
        console.log(`  ✗ 조회수 실패: ${id} — ${String(e.message).split("\n")[0]}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  // 좋아요 추적 곡만 yt-dlp 로 좋아요/댓글 보충 (곡 수가 적어 부담 없음)
  const extra = await likesViaYtdlp(likeIds);
  for (const [id, s2] of Object.entries(extra)) {
    stats[id] = { ...(stats[id] || {}), ...(s2.views != null ? { views: s2.views } : {}),
      ...(s2.likes != null ? { likes: s2.likes } : {}),
      ...(s2.comments != null ? { comments: s2.comments } : {}) };
  }
  if (Object.keys(extra).length) console.log(`  ✓ 좋아요 추적 ${Object.keys(extra).length}곡 보충(yt-dlp)`);
  return { stats, meta };
}

async function main() {
  const renderOnly = process.argv.includes("--render");

  let db = { videos: {}, snapshots: [], chartDates: {}, chartCurrent: null };
  // 깨진 파일이면 여기서 오류로 끝난다 (빈 데이터로 시작해 기록을 덮어쓰지 않게, 2026-12-07)
  db = readJsonStrict(DATA_FILE, db);

  // 경쟁사·관심 곡 수동 추적: competitors.json 에 링크 추가 (줄을 지우면 다음 수집 때 목록에서 제거)
  const COMP_FILE = join(ROOT, "competitors.json");
  const vidOf = (u) => (u.match(/[?&]v=([\w-]{11})/) || u.match(/youtu\.be\/([\w-]{11})/) || [])[1];
  let comps = [];
  if (existsSync(COMP_FILE)) {
    comps = JSON.parse(readFileSync(COMP_FILE, "utf8"))
      .map((e) => (typeof e === "string" ? { url: e } : e))
      .filter((e) => e && typeof e.url === "string" && vidOf(e.url));
  }

  if (!renderOnly) {
    const today = localDate();
    console.log(`[${localTime()}] 인기 급상승 차트 수집 시작...`);
    // 차트 API가 429(요청 과다) 등으로 막혀도 경쟁사·레이벡스 곡 수집은 계속한다 (2026-10-06:
    // 06시 이후 차트 429로 스크립트 전체가 죽어 trending.json·레이벡스 공유 시트가 13시간 멈춘 사고).
    let chart = [], chartSource = null;   // chartSource: 이번 회차에 차트를 실제로 받아 온 경로 ("youtube" = 원래 차트 API, "kworb" = 대체 경로)
    for (let attempt = 1; attempt <= 3; attempt++) {
      try { chart = await fetchChart(); chartSource = "youtube"; console.log(`  ✓ 차트 ${chart.length}곡`); break; }
      catch (e) {
        console.log(`  ⚠️ 차트 수집 실패(${attempt}/3): ${e.message}`);
        if (attempt < 3) await new Promise((r) => setTimeout(r, 15000 * attempt));
        else {
          try { chart = await fetchChartKworb(); chartSource = "kworb"; console.log(`  ✓ 대신 kworb 음악 차트 ${chart.length}곡`); }
          catch (e2) { console.log(`  ⚠️ kworb 도 실패: ${e2.message} → 차트는 이번 회차 건너뜀(이전 차트 유지), 경쟁사 곡 수집은 계속`); }
        }
      }
    }

    // 곡 메타 갱신 (제목/아티스트/발매일, 차트 첫 진입일/마지막 목격일)
    for (const c of chart) {
      const v = db.videos[c.id] || {};
      db.videos[c.id] = { ...v, title: c.src === "kworb" && v.title ? v.title : c.title, artist: c.artist || v.artist || "", release: c.release || v.release || null,
        firstSeen: v.firstSeen || today, lastSeen: today, lastPos: c.pos };
    }
    // 경쟁사 곡 반영: watch 표시 (기간 제한 없이 계속 추적) + 파일에서 빠진 곡은 watch 해제
    const compIds = comps.map((c) => vidOf(c.url));
    comps.forEach((c, i) => {
      const id = compIds[i];
      const v = db.videos[id] || {};
      const nv = { ...v, watch: true, order: i, ...(c.title ? { title: c.title } : {}),
        ...(c.likesTrack ? { likesTrack: true } : {}), ...(c.likes ? { likes: true } : {}),
        ...(c.group ? { group: c.group } : {}), ...(c.addedAt ? { addedAt: c.addedAt } : {}),
        ...(c.hourly ? { hourly: true } : {}) };
      if (!c.hourly) delete nv.hourly;         // "hourly": true 곡은 시간별 좋아요·댓글도 기록 (레이벡스 공유 페이지 시간별 표, 2026-11-17)
      if (!c.likesTrack) delete nv.likesTrack; // 상세 추적(시간/일 단위)은 competitors.json 의 "likesTrack": true 곡만
      if (!c.likes) delete nv.likes;           // 일 단위 좋아요만 볼 곡은 "likes": true (상세추적은 안 함)
      if (!c.group) delete nv.group;
      db.videos[id] = nv;
    });
    for (const [id, v] of Object.entries(db.videos)) {
      if (v.watch && !compIds.includes(id)) {
        // competitors.json 에서 뺀 곡은 화면에서만 빠지고, 쌓인 수치는 그대로 남긴다 (2026-08-30 지시)
        delete v.watch; delete v.order;
      }
    }

    // 차트에서 빠진 지 KEEP_DAYS 지난 곡은 추적 종료 — 인기급상승 차트 곡만 해당.
    // 경쟁사(watch)는 절대 안 지운다 (2026-08-30 지시: 경쟁사·내 음원은 영구 보관).
    const keepCutoff = localDate(new Date(Date.now() - KEEP_DAYS * 86400000));
    for (const [id, v] of Object.entries(db.videos)) {
      if (!v.watch && (v.lastSeen || "0") < keepCutoff) delete db.videos[id];
    }

    // 오늘 차트 구성: 하루 첫 수집 기준 고정 + 현재 차트는 항상 갱신
    if (chart.length) {
      if (!db.chartDates[today]) db.chartDates[today] = chart.map((c) => ({ id: c.id, pos: c.pos }));
      db.chartCurrent = { time: localTime(), entries: chart.map((c) => ({ id: c.id, pos: c.pos })) };
      // 차트를 마지막으로 실제로 얻은 시각과 경로 (2026-12-07) — 차트 수집이 실패한 회차에는 안 바뀌므로,
      // 화면의 "차트 갱신" 표시가 오래됐으면 차트가 멈춘 것이다 (곡 조회수 수집은 차트와 별개로 계속된다).
      db.chartFetchedAt = localTime();
      db.chartSource = chartSource;
    }

    // 조회수 수집: 현재 차트 + 차트아웃 추적 곡 + 경쟁사 곡 전부
    const ids = Object.keys(db.videos);
    // 좋아요 수집 대상: 상세추적(likesTrack) 곡 + 일 단위 좋아요만 보는(likes) 곡
    const trackIds = ids.filter((id) => db.videos[id]?.likesTrack || db.videos[id]?.likes);
    const { stats, meta } = await fetchAllViews(ids, trackIds);
    console.log(`  ✓ 조회수 ${Object.keys(stats).length}/${ids.length}곡`);

    // 경쟁사 곡의 빈 메타(제목/아티스트)는 영상 정보로 채움 (competitors.json 의 title 이 항상 우선)
    for (const [id, v] of Object.entries(db.videos)) {
      if (!v.watch || !meta[id]) continue;
      if (!v.title && meta[id].title) v.title = meta[id].title;
      if (!v.artist && meta[id].author) v.artist = meta[id].author;
    }

    // 오늘 기준값(하루 첫 수집)은 유지, 신규 곡 기준값만 추가
    const idx = db.snapshots.findIndex((s) => s.date === today);
    if (idx >= 0) {
      for (const [id, s] of Object.entries(stats)) {
        if (!db.snapshots[idx].stats[id]) db.snapshots[idx].stats[id] = s;
      }
    } else {
      db.snapshots.push({ date: today, time: localTime(), stats });
    }
    db.current = { time: localTime(), stats };
    db.snapshots.sort((a, b) => (a.date < b.date ? -1 : 1));

    // 시간별 상세 스냅샷 (likesTrack 곡: 스트리밍 + 좋아요) — "그 시간의 첫 수집"만 기록, 정각 환산용 분도 저장
    const hh = String(new Date().getHours()).padStart(2, "0");
    const writeHourly = (store, minStore, values) => {
      db[store] = db[store] || {};
      db[minStore] = db[minStore] || {};
      if (!Object.keys(values).length) return;
      const hcur = (db[store][today] = db[store][today] || {});
      if (!hcur[hh]) {
        hcur[hh] = values;
        (db[minStore][today] = db[minStore][today] || {})[hh] = new Date().getMinutes();
      } else {
        for (const [id, v] of Object.entries(values)) if (hcur[hh][id] == null) hcur[hh][id] = v;
      }
      // ★ 시간별 기록도 지우지 않는다 (2026-08-30 지시)
    };
    const lk = {}, hv = {}, cm = {};
    for (const [id, v] of Object.entries(db.videos)) {
      if (!v.likesTrack && !v.group) continue; // 상세추적 곡 + 그룹(트윗엔터) 곡은 시간별 조회수 기록
      if ((v.likesTrack || v.hourly) && stats[id]?.likes != null) lk[id] = stats[id].likes;
      if ((v.likesTrack || v.hourly) && stats[id]?.comments != null) cm[id] = stats[id].comments;
      if (stats[id]?.views != null) hv[id] = stats[id].views;
    }
    writeHourly("hourlyLikes", "hourlyLikesMin", lk);
    writeHourly("hourlyViews", "hourlyViewsMin", hv);
    writeHourly("hourlyComments", "hourlyCommentsMin", cm);

    // 인기급상승 차트 "그날의 순위 구성" 기록만 보관기간 정리 (2026-08-30 지시).
    // 곡별 스냅샷 수치(db.snapshots)는 경쟁사 이력이라 절대 안 지운다.
    const snapCutoff = localDate(new Date(Date.now() - SNAP_DAYS * 86400000));
    for (const d of Object.keys(db.chartDates)) if (d < snapCutoff) delete db.chartDates[d];

    // 임시 파일에 쓴 뒤 이름 바꾸기 — 쓰는 중 꺼져도 trending.json 이 안 깨진다 (safe-io.mjs)
    writeJsonAtomic(DATA_FILE, db);
  }

  // 내 곡 표시용: snapshots.json 의 등록곡(마케팅 트랙 제외) ID 목록
  let ownIds = [];
  try {
    const main = JSON.parse(readFileSync(join(ROOT, "data", "snapshots.json"), "utf8"));
    ownIds = Object.entries(main.songs || {}).filter(([, s]) => !s.marketing).map(([id]) => id);
  } catch { /* 없어도 무방 */ }

  const SP_FILE = join(ROOT, "data", "spotify.json");
  const sp = existsSync(SP_FILE) ? readFileSync(SP_FILE, "utf8") : "null";
  const tpl = readFileSync(TEMPLATE, "utf8");
  // 페이지에는 전체 데이터가 아니라 화면이 실제로 쓰는 부분만 남긴 사본을 넣는다 (page-data.mjs, 2026-12-07 — data/trending.json 은 그대로)
  writeTextAtomic(OUTPUT,
    tpl.replace("/*__DATA__*/ null", () => JSON.stringify(slimTrending(db)))
       .replace("/*__OWN__*/ null", () => JSON.stringify(ownIds))
       .replace("/*__SP__*/ null", () => sp)
       .replace("<!--__NAV__-->", () => navHtml("trending.html")));

  // 🔎 상세 추적 전용 페이지 (likesTrack 곡: 일단위 표 + 시간단위 그래프)
  const DETAIL_TPL = join(ROOT, "detail.template.html");
  if (existsSync(DETAIL_TPL)) {
    const dtpl = readFileSync(DETAIL_TPL, "utf8");
    writeTextAtomic(join(ROOT, "detail.html"),
      dtpl.replace("/*__DATA__*/ null", () => JSON.stringify(slimDetail(db)))
          .replace("/*__OWN__*/ null", () => JSON.stringify(ownIds))
          .replace("<!--__NAV__-->", () => navHtml("detail.html")));
  }

  console.log(`[완료] 저장: data/trending.json, 페이지: trending.html, detail.html`);
}

await main();
