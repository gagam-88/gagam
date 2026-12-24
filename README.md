# 가감 매물 체크리스트 (가감공인중개사사무소)

고객이 집을 볼 때 휴대폰에서 바로 체크하고 저장·공유하는 모바일 우선 체크리스트입니다.
회원가입·앱 설치·서버 없이 동작합니다.

- 주소: https://gooraboy-hue.github.io/gagam/
- 구성: `index.html` (단일 파일), `assets/gagam-wordmark.png`
- 저장: 브라우저 `localStorage` (기기 로컬에만 저장)
- 요약 이미지: Canvas로 PNG 생성 (딥그린 #083224 + 골드 #B89B5E)
- 공유: Web Share API 우선, 클립보드 복사 폴백
- 구글 시트 연동: `index.html` 안의 `GOOGLE_SHEETS_ENDPOINT` 상수에 웹앱 URL을 넣으면 요약 생성/공유 시 POST 전송. 비어 있으면 아무 것도 하지 않음.

> 현재 주소는 테스트용 GitHub Pages 주소입니다. 명함 최종 인쇄용 QR 확정 전까지 바뀔 수 있습니다.
