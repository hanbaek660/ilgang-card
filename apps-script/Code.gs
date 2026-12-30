/**
 * 일강삼목 카드 저장소 (구글 시트에 붙여 쓰는 Apps Script)
 * 쓰는 법은 설치안내.md 를 보세요.
 *
 * - 직원: 비밀번호 없이 이름만으로 들어옴. 카드 시트(또는 '명단' 시트)에 있는 이름만 되고, 그 이름의 카드만 보고 고칩니다.
 * - 관리자: 아래 ADMINS 에 적힌 사람만. 모든 카드를 보고 고칩니다.
 * - 보기만: VIEW_ONLY 에 적힌 사람. 처음에 숫자 네 자리를 정하고 다음부터 그 숫자로 들어옵니다. 본인이 제출한 카드만 모두 보고 엑셀로 받을 수 있습니다.
 *
 * 관리자 비밀번호는 구글 시트 안에서만 바꿔 적습니다.
 * (이 파일을 깃허브에 올릴 때는 비밀번호를 적지 않은 채로 둡니다)
 */
var ADMINS = {
  '한주아': '여기에_비밀번호'
};
var VIEW_ONLY = ['이주현', '김진한'];
var SHEET_NAME = '일강삼목';
var MEMBER_SHEET = '회원';
var ROSTER_SHEET = '명단'; // 이 이름의 시트를 만들고 A열에 직원 이름을 적어 두면, 카드가 아직 없는 사람도 들어올 수 있습니다
var HEAD = ['id', '이름', '영문 직함', '목표', '실천 1', '실천 2', '실천 3', '고친 때', '사진'];
var PHOTO_SHEET = '사진'; // 직원이 고를 작은 사진 (이름, 2024, 2026)
var PHOTO_YEARS = ['2024', '2026', 'send']; // send: 메신저로 따로 받은 사진
var BIG_SHEET = '사진원본'; // 카드를 만들 큰 사진. 관리자만 받음 (한 칸에 다 안 들어가 8칸으로 나눠 둠)
var BIG_PARTS = 8;

function doPost(e) {
  var out;
  try {
    out = handle(JSON.parse(e.postData.contents));
  } catch (err) {
    out = { ok: false, error: '처리하다 문제가 생겼습니다: ' + err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('일강삼목 카드 저장소가 켜져 있습니다.');
}

function handle(b) {
  var name = clip(b.name, 20), pin = String(b.pin == null ? '' : b.pin);
  var isAdminName = ADMINS.hasOwnProperty(name), isViewer = VIEW_ONLY.indexOf(name) >= 0;
  if (!name) return { ok: false, error: '이름을 적어 주세요.' };

  if (b.action === 'signup' && isViewer) return signup(name, pin);
  // 비밀번호가 필요한 사람이 이름만 넣었으면 비밀번호 칸을 띄우게 알려 줌 (first: 아직 정하지 않음)
  if ((isAdminName || isViewer) && !pin) return { ok: false, needPin: true, first: isViewer && !member(name), error: '비밀번호를 적어 주세요.' };

  // 여러 번 틀리면 잠깐 막음 (숫자 네 자리를 하나씩 넣어 보는 것을 막기 위함)
  var cache = CacheService.getScriptCache(), failKey = 'fail_' + name;
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= 5) return { ok: false, error: '여러 번 틀려 잠시 막혔습니다. 10분 뒤에 다시 해 주세요.' };

  var role = null;
  if (isAdminName) {
    var apw = ADMINS[name];
    if (apw && apw.indexOf('여기에') !== 0 && pin === apw) role = 'admin';
  } else if (isViewer) {
    var m = member(name);
    if (m && m.hash === hash(m.salt, pin)) role = 'viewer';
  } else {
    if (rowOf('name', name) > 0 || rosterNames().indexOf(name) >= 0) role = 'staff';
    else return { ok: false, error: '명단에 없는 이름입니다. 이름을 다시 확인하거나 담당자에게 알려 주세요.' };
  }
  if (!role) {
    cache.put(failKey, String(fails + 1), 600);
    return { ok: false, error: '비밀번호가 맞지 않습니다.' };
  }
  if (fails) cache.remove(failKey);

  if (b.action === 'login') return { ok: true, role: role, name: name };
  if (b.action === 'mine') return { ok: true, entry: findBy('name', name) };

  // 본인 사진만 내려줌
  if (b.action === 'myphotos') return { ok: true, photos: photosOf(name) };

  if (b.action === 'submit') {
    var e = b.entry || {};
    var byAdmin = role === 'admin' && b.asAdmin;
    var row = {
      name: byAdmin ? clip(e.name, 20) : name, // 직원은 본인 카드만 고칠 수 있음
      title: clip(e.title, 40), goal: clip(e.goal, 100),
      i1: clip(e.i1, 120), i2: clip(e.i2, 120), i3: clip(e.i3, 120)
    };
    if (!row.name) return { ok: false, error: '이름을 적어 주세요.' };
    return locked(function () {
      var sh = sheet();
      var at = byAdmin && e.id ? rowOf('id', e.id) : rowOf('name', row.name);
      var id = at > 0 ? sh.getRange(at, 1).getDisplayValue() : Utilities.getUuid();
      // 고친 때가 비어 있으면 미제출. 관리자가 고친 것은 제출로 치지 않고 전 상태를 그대로 둠
      var now = byAdmin ? (at > 0 ? sh.getRange(at, 8).getDisplayValue() : '') : new Date().toISOString();
      // 사진: 2024 / 2026 / send(메신저로 따로 보냄). 안 보냈으면 전에 고른 것을 그대로 둠
      var photo = ['2024', '2026', 'send'].indexOf(e.photo) >= 0 ? e.photo : (at > 0 ? sh.getRange(at, 9).getDisplayValue().trim() : '');
      var values = [id, row.name, row.title, row.goal, row.i1, row.i2, row.i3, now, photo].map(safe);
      if (at > 0) sh.getRange(at, 1, 1, HEAD.length).setValues([values]);
      else sh.appendRow(values);
      row.id = id; row.updated = now; row.photo = photo;
      return { ok: true, entry: row };
    });
  }

  if (b.action === 'list' && role === 'viewer') return { ok: true, entries: all().filter(function (x) { return x.updated; }), members: [], photoVers: photoVers() };
  if (b.action === 'list' && role === 'admin') return { ok: true, entries: all(), members: members().map(function (x) { return x.name; }), photoVers: photoVers() };
  // 카드에 넣을 큰 사진: 관리자는 모두, 보기만 하는 사람은 제출한 카드의 것만
  if (b.action === 'bigphoto' && (role === 'admin' || role === 'viewer')) {
    var pw = clip(b.who, 20), pr = role === 'admin' ? 0 : rowOf('name', pw);
    if (role === 'viewer' && (pr < 1 || !sheet().getRange(pr, 8).getDisplayValue())) return { ok: false, error: '제출한 카드의 사진만 볼 수 있습니다.' };
    var key = pw + '#' + clip(b.year, 4), bs = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BIG_SHEET);
    var br = bs ? photoRow(bs, key) : 0;
    return { ok: true, data: br > 0 ? bs.getRange(br, 2, 1, BIG_PARTS).getValues()[0].join('') : '' };
  }
  if (role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };

  if (b.action === 'setphoto') {
    var who2 = clip(b.who, 20), col = PHOTO_YEARS.indexOf(String(b.year)) + 2, data = String(b.data || ''), big = String(b.big || '');
    if (big && (!/^data:image\/(webp|png|jpeg);base64,/.test(big) || /[^A-Za-z0-9+\/=]/.test(big.slice(big.indexOf(',') + 1)) || big.length > 49000 * BIG_PARTS)) return { ok: false, error: '큰 사진을 넣을 수 없습니다.' };
    if (col < 2 || !/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(data) || data.length > 49000) return { ok: false, error: '사진을 넣을 수 없습니다.' };
    if (rowOf('name', who2) < 1) return { ok: false, error: '그 이름의 카드가 없습니다.' };
    return locked(function () {
      var sh = photoSheet(), at = photoRow(sh, who2);
      if (at < 1) { sh.appendRow([safe(who2), '', '']); at = sh.getLastRow(); }
      sh.getRange(at, col).setValue(data);
      if (big) {
        var bs = makeSheet(BIG_SHEET, ['이름', '1', '2', '3', '4', '5', '6', '7', '8']), key = who2 + '#' + b.year, br = photoRow(bs, key), parts = [];
        for (var i = 0; i < BIG_PARTS; i++) parts.push(safe(big.slice(i * 49000, (i + 1) * 49000)));
        if (br < 1) br = bs.getLastRow() + 1;
        bs.getRange(br, 1, 1, BIG_PARTS + 1).setValues([[safe(key)].concat(parts)]);
        bs.getRange(br, BIG_PARTS + 2).setValue('v' + Date.now()); // 바뀐 때 (다른 컴퓨터가 옛 사진을 새로 받게)
      }
      return { ok: true };
    });
  }
  if (b.action === 'delete') {
    return locked(function () {
      var r = rowOf('id', b.id);
      if (r > 0) sheet().deleteRow(r);
      return { ok: true };
    });
  }
  if (b.action === 'reset') {
    var who = clip(b.who, 20);
    return locked(function () {
      var list = members();
      for (var i = 0; i < list.length; i++) {
        if (list[i].name === who) { memberSheet().deleteRow(i + 2); cache.remove('fail_' + who); return { ok: true }; }
      }
      return { ok: false, error: '그 이름으로 정한 비밀번호가 없습니다.' };
    });
  }
  return { ok: false, error: '알 수 없는 요청입니다.' };
}

function signup(name, pin) {
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: '비밀번호는 숫자 네 자리로 정해 주세요.' };
  return locked(function () {
    if (member(name)) return { ok: false, error: '이미 비밀번호를 정한 이름입니다. 그 비밀번호로 들어와 주세요.' };
    var salt = Utilities.getUuid();
    memberSheet().appendRow([safe(name), salt, hash(salt, pin), new Date().toISOString()]);
    return { ok: true, role: 'viewer', name: name };
  });
}

function locked(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// 비밀번호는 그대로 적어 두지 않고 알아볼 수 없게 바꿔서 둠
function hash(salt, pin) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8);
  return bytes.map(function (x) { return ('0' + (x & 0xff).toString(16)).slice(-2); }).join('');
}

function makeSheet(name, head) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');
  }
  return sh;
}
function sheet() { return makeSheet(SHEET_NAME, HEAD); }
function photoSheet() { return makeSheet(PHOTO_SHEET, ['이름'].concat(PHOTO_YEARS)); }
function photoVers() {
  var bs = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BIG_SHEET), n = bs ? bs.getLastRow() - 1 : 0, out = {};
  if (n < 1) return out;
  var k = bs.getRange(2, 1, n, 1).getDisplayValues(), v = bs.getRange(2, BIG_PARTS + 2, n, 1).getDisplayValues();
  for (var i = 0; i < n; i++) out[k[i][0]] = v[i][0];
  return out;
}
function photoRow(sh, name) {
  var list = rows(sh, 1);
  for (var i = 0; i < list.length; i++) if (list[i][0].trim() === name) return i + 2;
  return 0;
}
function photosOf(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PHOTO_SHEET), out = {};
  var at = sh ? photoRow(sh, name) : 0;
  if (at < 1) return out;
  var v = sh.getRange(at, 2, 1, PHOTO_YEARS.length).getValues()[0];
  PHOTO_YEARS.forEach(function (y, i) { if (v[i]) out[y] = String(v[i]); });
  return out;
}
function memberSheet() { return makeSheet(MEMBER_SHEET, ['이름', 'salt', 'hash', '가입한 때']); }

function clip(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
// 시트가 글을 계산식으로 잘못 읽지 않도록, 위험한 첫 글자 앞에 빈칸을 하나 둠
function safe(v) { return /^[=+\-@]/.test(v) ? ' ' + v : v; }

function rows(sh, width) {
  var n = sh.getLastRow() - 1;
  return n < 1 ? [] : sh.getRange(2, 1, n, width).getDisplayValues();
}
function all() {
  return rows(sheet(), HEAD.length).map(function (r) {
    return { id: r[0], name: r[1].trim(), title: r[2].trim(), goal: r[3].trim(), i1: r[4].trim(), i2: r[5].trim(), i3: r[6].trim(), updated: r[7].trim(), photo: r[8].trim() };
  });
}
function members() {
  return rows(memberSheet(), 3).map(function (r) { return { name: r[0].trim(), salt: r[1], hash: r[2] }; });
}
function member(name) {
  var list = members();
  for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
  return null;
}
function rosterNames() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ROSTER_SHEET);
  if (!sh || sh.getLastRow() < 1) return [];
  return sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().map(function (r) { return r[0].trim(); }).filter(String);
}
function findBy(key, value) {
  var list = all();
  for (var i = 0; i < list.length; i++) if (list[i][key] === value) return list[i];
  return null;
}
// 찾는 값이 있는 줄 번호 (없으면 0)
function rowOf(key, value) {
  var list = all();
  for (var i = 0; i < list.length; i++) if (list[i][key] === value) return i + 2;
  return 0;
}
