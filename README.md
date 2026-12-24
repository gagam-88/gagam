# 가감 매물 체크리스트 v2 (가감공인중개사사무소)

고객이 집을 볼 때 휴대폰에서 바로 체크하고 저장·공유하는 모바일 우선 체크리스트입니다.
회원가입·앱 설치·서버 없이 동작합니다.

- 주소: https://gagam-88.github.io/gagam/
- 구성: `index.html` (단일 파일), `assets/gagam-wordmark.png`, `google-apps-script.gs` (시트 연동용 Apps Script 코드 · 배포에는 사용하지 않음)
- 저장: 브라우저 `localStorage` (`gagam-checklist-v2` 키 · v1 저장값은 첫 실행 시 자동 이어받기)
- 요약 이미지: Canvas로 PNG 생성 (딥그린 #083224 + 골드 #B89B5E)
- 공유: Web Share API 우선, 클립보드 복사 폴백
- 구글 시트: https://docs.google.com/spreadsheets/d/1ofXl6eBrBiT2teM_pkPmDXPmwybocdpFEUmbp6uN_IM/edit

## v2 변경점 (2026-12-24)

1. **고객 정보 카드** — 고객 이름 / 연락처(선택 입력). 매물 1~10 탭 전체에 공통 적용되고 자동 저장.
2. **매물 동적 추가** — 기본 `매물 1·2·3` + `+ 매물 추가` 버튼으로 최대 10개까지. 매물마다 유형·입력값·O/△/X·메모·종합 의견이 독립.
3. **저장하기 (내 폰 저장 · 담당자 전달)** — 메인 버튼. localStorage 즉시 저장 후, `GOOGLE_SHEETS_ENDPOINT`가 설정돼 있으면 작성한 모든 매물을 한 번에 JSON POST 전송. 같은 방문의 매물은 `clientId`(방문묶음ID)로 묶임.
   - 요약 이미지·공유·복사 버튼은 그대로 유지(내용이 바뀐 경우에만 조용히 함께 전송, 같은 내용은 중복 전송 안 함).
   - 고객 이름·연락처는 요약 이미지/공유 텍스트에도 반영.
4. **쓰기 전용** — 공개 HTML에는 조회 기능 없음. 시트로 POST만 함.

## 구글 시트 연동 켜는 법 (1회)

1. 시트를 열고 `확장 프로그램 → Apps Script`
2. `google-apps-script.gs` 전체를 붙여넣고 저장
3. `배포 → 새 배포 → 웹 앱` · 실행 계정: 나 · 액세스 권한: 모든 사용자 → 배포 → 승인
4. 나오는 웹 앱 URL(`.../exec`)을 `index.html`의 `const GOOGLE_SHEETS_ENDPOINT = "";`에 넣고 `main`·`gh-pages` 브랜치에 push

자세한 안내: `deliverables/gagam-web-v2/apps-script-setup.md`

## 배포 메모

- GitHub Pages 소스는 `gh-pages` 브랜치 → **`main`과 `gh-pages` 둘 다 push**
- GitHub 아이디 변경: `gooraboy-hue` → `gagam-88` (remote: `https://github.com/gagam-88/gagam.git`)
