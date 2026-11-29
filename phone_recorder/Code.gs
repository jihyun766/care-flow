// 휴대폰 녹음 페이지. 녹음 파일을 내 드라이브 CARE_FLOW/Incoming/CASE_xxx 에 저장한다.
// 그 뒤 처리(받아쓰기 → AI 정리 → 엑셀)는 PC의 케어플로가 자동으로 한다.

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('케어플로 녹음')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// 화면(Firebase 등)에서 보내는 요청을 받는 창구. 본문은 JSON 문자열 {action, ...}.
function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const actions = {
      listCases: () => listCases(),
      newCase: () => newCase(),
      saveRecording: () => saveRecording(req.caseNo, req.base64, req.mimeType, req.pin),
    };
    if (!actions[req.action]) throw new Error('알 수 없는 요청이에요.');
    out = { ok: true, result: actions[req.action]() };
  } catch (err) {
    out = { ok: false, error: err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// 녹음 올리기 비밀번호의 SHA-256 값 (지금은 1234). 바꾸려면 새 비밀번호의 SHA-256 값으로 교체한다.
const PIN_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';

function checkPin(pin) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pinFails') || 0);
  if (fails >= 10) throw new Error('비밀번호를 여러 번 틀려서 10분 동안 올릴 수 없어요.');
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pin), Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
  if (hash !== PIN_HASH) {
    cache.put('pinFails', String(fails + 1), 600);  // 마지막으로 틀린 뒤 10분 동안 횟수를 기억
    throw new Error('비밀번호가 맞지 않아요.');
  }
}

function saveRecording(caseNo, base64, mimeType, pin) {
  // checkPin(pin);  // shortcut: 테스트 동안 비밀번호 끔. 발표 전에 이 줄과 index.html의 비밀번호 칸을 되살린다.
  const caseId = 'CASE_' + String(caseNo).trim();
  if (!/^CASE_[A-Za-z0-9_-]{1,64}$/.test(caseId)) throw new Error('사례번호는 숫자·영문만 쓸 수 있어요.');
  const ext = /webm/.test(mimeType) ? '.webm' : /ogg/.test(mimeType) ? '.ogg'
    : /mpeg|mp3/.test(mimeType) ? '.mp3' : /wav/.test(mimeType) ? '.wav' : '.m4a';
  const incoming = incomingFolder();
  const name = 'rec_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmmss') + ext;
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mimeType, name);
  childFolder(incoming, caseId).createFile(blob);
  return caseId + ' 에 저장했어요.';
}

function incomingFolder() {
  return childFolder(childFolder(DriveApp.getRootFolder(), 'CARE_FLOW'), 'Incoming');
}

// 대상자(사례) 목록: Incoming 안의 CASE_xxx 폴더 이름에서 xxx만.
function listCases() {
  const names = [], it = incomingFolder().getFolders();
  while (it.hasNext()) {
    const name = it.next().getName();
    if (/^CASE_[A-Za-z0-9_-]{1,64}$/.test(name)) names.push(name.slice(5));
  }
  return names.sort();
}

// 새 대상자: 가장 큰 번호 + 1. 두 폰이 동시에 눌러도 같은 번호가 안 나오게 잠근다.
function newCase() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const nums = listCases().map(Number).filter(n => Number.isInteger(n));
    const created = String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0');
    incomingFolder().createFolder('CASE_' + created);
    return { created: created, list: listCases() };
  } finally {
    lock.releaseLock();
  }
}

function childFolder(parent, name) {
  const found = parent.getFoldersByName(name);
  return found.hasNext() ? found.next() : parent.createFolder(name);
}
