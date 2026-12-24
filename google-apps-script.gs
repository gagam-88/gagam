/**
 * ═══════════════════════════════════════════════════════════════
 *  가감 고객 체크리스트 v2 — Google Apps Script (웹앱 doPost)
 *  시트: 가감 고객 체크리스트
 *  https://docs.google.com/spreadsheets/d/1ofXl6eBrBiT2teM_pkPmDXPmwybocdpFEUmbp6uN_IM/edit
 *
 *  설치 방법: 이 시트에서 [확장 프로그램 → Apps Script] → 이 코드 전체 붙여넣기
 *             → 저장 → [배포 → 새 배포 → 웹 앱] → 액세스 권한: 모든 사용자
 *             → 배포 → 나오는 웹 앱 URL(.../exec)을 짜루에게 전달
 *
 *  · 쓰기 전용(POST append)만 합니다. 고객 데이터를 조회/반환하는 기능 없음.
 *  · 페이지가 보내는 본문: Content-Type text/plain JSON (CORS 안전)
 *      { version:2, clientId:"G-261224-AB12", savedAt:"2026-12-24T10:30:15+09:00",
 *        customer:{ name:"김지민", phone:"010-1234-5678" },
 *        properties:[ { no:1, typeName:"…", name:"…", address:"…",
 *                       deposit:10000000, monthly:500000, maintenance:70000, salePrice:0,
 *                       premium:0, hopeBiz:"", recBiz:"", infra:"", toilet:"", vat:"", otherCond:"",
 *                       counts:{o:3,d:1,x:0,unchecked:6},
 *                       items:[{no:1,title:"채광·햇빛",mark:"O",memo:""}, …],
 *                       satisfied:"…", revisit:"…", note:"…" }, … ] }
 *  · 매물 하나가 시트 한 줄(row). 같은 방문의 매물들은 방문묶음ID(clientId)로 묶입니다.
 * ═══════════════════════════════════════════════════════════════
 */

// 대상 탭 이름. 비우면("") 첫 번째 탭에 기록합니다.
var SHEET_NAME = "시트1";

// 헤더 20열 (index.html / Apps Script / 실제 시트 헤더가 모두 같은 순서여야 함)
var HEADERS = [
  "저장시각", "방문묶음ID", "고객이름", "연락처",
  "매물번호", "매물유형", "매물명", "주소",
  "보증금", "월세", "관리비", "매매가",
  "만족(O)", "확인(△)", "불만족(X)", "미체크",
  "항목별상세", "종합만족도", "재방문·계약의향", "추가메모"
];

var MARK_LABEL = { O: "O 만족", D: "△ 추가확인", X: "X 불만족" };

/** 시트 가져오기 (+ 헤더가 없으면 자동 생성) */
function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : null;
  if (!sh) sh = ss.getSheets()[0];

  var firstCell = sh.getRange(1, 1).getValue();
  if (!firstCell) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.getRange(1, 1, 1, HEADERS.length)
      .setBackground("#083224")
      .setFontColor("#F6F2E9")
      .setFontWeight("bold")
      .setVerticalAlignment("middle");
    sh.setFrozenRows(1);
  }
  return sh;
}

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

/** ISO 시각(예: 2026-12-24T10:30:15+09:00)을 한국시간 "YYYY-MM-DD HH:MM:SS"로 */
function formatKst_(value) {
  if (!value) return "";
  var d = (value instanceof Date) ? value : new Date(value);
  if (isNaN(d.getTime())) return String(value);
  var k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return k.getUTCFullYear() + "-" + pad2_(k.getUTCMonth() + 1) + "-" + pad2_(k.getUTCDate()) + " " +
    pad2_(k.getUTCHours()) + ":" + pad2_(k.getUTCMinutes()) + ":" + pad2_(k.getUTCSeconds());
}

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

/** 매물 1개 → 시트 한 줄 (HEADERS 20열과 같은 순서) */
function buildRow_(p, idx, savedAt, clientId, customer) {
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
    p.no ? Number(p.no) : (idx + 1),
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
    text_(p.note)
  ];
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 상태 확인용 (GET) — 데이터는 절대 반환하지 않음 */
function doGet() {
  return json_({ ok: true, service: "gagam-checklist-v2", mode: "write-only" });
}

/** 저장하기 버튼 → 매물 배열 한 번에 append */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);

    if (!e || !e.postData || !e.postData.contents) {
      return json_({ ok: false, error: "empty body" });
    }

    var data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (err) {
      return json_({ ok: false, error: "invalid json" });
    }

    var props = Array.isArray(data.properties) ? data.properties : [];
    if (!props.length) {
      return json_({ ok: true, rows: 0, note: "no properties" });
    }

    var sheet = getSheet_();
    var savedAt = formatKst_(data.savedAt || new Date());
    var clientId = text_(data.clientId);
    var customer = (data.customer && typeof data.customer === "object") ? data.customer : {};

    var rows = [];
    for (var i = 0; i < props.length; i++) {
      rows.push(buildRow_(props[i] || {}, i, savedAt, clientId, customer));
    }

    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, HEADERS.length).setValues(rows);

    // 보증금·월세·관리비·매매가(I~L열) 천 단위 콤마 표시
    try {
      sheet.getRange(startRow, 9, rows.length, 4).setNumberFormat("#,##0");
      sheet.getRange(startRow, 17, rows.length, 4).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    } catch (fmtErr) { /* 서식은 실패해도 데이터는 이미 기록됨 */ }

    return json_({ ok: true, rows: rows.length, clientId: clientId });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}
