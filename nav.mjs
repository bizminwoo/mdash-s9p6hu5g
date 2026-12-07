// 사이트 상단 탭 — 페이지를 추가하거나 이름을 바꿀 때는 여기 한 곳만 고치면 모든 페이지에 반영된다.
// 각 템플릿은 <!--__NAV__--> 자리에 navHtml(현재파일명) 결과가 들어간다.
export const TABS = [
  // 2026-11-05 민우님: 시트 '음원정산' 대체 — 곡별 제작비·회수 (데이터 data/prodcost.json, 정적 페이지)
  // 2026-12-07 민우님: 음원 대시보드 왼쪽(맨 앞)으로 옮김. prodcost.html·funds.html·ai.html 은 탭 줄이 파일 안에 직접 적혀 있으니 순서를 바꾸면 같이 고칠 것
  ["index.html", "🎵 음원 대시보드"],
  ["prodcost.html", "💿 음원 제작비 현황"],
  // 2026-10-27 민우님: AI 음원 탭 삭제 → 그 자리에 아티스트 제안 페이지 (build-case-study.mjs 가 proposal.html 생성)
  ["proposal.html", "🎤 아티스트 제안"],
  ["funds.html", "💼 자금 현황"],
  ["trending.html", "🎯 경쟁사 분석"],
  ["detail.html", "🔎 상세 추적"],
  // 마케팅 BEP 페이지는 2026-09-10 삭제됨 (민우님 지시, experiments.json 데이터는 보존).
];

export function navHtml(current) {
  return '<div id="sitetabs">' + TABS.map(([href, label]) =>
    href === current ? `<a href="#" class="on">${label}</a>` : `<a href="${href}">${label}</a>`
  ).join("") + "</div>";
}
