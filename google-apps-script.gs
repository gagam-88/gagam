/**
 * ═══════════════════════════════════════════════════════════════
 *  가감 웹 v8 — Google Apps Script (웹앱 doPost)
 *  · v4: 관리자 조회 (admin_list)
 *  · v5: 관리자 삭제 (admin_delete) — 행 1개 삭제 + Drive 이미지 휴지통
 *  · v6: 계약 완료 보관함 — 시트1 22열 '상태' 자동 추가
 *        · admin_complete: 같은 방문묶음(groupId) 전체를 '계약완료', 요청 행은 '계약완료(계약매물)'
 *        · admin_reopen  : 같은 방문묶음(또는 요청 행) 전체를 '진행중'으로 복귀
 *        · admin_list 체크리스트 항목에 status 포함
 *  · v7: 현장 사진 첨부 — 시트1 23열 '현장사진링크' 자동 추가
 *        · handleChecklist_: properties[].photos[{ fileName, dataUrl }] (최대 5장)를
 *          Drive 비공개 폴더(PHOTO_FOLDER)에 저장해 23열에 줄바꿈(\n)으로 기록
 *        · admin_list: 체크리스트 항목에 photoUrls(유효 http(s) 링크 배열) 반환
 *        · admin_delete: 21열 요약 이미지 + 23열 현장 사진들 모두 Drive 휴지통 이동
 *  · v8: 체크리스트 중복 저장 방지(UPSERT) + 현장 사진 최대 5장
 *        · handleChecklist_ 에 LockService.getScriptLock() (tryLock 25000ms · finally releaseLock)
 *          을 직접 잡아 0.1초 차 동시 더블클릭까지 직렬화
 *        · 같은 방문묶음ID(clientId, 비어 있지 않고 trim 일치) + 같은 매물번호
 *          (정규화 키: 2 · "2" · "02" · "매물 2" → 모두 "2") 의 기존 행이 시트에 있으면
 *          appendRow 하지 않고 그 기존 행(여러 개면 가장 마지막 = 최신 매칭 행)을 제자리 덮어쓰기(update)
 *            - 새 요청에 요약 이미지가 없으면(link 빈값·저장 실패) 기존 21열 '이미지링크' 보존
 *            - 새 요청에 현장 사진이 없으면 기존 23열 '현장사진링크' 보존
 *            - 기존 22열 '상태' 가 비어 있지 않으면(계약완료 등) 기존 상태 보존
 *          응답에 mode("inserted" | "updated" | "mixed") · row · results[{row, mode, propNo}] 반환
 *        · doGet "gagam-web-v8"
 *  ■ v6.2 수정 포함: handleAdminStatus_ 는 getDisplayValues()로 읽어 날짜 문자열이
 *    표시값과 정확히 일치 (계약 완료 ROW_MISMATCH 버그 수정).
 *  관리자 동작(조회·삭제·완료·복귀)은 모두 ADMIN_PIN 검증 후에만 실행됩니다.
 *  (ADMIN_PIN 은 이 서버 코드에만 있고 admin.html 소스에는 없습니다.)
 *  시트: https://docs.google.com/spreadsheets/d/1ofXl6eBrBiT2teM_pkPmDXPmwybocdpFEUmbp6uN_IM/edit
 *
 *  ■ 다시 배포하는 법
 *      시트 → [확장 프로그램 → Apps Script] → 이 코드 전체 붙여넣기 → ADMIN_PIN 입력 → 저장
 *      → [배포 → 배포 관리 → (기존 배포) 편집(연필) → 버전: '새 버전' → 배포]
 *      ※ 기존 배포를 편집하면 웹 앱 URL(.../exec)이 그대로 유지됩니다.
 *      ※ Drive 저장 권한 때문에 '권한 승인/다시 승인'을 한 번 요청할 수 있습니다.
 * ═══════════════════════════════════════════════════════════════
 */

// ── 설정 ──────────────────────────────────────────────────────
// ★ 대표님 전용 비밀번호 — 아래 따옴표 안에 직접 입력하고 저장하세요! (예: "123456")
//   · 이 값은 admin.html 에는 없고, 오직 이 Apps Script 서버에서만 검사합니다.
//   · 비워 두면 관리자 조회가 전부 차단됩니다. 숫자 4~8자리 정도를 권장합니다.
var ADMIN_PIN = "";

// 관리자 화면에 보여 줄 최근 행 수 (체크리스트/영수증 각각)
var ADMIN_RECENT_LIMIT = 200;

var SHEET_NAME = "시트1";                 // 체크리스트 탭 (비우면 첫 번째 탭)
var RECEIPT_SHEET_NAME = "영수증";         // 영수증 탭 (없으면 자동 생성)
var CHECK_IMAGE_FOLDER = "가감 체크리스트 이미지"; // Drive 폴더 (없으면 자동 생성)
var RECEIPT_IMAGE_FOLDER = "가감 영수증 이미지";   // Drive 폴더 (없으면 자동 생성)
var PHOTO_FOLDER = "가감 현장 사진";              // 현장 사진 Drive 비공개 폴더 (v7 · 없으면 자동 생성)

// 체크리스트 헤더 23열 (기존 20열 그대로 + 21열 이미지링크 + 22열 상태 + 23열 현장사진링크)
var HEADERS = [
  "저장시각", "방문묶음ID", "고객이름", "연락처",
  "매물번호", "매물유형", "매물명", "주소",
  "보증금", "월세", "관리비", "매매가",
  "만족(O)", "확인(△)", "불만족(X)", "미체크",
  "항목별상세", "종합만족도", "재방문·계약의향", "추가메모",
  "이미지링크", "상태", "현장사진링크"
];
var STATUS_COL = 22;              // '상태' 열 (1-based · 23열 현장사진링크에 덮어쓰지 않도록 이 상수만 사용)
var PHOTO_COL = 23;               // '현장사진링크' 열
var MAX_PHOTOS = 5;               // 매물당 저장하는 현장 사진 최대 장수
var STATUS_ACTIVE = "진행중";
var STATUS_DONE = "계약완료";
var STATUS_DEAL = "계약완료(계약매물)";

// 영수증 탭 헤더 20열
var RECEIPT_HEADERS = [
  "발급시각", "귀하", "거래구분", "영수구분", "영수금액", "일금",
  "주소", "층수/호실", "보증금", "월세", "관리비",
  "계약일", "이사일", "임차인", "임차인연락처", "임대인", "임대인연락처", "계좌번호",
  "옵션·특약", "이미지링크"
];
var RECEIPT_WIDTHS = [150, 110, 70, 110, 100, 190, 230, 90, 100, 90, 90, 100, 100, 90, 120, 90, 120, 190, 320, 260];

var HEADER_BG = "#083224";
var HEADER_FG = "#F6F2E9";

var MARK_LABEL = { O: "O 만족", D: "△ 추가확인", X: "X 불만족" };

// ── 공통 유틸 ─────────────────────────────────────────────────
function pad2_(n) {
  var s = String(n == null ? "" : n);
  return s.length < 2 ? ("0" + s) : s;
}
function comma_(n) {
  var v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function numOrBlank_(v) {
  var n = Number(v);
  return (isFinite(n) && n > 0) ? n : "";
}
function text_(v) {
  return (v == null) ? "" : String(v).trim();
}
function sanitizeFileName_(name) {
  var s = text_(name).replace(/[\\\/:*?"<>|\r\n\t]+/g, "_").replace(/\s+/g, " ");
  if (s.length > 120) s = s.slice(0, 120);
  return s;
}

/** 매물번호 정규화 키 (v8 UPSERT 매칭용)
 *  숫자 2 · 문자열 "2" · "02" · "매물 2" · "매물2" → 모두 "2" (숫자 아니면 trim 문자열) */
function propNoKey_(v) {
  var s = text_(v).replace(/^매물\s*/i, "").replace(/,/g, "").trim();
  if (!s) return "";
  if (/^-?\d+(\.\d+)?$/.test(s)) return String(Number(s));
  return s;
}

/** 매물번호 실제 기록값: 정규화 숫자, 숫자가 아니면 순번(idx + 1) */
function propNoValue_(v, idx) {
  var k = propNoKey_(v);
  var n = Number(k);
  return (k !== "" && isFinite(n)) ? n : (idx + 1);
}

/** ISO 시각(예: 2026-12-24T10:30:15+09:00)을 한국시간 "YYYY-MM-DD HH:MM:SS"로 */
function formatKst_(value) {
  if (!value) return "";
  var d = (value instanceof Date) ? value : new Date(value);
  if (isNaN(d.getTime())) return String(value);
  var k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return k.getUTCFullYear() + "-" + pad2_(k.getUTCMonth() + 1) + "-" + pad2_(k.getUTCDate()) + " " +
    pad2_(k.getUTCHours()) + ":" + pad2_(k.getUTCMinutes()) + ":" + pad2_(k.getUTCSeconds());
}
function stampKst_(d) {
  var k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return k.getUTCFullYear() + pad2_(k.getUTCMonth() + 1) + pad2_(k.getUTCDate());
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ── 시트 준비 ─────────────────────────────────────────────────
/** 체크리스트 시트 (+ 헤더가 없거나 21열이 비어 있으면 자동 보완) */
function getChecklistSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : null;
  if (!sh) sh = ss.getSheets()[0];

  var firstCell = sh.getRange(1, 1).getValue();
  if (!firstCell) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.getRange(1, 1, 1, HEADERS.length)
      .setBackground(HEADER_BG).setFontColor(HEADER_FG).setFontWeight("bold").setVerticalAlignment("middle");
    sh.setFrozenRows(1);
    return sh;
  }
  // 기존 데이터는 그대로 두고, 비어 있는 헤더(21열 이미지링크 · 22열 상태 · 23열 현장사진링크)만 채움
  var lastCol = Math.max(sh.getLastColumn(), HEADERS.length);
  var headerRow = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var c = 20; c < HEADERS.length; c++) {
    if (!text_(headerRow[c])) {
      sh.getRange(1, c + 1).setValue(HEADERS[c])
        .setBackground(HEADER_BG).setFontColor(HEADER_FG).setFontWeight("bold").setVerticalAlignment("middle");
    }
  }
  try { if (sh.getFrozenRows() < 1) sh.setFrozenRows(1); } catch (ignore) {}
  return sh;
}

/** 영수증 시트 (없으면 자동 생성 + 헤더 서식) */
function getReceiptSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(RECEIPT_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(RECEIPT_SHEET_NAME);
  }
  var firstCell = sh.getRange(1, 1).getValue();
  if (!firstCell) {
    sh.getRange(1, 1, 1, RECEIPT_HEADERS.length).setValues([RECEIPT_HEADERS]);
    sh.getRange(1, 1, 1, RECEIPT_HEADERS.length)
      .setBackground(HEADER_BG).setFontColor(HEADER_FG).setFontWeight("bold")
      .setVerticalAlignment("middle").setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    try { sh.setRowHeight(1, 32); } catch (ignore) {}
    sh.setFrozenRows(1);
    try {
      for (var c = 0; c < RECEIPT_WIDTHS.length; c++) sh.setColumnWidth(c + 1, RECEIPT_WIDTHS[c]);
    } catch (ignore2) {}
  } else {
    // 헤더가 일부 비어 있으면 채워 넣기 (데이터는 건드리지 않음)
    var headerRow = sh.getRange(1, 1, 1, RECEIPT_HEADERS.length).getValues()[0];
    var missing = false;
    for (var i = 0; i < RECEIPT_HEADERS.length; i++) if (!text_(headerRow[i])) { missing = true; break; }
    if (missing) {
      sh.getRange(1, 1, 1, RECEIPT_HEADERS.length).setValues([RECEIPT_HEADERS])
        .setBackground(HEADER_BG).setFontColor(HEADER_FG).setFontWeight("bold").setVerticalAlignment("middle");
    }
  }
  return sh;
}

// ── Drive 이미지 저장 (비공개) ────────────────────────────────
function getOrCreateFolder_(name) {
  var it = DriveApp.getFoldersByName(name);
  while (it.hasNext()) {
    var f = it.next();
    try { if (f.isTrashed && f.isTrashed()) continue; } catch (ignore) {}
    return f;
  }
  return DriveApp.createFolder(name);
}

/**
 * dataURL("data:image/png;base64,...") 또는 순수 base64 → Drive 비공개 PNG 저장 → 파일 URL 반환
 * · 공유 권한(ANYONE_WITH_LINK 등)을 절대 추가하지 않음 → 대표님 계정만 접근 가능
 */
function saveImageToDrive_(dataUrl, fileName, folderName) {
  var raw = text_(dataUrl);
  if (!raw) return "";

  var mime = "image/png";
  var b64 = raw;
  var mm = /^data:([^;]+);base64,([\s\S]+)$/.exec(raw);
  if (mm) {
    mime = text_(mm[1]) || mime;
    b64 = mm[2];
  } else {
    var idx = raw.indexOf("base64,");
    if (idx >= 0) b64 = raw.slice(idx + 7);
  }
  b64 = b64.replace(/\s/g, "");
  if (!b64) return "";

  var bytes = Utilities.base64Decode(b64);
  var safe = sanitizeFileName_(fileName);
  if (!safe) safe = "gagam_" + stampKst_(new Date()) + "_" + new Date().getTime() + ".png";
  if (!/\.(png|jpe?g|webp)$/i.test(safe)) safe += (mime === "image/jpeg" ? ".jpg" : ".png");

  var folder = getOrCreateFolder_(folderName);
  var blob = Utilities.newBlob(bytes, mime, safe);
  var file = folder.createFile(blob);
  return file.getUrl();
}

// ── 체크리스트 ────────────────────────────────────────────────
/** 항목별상세 셀 내용: 상가·기타 조건 + 체크/메모가 있는 항목들 */
function buildDetail_(p) {
  var lines = [];
  var isShop = p.type === "shop";
  var shop = [];
  if (numOrBlank_(p.premium) !== "") shop.push("권리금 " + comma_(p.premium) + "원");
  if (isShop || text_(p.hopeBiz)) {
    if (text_(p.hopeBiz)) shop.push("희망업종 " + text_(p.hopeBiz));
    if (text_(p.recBiz)) shop.push("추천업종 " + text_(p.recBiz));
    if (text_(p.toilet)) shop.push("화장실 " + text_(p.toilet));
    if (text_(p.vat)) shop.push("부가세 " + text_(p.vat));
    if (text_(p.infra)) shop.push("인프라 " + text_(p.infra));
    if (text_(p.otherCond)) shop.push("기타조건 " + text_(p.otherCond));
  }
  if (shop.length) lines.push("[상가·기타조건] " + shop.join(" / "));

  var items = Array.isArray(p.items) ? p.items : [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var memo = text_(it.memo);
    var mark = text_(it.mark);
    if (!mark && !memo) continue;
    var label = MARK_LABEL[mark] || "메모";
    var line = pad2_(it.no || (i + 1)) + " " + text_(it.title) + ": " + label;
    if (memo) line += " — " + memo;
    lines.push(line);
  }
  return lines.join("\n");
}

function countMarks_(p) {
  var items = Array.isArray(p.items) ? p.items : [];
  var o = 0, d = 0, x = 0;
  for (var i = 0; i < items.length; i++) {
    var m = items[i] && items[i].mark;
    if (m === "O") o++;
    else if (m === "D") d++;
    else if (m === "X") x++;
  }
  var c = p.counts || {};
  var unchecked = (c.unchecked != null && isFinite(Number(c.unchecked)))
    ? Math.max(0, Number(c.unchecked))
    : Math.max(0, items.length - (o + d + x));
  return { o: o, d: d, x: x, unchecked: unchecked };
}

/** 매물 1개 → 시트 한 줄 (HEADERS 23열과 같은 순서 · 이미지링크·상태·현장사진링크는 끝에 붙임) */
function buildRow_(p, idx, savedAt, clientId, customer, imageLink, photoLinks) {
  var items = Array.isArray(p.items) ? p.items : [];
  var counts = countMarks_(p);
  var typeName = text_(p.typeName);
  if (!typeName) {
    typeName = p.type === "apt" ? "오피스텔 · 아파트"
             : p.type === "shop" ? "상가 임대 · 매매"
             : "원룸 · 투룸 · 다가구";
  }
  return [
    savedAt,
    clientId,
    text_(customer && customer.name),
    text_(customer && customer.phone),
    propNoValue_(p.no, idx),
    typeName,
    text_(p.name) || ("매물 " + (idx + 1)),
    text_(p.address),
    numOrBlank_(p.deposit),
    numOrBlank_(p.monthly),
    numOrBlank_(p.maintenance),
    numOrBlank_(p.salePrice),
    counts.o,
    counts.d,
    counts.x,
    counts.unchecked,
    buildDetail_(p),
    text_(p.satisfied),
    text_(p.revisit),
    text_(p.note),
    imageLink || "",
    STATUS_ACTIVE,
    photoLinks || ""
  ];
}

function defaultChecklistFileName_(p, idx, customer, savedAt) {
  var ymd = String(savedAt || "").slice(0, 10).replace(/-/g, "");
  if (!ymd) ymd = stampKst_(new Date());
  var who = text_(customer && customer.name).replace(/\s+/g, "") || "고객";
  var no = pad2_(propNoValue_(p.no, idx));
  var nm = (text_(p.name) || ("매물" + (idx + 1))).replace(/[\s\\\/:*?"<>|]+/g, "");
  return ymd + "_" + who + "_" + no + "_" + nm + ".png";
}

/**
 * 시트1 에서 (방문묶음ID + 매물번호 정규화 키) → 가장 마지막(최신) 매칭 행의 번호와 기존 표시값 맵 (v8 UPSERT)
 * · 기존 값 보존 판단용: 21열 이미지링크(인덱스 20) · 22열 상태(STATUS_COL-1) · 23열 현장사진링크(PHOTO_COL-1)
 * · clientId 가 비었거나 매물번호 키가 비면 매칭하지 않음
 */
function buildExistingChecklistIndex_(sheet) {
  var map = {};
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return map;
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!text_(r[0]) && !text_(r[2])) continue;
    var cid = text_(r[1]);
    var key = propNoKey_(r[4]);
    if (!cid || !key) continue;
    map[cid + "\u0000" + key] = { row: i + 2, values: r };
  }
  return map;
}

/** 체크리스트 1행 서식 — 보증금·월세·관리비·매매가(I~L열) 천 단위 콤마 / 항목별상세~현장사진링크(Q~W열) 줄바꿈 */
function formatChecklistRow_(sheet, rowNum) {
  try {
    sheet.getRange(rowNum, 9, 1, 4).setNumberFormat("#,##0");
    sheet.getRange(rowNum, 17, 1, 7).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  } catch (fmtErr) { /* 서식은 실패해도 데이터는 이미 기록됨 */ }
}

/**
 * 체크리스트 저장 처리 (POST 1건에 매물 1개 + 그 매물 요약 PNG + 현장 사진 최대 5장)
 * · v8: LockService.getScriptLock() tryLock(25000) 으로 동시 더블클릭까지 직렬화 (finally releaseLock)
 * · v8: 같은 방문묶음ID(clientId) + 같은 매물번호 의 기존 행이 있으면 append 하지 않고
 *       그 행(여러 개면 가장 마지막 = 최신 매칭 행)을 제자리 덮어쓰기(UPSERT)
 *       - 새 요청에 요약 이미지가 없으면 기존 21열 이미지링크 보존
 *       - 새 요청에 현장 사진이 없으면 기존 23열 현장사진링크 보존
 *       - 기존 22열 상태가 비어 있지 않으면(계약완료 등) 기존 상태 보존
 */
function handleChecklist_(data) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    locked = lock.tryLock(25000);
    if (!locked) return { ok: false, error: "LOCK_TIMEOUT" };

    var props = Array.isArray(data.properties) ? data.properties : [];
    if (!props.length) return { ok: true, rows: 0, images: 0, photos: 0, note: "no properties" };

    var sheet = getChecklistSheet_();
    var savedAt = formatKst_(data.savedAt || new Date());
    var clientId = text_(data.clientId);
    var customer = (data.customer && typeof data.customer === "object") ? data.customer : {};

    // v8 UPSERT: 같은 방문묶음ID + 매물번호 키의 기존 행을 한 번에 읽어 둔다 (쓰기는 이 아래에서만)
    var existingIndex = buildExistingChecklistIndex_(sheet);

    var results = [];
    var inserted = 0;
    var updated = 0;
    var imageCount = 0;
    var photoCount = 0;
    var imageErrors = [];
    var photoErrors = [];
    for (var i = 0; i < props.length; i++) {
      var p = props[i] || {};
      var link = "";
      if (text_(p.imageBase64)) {
        try {
          link = saveImageToDrive_(
            p.imageBase64,
            text_(p.imageFileName) || defaultChecklistFileName_(p, i, customer, savedAt),
            CHECK_IMAGE_FOLDER
          );
          if (link) imageCount++;
        } catch (imgErr) {
          imageErrors.push(String(imgErr));
          link = "이미지 저장 실패: " + String(imgErr);
        }
      }

      // v7/v8: 현장 사진 (최대 5장) → Drive 비공개 폴더에 저장 → 23열에 줄바꿈으로 기록
      var photos = Array.isArray(p.photos) ? p.photos : [];
      var photoLinks = [];
      for (var j = 0; j < photos.length && photoLinks.length < MAX_PHOTOS; j++) {
        var ph = photos[j] || {};
        var phData = text_(ph.dataUrl);
        if (!phData) continue;
        var baseName = defaultChecklistFileName_(p, i, customer, savedAt).replace(/\.png$/i, "");
        var phName = text_(ph.fileName);
        if (!phName) {
          var phExt = /^data:image\/png/i.test(phData) ? "png" : "jpg";
          phName = baseName + "_현장" + pad2_(photoLinks.length + 1) + "." + phExt;
        }
        try {
          var phLink = saveImageToDrive_(phData, phName, PHOTO_FOLDER);
          if (phLink) { photoLinks.push(phLink); photoCount++; }
        } catch (phErr) {
          photoErrors.push(String(phErr));
        }
      }

      var propKey = propNoKey_(propNoValue_(p.no, i));
      var matchKey = (clientId && propKey) ? (clientId + "\u0000" + propKey) : "";
      var existing = matchKey ? existingIndex[matchKey] : null;

      if (existing) {
        // 기존 행 제자리 덮어쓰기 — 새 요청에 없는 값(요약 이미지·현장 사진·상태)은 기존 값 보존
        var old = existing.values || [];
        var finalLink = text_(link);
        if ((!finalLink || /^이미지 저장 실패:/.test(finalLink)) && text_(old[20])) finalLink = text_(old[20]);
        var newPhotoCell = photoLinks.join("\n");
        var finalPhotoCell = newPhotoCell || text_(old[PHOTO_COL - 1]);
        var row = buildRow_(p, i, savedAt, clientId, customer, finalLink, finalPhotoCell);
        var oldStatus = text_(old[STATUS_COL - 1]);
        if (oldStatus) row[STATUS_COL - 1] = oldStatus; // 계약완료 등 기존 상태를 '진행중'으로 되돌리지 않음

        sheet.getRange(existing.row, 1, 1, HEADERS.length).setValues([row]);
        formatChecklistRow_(sheet, existing.row);
        updated++;
        results.push({ row: existing.row, mode: "updated", propNo: propKey });
      } else {
        var newRow = buildRow_(p, i, savedAt, clientId, customer, link, photoLinks.join("\n"));
        var writeRow = sheet.getLastRow() + 1;
        sheet.getRange(writeRow, 1, 1, HEADERS.length).setValues([newRow]);
        formatChecklistRow_(sheet, writeRow);
        inserted++;
        results.push({ row: writeRow, mode: "inserted", propNo: propKey });
        if (matchKey) {
          existingIndex[matchKey] = {
            row: writeRow,
            values: newRow.map(function (v) { return (v == null) ? "" : String(v); })
          };
        }
      }
    }

    var mode = (updated === 0) ? "inserted" : (inserted === 0 ? "updated" : "mixed");
    var lastResult = results.length ? results[results.length - 1] : { row: 0, mode: mode };
    return {
      ok: true,
      rows: results.length,
      inserted: inserted,
      updated: updated,
      mode: mode,
      row: lastResult.row,
      results: results,
      images: imageCount,
      photos: photoCount,
      clientId: clientId,
      seq: data.seq || 1,
      totalProperties: data.totalProperties || props.length,
      imageErrors: imageErrors,
      photoErrors: photoErrors
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { if (locked) lock.releaseLock(); } catch (ignore) {}
  }
}

// ── 영수증 ────────────────────────────────────────────────────
/** 주민번호/사업자번호 마스킹 — 이미 마스킹된 값은 그대로, 평문이 들어와도 뒷자리는 가려서 시트에 남김 */
function maskRrn_(v) {
  var raw = text_(v);
  if (!raw) return "";
  if (raw.indexOf("*") >= 0) return raw;
  var d = raw.replace(/[^0-9]/g, "");
  if (!d) return raw;
  if (d.length === 10 && (raw.indexOf("-") < 0 || /^\d{3}-\d{2}-\d{5}$/.test(raw))) return d.slice(0, 3) + "-" + d.slice(3, 5) + "-*****";
  if (d.length <= 6) return d.slice(0, 1) + new Array(Math.max(0, d.length)).join("*");
  if (d.length === 7) return d.slice(0, 1) + "******";
  var back = d.slice(6);
  var stars = "";
  for (var i = 1; i < back.length; i++) stars += "*";
  return d.slice(0, 6) + "-" + back.charAt(0) + stars;
}

/** 옵션·특약 셀: 옵션, 관리비 포함, 임차인 주소·주민번호(마스킹), 임대인 주소·주민번호(마스킹), 계약 상세, 추가 특약, 안내문 */
function buildReceiptDetail_(r) {
  var lines = [];
  var opts = Array.isArray(r.options) ? r.options : [];
  if (opts.length) lines.push("[옵션·시설] " + opts.join(", "));
  if (text_(r.maintenanceIncludes)) lines.push("[관리비 포함] " + text_(r.maintenanceIncludes));

  var t = (r.tenant && typeof r.tenant === "object") ? r.tenant : {};
  var l = (r.landlord && typeof r.landlord === "object") ? r.landlord : {};
  if (text_(t.address)) lines.push("[임차인 주소] " + text_(t.address));
  if (text_(t.rrn)) lines.push("[임차인 주민번호] " + maskRrn_(t.rrn));
  if (text_(t.bizNo)) lines.push("[사업자/법인번호] " + text_(t.bizNo));
  if (text_(l.address)) lines.push("[임대인 주소] " + text_(l.address));
  if (text_(l.rrn)) lines.push("[임대인 주민번호] " + maskRrn_(l.rrn));

  var detail = [];
  if (text_(r.period)) detail.push("계약기간 " + text_(r.period));
  if (text_(r.structure)) detail.push("구조/방향 " + text_(r.structure));
  if (text_(r.area)) detail.push("전용면적 약 " + text_(r.area) + "㎡");
  if (text_(r.heating)) detail.push("난방/사용연한 " + text_(r.heating));
  if (text_(r.elevator)) detail.push("승강기 " + text_(r.elevator));
  if (detail.length) lines.push("[계약 상세] " + detail.join(" / "));

  if (text_(r.issuer)) lines.push("[영수자] " + text_(r.issuer));
  if (text_(r.specialTerms)) lines.push("[추가 특약] " + text_(r.specialTerms));
  if (text_(r.notice)) lines.push("[안내] " + text_(r.notice));
  return lines.join("\n");
}

/** 영수증 1건 → '영수증' 탭 한 줄 (RECEIPT_HEADERS 20열 순서) */
function buildReceiptRow_(r, issuedAt, imageLink) {
  var t = (r.tenant && typeof r.tenant === "object") ? r.tenant : {};
  var l = (r.landlord && typeof r.landlord === "object") ? r.landlord : {};
  var payee = text_(r.payee) || text_(t.name);
  var amountFull = text_(r.amountFull) || text_(r.amountText);
  if (!amountFull && numOrBlank_(r.amount) !== "") amountFull = "일금 " + comma_(r.amount) + "원";
  return [
    issuedAt,
    payee,
    text_(r.dealType),
    text_(r.receiptType),
    numOrBlank_(r.amount),
    amountFull,
    text_(r.address),
    text_(r.unit),
    numOrBlank_(r.deposit),
    numOrBlank_(r.monthly),
    numOrBlank_(r.maintenance),
    text_(r.contractDate),
    text_(r.moveDate),
    text_(t.name),
    text_(t.phone),
    text_(l.name),
    text_(l.phone),
    text_(l.account),
    buildReceiptDetail_(r),
    imageLink || ""
  ];
}

/** 영수증 발급 처리 */
function handleReceipt_(data) {
  var r = (data.receipt && typeof data.receipt === "object") ? data.receipt : {};
  var sheet = getReceiptSheet_();
  var issuedAt = formatKst_(data.savedAt || new Date());

  var link = "";
  var imageNote = "";
  if (text_(data.imageBase64)) {
    try {
      var who = text_(r.payee) || text_((r.tenant && r.tenant.name)) || "귀하";
      var kind = text_(r.receiptType).split("·")[0] || "영수증";
      var defName = stampKst_(new Date()) + "_" + who.replace(/\s+/g, "") + "_영수증_" + kind.replace(/\s+/g, "") + ".png";
      link = saveImageToDrive_(data.imageBase64, text_(data.imageFileName) || defName, RECEIPT_IMAGE_FOLDER);
    } catch (imgErr) {
      imageNote = "이미지 저장 실패: " + String(imgErr);
    }
  }

  var row = buildReceiptRow_(r, issuedAt, link || imageNote);
  var startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, 1, RECEIPT_HEADERS.length).setValues([row]);

  try {
    sheet.getRange(startRow, 5, 1, 1).setNumberFormat("#,##0");   // 영수금액
    sheet.getRange(startRow, 9, 1, 3).setNumberFormat("#,##0");   // 보증금·월세·관리비
    sheet.getRange(startRow, 19, 1, 2).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  } catch (fmtErr) { /* 서식 실패해도 데이터는 기록됨 */ }

  return {
    ok: true,
    type: "receipt",
    row: startRow,
    image: !!link,
    imageNote: imageNote,
    clientId: text_(data.clientId)
  };
}

// ── 대표님 관리자 조회 (v4) ───────────────────────────────────
/** 길이가 같을 때만 문자 하나씩 비교 (단순 비교보다 타이밍 차이를 줄임) */
function samePin_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
  return diff === 0;
}

function numValue_(v) {
  var s = text_(v).replace(/,/g, "");
  if (!s) return 0;
  var n = Number(s);
  return isFinite(n) ? n : 0;
}
function linkValue_(v) {
  var s = text_(v);
  return /^https?:\/\//i.test(s) ? s : "";
}
/** 줄바꿈으로 묶인 링크 셀 → 유효한 http(s) 링크 배열 (v7 현장사진링크) */
function linkListValue_(v) {
  return text_(v).split(/\r?\n/).map(linkValue_).filter(function (u) { return !!u; });
}

/** 체크리스트 최근 행 → 최신순 객체 배열 */
function readChecklistForAdmin_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : null;
  if (!sh) sh = ss.getSheets()[0];
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  var start = Math.max(2, lastRow - ADMIN_RECENT_LIMIT + 1);
  var count = lastRow - start + 1;
  var width = Math.min(Math.max(sh.getLastColumn(), 1), HEADERS.length);
  var values = sh.getRange(start, 1, count, width).getDisplayValues();
  var out = [];
  for (var i = values.length - 1; i >= 0; i--) {
    var r = values[i];
    if (!text_(r[0]) && !text_(r[2])) continue;
    out.push({
      row: start + i,
      savedAt: text_(r[0]),
      groupId: text_(r[1]),
      name: text_(r[2]),
      phone: text_(r[3]),
      propNo: numValue_(r[4]),
      type: text_(r[5]),
      propName: text_(r[6]),
      address: text_(r[7]),
      deposit: numValue_(r[8]),
      monthly: numValue_(r[9]),
      maintenance: numValue_(r[10]),
      salePrice: numValue_(r[11]),
      o: numValue_(r[12]),
      d: numValue_(r[13]),
      x: numValue_(r[14]),
      unchecked: numValue_(r[15]),
      detail: text_(r[16]),
      satisfied: text_(r[17]),
      revisit: text_(r[18]),
      note: text_(r[19]),
      imageUrl: linkValue_(r[20]),
      status: text_(r[21]) || STATUS_ACTIVE,
      photoUrls: linkListValue_(r[PHOTO_COL - 1])
    });
  }
  return out;
}

/** 영수증 최근 행 → 최신순 객체 배열 (탭이 없으면 빈 배열, 새로 만들지 않음) */
function readReceiptsForAdmin_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(RECEIPT_SHEET_NAME);
  if (!sh) return [];
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  var start = Math.max(2, lastRow - ADMIN_RECENT_LIMIT + 1);
  var count = lastRow - start + 1;
  var width = Math.min(Math.max(sh.getLastColumn(), 1), RECEIPT_HEADERS.length);
  var values = sh.getRange(start, 1, count, width).getDisplayValues();
  var out = [];
  for (var i = values.length - 1; i >= 0; i--) {
    var r = values[i];
    if (!text_(r[0]) && !text_(r[1])) continue;
    out.push({
      row: start + i,
      issuedAt: text_(r[0]),
      payee: text_(r[1]),
      dealType: text_(r[2]),
      receiptType: text_(r[3]),
      amount: numValue_(r[4]),
      amountFull: text_(r[5]),
      address: text_(r[6]),
      unit: text_(r[7]),
      deposit: numValue_(r[8]),
      monthly: numValue_(r[9]),
      maintenance: numValue_(r[10]),
      contractDate: text_(r[11]),
      moveDate: text_(r[12]),
      tenantName: text_(r[13]),
      tenantPhone: text_(r[14]),
      landlordName: text_(r[15]),
      landlordPhone: text_(r[16]),
      account: text_(r[17]),
      detail: text_(r[18]),
      imageUrl: linkValue_(r[19])
    });
  }
  return out;
}

/** action === "admin_list" — PIN 검증 후에만 데이터 반환 */
function handleAdminList_(data) {
  var adminPin = String(ADMIN_PIN == null ? "" : ADMIN_PIN).trim();
  if (!adminPin) return { ok: false, error: "ADMIN_PIN_NOT_SET" };

  var pin = String((data && data.pin != null) ? data.pin : "").trim();
  if (!samePin_(pin, adminPin)) return { ok: false, error: "INVALID_PIN" };

  return {
    ok: true,
    action: "admin_list",
    checklists: readChecklistForAdmin_(),
    receipts: readReceiptsForAdmin_(),
    limits: { recent: ADMIN_RECENT_LIMIT },
    generatedAt: formatKst_(new Date())
  };
}

// ── 대표님 관리자 삭제 (v5) ──────────────────────────────────
/** Drive 파일 URL → 파일 ID 추출 (".../d/<id>/..." 또는 "...?id=<id>") */
function driveFileIdFromUrl_(url) {
  var s = text_(url);
  if (!s) return "";
  var m = /[?&]id=([\w-]+)/.exec(s);
  if (m) return m[1];
  m = /\/d\/([\w-]+)/.exec(s);
  return m ? m[1] : "";
}

/**
 * action === "admin_delete" — PIN 검증 + 행 번호·시각 이중 일치 후 1행 삭제 (v5)
 * · data: { action: "admin_delete", pin, sheet: "checklist" | "receipt", row, savedAt | issuedAt, name }
 * · 체크리스트(시트1): 1열=저장시각, 3열=고객이름, 21열=이미지링크
 * · 영수증(영수증): 1열=발급시각, 2열=귀하, 20열=이미지링크
 * · 행 번호가 밀렸거나 다른 행이면 절대 지우지 않고 ROW_MISMATCH 반환
 * · 이미지링크가 Drive 파일이면 휴지통으로 이동(실패해도 행 삭제는 진행)
 * · doPost 에서 LockService.getScriptLock() 을 잡은 상태로 호출합니다.
 */
function handleAdminDelete_(data) {
  var adminPin = String(ADMIN_PIN == null ? "" : ADMIN_PIN).trim();
  if (!adminPin) return { ok: false, error: "ADMIN_PIN_NOT_SET" };

  var pin = String((data && data.pin != null) ? data.pin : "").trim();
  if (!samePin_(pin, adminPin)) return { ok: false, error: "INVALID_PIN" };

  var kind = text_(data && data.sheet);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = null;
  var stamp = "";
  var width = HEADERS.length;
  if (kind === "checklist") {
    sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : null;
    if (!sh) sh = ss.getSheets()[0];
    stamp = text_(data && data.savedAt);
  } else if (kind === "receipt") {
    sh = ss.getSheetByName(RECEIPT_SHEET_NAME);
    stamp = text_(data && data.issuedAt) || text_(data && data.savedAt);
    width = RECEIPT_HEADERS.length;
  } else {
    return { ok: false, error: "INVALID_SHEET" };
  }
  if (!sh) return { ok: false, error: "SHEET_NOT_FOUND" };

  var row = Number(data && data.row);
  var lastRow = sh.getLastRow();
  if (!isFinite(row) || Math.floor(row) !== row || row < 2 || row > lastRow) {
    return { ok: false, error: "ROW_MISMATCH" };
  }
  if (!stamp) return { ok: false, error: "ROW_MISMATCH" };

  // 지우기 직전 행을 다시 읽어 시각(과 이름)이 정확히 같은지 확인 — 다른 행이면 절대 지우지 않음
  var values = sh.getRange(row, 1, 1, width).getDisplayValues()[0];
  if (text_(values[0]) !== stamp) return { ok: false, error: "ROW_MISMATCH" };
  var reqName = text_(data && data.name);
  if (reqName) {
    var currentName = text_(kind === "checklist" ? values[2] : values[1]);
    if (currentName !== reqName) return { ok: false, error: "ROW_MISMATCH" };
  }

  // 체크리스트 22열(상태)이 끝 · 21열(인덱스 20)=요약 이미지 · 23열(인덱스 22)=현장 사진 링크들(줄바꿈)
  var imageLink = text_(values[kind === "checklist" ? 20 : width - 1]);
  var extraPhotoLinks = (kind === "checklist") ? linkListValue_(values[PHOTO_COL - 1]) : [];
  var trashedImage = false;
  var trashedPhotos = 0;
  var fileId = driveFileIdFromUrl_(imageLink);
  if (fileId) {
    try {
      DriveApp.getFileById(fileId).setTrashed(true);
      trashedImage = true;
    } catch (ignoreTrash) { trashedImage = false; }
  }
  for (var pi = 0; pi < extraPhotoLinks.length; pi++) {
    var pFileId = driveFileIdFromUrl_(extraPhotoLinks[pi]);
    if (!pFileId) continue;
    try {
      DriveApp.getFileById(pFileId).setTrashed(true);
      trashedPhotos++;
    } catch (ignorePhotoTrash) { /* 실패한 사진은 건너뛰고 행 삭제는 진행 */ }
  }

  sh.deleteRow(row);
  return {
    ok: true, action: "admin_delete", sheet: kind, deletedRow: row,
    trashedImage: trashedImage, trashedPhotos: trashedPhotos
  };
}

// ── 대표님 관리자 상태 변경 (v6) ──────────────────────────────
/**
 * action === "admin_complete" | "admin_reopen" — PIN 검증 + 행 번호·시각 일치 확인 후
 * 같은 방문묶음(groupId) 전체의 22열 '상태'를 바꿉니다.
 * · admin_complete(done=true) : 요청 행 → "계약완료(계약매물)", 같은 묶음 나머지 → "계약완료"
 *                              (groupId 가 비면 요청 행만 "계약완료(계약매물)")
 * · admin_reopen(done=false)  : 같은 묶음(groupId 가 비면 요청 행만) 전체 → "진행중"
 * · doPost 에서 LockService 잠금을 잡은 상태로 호출합니다.
 */
function handleAdminStatus_(data, done) {
  var adminPin = String(ADMIN_PIN == null ? "" : ADMIN_PIN).trim();
  if (!adminPin) return { ok: false, error: "ADMIN_PIN_NOT_SET" };
  var pin = String((data && data.pin != null) ? data.pin : "").trim();
  if (!samePin_(pin, adminPin)) return { ok: false, error: "INVALID_PIN" };

  var sh = getChecklistSheet_();
  var lastRow = sh.getLastRow();
  var row = Number(data && data.row);
  var stamp = text_(data && data.savedAt);
  if (!isFinite(row) || Math.floor(row) !== row || row < 2 || row > lastRow || !stamp) {
    return { ok: false, error: "ROW_MISMATCH" };
  }

  var width = HEADERS.length;
  var values = sh.getRange(2, 1, lastRow - 1, width).getDisplayValues();
  var target = values[row - 2];
  if (!target || text_(target[0]) !== stamp) return { ok: false, error: "ROW_MISMATCH" };

  var groupId = text_(data && data.groupId);
  if (groupId && text_(target[1]) !== groupId) return { ok: false, error: "ROW_MISMATCH" };

  var statusIdx = STATUS_COL - 1; // 22열 '상태'만 읽고 씀 (23열 현장사진링크 보존)
  var statuses = [];
  var updated = 0;
  var changed = false;
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var isTarget = (i === row - 2);
    var inScope = isTarget || (groupId && text_(r[1]) === groupId);
    var next = text_(r[statusIdx]);
    if (inScope && (text_(r[0]) || text_(r[2]))) {
      next = done ? (isTarget ? STATUS_DEAL : STATUS_DONE) : STATUS_ACTIVE;
      updated++;
    }
    if (next !== text_(r[statusIdx])) changed = true;
    statuses.push([next]);
  }
  if (changed) sh.getRange(2, STATUS_COL, statuses.length, 1).setValues(statuses);

  return { ok: true, action: done ? "admin_complete" : "admin_reopen", updatedRows: updated };
}

// ── 웹앱 진입점 ───────────────────────────────────────────────
/** 상태 확인용 (GET) — 데이터는 절대 반환하지 않음 */
function doGet() {
  return json_({ ok: true, service: "gagam-web-v8", mode: "write-only + admin(read/delete/status/photos) · upsert" });
}

/** POST: admin_list → 조회 / admin_delete·admin_complete·admin_reopen → 관리자 변경 / data.type === "receipt" → 영수증 / 그 외 → 체크리스트 */
function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return json_({ ok: false, error: "empty body" });
  }

  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "invalid json" });
  }

  // 관리자 조회는 시트 쓰기가 아니므로 잠금 없이 바로 처리 (고객 저장을 막지 않음)
  if (data && data.action === "admin_list") {
    try {
      return json_(handleAdminList_(data));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    }
  }

  // 관리자 삭제(v5)·계약 완료/복귀(v6)는 시트·Drive 를 바꾸므로 고객 저장과 같은 잠금 안에서 처리
  if (data && (data.action === "admin_delete" || data.action === "admin_complete" || data.action === "admin_reopen")) {
    var adminLock = LockService.getScriptLock();
    try {
      adminLock.waitLock(20000);
      if (data.action === "admin_delete") return json_(handleAdminDelete_(data));
      return json_(handleAdminStatus_(data, data.action === "admin_complete"));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    } finally {
      try { adminLock.releaseLock(); } catch (ignore) {}
    }
  }

  // 영수증은 여기서 잠금을 잡고 처리
  // (v8: 체크리스트는 handleChecklist_ 내부에서 tryLock(25000)으로 직접 잠궠 UPSERT 를 직렬화 —
  //      바깥에서 이중으로 잠그지 않아 tryLock 실패 오탐을 막음)
  if (data && data.type === "receipt") {
    var lock = LockService.getScriptLock();
    try {
      lock.waitLock(20000);
      return json_(handleReceipt_(data));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    } finally {
      try { lock.releaseLock(); } catch (ignore) {}
    }
  }

  // 체크리스트 저장(v8) — handleChecklist_ 가 LockService.getScriptLock().tryLock(25000) 직접 잠금
  try {
    return json_(handleChecklist_(data));
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** Drive 권한 재승인용 테스트 함수 — Apps Script 편집기에서 실행하면 Drive 접근 권한 승인 창이 뜸 (실제 데이터는 건드리지 않음) */
function allowDrive() {
  DriveApp.createFolder("_test").setTrashed(true);
}
