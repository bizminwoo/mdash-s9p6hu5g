// 경쟁사 아티스트 신곡 자동 감지 → competitors.json 에 추가(시간별 좋아요+조회수 상세추적 자동 등록)
// Topic 채널(아트트랙 자동 업로드)의 RSS 를 읽어 최근 며칠 내 신곡을 잡는다. 인스트루멘탈은 제외.
// collect 워크플로에서 fetch-trending.mjs 앞에 실행. 새 곡은 data/new-releases.json 에 로그로도 남긴다.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const DRY_RUN = process.argv.includes('--dry-run');
const failures = [];
function fail(scope, error) {
  failures.push(scope);
  console.error(`[감시 실패] ${scope}: ${String(error.message || error).split('\n')[0]}`);
  process.exitCode = 1;
}
function save(path, content, encoding) {
  if (DRY_RUN) console.log(`[dry-run] 저장 생략: ${path}`);
  else writeFileSync(path, content, encoding);
}
const ROOT = dirname(fileURLToPath(import.meta.url));
const COMP = join(ROOT, "competitors.json");
const LOG = join(ROOT, "data", "new-releases.json");
const WINDOW_DAYS = 5; // 최초 셋팅 시 과거 카탈로그 대량유입 방지 — 최근 N일 발행분만 신규 등록

// 감시 아티스트 (Topic 채널 = 아트트랙 자동업로드). 채널ID 는 각 아티스트 곡의 player API 로 확인.
const ARTISTS = [
  { name: "류민희",   channelId: "UC_NYm2crb90IKmnIQ0BUK3w" },
  { name: "도코",     channelId: "UCu90gJfilAG-rj7M5AngKaA" },
  { name: "웨이브 콜", channelId: "UC8H__2h-a0OpwINMII-pLFA" },
  { name: "오연하",   channelId: "UCWl28XjlBtHl_ucicFqLSAg" },
  { name: "정승제",   channelId: "UCIt9lXUg2g5uEqdh8CcEt1w" },   // 2026-09-17 민우님 지시
  // 2026-10-19 민우님: 임가영·이민정·김결은 신곡 나오자마자 상세추적
  { name: "임가영",   channelId: "UC9bn3IJq-HVnqp10E-IUrsw" },   // Lim Ga Young - Topic
  { name: "이민정",   channelId: "UCK_9vbUvtU4eQwSORzvMqDA" },   // Lee Min Jeong - Topic
  { name: "김결",     channelId: "UCc5C8vxmv6FRK4m4RwO9Xew" },
  { name: "우예린",   channelId: "UC6qPjzlwj1IwIT5uCfzDflw" },   // 2026-10-19 민우님 (Topic)
  { name: "앤씨아",   channelId: "UCJ8xHJb60uk1zlrIyVBLo-A" },   // 2026-10-19 민우님: 경쟁사분석만 → 상세추적
  // 2026-10-25 민우님: 로코베리·선진·그믐달·스트레이는 발매되면 말 안 해도 바로 상세추적
  { name: "선진",     channelId: "UCGNzWbxY1Otfq7_WVzVpecg" },   // Sunjin - Topic
  { name: "스트레이", channelId: "UCQuYI15KJscpcm9iuLOgRFg" },   // The Stray - Topic
  { name: "로코베리", channelId: "UCxSjpAHSqTXKaFoAazV09TA" },   // Rocoberry - Topic
  { name: "그믐달",   channelId: "UCC9QFzk4mXQNjHArqAem8OA" },   // Dark Moon - Topic
  { name: "사적인 이야기", channelId: "UCDcDeL6SRxRAZ8U3D0I7W9Q" },   // Private Story - Topic, 2026-10-30 민우님 "앞으로 앨범 나오면 상세추적"
  { name: "진혁",     channelId: "UCbDjE86NmYikijz3tcsxdRw" },   // Jin hyuk - Topic, 2026-11-02 민우님 "파도 나왔으니 상세추적"
  { name: "이야",     channelId: "UCySyAK2DUXbLP8JwfT7Uhpw" },   // Yiya - Topic, 2026-11-02 민우님 상세추적
  { name: "블린",     channelId: "UCRXXC1rD5QLcU1af4cafscA" },   // Blin - Topic, 2026-12-09 민우님 "앞으로 블린 나오면 자동 트래킹"
  // 2026-12-13 민우님 "차가을 신곡 상세추적" + "무조건 음원 기준": Cha ga eul - Topic (음원 트랙, 제목은 영어로 올라옴)
  { name: "차가을",   channelId: "UCb17Ex5OBSlpHwGYl_XLDkA" },
  // 2026-09-29 민우님 지시: 아래는 신곡이 나오면 경쟁사 분석에만 붙이고 상세추적(시간별 좋아요)은 안 함
  { name: "지진석",   channelId: "UCJxMzuB_DWzdynwxXoxTdWQ", detail: false },
];

const vidOf = (u) => (u.match(/[?&]v=([\w-]{11})/) || u.match(/youtu\.be\/([\w-]{11})/) || [])[1];
// 2026-10-30 민우님이 지우라고 한 곡 — 자동 감지가 다시 붙이지 않게 영구 제외 (도코 Destiny는 지운 직후 다시 붙었음)
const BLOCK = new Set(["sOXceXmqsn4", "7vsmpusnnkw"]);
const isInst = (t, id) => (id && BLOCK.has(id)) || /instrumental|\(inst\.?\)|\(mr\)|반주/i.test(t);   // 2026-10-30: MR도 반주로 보고 제외 (김결 Unexpected Day (MR))
const localDate = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

async function feed(cid) {
  // YouTube RSS 는 간헐적으로 404/500 을 뱉는다(일시적 스로틀). 지수 백오프로 재시도.
  let r, lastStatus = 0;
  for (let i = 0; i < 5; i++) {
    if (i) await new Promise((s) => setTimeout(s, 800 * 2 ** (i - 1)));
    try {
      r = await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + cid);
      if (r.ok) break;
      lastStatus = r.status;
    } catch (e) { lastStatus = e.message; }
    r = null;
  }
  if (!r) {
    // RSS 가 계속 막히면(요즘 자주 그럼) 채널의 "업로드 재생목록"으로 우회한다.
    // 2026-08-29: RSS 404 때문에 교이 신곡을 못 잡던 사고 → 이 폴백 추가.
    console.log(`  … RSS 실패(${lastStatus}) → 업로드 목록으로 우회`);
    return await uploadsFeed(cid);
  }
  const t = await r.text();
  const entries = [...t.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
  // 2026-12-13: 일부 Topic 채널(차가을)은 RSS 가 비어 있다 → 발매(앨범) 목록에서 음원 트랙을 읽는다
  if (!entries.length) { console.log("  … RSS 비어 있음 → 발매(앨범) 목록으로 우회"); return await releasesFeed(cid); }
  return entries.map((e) => ({
    id: (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1],
    title: (e.match(/<title>([^<]+)<\/title>/) || [])[1] || "",
    published: (e.match(/<published>([^<]+)<\/published>/) || [])[1] || "",
  })).filter((v) => v.id);
}


// RSS 가 비어 있는 Topic 채널용 — 발매 탭의 앨범 재생목록(OLAK5uy_)에서 영상을 모으고, player 로 음원 트랙(Topic)만 남긴다
async function releasesFeed(cid) {
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
  const get = async (u) => { const r = await fetch(u, { headers: { "User-Agent": UA, "Accept-Language": "ko" } }); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); };
  const h = await get("https://www.youtube.com/channel/" + cid + "/releases?hl=ko");
  const pls = [...new Set([...h.matchAll(/"playlistId":"(OLAK5uy_[\w-]+)"/g)].map((m) => m[1]))].slice(0, 4);
  if (!pls.length) throw new Error("발매 목록 파싱 결과 없음 — 신곡 없음으로 판단 불가");
  const ids = [];
  // 유튜브 앨범 목록은 대표곡을 뮤비/공식영상으로 바꿔 보여 줌 → 유튜브 뮤직 앨범 목록(음원 트랙 그대로)을 쓴다
  for (const pl of pls) {
    const r = await fetch("https://music.youtube.com/youtubei/v1/browse", { method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": UA, Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" },
      body: JSON.stringify({ context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20260101.01.00", hl: "ko", gl: "KR" } }, browseId: "VL" + pl }) });
    if (!r.ok) throw new Error("유튜브 뮤직 앨범 HTTP " + r.status);
    ids.push(...[...(await r.text()).matchAll(/"videoId":\s*"([\w-]{11})"/g)].map((m) => m[1]));
  }
  const out = [];
  for (const id of [...new Set(ids)].slice(0, 20)) {
    try {
      const p = await fetch("https://www.youtube.com/youtubei/v1/player", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": UA },
        body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20260101.00.00", hl: "ko", gl: "KR" } }, videoId: id }) });
      if (!p.ok) throw new Error("player HTTP " + p.status);
      const j = await p.json(); const v = j?.videoDetails || {};
      if (!/ - Topic$/.test(v.author || "") || !/Provided to YouTube by/.test(v.shortDescription || "")) continue;   // 뮤비·공식 채널 영상 제외, 음원 트랙만
      const pub = j?.microformat?.playerMicroformatRenderer?.publishDate;
      if (!v.title || !pub) throw new Error("제목 또는 발행일 확인 불가");
      out.push({ id, title: v.title, published: pub });
    } catch (e) { fail(`player ${id}`, e); }
  }
  return out;
}

// RSS 폴백 — 채널 업로드 재생목록(UU…)에서 최근 영상을 읽고, 발행일은 player API 로 확인
async function uploadsFeed(cid) {
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
  const list = "UU" + cid.slice(2);
  const res = await fetch("https://www.youtube.com/playlist?list=" + list,
    { headers: { "User-Agent": UA, "Accept-Language": "ko" } });
  if (!res.ok) throw new Error("업로드 목록 HTTP " + res.status);
  const html = await res.text();
  const ids = [...new Set([...html.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]))];
  if (!ids.length) throw new Error('업로드 목록 파싱 결과 없음 — 신곡 없음으로 판단 불가');
  const out = [];
  for (const id of ids.slice(0, 8)) {   // 최근 것만 확인 (오래된 카탈로그는 어차피 창 밖)
    try {
      const p = await fetch("https://www.youtube.com/youtubei/v1/player", {
        method: "POST", headers: { "Content-Type": "application/json", "User-Agent": UA },
        body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20260101.00.00", hl: "ko", gl: "KR" } }, videoId: id }),
      });
      if (!p.ok) throw new Error('player HTTP ' + p.status);
      const d = await p.json();
      const title = d?.videoDetails?.title;
      const pub = d?.microformat?.playerMicroformatRenderer?.publishDate;
      if (!title || !pub) throw new Error('제목 또는 발행일 확인 불가');
      out.push({ id, title, published: pub });
    } catch (e) { fail(`player ${id}`, e); }
  }
  return out;
}

// 유튜브 검색 (업로드 날짜순) — 제목 키워드 감지용
async function ytSearch(query) {
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36";
  const res = await fetch("https://www.youtube.com/youtubei/v1/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20260101.00.00", hl: "ko", gl: "KR" } }, query, params: "CAISAhAB" }),
  });
  if (!res.ok) throw new Error("search HTTP " + res.status);
  const d = await res.json();
  const out = [];
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (o.videoRenderer) {
      const v = o.videoRenderer;
      const owner = (v.ownerText && v.ownerText.runs && v.ownerText.runs[0])
        || (v.longBylineText && v.longBylineText.runs && v.longBylineText.runs[0]) || {};
      out.push({ id: v.videoId, title: (v.title && v.title.runs && v.title.runs[0] && v.title.runs[0].text) || "",
        ch: owner.text || "",
        published: (v.publishedTimeText && v.publishedTimeText.simpleText) || "" });
    }
    for (const k in o) walk(o[k]);
  })(d);
  return out;
}
// 발행이 최근(~14일/2주)인지 — "3일 전"/"1주 전"/"2시간 전" 등 파싱
function recencyOK(text) {
  if (!text) return false;
  if (/개월|년/.test(text)) return false;
  const m = text.match(/(\d+)\s*(일|주)/);
  if (!m) return /시간|분|초|오늘|방금/.test(text);
  const n = parseInt(m[1], 10);
  return m[2] === "일" ? n <= 14 : n <= 2;
}

async function main() {
  const comps = JSON.parse(readFileSync(COMP, "utf8"));
  const have = new Set(
    comps.map((c) => (typeof c === "string" ? vidOf(c) : vidOf(c.url))).filter(Boolean));
  const cutoff = Date.now() - WINDOW_DAYS * 86400000;
  const added = [];
  const newEntries = []; // 새로 감지된 곡 — 목록 맨 앞(최신이 위)에 넣는다 (2026-09-10 민우님 지시)

  for (const a of ARTISTS) {
    let vids;
    try { vids = await feed(a.channelId); }
    catch (e) { fail(a.name, e); continue; }
    for (const v of vids) {
      if (have.has(v.id) || isInst(v.title, v.id)) continue;
      const pub = Date.parse(v.published);
      if (Number.isFinite(pub) && pub < cutoff) continue; // 오래된 카탈로그 제외
      const entry = {
        url: "https://www.youtube.com/watch?v=" + v.id,
        title: `${a.name} - ${v.title}`,
        likes: true, ...(a.detail === false ? {} : { likesTrack: true }), autoAdded: true, addedAt: localDate(),
      };
      newEntries.push(entry);
      have.add(v.id);
      added.push({ id: v.id, title: entry.title, published: (v.published || "").slice(0, 10), detail: a.detail !== false });
    }
  }

  if (newEntries.length) comps.unshift(...newEntries);

  if (added.length) {
    save(COMP, JSON.stringify(comps, null, 2) + "\n", "utf8");
    let log = [];
    if (existsSync(LOG)) { try { log = JSON.parse(readFileSync(LOG, "utf8")); } catch {} }
    log.push({ detectedAt: localDate(), items: added });
    save(LOG, JSON.stringify(log, null, 2) + "\n", "utf8");
    console.log(`[신곡감지] ${added.length}곡 추가:`);
    for (const x of added) console.log(`  + ${x.title} (${x.published}) ${x.detail ? "[상세추적]" : "[경쟁사분석만]"}`);
  } else {
    console.log(failures.length ? '[신곡감지] 일부 조회 실패 — 신곡 유무 미확인' : '[신곡감지] 새 곡 없음');
  }

  // (종이별 자동 등록 블록은 2026-09-18 민우님 지시로 삭제 — 종이별 프로젝트 데이터 전체 제거)

  // ── 로코베리 키워드 감지 — 자동 등록하지 않고 "후보"만 출력 (2026-08-19 민우님 지시: 발견되면 물어보고, 등록은 직접 준 링크로만)
  try {
    const KEYWORD = "로코베리";
    const results = await ytSearch(KEYWORD);
    const c2 = JSON.parse(readFileSync(COMP, "utf8"));
    const have2 = new Set(c2.map((c) => (typeof c === "string" ? vidOf(c) : vidOf(c.url))).filter(Boolean));
    const CAND = join(ROOT, "data", "rocoberry-candidates.json");
    let seenCand = [];
    if (existsSync(CAND)) { try { seenCand = JSON.parse(readFileSync(CAND, "utf8")); } catch {} }
    const seenIds = new Set(seenCand.map((x) => x.id));
    const found = [];
    for (const v of results) {
      if (!v.id || have2.has(v.id) || seenIds.has(v.id) || isInst(v.title, v.id)) continue;
      if (!v.title.includes(KEYWORD)) continue;   // 제목(또는 prod.)에 로코베리 포함
      if (!recencyOK(v.published)) continue;       // 최근 발행분만
      if (!/(-\s*topic|토픽)\s*$/i.test((v.ch || "").trim())) continue; // 아트트랙(Topic 채널)만 — 플레이리스트/믹스 제외
      found.push({ id: v.id, title: v.title.slice(0, 80), foundAt: localDate() });
      seenIds.add(v.id);
    }
    if (found.length) {
      save(CAND, JSON.stringify([...seenCand, ...found], null, 2) + "\n", "utf8");
      console.log(`[로코베리 후보] ${found.length}곡 발견 — 자동등록 안 함, 민우님 확인 필요:`);
      for (const x of found) console.log(`  ? ${x.title} https://www.youtube.com/watch?v=${x.id}`);
    } else { console.log("[로코베리] 새 곡 없음"); }
  } catch (e) { fail('로코베리', e); }
}

await main();
console.log(JSON.stringify({ dryRun: DRY_RUN, status: failures.length ? 'failed' : 'ok', failedScopes: failures }));
