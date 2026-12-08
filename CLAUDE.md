# 음원 스트리밍 대시보드

유튜브(뮤직) 곡별 스트리밍을 매시간 수집해 GitHub Pages로 배포하는 대시보드.
사용자는 음원사업자이며, 발매곡·경쟁사 곡의 하루/시간 단위 스트리밍 추이를 본다.

- 공개 URL: https://bizminwoo.github.io/mdash-s9p6hu5g/ (noindex)
- 이 저장소 = 수집 파이프라인 + 데이터 + 정적 페이지 전부. push 하면 곧 배포다.
- 이 문서는 2026-12-07 에 실제 코드와 대조해 다시 썼다. "미확인"이라고 적힌 곳은 확인하지 못한 것이다.

## 구조

```
fetch.mjs              내 곡+마케팅 수집 → data/snapshots.json → index.html 생성
                       (AI 음원 수집·ai.html 생성은 2026-12-07 중단 — 아래 '보류/주의')
fetch-trending.mjs     인기급상승 차트 + 경쟁사 수집 → data/trending.json → trending.html + detail.html 생성
page-data.mjs          페이지에 넣을 '가벼운 사본' 만들기 (아래 '주입 데이터 자르기 규칙')
safe-io.mjs            데이터 파일 안전 저장(임시 파일→이름 바꾸기) / 깨진 JSON 은 덮어쓰지 않고 중단
nav.mjs                상단 탭 목록 한 곳 관리 → 템플릿의 <!--__NAV__--> 자리에 주입
dashboard.template.html  index.html 템플릿 (/*__DATA__*/ null 자리에 JSON 주입)
trending.template.html   trending.html(🎯 경쟁사 분석) 템플릿
detail.template.html     detail.html(🔎 상세 추적 — likesTrack 곡의 시간·일 단위 스트리밍/좋아요/댓글) 템플릿
detect-releases.mjs    경쟁사 아티스트 신곡 자동 감지 → competitors.json 에 추가 + data/new-releases.json 에 기록
                       (어디서 주기적으로 도는지는 미확인. 공덕 PC에 'ReleaseWatch' 예약 작업이 있으나 연결 여부 미확인.
                        GitHub Actions 워크플로에서는 돌지 않는다)
build-case-study.mjs   미팅용 사례 페이지(case-a-p3x8v2/, case-b-r7m4k1/)와 proposal.html(🎤 아티스트 제안) 생성 — 가명 표기
build-partner-share.mjs  거래처 공유용 곡별 페이지(wjh-stream-k7q2m9/, chs-stream-r4t8wz/) 생성
build-rayvex-share.mjs   레이벡스 공유 페이지(share-rayvex/, git 무시) 생성
fetch-spotify.mjs      스포티파이 인기도 수집(보류 — 어디서도 실행하지 않음). data/spotify.json 도 남아만 있다
test-recent-day-ads.mjs  '최근 하루 광고 차감 검증' 셀 로직 테스트 — `node --test test-recent-day-ads.mjs`

songs.json             내 곡 목록 (필드 설명 아래)
ai-songs.json          AI 음원 목록 (수집 중단, 파일만 보존)
competitors.json       경쟁사 곡 (필드 설명 아래)
marketing.json         마케팅 참고 트랙 {url, title, start, hidden} — 수익/합계 미포함
experiments.json       구보(구독보장) 캠페인 기록 — 이걸 쓰던 bep.html(마케팅 BEP 페이지)은 2026-09-10 삭제됨. 데이터만 보존
likes-purchases.json   좋아요 구매 이력 {영상id: [{at: 반영 완료일, from: 주문 접수일, n: 수량}]} — 그래프의 노란 표시·일자별 표 색칠용.
                       fetch.mjs 가 C:/snshelper-bot/likes_purchased.json(구매봇 장부)이 있는 PC에서 새 기록을 합쳐 넣는다
ad-command.json        구글 광고 자동 집행 명령 목록 (ad-script.js.txt 가 읽는다)
ad-script.js.txt       구글 애즈 스크립트(자동 신곡 광고) 원본 — 구글 애즈 화면에 붙여 넣어 쓰는 코드
AD-VERIFICATION.md     2026-09-29 '이별행동' 최근 하루 광고 차감 검증 기록
data/                  수집 데이터 (git으로 관리됨 — 지우면 안 됨)
  snapshots.json         내 곡: songs / snapshots(날짜별) / current / hourly / hourlyMin
  trending.json          경쟁사: videos / snapshots / chartDates / chartCurrent / current / hourlyViews·Likes·Comments(+Min)
                         / chartFetchedAt·chartSource(차트를 실제로 얻은 시각·경로, 2026-12-07 추가)
  ai-snapshots.json      AI 음원 (수집 중단, 보존)
  recent-day-ad-verification.json  최근 하루 광고 차감 검증 자료 (index 의 해당 셀 전용)
  new-releases.json      detect-releases.mjs 의 신곡 감지 기록
  prodcost.json          음원 제작비 현황 데이터 (prodcost.html 이 읽음)
  spotify.json           (보류)
index.html / trending.html / detail.html   수집 때마다 다시 만들어지는 페이지
ai.html                마지막으로 만들어진 채 남아 있는 파일 (탭에는 없음, 더 갱신 안 됨)
prodcost.html          💿 음원 제작비 현황 — 정적 페이지 (data/prodcost.json)
proposal.html          🎤 아티스트 제안 — build-case-study.mjs 가 생성
funds.html             💼 자금 현황 (별도 문서에서 생성됨 — 자금 데이터 갱신은 사용자만)
.github/workflows/hourly-collect.yml   GitHub Actions 백업 수집 워크플로
```

리포 밖: `C:\Users\이민우\.gads\collect-ad-views.mjs` — 구글 애즈 광고 조회수를 받아 songs.json 의 날짜별 광고 값을
채우고 커밋·push 한다(공덕 PC 예약 작업 `GadsAdViewsHourly`, 매시 06분).

곡 추가/삭제 = 해당 json 수정 후 push. 다음 수집 때 자동 반영, 줄을 지우면 목록에서 빠진다(쌓인 수치는 data 에 남는다).
경쟁사 곡은 **아트트랙(Topic 채널 음원 영상) 기준** — MV/공식오디오 아님. 못 찾으면 등록하지 말 것.

### songs.json 필드

| 필드 | 뜻 |
|---|---|
| url, title | 유튜브 링크, 표시 이름 |
| share | 수익 지분 (1=100%, 0.5=공동제작, 0=선급곡 — 스트리밍 합계에는 100% 넣고 수익에서만 뺌) |
| release | 발매일 — 발매 타임라인·신곡 비교의 기준점 |
| dist | 유통사 (단가·입금월 계산에 사용) |
| distBefore | {until, dist} — 그날까지는 이전 유통사로 정산 |
| recv | 유통사에서 실제로 받는 비율 (없으면 share) |
| payout | 내가 아티스트에게 정산해 줘야 하는 몫 — 수익에서만 차감 |
| payee | 정산받는 아티스트 이름 |
| pending | true = 인접권 정리 전 — 맨 아래 별도 칸에서 추적만, 합계·수익 제외 |
| pendingUntil | 그 날짜까지만 합계·수익 제외 (인수 완료 시점) |
| pinUntil | 그 날짜까지 목록 맨 위 고정 |
| bottom | true = 목록 맨 아래 고정 |
| hidden | true = 수집은 계속, 화면·합계·수익에서 모두 뺌 |
| adViews | true = 광고 조회 곡 — 모든 합계에서 제외 (현재 쓰는 곡 없음) |
| adFrom, adTo | 광고 집행 기간 — 그 날짜들은 합계·수익에서 통째로 제외. adTo 없으면 진행 중 |
| adViewsByDay | {날짜: 광고조회수} — 그날 증가분에서 이만큼만 빼고 합계·수익에 넣음 (부분 차감) |
| adImprByDay, adTrueviewByDay | {날짜: 광고 노출 / TrueView} — 화면의 '총/광고/실제' 구분 표시 전용. 합계·수익 계산엔 안 씀 |
| adShade | [[시작,끝],...] — 곡별 상세 그래프의 광고 음영 표시 전용 |
| adVerificationPending | true = '최근 하루' 셀을 검증된 광고 자료가 있을 때만 차감해 보여 줌 (현재 쓰는 곡 없음) |

### competitors.json 필드

url, title / likes(일 단위 좋아요만) / likesTrack(시간·일 단위 상세 추적 → detail.html) / group(iron·insta = 트윗엔터 표,
test = '-레이벡스 음원-' 표) / hourly(시간별 좋아요·댓글도 기록) / addedAt(추가일 — 상세 추적 정렬) /
autoAdded(detect-releases 가 자동 추가) / pinTop, hourlySince(공유 페이지 생성 스크립트용 — 수집 스크립트는 안 읽음).

## 수집

확인된 사실 (2026-12-07 기준):

- **매시 정각 수집**: 커밋 `manual update`(작성자 bizminwoo)가 매시 00분에 올라온다. 조회수·좋아요 수집 + 페이지 생성.
  **공덕 PC(DESKTOP-SRUC5N7)에는 `MusicDashboard-*` 예약 작업이 없다.** 다른 PC('rayvex-pc', `C:\Users\PC`)에서
  도는 것으로 보이나 **미확인**이다. 예전 문서에는 "리포 밖 `C:\Users\PC\music-dashboard\run.bat` 를 vbs 로 창 없이 실행
  (pull→수집→push), 작업 스케줄러 MusicDashboard-Daily(매시 00분)·MusicDashboard-Watchdog(05분부터 10분 간격)"이라고
  적혀 있었다 — 지금도 그대로인지는 그 PC에서 확인해야 한다.
- **GitHub Actions** (hourly-collect.yml, cron `5,25,45 * * * *`): 백업. GitHub 스로틀링으로 실제로는 몇 시간에 1회 돈다.
  조회수·좋아요 = Data API(시크릿 `YT_API_KEY`). 커밋 메시지 `auto update`.
- **광고 조회수 반영**: 공덕 PC `GadsAdViewsHourly`(매시 06분) → songs.json 수정·커밋·push.
- **차트**: 원래 차트 API(charts.youtube.com)는 2026-11-20 무렵부터 403 으로 막혀 있고, 실패하면 kworb 표로 대신 받는다.
  실제로 얻은 시각·경로는 data/trending.json 의 `chartFetchedAt`·`chartSource`("youtube"|"kworb")에 남고,
  경쟁사 분석 페이지 상단에 "차트 갱신: 날짜 시각 (경로)"로 보인다. 3시간 넘게 갱신이 없으면 ⚠ 표시.

수집 창(cmd)이 화면에 뜨면 안 됨 — 사용자가 닫으면 0xC000013A 로 죽는다(2026-09-17 17:00 사고). 항상 vbs 래퍼로 실행할 것.

화면만 다시 만들기(수집 없음): `node fetch.mjs --render` , `node fetch-trending.mjs --render`.
직접 수집: `node fetch.mjs && node fetch-trending.mjs` (환경변수 YT_API_KEY 있으면 Data API, 없으면 yt-dlp/내부 API).

### 수집 안전장치 (2026-12-07)

- 데이터 파일은 `<이름>.tmp` 에 다 쓴 뒤 이름을 바꿔 끼운다(safe-io.mjs). 쓰는 중 꺼져도 JSON 이 반쯤 잘리지 않는다. `*.tmp` 는 git 무시.
- 읽을 때 JSON 이 깨져 있으면 **덮어쓰지 않고 오류로 끝난다**. 복구: `git checkout HEAD -- data/<파일>` 후 다시 실행.
- **워크플로 개선은 아직 반영되지 않았다**: job 시간제한(timeout-minutes), "이번 시간 칸이 이미 있으면 수집 건너뛰기",
  push 전 data/*.json 검증을 넣은 새 hourly-collect.yml 을 만들었지만, 공덕 PC의 git 인증(OAuth 앱)에 `workflow` 권한이
  없어 push 가 거절됐다. 민우님이 권한을 추가하거나(`gh auth refresh -h github.com -s workflow`) GitHub 웹에서 직접
  고쳐야 한다. 그때까지 Actions 는 예전처럼 칸이 차 있어도 현재값만 바뀐 채 커밋한다.

## 데이터 모델 (핵심 규칙)

- **날짜별 스냅샷** = 그날 첫 수집값으로 고정, 재수집해도 안 덮음 (신규 곡 기준값만 추가).
  하루 스트리밍 = 다음날 스냅샷 − 그날 스냅샷. `locked: true` 스냅샷은 절대 수정 금지 (실측 보정값).
- **시간별 칸** (`hourly[날짜][시]`) = **그 시간의 첫 수집만 기록(write-once)** — 백업 수집이 늦게 와도 안 덮음.
  수집된 "분"을 `hourlyMin`에 함께 기록한다. **시간별 기록은 지우지 않고 계속 쌓는다**(2026-08-30 지시).
- **정각 환산(estAt)**: 화면의 모든 시간 단위 수치는 수집 시각과 무관하게 **정각(H:00) 값으로 비례 환산**해서
  표시한다 (사용자 강한 요구사항 — "16:40에 수집돼도 16시 데이터로"). 템플릿의 estAt()/mkSampler() 참조.
  150분 넘는 수집 공백은 보간하지 않음(null).
- **합계는 지분 반영**: 요약 카드·전체 합계 행·전체 합계 그래프는 곡별 조회수 × share 로 더한다
  (공동제작 50% 곡은 절반만). 단 **share 0(선급곡)은 스트리밍 합계에 100% 반영** — 수익에서만 빠진다.
  곡별 칸의 숫자는 유튜브 실측 그대로라, 곡별 값을 단순 합산한 것보다 전체 합계가 작다 (템플릿의 wOf()).
- **합계·수익에서 빼는 것** (템플릿 exSumOn / adCut):
  - `pending`, `pendingUntil` 이전 날짜, `adViews` 곡.
  - 광고 기간 `adFrom`~`adTo` 의 날짜는 통째로 제외. **adTo 당일(= 광고 종료 다음 날)까지 제외되는 것은 의도된 동작**
    (2026-12-07 민우님 확인) — 바꾸지 말 것.
  - `adViewsByDay` 가 있는 날은 그 값만큼만 차감.
  - **`hidden` 곡(현재 3곡)은 화면뿐 아니라 합계·수익에서도 빠진다 — 의도된 동작**(2026-12-07 민우님 확인). 수집은 계속된다.

### 수익 계산 (dashboard.template.html 의 실제 계산)

- **단가(스트림당, 템플릿 DIST_RATE)**: 지니 6.30원 · CJ 5.75원 · 쿼터 5.3원 · 다날 6.7원 · 지니(승률) 6.30원 · 그 외(기본) 6.0원.
  단 **지니(승률)은 수익(카드·예상 수익)에서 0원으로 계산**하고 유통사별 정산표에만 참고로 보인다(NO_REVENUE_DISTS).
- **곡의 수익 몫** = share × (1 − payout).
- **예상 월 수익** = (이번 달 1일~어제 실측 누적 + 남은 날수 × 하루 예상치) × 단가 × 몫.
  하루 예상치 = **최근 3일 중앙값 · 최근 7일 평균 · 이번 달 평균 중 가장 낮은 값**(보수적, 2026-10-19).
  제외일(광고·보류)은 실측·평균 계산에서 빠진다.
- **이번 달 실측 수익** = 이번 달 1일~어제 확정 스트리밍 × 단가 × 몫.
- **오늘 예상(추정)** = 오늘 지금까지(00시→N시 정각) + 남은 시간 예상분.
  남은 시간 예상분 = 그 곡의 최근 하루 평균(큰 곡 = 3일 평균 1,000회 이상이면 3일, 작은 곡은 2일; 최근 7일 중 제외일은 뺌)
  × (1 − 이 시각까지 평소 비율) × 오늘 속도 보정. '이 시각까지 평소 비율'은 최근 7일 전체 합계 곡선을 기본으로 하고
  곡 자신의 비율을 섞는다(작은 곡일수록 전체 곡선 쪽으로). 속도 보정은 0.33~3배로 제한.
- **유통사별 추정 정산**: 입금월 = 서비스월 + 지연(지니·지니(승률) 2개월, CJ 4개월, 그 외 3개월). 실제 정산서가 온 달은
  템플릿의 DIST_ACTUAL / DIST_ACTUAL_ADV / DIST_ACTUAL_PAY 에 넣은 확정액을 쓴다.

### 주입 데이터 자르기 규칙 (page-data.mjs, 2026-12-07)

수집 데이터 전체를 HTML 에 넣으면 페이지가 수 MB 가 된다(예전 index 3.8MB, trending·detail 각 9.5MB).
그래서 **HTML 에 넣을 때만** 화면이 실제로 쓰는 부분만 남긴 사본을 만든다. **data/ 파일은 절대 줄이지 않는다.**

- index.html (slimDashboard)
  - snapshots: 날짜는 전부(월별·전체 기간 그래프·수익에 필요). 목록에 있는 곡의 views·likes 만.
  - hourly: 날짜 키는 전부 남기되 값은 다음만 — ① 시간별 기록이 있는 마지막 8일과 그 하루 전부터(모든 곡: 오늘·어제 시간대
    그래프, 오늘 현재까지/어제 동시간, 오늘 예상의 최근 7일, 오늘 12시 정산분) ② 곡별 발매일 −1일~+15일(신곡 비교 시간별)
    ③ 광고가 있는 곡의 '광고 없던 가장 최근 날' ±1일(광고 끝난 다음 날의 비교선). 마케팅·pending 곡의 시간별 값은 안 넣는다.
- trending.html (slimTrending): snapshots 는 최근 10일분 + 마지막 2개, chartDates 는 어제 것만,
  hourlyViews 는 그룹(트윗엔터) 곡의 최근 3일만. 좋아요·댓글 시간별은 안 넣는다(상세 추적 탭 전용).
- detail.html (slimDetail): likesTrack 곡만, 기간은 전부(전체 시간대 흐름·일자별 표가 전 기간을 쓴다).

**템플릿을 고쳐 더 오래된 날짜나 다른 필드를 읽게 만들면 page-data.mjs 의 범위도 같이 넓혀야 한다**(안 넓히면 "—"로 나온다).
정각 환산은 목표 시각 앞뒤 150분 안의 표본만 쓰므로, 어떤 날짜 값을 쓰려면 그날과 앞뒤 하루씩이 있어야 한다.
2026-12-07 에 수정 전·후 페이지를 헤드리스 크롬으로 열어 화면 글자와 모든 차트 데이터가 같은지 확인했다.

## 탭 순서·음원 제작비 현황 (2026-12-07)

- **탭 순서**: 💿 음원 제작비 현황 → 🎵 음원 대시보드 → 🎤 아티스트 제안 → 💼 자금 현황 → 🎯 경쟁사 분석 → 🔎 상세 추적 (nav.mjs 의 TABS).
  prodcost.html·funds.html·ai.html 은 탭 줄이 파일 안에 직접 적혀 있어, 순서를 바꾸면 이 세 파일도 같이 고쳐야 한다(funds.html 은 탭 줄만).
- **data/prodcost.json 곡 필드**(기존 곡·아티스트·유통사·수수료·지분·발매일·costs·monthly·순서·예정·선급·메모 외에 추가된 것):
  - `구분`: "제작"(① 직접 제작한 곡) / "인접권·마케팅"(② 인접권을 샀거나 제작비 없이 마케팅비만 쓴 곡) / "예정"(③ 발매 예정, 기본 접힘) /
    "빈자리"(곡·가수 미정인 빈 줄 — 기본 숨김, '빈 자리 줄 보기'로 표시). 새 곡을 넣을 때 같이 적는다. 발매되면 `예정`을 지우고 구분을 바꾼다.
  - `정산시작`: "YYYY-MM" — 그 서비스월부터 내 정산 대상(인접권 인수·유통사 이전 곡). 그 전 달은 '보유 전'. `정산시작근거`에 근거를 적는다.
  - `미정산`: true — 유통사에서 아직 정산을 못 받은 곡. 입금월이 지난 칸이 '?' 대신 '미정산'으로 나온다. 정산이 들어오면 지운다.
  - `정산추적안함`: true — 정산을 챙기지 않기로 한 곡(블린 3곡). 칸에 표시를 띄우지 않는다.
- **월 칸 판정**(prodcost.html 의 cellState): 발매 전·보유 전 = 옅은 빗금 / 입금월(서비스월 + 유통사 개월)이 **이번 달이거나 그 뒤** = 대기(옅은 점) /
  입금월이 **지난 달 이전**인데 기록 없음 = 확인 필요(주황 ?). 단 입금월이 이번 달이어도 같은 유통사의 다른 곡에 그 달 금액이 이미 들어와 있으면
  (정산서가 나온 것) 기록 없는 칸은 확인 필요로 본다.
- 합계(타일·전체 합계·손익·그래프)는 접힌 묶음·빈 자리 줄과 상관없이 전체 줄로 계산하되, **삭제(숨김)한 줄만 뺀다**. 금액(costs·monthly·advances)은 근거 없이 바꾸지 않는다.
- **2026-12-07 추가 필드·기능** (민우님 승인):
  - `숨김`: true (+`숨김사유`) — 줄 삭제. 줄을 json 에서 지우지 말고 이 표시만 한다. 표·소계·합계·타일·그래프에서 빠지고 '삭제한 줄 보기'로 흐리게 보인다(되살리기 가능).
    화면의 '🗑 이 줄 삭제'는 Supabase prodcost_edits.fields 의 `"숨김": true/false` 로 저장되며 json 값보다 우선한다(테이블 구조는 그대로).
  - `키`: 곡 열쇠를 고정하는 값. 있으면 `아티스트|곡|발매일` 대신 이것이 열쇠다 — 가수·곡명·발매일을 바꿀 때 예전 열쇠를 여기에 남기면 저장된 수정값·삭제·입금 상태가 안 떨어진다.
  - `캘린더uid`·`캘린더제목`(·`캘린더없음`·`캘린더예외`): 발매 예정 줄은 구글 캘린더 기준이다. 공덕 PC 의
    `C:\Users\이민우\scripts\release-calendar\cal-to-prodcost.mjs` 가 오늘 이후 발매 일정마다 예정 줄을 만들거나 갱신하고, 캘린더에 없는 예정·빈 자리 줄은 숨기며
    (costs·정산이 있으면 숨기지 않고 알림), 발매일이 지나면 `예정`을 지우고 구분을 바꾼다. 금액은 건드리지 않는다. `--dry-run` 지원, 바뀐 게 없으면 출력 없음.
    캘린더와 무관하게 남겨야 하는 예정 줄은 `"캘린더예외": true` 를 넣는다(안 넣으면 다음 실행 때 숨겨진다). 캘린더 읽기·발매 판정·유통사·지분 추정은
    같은 폴더 cal-releases.mjs 의 함수를 그대로 가져다 쓴다(그 파일 맨 끝의 `main().catch(` 줄을 기준으로 사본을 만듦).
  - **our label 규칙표**(cal-to-prodcost.mjs 의 OL_RULES, 12/7 민우님): 캘린더 일정 제목·가수에 ssf/최한솔 → 받는 분 ssf soundz 50%(표 지분 50%) ·
    윤코기/카디코기/윤정재 → 윤정재 30%(표 지분 70%) · 권재학 → 권재학 30%(표 지분 70%). 표의 `지분`은 '수익에서 내 몫'이고, 대시보드 songs.json 의 share(받는 금액 기준)와 다르다.
    **제작비(costs)는 민우님이 쓴 돈 100% 그대로 넣는다 — our label 비율로 나누지 않는다.** (예전 '공동제작 — 절반만 반영' 곡은 실제로 돈을 반반 낸 곡이라 절반이 맞다.)
    같은 스크립트가 our label(Supabase ourlabel 의 songs 표)에도 규칙표에 걸린 2026-12-07 이후 일정 중 곡명이 확정된 것만 등록한다(중복이면 빈 발매일·유통사·유튜브 주소만 채움,
    기존 줄의 비율·곡명·가수는 안 바꿈, 인접권 구매 곡·그 전 발매곡은 안 넣음). `--skip-ourlabel` 로 끌 수 있다.
  - costs 항목의 `지급`: "완료" | "미지급" | "예정" (없으면 미확인), `지급일`: "YYYY-MM-DD", `지급메모`: 근거. 화면에서 바꾼 값은 prodcost_edits.fields 의
    `"지급": { "항목명|금액|순번": { 상태, 일자 } }` 로 저장돼 json 보다 우선한다 — **costs 의 항목명·금액을 바꾸면 그 항목에 저장된 입금 상태가 떨어진다**.
    항목명에 마케팅·광고·좋아요가 들어간 광고성 지출과 0원 이하(차감) 항목은 입금 추적에서 뺀다. 근거 없이 '완료'를 넣지 않는다.
- **화면 제작비 입력(2026-12-08)**: 곡 상세 '💸 제작비 입력'은 prodcost_edits.fields 의 `"costs": [{항목, 금액, 지급?, 지급일?, (예전 항목의 메모·지급메모·개수)}]` 로 저장되고, 있으면 json costs 대신 쓴다.
  단 json costs 중 항목명에 마케팅·광고·좋아요가 들어간 자동 항목은 항상 json 값 그대로 더한다(입력 대상 아님). 저장 때 입금 상태는 costs 안에 적고 fields.`지급` 은 지우며,
  이후 항목 단추로 바꾼 입금 상태도 fields.costs 의 그 항목에 적는다. 항목 단추 창에서 금액을 바꾸면(fields.costs 가 없던 곡도)
  광고 외 항목을 메모·상태째 fields.costs 로 복사해 저장한다(금액이 그대로면 예전처럼 fields.지급). '원래 값으로 되돌리기' = fields.costs 삭제. **fields.costs 가 있는 곡은 json costs(광고 외)를 고쳐도 화면에 안 나온다.**
- 곡 정보 수정 기능(Supabase prodcost_edits)의 곡 열쇠는 `아티스트|곡|발매일` 이다 — json 에서 이 세 값을 바꾸면 그 곡에 저장된 수정값이 떨어져 나간다
  (2026-12-07 현재 수정값은 1건: `유이설||2026-12-25` 의 곡명 — 이 줄은 json 에 `키`로 같은 열쇠를 남겨 두었다). 바꿔야 하면 위의 `키`를 쓴다.

## push 규칙

여러 주체(Actions 봇, 정각 수집 PC, 광고 조회수 수집, 다른 세션)가 같은 repo에 push한다. **커밋 전 반드시
`git pull --rebase -X theirs`**, 실패 시 `git rebase --abort` 후 재시도. push만 하고 pull 안 하면
non-fast-forward로 조용히 실패해 웹이 몇 시간씩 멈춘 사고가 있었다.

- `git add -A` 쓰지 말고 바꾼 파일만 골라서 add 한다. 공덕 PC 작업 폴더에는 일부러 커밋하지 않은 변경
  (case-a-p3x8v2/index.html, case-b-r7m4k1/index.html, proposal.html)이 있을 수 있다.
  `git pull --rebase --autostash` 가 충돌하면 그 파일들이 staged 상태로 남아 다음 커밋에 딸려 들어간다(2026-12-07 실제로 한 번 발생, 즉시 되돌림).
- 매시 58~03분(정각 수집), 05~07분(광고 조회수 반영), 11~13분에는 커밋·push 를 피한다.
- `.github/workflows/` 아래 파일은 `workflow` 권한이 있는 인증으로만 push 할 수 있다.

## 보류/주의

- **AI 음원 대시보드**: 2026-12-07 민우님 지시로 수집·ai.html 생성 중단. fetch.mjs 의 `// await buildAi(renderOnly, tpl);`
  한 줄 주석만 풀면 다시 켜진다. buildAi 함수, ai-songs.json, data/ai-snapshots.json, ai.html 은 남겨 두었다. 탭(nav.mjs)에는 없다.
- **스포티파이 인기도**: 사용자가 안 쓰기로 함 — UI·워크플로·페이지 주입에서 모두 제거됨.
  fetch-spotify.mjs 와 data/spotify.json 만 남아 있다 (스포티파이 정책상 앱 소유 계정에 프리미엄 필요했음).
  재개하려면: 프리미엄 계정으로 시크릿 2개 등록 + 워크플로에 실행 추가 + 템플릿에 컬럼·주입 복원.
- **funds.html(자금 현황)**: 법인 자금 문서. 갱신은 사용자가 직접 한다 — Claude가 자금 데이터를
  임의로 재생성·게시하지 말 것.
- 대시보드 UI 변경 시 템플릿은 이 저장소 것이 원본.
- 메인 대시보드 표기 규칙(2026-12-07): 마지막 두 일별 스냅샷의 차이는 어디서나 **"어제 하루 …"**라고 부른다("최근 하루" 안 씀).
  금액은 **요약 카드 = 만원(정수), 표 안 = 원(천 단위 쉼표)**. '≈' 는 합계에 안 들어가는 참고 추정액·예상 횟수에만 붙인다.
  긴 설명 글은 <details class="notefold"> 로 접어 둔다('설명 보기').
- 사용자 선호: 일자별 매트릭스가 핵심 뷰, 시간 단위 정각 기준 표시, small multiples(곡별 자기 스케일),
  화면 배치 바꿀 땐 반드시 먼저 물어볼 것 (패널 위치에 민감).
