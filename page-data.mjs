// 페이지에 주입할 '가벼운 사본' 만들기 (2026-12-07) — 원본(data/*.json, 메모리의 db)은 절대 건드리지 않는다.
//
// 예전엔 수집 데이터 전체를 HTML 에 그대로 넣어 index.html 3.8MB, trending·detail.html 각 9.5MB 였다.
// 여기서는 "각 템플릿이 실제로 읽는 값"만 골라 새 객체로 만들어 돌려준다.
//
// ★ 템플릿을 고쳐서 더 오래된 날짜·다른 필드를 읽게 만들면 반드시 여기 범위도 같이 넓힐 것.
//   (안 넓히면 그 값이 화면에서 "—"로 나온다. 규칙 요약은 CLAUDE.md '주입 데이터 자르기 규칙' 참고)
//
// 정각 환산(estAt / mkSampler.at)은 목표 시각 앞뒤 150분 안의 표본만 쓴다 →
// 어떤 날짜 d 의 값을 계산하려면 d-1, d, d+1 세 날의 표본이 있으면 원본과 결과가 똑같다.

const DAY = 86400000;
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const pick = (o, keys) => { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; };

// stats 를 필요한 곡·필드만 남긴 사본으로
function slimStats(stats, idSet, fields) {
  const out = {};
  for (const [id, s] of Object.entries(stats || {})) {
    if (!idSet.has(id) || !s) continue;
    out[id] = pick(s, fields);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 🎵 내 음원 대시보드 (dashboard.template.html)
//   - snapshots: 전 기간 사용(월별·전체 기간 그래프·수익) → 날짜는 전부 유지, 목록에 있는 곡의 views·likes 만.
//   - hourly: 아래 세 경우에 해당하는 날짜만 유지 (곡 = 마케팅·정리 전(pending) 아닌 곡. 템플릿의 ids 와 같은 기준)
//       ① 최근 구간(모든 곡): 오늘·어제 시간대 그래프, 오늘 현재까지/어제 동시간, 오늘 예상(최근 7일 소진율), 오늘 12시 정산분
//       ② 신곡 비교 시간별(곡별): 발매일 −1일 ~ +15일 (발매 후 2주 창 + 앞뒤 여유)
//       ③ 광고 끝난 다음 날의 비교선(곡별): '광고 없던 가장 최근 날' ±1일
//     날짜 키 자체는 전부 남긴다(빈 칸으로) — 템플릿이 날짜 목록의 순서·개수로 '어제', '최근 7일'을 고르기 때문.
//   - hourlyMin: 작아서 그대로.
export function slimDashboard(db) {
  const songs = db.songs || {};
  const songIds = new Set(Object.keys(songs));
  const ids = Object.keys(songs).filter((id) => !songs[id].marketing && !songs[id].pending);

  const snapshots = (db.snapshots || []).map((s) => ({ ...s, stats: slimStats(s.stats, songIds, ["views", "likes"]) }));
  const out = { ...db, snapshots };
  if (db.current) out.current = { ...db.current, stats: slimStats(db.current.stats, songIds, ["views", "likes"]) };

  const H = db.hourly || {};
  const dayKeys = Object.keys(H).sort();
  if (!dayKeys.length) return out;
  const lastKey = dayKeys[dayKeys.length - 1];
  const sorted = [...(db.snapshots || [])].sort(byDate);
  const latestDate = sorted.length ? sorted[sorted.length - 1].date : lastKey;

  // ① 최근 구간: 시간별 기록이 있는 마지막 8일(오늘 + 지난 7일) 과 스냅샷 기준 어제, 그 하루 전부터 전부
  const need = [...dayKeys.slice(-8), latestDate, addDays(latestDate, -1)].sort();
  const cutoff = addDays(need[0], -1);

  // ②③ 곡별로 더 남길 날짜 구간 [from, to]
  const ranges = {};
  const addRange = (id, from, to) => (ranges[id] = ranges[id] || []).push([from, to]);
  for (const id of ids) {
    const g = songs[id];
    if (g.release) addRange(id, addDays(g.release, -1), addDays(g.release, 15));
    if (g.adFrom) {
      const adDay = (d) => d >= g.adFrom && (!g.adTo || d <= g.adTo);
      const before = dayKeys.filter((d) => d < lastKey && !adDay(d) && (!g.release || d > g.release)).pop();
      if (before) addRange(id, addDays(before, -1), addDays(before, 1));
    }
  }
  const inRange = (id, d) => { const r = ranges[id]; if (!r) return false; for (const [a, b] of r) if (d >= a && d <= b) return true; return false; };

  const hourly = {};
  for (const d of dayKeys) {
    const recent = d >= cutoff;
    const keepIds = recent ? ids : ids.filter((id) => inRange(id, d));
    const day = {};
    if (recent || keepIds.length) {
      for (const hh of Object.keys(H[d])) {
        const src = H[d][hh] || {}, row = {};
        for (const id of keepIds) if (src[id] != null) row[id] = src[id];
        // 최근 구간은 빈 시간 칸도 남긴다(템플릿이 "12시 칸이 있는지"로 판단하는 곳이 있음). 옛 날짜의 빈 칸은 버린다.
        if (recent || Object.keys(row).length) day[hh] = row;
      }
    }
    hourly[d] = day;
  }
  out.hourly = hourly;
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 🎯 경쟁사 분석 (trending.template.html)
//   - snapshots: 표가 최근 10일(오늘 포함)만 보여 줌 → 오늘−9일 이후 + 마지막 2개 스냅샷. views·likes 만.
//   - chartDates: 어제 순위(순위 변동 표시)만.
//   - hourlyViews: 그룹(트윗엔터) 곡의 오늘·어제 시간별만 → 오늘−2일 이후, 그룹 곡만.
//   - hourlyLikes·hourlyComments: 이 페이지에선 안 씀(상세 추적 탭으로 이동) → 주입 안 함.
export function slimTrending(db) {
  const videos = db.videos || {};
  const idSet = new Set([...Object.keys(videos), ...((db.chartCurrent && db.chartCurrent.entries) || []).map((e) => e.id)]);
  const sorted = [...(db.snapshots || [])].sort(byDate);
  const out = { videos, chartCurrent: db.chartCurrent ?? null, snapshots: [], chartDates: {}, hourlyViews: {}, hourlyViewsMin: {} };
  for (const k of ["chartFetchedAt", "chartSource"]) if (db[k] !== undefined) out[k] = db[k];
  if (db.current) out.current = { ...db.current, stats: slimStats(db.current.stats, idSet, ["views", "likes"]) };
  if (!sorted.length) return out;
  const today = sorted[sorted.length - 1].date;
  const from = addDays(today, -9);
  out.snapshots = sorted.filter((s, i) => s.date >= from || i >= sorted.length - 2)
    .map((s) => ({ date: s.date, stats: slimStats(s.stats, idSet, ["views", "likes"]) }));
  const ydate = addDays(today, -1);
  if (db.chartDates && db.chartDates[ydate]) out.chartDates[ydate] = db.chartDates[ydate];
  const groupIds = Object.keys(videos).filter((id) => videos[id].group);
  const hFrom = addDays(today, -2);
  for (const d of Object.keys(db.hourlyViews || {}).sort()) {
    if (d < hFrom) continue;
    const day = {};
    for (const hh of Object.keys(db.hourlyViews[d])) {
      const src = db.hourlyViews[d][hh] || {}, row = {};
      for (const id of groupIds) if (src[id] != null) row[id] = src[id];
      if (Object.keys(row).length) day[hh] = row;
    }
    out.hourlyViews[d] = day;
    if (db.hourlyViewsMin && db.hourlyViewsMin[d]) out.hourlyViewsMin[d] = db.hourlyViewsMin[d];
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 🔎 상세 추적 (detail.template.html)
//   - 상세추적(likesTrack) 곡만 보여 주지만 그 곡은 전 기간을 다 쓴다(전체 시간대 흐름·일자별 표)
//     → 날짜는 줄이지 않고 "상세추적 곡이 아닌 곡"의 값만 뺀다.
//   - 날짜 키는 전부 남긴다(템플릿이 날짜 목록으로 '오늘·어제'를 고르고 전체 흐름의 가로축을 만든다).
export function slimDetail(db) {
  const videos = db.videos || {};
  const ids = Object.keys(videos).filter((id) => videos[id].likesTrack);
  const idSet = new Set(ids);
  const out = { videos: Object.fromEntries(ids.map((id) => [id, videos[id]])) };
  out.snapshots = (db.snapshots || []).map((s) => ({ date: s.date, stats: slimStats(s.stats, idSet, ["views"]) }));
  if (db.current) out.current = { ...db.current, stats: slimStats(db.current.stats, idSet, ["views", "likes", "comments"]) };
  for (const k of ["hourlyViews", "hourlyLikes", "hourlyComments"]) {
    const src = db[k] || {}, dst = {};
    for (const d of Object.keys(src)) {
      const day = {};
      for (const hh of Object.keys(src[d])) {
        const row = {};
        for (const id of ids) if (src[d][hh] && src[d][hh][id] != null) row[id] = src[d][hh][id];
        if (Object.keys(row).length) day[hh] = row;
      }
      dst[d] = day;
    }
    out[k] = dst;
    out[k + "Min"] = db[k + "Min"] || {};
  }
  return out;
}
