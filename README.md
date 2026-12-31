# 가감 웹 v9 (가감공인중개사사무소)

## v9.1 추가 기능 (2026-12-31) — 매물 사진 최대 20장 업로드 · 손님 사진 갤러리 · A4 인쇄/PDF 저장

- **`report-maker.html` — 매물별 사진 섹션 (매물당 최대 20장)**
  - 버튼 분리: **`📷 사진 찍기`**(`<input type=file accept=image/* capture=environment>`) · **`🖼️ 앨범 추가`**(`accept=image/* multiple`) — 손님이 원하는 '카메라/앨범 따로' 방식 그대로.
  - 카운트 배지 **`N / 20장`**(20장이 되면 `is-full` + 두 버튼 비활성). 22장을 고르면 20장만 담고 "2장은 빼고 담았어요" 안내.
  - 업로드 전 Canvas 압축: 긴 변 최대 **1200px** · JPEG 품질 **0.78** · `createImageBitmap({imageOrientation:"from-image"})` → 미지원 시 `<img>` 폴백(폰 세로 사진 EXIF 회전 반영).
  - 썸네일 그리드: #1에 **`대표`** 배지 · 각 칸에 `←` `→` 순서 바꾸기 · `×` 삭제(버튼 높이 44px) · 진행 표시 **`2 / 8 올리는 중...`**.
  - 대표 PIN은 **사진 섹션 안 입력칸**에서 탭당 한 번만 (`sessionStorage: gagam-report-photo-pin`) — 코드에는 절대 하드코딩하지 않음.
  - 업로드는 `APPS_SCRIPT_URL`(admin.html·receipt.html 과 같은 웹앱 주소)로 `action:'report_photo_upload'` POST. 링크에는 파일 ID만 **`d:<id>`** 로 짧게 담고(Drive 공유 링크도 `d:<id>` 로 압축), 예전 단일 `photo` 문자열도 그대로 호환.
  - 운영 중인 Apps Script가 아직 v9.1이 아니면(v8 응답) 실패 처리 없이 **"사진 업로드 기능이 아직 Apps Script에 배포되지 않았어요" + 1분 재배포 순서**를 사진 섹션 안에 띄움.
  - `이미지 URL 직접 입력`은 `<details>` 안에 접어 두어 화면을 깔끔하게 유지.
- **`report.html` — 손님 사진 갤러리 · 라이트박스 · 인쇄**
  - 사진이 2장 이상이면 가로 스와이프 갤러리(`scroll-snap-type: x mandatory`) + **`1 / 3`** 카운터 배지 + `‹ ›` 화살표(40px · 데스크톱/탭). 1장이면 배지·화살표 없이 사진만, 0장이면 기존 딥그린·골드 유형 헤더.
  - 사진을 탭하면 **전체 화면 라이트박스**(좌우 스와이프 · `‹ ›` 버튼 · 키보드 ←/→ · `Esc`/✕ 닫기 · `2 / 3` 카운터 · 캡션).
  - 헤더에 **`🖨️ 인쇄 / PDF 저장`** 버튼 → `window.print()`.
  - **`@media print` (A4 세로)**: 하단 고정 바 · 버튼(지도/하트/인쇄) · 라이트박스 · 토스트 · 예시 안내 숨김, 카드 `break-inside: avoid`, 관심 카드는 인쇄 전용 `♥ 관심 매물로 선택함` 배지, 사진은 **대표 1장(전체 폭) + 썸네일 최대 6장(3열, 8번째부터 숨김)** 으로 펼침.
- **`deliverables/gagam-web-v9/google-apps-script-v9.gs` — `report_photo_upload` 추가**
  - 대표 PIN 필요. base64(순수 또는 dataURL) · mimeType(jpeg/png/webp) · fileName · reportId 받아 Drive 폴더 **`가감_리포트사진`**(없으면 자동 생성)에 저장 → `ANYONE_WITH_LINK`/`VIEW` 공유 → `{ ok:true, id, url:'https://drive.google.com/thumbnail?id=…&sz=1200' }`.
  - 오류 코드: `ADMIN_PIN_NOT_SET` · `INVALID_PIN` · `PAYLOAD_MISSING` · `UNSUPPORTED_TYPE` · `FILE_TOO_LARGE`(8MB) · `INVALID_BASE64` · `SHARE_FAILED`(파일은 휴지통) · `DRIVE_QUOTA` · `DRIVE_SAVE_FAILED`. v8 기능·`report_save/list/heart` 그대로 유지, `var ADMIN_PIN = "";` 비움 유지.
- `index.html` · `info.html` · `receipt.html` · `admin.html` · `google-apps-script.gs`(v8) **무변경** — 사진 업로드를 빼고도 리포트는 100% 동작.
- 검증: `work/gagam-web-v9-tests/report_v91_test.py` (390×844 · 로컬 92/92 · 라이브 `--live`). 스크린샷 `deliverables/gagam-report-v91/`.

---

## v9 추가 기능 (2026-12-31) — 손님 맞춤 매물 리포트 (월 0원 · 링크 방식)

- **신규 `report.html` (손님용 맞춤 매물 리포트 · 모바일 최적화)**
  - `#r=<인코딩 데이터>` 해시로 리포트 데이터 복원 — `deflate-raw` 압축 + base64url(`z…`), 압축 미지원 시 UTF-8 base64url 폴백(`p…`)도 읽음. 손상된 링크면 친절한 안내 화면(카톡 문의 · 가감 홈페이지).
  - `?demo=1` 또는 해시 없이 열면 수성구(황금동·범어동·만촌동) 예시 다가구 매물 3개 + **`예시 리포트`** 배지.
  - 상단 가감 브랜드 헤더 + `○○○님 맞춤 매물 리포트` + 조건 배지(입주시기·예산·반려동물·희망 지역) + 대표 한마디.
  - **한눈에 비교표**(보증금/월세 · 관리비 · 면적·층 · 반려동물 · 주차), **매물 카드**(사진 또는 딥그린·골드 유형 헤더 · 보증금/월세 강조 · 스펙 칩 · `+ 좋은 점` · `- 솔직히 아쉬운 점` · 대표 코멘트 · `지도 보기` · `♥ 이 집 관심 있어요` 토글).
  - 하단 고정 바: `관심 매물 N개 선택됨` + **`관심 매물 카톡으로 보내기`** → 선택 매물 요약을 클립보드에 복사한 뒤 카카오톡 채널 1:1 채팅(`https://pf.kakao.com/_xfxnskX/chat`)으로 이동. 관심 선택은 링크별로 `localStorage`에 유지.
  - 푸터: 가감공인중개사사무소 공식 정보(대표 공인중개사 이종훈 · 개설등록번호 제27260-2026-00098호 · 사업자등록번호 602-45-61916 · 053-756-3333 · 대구광역시 수성구 청수로25길 48-18, 1층 (황금동)) + `홈페이지`(`./`) · `부동산 정보`(`info.html`). 관리·영수증·제작기 링크 없음(`noindex`).
- **신규 `report-maker.html` (대표용 제작기)**
  - 고객 조건(고객명·입주시기·예산·반려동물·희망 지역·대표 한마디) + 매물 최대 6개(호칭·유형·동네/위치·보증금·월세·관리비·면적/층·주차·입주가능일·반려동물·좋은 점·아쉬운 점·대표 코멘트·사진 URL). 추가·삭제·↑↓ 순서 변경.
  - `예시 3개 채우기` · `리포트 링크 만들기`(`https://gagam-88.github.io/gagam/report.html#r=…`, 압축 · 링크 길이 경고) · `미리보기 열기` · `링크 복사` · **`카톡 안내 문구 복사`** (시그니처 문구 제외, 담백한 톤).
  - `localStorage`(`gagam-report-drafts-v1`)에 최근 만든 리포트 최대 30개 자동 저장 · 불러오기 · 삭제 · 링크 열기. 상단 `← 가감 관리로 돌아가기`(`admin.html`).
  - 사진은 Google Drive 공유 링크를 자동으로 썸네일 주소로 변환(`drive.google.com/thumbnail?id=…&sz=1200`), 로딩 실패 시 유형 헤더로 대체.
- **`admin.html` 최소 수정**: 상단 액션 줄에 `맞춤 리포트 만들기` 링크 1개(+ `.pill-line` 스타일 1줄)만 추가. 기존 PIN·3탭·삭제·뒤로가기 로직 무변경.
- `index.html` · `info.html` · `receipt.html` · `google-apps-script.gs`(v8) **무변경** — Apps Script 재배포 없이 바로 동작.
- 선택 확장(참고용): `deliverables/gagam-web-v9/google-apps-script-v9.gs` (`리포트`·`리포트관심` 시트 저장/조회 + `report_heart`). 운영 미적용.
- 검증: `work/gagam-web-v9-tests/report_browser_test.py` (390×844 · 로컬 81/81 · 라이브 `--live`). 스크린샷 `deliverables/gagam-report-v1/`.
- 문서: `deliverables/gagam-web-v9/README.md`.

---

# 가감 웹 v8 (가감공인중개사사무소)

## v8 변경점 (2026-12-24) — 체크리스트 중복 저장 방지(UPSERT) · 현장 사진 5장 확대

- **버그 수정 배경**: `임현우 (010-5544-4444)` 고객의 `02 황금빌` 행이 두 번 저장됨 — ① `요약 이미지` 버튼의 조용한 `sendToSheetIfChanged()`가 **요약 이미지 없이** 먼저 POST(요약이미지링크 빈칸) → ② `저장하기`의 `saveAndSend()`가 요약 이미지와 함께 다시 POST(서버가 무조건 append).
- **`google-apps-script.gs` → v8**
  - `handleChecklist_` 에 **`LockService.getScriptLock().tryLock(25000)`** 직접 적용(`finally`에서 `releaseLock`) → 0.1초 차 동시 더블클릭까지 직렬화. 실패 시 `{ ok:false, error:"LOCK_TIMEOUT" }`.
  - **UPSERT**: 같은 `방문묶음ID(clientId)`(trim 일치, 비어 있지 않음) + 같은 `매물번호`(정규화 키 `propNoKey_`: `2` · `"2"` · `"02"` · `"매물 2"` → 모두 `"2"`) 의 기존 행이 있으면 `append` 하지 않고 **그 행(여러 개면 가장 마지막 = 최신 매칭 행)을 제자리 덮어쓰기**.
    - 새 요청에 요약 이미지가 없으면(빈값·저장 실패) 기존 **21열 `이미지링크` 보존**
    - 새 요청에 현장 사진이 없으면 기존 **23열 `현장사진링크` 보존** (새 photos 가 오면 새 링크로 교체)
    - 기존 **22열 `상태`** 가 비어 있지 않으면(`계약완료` 등) 기존 상태 보존 — `진행중`으로 되돌리지 않음
  - 응답에 `mode: "inserted" | "updated" | "mixed"`, `row`, `inserted`, `updated`, `results:[{row, mode, propNo}]` 추가.
  - `MAX_PHOTOS = 5` (현장 사진 최대 3장 → **5장**) · 주석 문구 정리.
  - `handleAdminStatus_` · `handleAdminDelete_` · `readChecklistForAdmin_` 모두 `getDisplayValues()` 유지.
  - `var ADMIN_PIN = "";` 빈칸 유지(하드코딩 없음) · 하단에 `function allowDrive() { DriveApp.createFolder("_test").setTrashed(true); }` 추가(Drive 권한 재승인용).
  - `doGet` → `{ ok: true, service: "gagam-web-v8", ... }`.
- **`index.html` (고객 체크리스트)**
  - 전송 경로를 **`sendChangedProperties()` 하나로 통합**: `저장하기`·`요약 이미지`·`공유하기`·`결과 복사`·모달 다운로드/공유 버튼 모두 같은 파이프라인을 사용.
    - `isSending` 가드 공유 → 어느 버튼에서든 전송 중에 또 누르면 즉시 건너뜀
    - `state.sentHashes` 공유 → 이미 보낸 매물은 다음 버튼에서도 다시 보내지 않음(요약 이미지 먼저 → 저장하기 눌러도 행 1개)
    - 항상 `buildSummaryCanvas` 요약 PNG(`imageBase64`)를 붙여 전송 → **요약 이미지 없는 단독 POST 0건**
  - `saveAndSend()` 전송 중 **`btnSave.disabled = true` · `aria-busy="true"`** · 라벨 **`저장 중… (1/3)`** 진행 표시, 끝나면 복구.
  - 현장 사진 UI **최대 5장**: `5 / 5`, `5장 첨부 완료`, 1~5장 자동 콜라주(1장 크게 · 2장 좌우 · 3장 위1+아래2 · 4장 2×2 · 5장 위1+2×2).
- **`admin.html`**: `photoUrls` · `extraUrls` 모두 `.slice(0, 5)` · `📷 현장 사진 N장` 동적 표시(3장 하드코딩 없음).
- 검증: `work/gagam-web-v8-tests/test_apps_script_v8.py` (목 57/57) · `v8_browser_test.py` (390×844 · 51/51) + 이전 dedupe 회귀 63/64(라벨 '전달 중' → '저장 중' 의도 변경 1건만 차이).
- **Apps Script 다시 배포(대표님)**: `deliverables/gagam-web-v8/google-apps-script-v8.gs` 전체 붙여넣기 → ★ `var ADMIN_PIN = "";` 에 기존 비밀번호 **다시 입력** → 저장 → `배포 → 배포 관리 → (기존 배포) 편집 → 버전: 새 버전 → 배포` → Drive 권한 재승인.
- 산출물: `deliverables/gagam-web-v8/` (`google-apps-script-v8.gs`, `index.html`, `admin.html`, 스크린샷 `01-summary-modal-4photos.png` · `02-summary-modal-5photos.png` · `03-index-5photos-mobile.png` · `04-admin-5photos-mobile.png`).

---

# 가감 웹 v7 (가감공인중개사사무소)

## v7 변경점 (2026-12-24) — 매물 현장 사진 첨부 · 요약 이미지 대표 사진 · 관리자 연동

- **`index.html` (고객 체크리스트)**
  - 각 매물 탭 안에 **`현장 사진 (최대 3장)`** 카드 추가: `<input type="file" accept="image/*" multiple>`(카메라·앨범) · `📷 현장 사진 추가` 버튼.
  - 선택한 이미지는 Canvas로 자동 리사이즈·압축(최장변 960px · JPEG 0.75 · 실사진 기준 1장 약 60~140KB) 후 **IndexedDB `gagam-checklist-photos` / store `photos`** 에 매물별 저장(localStorage 5MB 한도 보호).
  - 썸네일 3열 그리드(정사각 1:1 · `object-fit: cover` · 둥근 모서리) + 각 사진 우상단 `✕` 삭제 + 썸네일 탭 시 전체화면 라이트박스(닫기 ✕ · 배경 탭 · ESC).
  - `propSignature(p, i)` 에 첨부 사진 ID 목록 포함 → 사진 추가·삭제 시에만 해당 매물 재전송(중복 전송 방지 유지).
  - `buildSummaryCanvas(p, idx)`: 사진이 1장 이상이면 **첫 번째 사진(대표 사진)** 을 상단 정보 아래에 둥근 모서리(18px) + 골드 헤어라인(2px) 테두리로 자동 삽입(788×420 cover 크롭 · '현장 사진' 라벨).
  - `저장하기` payload `properties[0].photos: [{ fileName, dataUrl }]` (최대 3장). `resetAll()` 시 IndexedDB 사진도 함께 삭제.
- **`google-apps-script.gs` → v7**
  - v6.2 미커밋 수정(`handleAdminStatus_` 의 `getDisplayValues()`) 포함.
  - `시트1` **23열 `현장사진링크`** 자동 추가(기존 22열 데이터 무손상), `PHOTO_FOLDER = "가감 현장 사진"`.
  - `handleChecklist_`: `p.photos` 최대 3장을 Drive 비공개 폴더에 저장해 23열에 줄바꿈(`\n`) 링크로 기록.
  - `admin_list`: 체크리스트 항목에 `photoUrls`(유효 `http(s)` 링크 배열) 반환.
  - `admin_delete`: 21열 요약 이미지 + 23열 현장 사진들 모두 Drive 휴지통 이동(`trashedPhotos` 반환).
  - `handleAdminStatus_`: `STATUS_COL`(22)만 `setValues` — 23열 현장사진링크 무손상, 날짜 셀도 `getDisplayValues()` 표시 문자열로 일치.
  - `doGet` → `{ ok: true, service: "gagam-web-v7", ... }` · `var ADMIN_PIN = "";` 빈칸 유지.
- **`admin.html` (가감 관리)**: `p.photoUrls` 가 1개 이상 있는 매물 카드에 **`📷 현장 사진 N장`** + `📷 현장 사진 1~3` 링크 버튼(`target="_blank" rel="noopener"`). `photoUrls` 가 없는 v6 서버 응답에서도 깨짐 없이 그대로 동작.
- 검증: `work/gagam-web-v7-tests/test_apps_script_v7.py` (목 50/50) · `v7_browser_test.py` (390×844 · 로컬/라이브 57/57) + v6 회귀 `save_dedupe 64/64 · admin_v6 56/56 · bulk_delete 64/64 · receipt_prefill 49/49`.
- **Apps Script 다시 배포(대표님)**: `deliverables/gagam-web-v7/google-apps-script-v7.gs` 전체 붙여넣기 → ★ `var ADMIN_PIN = "";` 에 기존 비밀번호 **다시 입력** → 저장 → `배포 → 배포 관리 → (기존 배포) 편집 → 버전: 새 버전 → 배포` → Drive 권한 재승인.
- 산출물: `deliverables/gagam-web-v7/` (`google-apps-script-v7.gs`, `index.html`, `admin.html`, 스크린샷 `01-index-photos-mobile.png` · `02-index-photo-lightbox.png` · `03-summary-with-photo.png` · `04-admin-photo-links-mobile.png`).

---

# 가감 웹 v6 (가감공인중개사사무소)

## v6 변경점 (2026-12-24) — 계약 완료 보관함 3탭 CRM + Apps Script v6

- **`admin.html` (가감 관리)** 상단 탭 3개 (390px 한 줄): **`진행 중`** (`status`가 비었거나 `진행중`) | **`계약 완료`** (`계약완료` / `계약완료(계약매물)` 보관함) | **`영수증`**.
  - 액션 줄: `+ 영수증 발급` | `새로고침` | **`고객 화면`**(`./index.html`, 작은 바로가기) | `로그아웃`.
  - 진행 중 탭 매물 카드: 기존 `✕ 삭제` 옆에 골드 톤 **`✓ 계약 완료`** 버튼 → `confirm()` 확인("김경배 · B방을 계약 완료로 처리할까요?\n(이 고객의 A방·B방·C방·D방 전체 매물이 '계약 완료' 보관함으로 함께 이동합니다.)") → `{ action: "admin_complete", pin, groupId, row, savedAt }` POST.
  - 같은 `groupId`(방문묶음ID) 전체 행이 즉시 보관함으로 이동 (`groupId`가 비면 해당 `row`만).
  - 계약 완료 탭: 고객 묶음 안에 A·B·C·D 매물 전부 보존, 실제 계약한 매물에 골드 **`★ 계약 성사`** 배지·골드 강조, 작은 **`↩ 진행 중 복귀`** 버튼(`action: "admin_reopen"`).
  - 건별 `✕ 삭제`는 진행 중·계약 완료·영수증 어디서든 그대로 동작. 구버전(v4/v5) 스크립트 응답이면 토스트 `아직 Apps Script가 v6로 업데이트되지 않았어요.`
- **`google-apps-script.gs` (v6)**: v4/v5 기능(`admin_list`, `admin_delete`, PNG 저장, 주민번호 마스킹) 100% 유지 + `var ADMIN_PIN = "";` 빈칸.
  - `시트1` **22열 `상태`** 자동 추가(헤더가 없을 때만 · 기존 21열 데이터 무손상 · `buildRow_` 기본값 `진행중`).
  - `admin_list` 체크리스트 항목에 `status`(`text_(r[21]) || "진행중"`).
  - 신규 `handleAdminStatus_(data, done)`: PIN 검증 + 잠금 안에서 `admin_complete`(요청 행 → `계약완료(계약매물)`, 같은 묶음 나머지 → `계약완료`) / `admin_reopen`(묶음 또는 단독 행 → `진행중`). 행 번호·`savedAt` 불일치 → `ROW_MISMATCH`.
  - `doGet`: `{ ok: true, service: "gagam-web-v6", mode: "write-only + admin(read/delete/status)" }`.
- 검증: `work/gagam-web-v6-tests/test_apps_script_v6.py` (목 75/75), `work/gagam-web-v6-tests/admin_v6_browser_test.py` (390×844 · 라이브 56/56).
- **Apps Script 다시 배포(대표님)**: `deliverables/gagam-web-v6/google-apps-script-v6.gs` 전체 붙여넣기 → ★ `var ADMIN_PIN = "";` 에 기존 비밀번호 **다시 입력** → 저장 → `배포 → 배포 관리 → (기존 배포) 편집 → 버전: 새 버전 → 배포` → Drive 권한 재승인.
- 산출물: `deliverables/gagam-web-v6/` (`google-apps-script-v6.gs`, `admin.html`, 스크린샷 `01-admin-active-mobile.png` · `02-admin-completed-mobile.png`).

---

# 가감 웹 v5 (가감공인중개사사무소)

## v5 변경점 (2026-12-24) — 가감 관리 삭제 기능 + Apps Script v5

- **`admin.html` (가감 관리)**: 고객 체크리스트 **매물 카드 1건마다** · **영수증 내역 카드 1건마다** 작은 **`삭제`** 버튼 추가(한 방문묶음에 매물이 2~3개여도 매물 1건 단위로 정확히 삭제).
  - 클릭 시 `confirm()` 확인 창(`"홍길동 · 황금동 투룸 기록을 삭제할까요?\n(시트 행과 저장된 이미지가 함께 삭제됩니다.)"`) → 취소하면 아무 요청도 보내지 않음.
  - 확인 시 `{ action: "admin_delete", pin, sheet: "checklist" | "receipt", row, savedAt | issuedAt, name }` POST.
  - 성공 시 해당 카드 즉시 제거 · 카운트 배지 갱신(상단 탭 카운트, 방문묶음 안 `N건` 배지) · 토스트 `삭제했어요.`
  - 구버전(v4) Apps Script 응답이면 `아직 Apps Script가 v5로 업데이트되지 않았어요.` 안내, `ROW_MISMATCH`면 `시트 내용이 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요.` 안내.
  - 방문묶음 헤더의 `전체 삭제`는 두지 않음(앞 행이 지워지면 행 번호가 밀려 이중 검증이 무의미해지므로 건별 삭제만 제공).
- **`google-apps-script.gs` (v5)**: v4 기능(`admin_list`, 체크리스트/영수증 PNG 저장, 주민번호 마스킹) 100% 유지 + `handleAdminDelete_` 신규.
  - PIN 엄격 검증(`ADMIN_PIN_NOT_SET` / `INVALID_PIN`), `LockService.getScriptLock()` 잠금 안에서 실행.
  - 지우기 직전 행의 `저장시각`/`발급시각`(+고객 이름)이 요청과 정확히 같을 때만 삭제, 다르면 `{ ok: false, error: "ROW_MISMATCH" }`.
  - 마지막 열 `이미지링크`의 Drive 파일 ID 추출 → `DriveApp.getFileById(id).setTrashed(true)` (실패해도 행 삭제는 진행) → `sh.deleteRow(row)` → `{ ok: true, action: "admin_delete", deletedRow, trashedImage }`.
  - `doGet`: `{ ok: true, service: "gagam-web-v5", mode: "write-only + admin(read/delete)" }`.
- 검증: `work/gagam-web-v5-tests/test_apps_script_v5.py` (목 53/53), `work/gagam-web-v5-tests/admin_delete_browser_test.py` (390×844 · 라이브 39/39).
- **Apps Script 다시 배포(대표님)**: `deliverables/gagam-web-v5/google-apps-script-v5.gs` 전체 붙여넣기 → ★ `var ADMIN_PIN = "";` 에 기존 비밀번호 **다시 입력** → 저장 → `배포 → 배포 관리 → (기존 배포) 편집 → 버전: 새 버전 → 배포` → Drive 권한 재승인.
- 산출물: `deliverables/gagam-web-v5/` (`google-apps-script-v5.gs`, `admin.html`, 스크린샷 `01-admin-delete-button-mobile.png` · `02-admin-receipt-delete-button-mobile.png` · `03-admin-after-delete-toast-mobile.png`).

---

# 가감 웹 v4.1 (가감공인중개사사무소)

## v4.1 변경점 (2026-12-24) — 고객·관리자 메뉴 분리 + 부동산 정보 페이지

- **고객용 화면(`index.html`, 신규 `info.html`)**: 상단 탭을 **`체크리스트` | `부동산 정보`** 2개만 노출. `index.html` 상단·하단에서 `영수증`·`관리자` 링크를 모두 제거.
- **신규 `info.html` (부동산 정보)**: 지공이 인사 카드 + 예고 카드 3장(`준비 중`, 01 다가구 전세 / 02 확정일자·전입신고 / 03 상가 권리금·원상복구) + `@gagam.88` 유튜브·인스타 안내 카드. (`assets/jigong-character.png` 추가)
- **대표님 전용(`admin.html`, `receipt.html`)**: `admin.html` 잠금 화면에서 고객용 탭 제거(안내 링크 0개). 잠금 해제 후 헤더는 `고객 체크리스트` | `영수증 내역` | `+ 영수증 발급`(`./receipt.html`) | `새로고침` | `로그아웃`. `receipt.html` 상단은 `← 가감 관리`(`./admin.html`) 단일 버튼만 배치.
- `google-apps-script.gs`(v4)는 변경 없음.
- 검증: `work/gagam-web-v4-tests/separation_browser_test.py` (로컬·`--live` 라이브, 390×844, 71/71).

---

# 가감 웹 v3 (가감공인중개사사무소)

고객이 집을 볼 때 휴대폰에서 체크·저장하는 **매물 체크리스트**와, 대표님이 계약금 영수증을 바로 발급하는 **영수증 발급기**를 함께 담은 모바일 우선 정적 사이트입니다.
회원가입·앱 설치·서버 없이 동작합니다.

- 체크리스트: https://gagam-88.github.io/gagam/
- 영수증 발급기: https://gagam-88.github.io/gagam/receipt.html
- 구성: `index.html`, `receipt.html`, `assets/` (워드마크·파비콘·OG 이미지), `google-apps-script.gs` (시트·드라이브 연동용 · 배포에는 사용하지 않음)
- 저장: 브라우저 `localStorage` (`gagam-checklist-v2`, `gagam-receipt-draft-v1`)
- 구글 시트: https://docs.google.com/spreadsheets/d/1ofXl6eBrBiT2teM_pkPmDXPmwybocdpFEUmbp6uN_IM/edit
- Apps Script 웹앱 URL: `index.html`의 `GOOGLE_SHEETS_ENDPOINT`, `receipt.html`의 `RECEIPT_ENDPOINT` (동일 URL)

## v3 변경점 (2026-12-24)

### 1. 체크리스트 (`index.html`)
1. **저장하기 → 요약 PNG 자동 첨부** — 작성된 매물마다 고객이 보는 것과 같은 딥그린+골드 요약 PNG(900px 폭)를 만들어 `imageBase64`·`imageFileName`(`YYYYMMDD_고객명_매물번호_매물명.png`)으로 첨부.
2. **매물 1건 = POST 1건 순차 전송** — 같은 `clientId`(방문묶음ID)를 공유하며 한 건씩 순차 POST(300ms 간격, 버튼에 `전달 중… (n/N)` 표시). 10개 매물도 안정적으로 전송.
3. **용량 최적화** — 요약 PNG 배경을 단색 딥그린으로 정리해 매물 1건당 PNG 약 170KB(base64 약 230KB) → Apps Script 페이로드 여유.
4. **유형 탭 활성 표시 버그 수정** — 유형 탭(원·투룸/다가구 | 오피스텔/아파트 | 상가 임대·매매) 클릭 시 `aria-selected`·배경색이 실제 선택된 탭으로 즉시 이동.
5. **파비콘·OG 이미지** — 딥그린 둥근 사각 + `+G-` 심볼 파비콘(32/64/180/512), 카톡·문자 공유 미리보기 `og-gagam.png`(1200×630) 메타태그.
6. 하단 아주 작은 `관리자 · 영수증 발급기` 링크 추가 (고객 화면 상단에는 노출하지 않음).

### 2. 영수증 발급기 (`receipt.html`)
- `.hwpx` 원본 영수증 항목 그대로 구현 (**주민등록번호 칸 없음** — 사업자/법인번호 선택만).
- `영수금액` 숫자 입력 → **한글 일금 자동 변환** (`500000` → `일금 오십만 원정 (₩500,000)`).
- 부동산 계약 내용 · 계약 금액 · 옵션 및 시설(안전시설 확인) · 임차인/임대인 인적사항 · 특약(법적 고지 + 추가 특약) · 영수일/영수자.
- **`영수증 저장 · 드라이브 기록`**: ① 영수증 카드 PNG(900×동적 높이, 크림 용지 + 딥그린 헤더 + 골드 포인트) 자동 다운로드·미리보기 ② Drive `가감 영수증 이미지` 폴더에 비공개 저장 ③ 시트 `영수증` 탭에 20열 행 + 이미지링크 기록.
- **`카톡 · 문자 공유`**: Web Share API 파일 공유 우선 → 없으면 텍스트 공유 → 클립보드 복사.
- 사무소 개설등록번호·사업자등록번호 상수 `OFFICE_REG_NO = "제27260-2026-00098호"` · `OFFICE_BIZ_NO = "602-45-61916"` — 비워 두면 해당 줄이 생략되고, 값이 있으면 영수증 PNG·페이지·공유 텍스트에 자동 표시.
- 입력값은 `localStorage`에 자동 임시 저장(초기화 가능).

### 3. 통합 Apps Script v3 (`google-apps-script.gs`)
- `doPost`: `data.type === "receipt"` → 영수증 / 그 외 → 체크리스트.
- 체크리스트 `시트1`: 기존 20열 유지 + 21열 `이미지링크` 자동 추가(기존 데이터 무손상). PNG → Drive `가감 체크리스트 이미지` 비공개 저장 → 21열에 URL.
- 영수증 `영수증` 탭: 없으면 자동 생성 + 딥그린 헤더 + 열 너비. PNG → Drive `가감 영수증 이미지` 비공개 저장 → 20열 `이미지링크`.
- 저장 파일은 공유 권한을 추가하지 않아 대표님 계정만 볼 수 있음(비공개).
- `doGet`: `{ ok: true, service: "gagam-web-v3", mode: "write-only" }`.

## Apps Script 교체 (대표님 4단계)

1. 시트 열기 → `확장 프로그램 → Apps Script`
2. 기존 코드 전체 지우고 `work/gagam-web/google-apps-script.gs`(또는 `deliverables/gagam-web-v3/google-apps-script-v3.gs`) 전체 붙여넣기 → 저장(Ctrl+S)
3. `배포 → 배포 관리 → (기존 배포) 연필(편집) → 버전: 새 버전 → 배포` (예전 배포 URL 그대로 유지)
4. Drive 접근 권한 승인 창이 뜨면 `승인` → 완료

자세한 안내·테스트 순서: `deliverables/gagam-web-v3/README.md`

## 배포 메모

- GitHub Pages 소스는 `gh-pages` 브랜치 → **`main`과 `gh-pages` 둘 다 push**
- remote: `https://github.com/gagam-88/gagam.git`
