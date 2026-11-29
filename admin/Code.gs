// 케어플로 관리 페이지용 데이터 창구(화면 없음).
// 화면은 Firebase(https://careflow-f8c4f.web.app/admin)에서 열고,
// 매 요청마다 Firebase ID 토큰을 검증한 뒤 DB의 '사용자' 시트에서 역할(관리자/사례관리자)을 확인한다.
// DB = 내 드라이브 CARE_FLOW/CARE_FLOW_DB 스프레드시트.
// PC가 드라이브에 만든 초안(CARE_FLOW/Data/CASE_xxx/<원본ID>/draft.json)을 불러와 사례관리자가 고치고 관리자가 승인한다.

const SUPER_ADMIN = 'geenparkai@gmail.com';
// 과제 데모용 전체 체험 모드(가상 역할극 데이터 조회·수정·저장·승인·초안 불러오기 허용).
// 개인 이메일·사용자 관리·시트 링크는 로그인한 관리자만 열람 가능. 과제 종료 후 false로 바꾸면 로그인 필수.
const DEMO_PUBLIC_VIEW = true;
const FIREBASE_API_KEY = 'AIzaSyD6WotDrhadTY120Xz-Wah0D5baSg59KQs';
const PRI = ['상', '중', '하'], STEP = ['예정', '진행', '완료', '보류'], STATE = ['AI 초안', '검토중', '승인'];
const ROLES = ['관리자', '사례관리자'], ACTIVE = ['사용', '중지'];
const TABS = {
  상담기록: ['상담ID', '대상자ID', '상담일시', '상담유형', '주요상담내용', '대상자진술', '관찰사항', '위험징후',
          '제공서비스', '후속조치', '추가확인', '상태', '수정일시', '승인일시', '원문', '원본ID',
          'AI제안_관찰사항', 'AI제안_위험징후', 'AI제안_제공서비스', 'AI제안_후속조치',
          '담당자', '최종수정자', '승인자'],
  욕구: ['욕구ID', '상담ID', '대상자ID', '욕구영역', '구체적욕구', '우선순위', '개입계획', 'AI제안_개입계획', '목표기한'],
  후속조치: ['개입ID', '상담ID', '대상자ID', '개입내용', '우선순위', '예정일', '진행상태', '결과'],
  사용자: ['이메일', '이름', '역할', '사용여부'],
};
// 관리 페이지에서 회색으로 보여 주고 Tab으로 넣는 AI 제안(PC가 draft.json의 'AI 제안'에 만든다)
const AI_KEYS = ['관찰사항', '위험징후', '제공서비스', '후속조치'];
const bullets = (list, kind) => (list || []).map(s => '• ' + toEumseum_(s, kind || '')).join('\n');
const EDIT = ['상담일시', '상담유형', '주요상담내용', '대상자진술', '관찰사항', '위험징후', '제공서비스', '후속조치', '추가확인'];

// 보고서용 개조식 음슴체(-임., -함., -됨., -있음.) 통일 (care_flow/style.py와 동일 규칙)
const PLAN_ACTIONS_ = ['연계', '지원', '설치', '강화', '개선', '관리', '모니터링', '점검',
  '확인', '방문', '상담', '의뢰', '교육', '제공', '조치', '안내',
  '실시', '증대', '유지', '확보', '도모', '추진', '진행', '파악',
  '탐색', '완화', '해소', '예방', '보호', '지시', '지도',
  '수립', '마련', '구축', '검토', '모색', '고려'];
const VERB_DOEM_ = ['저하', '악화', '감소', '증가', '지속'];
const VERB_HAM_ = ['권유', '권장', '권고', '제안', '조언', '제공', '연계', '지원', '안내', '상담',
  '방문', '확인', '점검', '강화', '개선', '관리', '모니터링', '교육', '설치', '의뢰', '조치',
  '평가', '관찰', '호소', '실시', '증대', '유지', '확보', '도모', '추진', '진행', '파악',
  '탐색', '완화', '해소', '예방', '보호', '지시', '지도', '수립', '마련', '구축', '검토',
  '모색', '고려', '경험', '불규칙', '부족', '불안', '우울', '불편', '곤란', '미흡', '양호', '필요', '가능', '불가'];
const NOUN_ISSEUM_ = ['불안감', '불편감', '장애', '증상', '우려', '부담', '가능성', '위험성', '위협'];
const NOUN_IM_ = ['고위험', '위험', '상태', '상황', '문제', '불이행', '불량', '정서', '환경', '신호', '예정', '계획', '중'];
const NO_APPEND_IM_ = '요죠데어아지까나고면서는은을를의로해여한된인할될';
const STT_REPAIRS_ = [
  ['누급실에서 태어나신', '응급실에서 퇴원하신'],
  ['누급실', '응급실'],
  ['집사도 하지 못하고', '식사도 하지 못하고'],
  ['집에 놀고 있는 사람이', '집에 돌볼 사람이'],
  ['2유로 식사', '두유로 식사'],
  ['불한도', '불안도'],
  ['불평감', '불편감'],
  ['장기회양', '장기요양'],
  ['독과 어르신', '독거 어르신'],
  ['구울 증상', '우울 증상'],
  ['대상사는', '대상자는'],
  ['대상사의', '대상자의'],
  ['고행이 불안', '보행이 불안'],
];
function repairStt_(text) {
  let s = String(text || '');
  STT_REPAIRS_.forEach(([w, r]) => { s = s.split(w).join(r); });
  return s;
}
function extractTimeline_(text) {
  const m = String(text || '').match(/\[(즉시\(3일 이내\)|1주 이내|2주 이내|1개월 이내|3개월 이내|지속 관리)\]/);
  return m ? m[1] : '';
}
// 공식 10개 영역 + 보호자(11개) 자동 분류 키워드 (초안 불러올 때 비어 있는 욕구영역 후보로 체크)
const NEED_AREA_RULES_ = [
  ['안전', ['낙상', '위협', '폭력', '학대', '응급', '미끄', '안전바', '손잡이']],
  ['건강', ['아프', '아픔', '통증', '우울', '불안', '불한', '수면', '잠', '약', '복약', '약봉투', '병원', '질병', '치료', '건강', '신체', '정신', '불편감', '불평감', '치매']],
  ['일상생활유지', ['식사', '끼', '두유', '도시락', '목욕', '위생', '장을 보', '장보기', '장보', '가사', 'ADL', 'IADL', '일상생활', '외출', '여가', '거동', '이동']],
  ['가족관계', ['가족', '아들', '딸', '자녀', '배우자', '부부', '부모', '연락', '갈등']],
  ['사회적 관계', ['이웃', '친구', '친인척', '고립', '혼자', '독거', '외로', '집단', '기관']],
  ['경제', ['생활비', '월세', '공과금', '금전', '채무', '빚', '대출', '소득', '경제', '생계']],
  ['교육', ['교육', '학습', '학교', '학업', '훈련']],
  ['고용', ['고용', '취업', '구직', '실업', '직장', '근로', '일자리']],
  ['생활환경', ['화장실', '주거', '난방', '곰팡이', '계단', '문턱', '환경', '쓰레기']],
  ['법률 및 권익보장', ['법률', '법적', '경찰', '소송', '차별', '권익', '옹호', '권리', '신고']],
  ['보호자', ['보호자', '간병', '돌봄', '부양', '요양보호', '장기요양', '장기회양', '간호']],
];
function detectAreas_(text) {
  const s = String(text || '');
  return NEED_AREA_RULES_.filter(([, kws]) => kws.some(w => s.indexOf(w) !== -1)).map(([name]) => name).join(', ');
}

function jong_(ch) {
  const c = ch.charCodeAt(0);
  return (c >= 0xAC00 && c <= 0xD7A3) ? (c - 0xAC00) % 28 : -1;
}
function setJong_(ch, j) {
  const c = ch.charCodeAt(0);
  return String.fromCharCode(c - ((c - 0xAC00) % 28) + j);
}
function sanitize_(text) {
  return String(text || '')
    .replace(/<\/?[a-zA-Z가-힣][^>]*>/g, ' ')
    .replace(/<[^>]*$/, '')
    .replace(/[\]\}]+\s*[,{].*$/, '')
    .replace(/^[\s\[\(]*\d+[\]\}\)\.]+\s*/, '')
    .replace(/\*\*|__/g, '')
    .replace(/[\]\}>\s.!~…。．]+$/, '')
    .replace(/\s+/g, ' ').trim();
}
function normalizeClause_(text, kind) {
  let s = String(text || '').replace(/^[\s•·\-*'"“”‘’]+/, '').trim().replace(/[\s.!~…。．'"“”‘’]+$/, '').trim();
  if (!s || s === '확인 필요') return s;
  s = s.replace(/적임\s*관찰됨$/, '적인 것으로 관찰됨')
       .replace(/([가-힣])임\s*관찰됨$/, '$1 상태로 관찰됨')
       .replace(/고려해봄$/, '고려 필요함')
       .replace(/(잖아요|거든요|네요|군요|해요|어요|아요|세요|하여|불안해|동의한|불안해한)임$/, '$1');
  if (VERB_DOEM_.some(w => s.endsWith(w + '임')) || VERB_HAM_.some(w => s.endsWith(w + '임')) ||
      NOUN_ISSEUM_.some(w => s.endsWith(w + '임'))) s = s.slice(0, -1);
  const rules = [
    [/아프함$/, '아픔'], [/울음함$/, '울고 있음'], [/아프$/, '아픔'], [/아파$/, '아픔'],
    [/않아$/, '않음'], [/있어$/, '있음'], [/없어$/, '없음'],
    [/(?:라고|다고)\s*(?:해요|하세요|합니다|하잖아요|하거든요|말해요|말합니다)$/, '라고 함'],
    [/(?:래요|대요)$/, '라고 함'],
    [/하겠(?:습니다|어요|다)$/, '할 예정임'], [/드리겠(?:습니다|어요|다)$/, '드릴 예정임'],
    [/되겠(?:습니다|어요|다)$/, '될 예정임'], [/겠(?:습니다|어요|다)$/, '겠음'],
    [/([가-힣])(았|었|였|했|됐|갔|왔|봤|줬|났)(?:습니다|어요|잖아요|거든요|네요|죠|지요|다)$/, '$1$2음'],
    [/(?:있으십니다|있습니다|있으세요|있어요|있잖아요|있거든요|있네요|있죠|있지요|있다)$/, '있음'],
    [/(?:없으십니다|없습니다|없으세요|없어요|없잖아요|없거든요|없네요|없죠|없지요|없다)$/, '없음'],
    [/(?:않으십니다|않습니다|않아요|않잖아요|않거든요|않네요|않죠|않지요|않다)$/, '않음'],
    [/(?:아닙니다|아니에요|아녜요|아니잖아요|아니거든요|아니죠|아니다)$/, '아님'],
    [/(?:합니다|하세요|해요|하잖아요|하거든요|하네요|하군요|하죠|하지요|하는\s*거예요|한다|하다)$/, '함'],
    [/(?:됩니다|되어요|돼요|되잖아요|되거든요|되네요|되죠|되지요|된다|되다)$/, '됨'],
    [/(?:입니다|이에요|예요|이잖아요|잖아요|이거든요|거든요|이네요|이죠|이다)$/, '임'],
    [/(?:보입니다|보여요|보이잖아요|보이네요|보인다|보이다)$/, '보임'],
    [/(?:어렵습니다|어려워요|어렵잖아요|어렵거든요|어렵네요|어렵다)$/, '어려움'],
    [/(?:쉽습니다|쉬워요|쉽잖아요|쉽다)$/, '쉬움'],
    [/(?:힘듭니다|힘들어요|힘들잖아요|힘들거든요|힘들다)$/, '힘듦'],
    [/(?:아픕니다|아파요|아프잖아요|아프거든요|아프다)$/, '아픔'],
    [/(?:나쁩니다|나빠요|나쁘잖아요|나쁘다)$/, '나쁨'],
    [/([가-힣])(?:스럽습니다|스러워요|스럽잖아요|스럽다)$/, '$1스러움'],
    [/([가-힣])(?:롭습니다|로워요|롭잖아요|롭다)$/, '$1로움'],
    [/(?:듣습니다|들어요|듣는다)$/, '들음'], [/(?:걷습니다|걸어요|걷는다)$/, '걸음'],
    [/(?:드십니다|드세요|드신다)$/, '드심'], [/(?:주무십니다|주무세요|주무신다)$/, '주무심'],
    [/(?:먹습니다|먹어요|먹는다)$/, '먹음'], [/(?:겪습니다|겪어요|겪는다)$/, '겪음'],
    [/(?:높습니다|높아요|높잖아요|높거든요|높다)$/, '높음'], [/(?:낮습니다|낮아요|낮잖아요|낮다)$/, '낮음'],
    [/(?:많습니다|많아요|많잖아요|많거든요|많다)$/, '많음'], [/(?:적습니다|적어요|적잖아요|적다)$/, '적음'],
    [/(?:좋습니다|좋아요|좋잖아요|좋다)$/, '좋음'], [/(?:싫습니다|싫어요|싫잖아요|싫다)$/, '싫음'],
    [/(?:울어요|운다)$/, '울고 있음'],
    [/([가-힣])습니다$/, '$1음'], [/([가-힣])는다$/, '$1음'],
  ];
  for (let i = 0; i < rules.length; i++) {
    const nxt = s.replace(rules[i][0], rules[i][1]);
    if (nxt !== s) return nxt;
  }
  if (s.endsWith('니다') && s.length >= 3 && jong_(s[s.length - 3]) === 17)
    return s.slice(0, -3) + setJong_(s[s.length - 3], 16);
  if (s.endsWith('다') && s.length >= 2 && jong_(s[s.length - 2]) === 4)
    return s.slice(0, -2) + setJong_(s[s.length - 2], 16);
  if ((kind === '후속조치' || kind === '개입계획' || kind === '향후 계획') && PLAN_ACTIONS_.some(w => s.endsWith(w)))
    return s + ' 필요함';
  if (VERB_DOEM_.some(w => s.endsWith(w))) return s + '됨';
  if (VERB_HAM_.some(w => s.endsWith(w))) return s + '함';
  if (NOUN_ISSEUM_.some(w => s.endsWith(w))) return s + ' 있음';
  if (NOUN_IM_.some(w => s.endsWith(w))) return s + '임';
  const last = jong_(s[s.length - 1]);
  if (last === 16 || last === 10) return s;
  if (NO_APPEND_IM_.indexOf(s[s.length - 1]) !== -1) return s;
  return last >= 0 ? s + '임' : s;
}
function toEumseum_(text, kind) {
  const s = sanitize_(repairStt_(text));
  if (!s || s === '확인 필요') return s;
  const parts = s.split(/(?<=[가-힣다요음함임됨])[.。．]\s+|(?<=습니다),\s+|(?<=합니다),\s+|(?<=입니다),\s+|(?<=됩니다),\s+/).filter(Boolean);
  const joined = parts.map(p => normalizeClause_(p, kind || '')).filter(Boolean).join(' / ');
  if (!joined || joined === '확인 필요') return joined;
  return joined.endsWith('.') ? joined : joined + '.';
}
function normalizeBullets_(text, kind) {
  const s = String(text || '').trim();
  if (!s) return '';
  return s.split('\n').map(l => l.trim()).filter(Boolean)
    .map(l => '• ' + toEumseum_(l, kind || '')).join('\n');
}

// Apps Script 편집기에서 한 번 실행해 UrlFetchApp(외부 요청) 권한을 허용하는 함수.
function authorizeUrlFetch() {
  const res = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY,
    { method: 'post', contentType: 'application/json', payload: '{}', muteHttpExceptions: true }
  );
  Logger.log('UrlFetch 권한 확인 완료 (HTTP ' + res.getResponseCode() + ')');
}

// Firebase 관리 화면에서 보내는 요청을 받는 창구. 본문은 JSON 문자열 {action, idToken, ...}.
function doPost(e) {
  let out;
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error('요청 내용이 비어 있어요.');
    const req = JSON.parse(e.postData.contents);
    const isDemoAllowed = DEMO_PUBLIC_VIEW && !req.idToken && ['list', 'get', 'import', 'save'].includes(req.action);
    const me = isDemoAllowed
      ? { email: 'demo@careflow', name: '과제 체험', role: '관리자', demo: true }
      : verifyUser_(req.idToken);
    const actions = {
      list: () => apiList_(me),
      import: () => apiImport_(me),
      get: () => apiGet_(me, req.id),
      save: () => apiSave_(me, req.id, req.rec, req.needs, req.plans, !!req.approve, req.expectedMod),
      users: () => apiUsers_(me),
      saveUser: () => apiSaveUser_(me, req.user),
    };
    if (!actions[req.action]) throw new Error('알 수 없는 요청이에요.');
    out = { ok: true, result: actions[req.action]() };
  } catch (err) {
    out = { ok: false, error: err && err.message ? err.message : String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Firebase Auth ID 토큰을 Google Identity Toolkit으로 검증하고 '사용자' 시트에서 역할(관리자/사례관리자)을 확인한다.
function verifyUser_(idToken) {
  if (!idToken || typeof idToken !== 'string') throw new Error('로그인이 필요해요.');
  const res = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY,
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ idToken: idToken }),
      muteHttpExceptions: true,
    }
  );
  if (res.getResponseCode() !== 200) throw new Error('로그인 인증이 만료됐어요. 다시 로그인해 주세요.');
  const data = JSON.parse(res.getContentText());
  const user = data && data.users && data.users[0];
  if (!user || user.disabled || !user.emailVerified || !user.email) {
    throw new Error('유효한 Google 계정이 아니에요.');
  }
  const email = String(user.email).toLowerCase().trim();
  const ss = db();
  const found = read(ss, '사용자').find(u => String(u['이메일'] || '').toLowerCase().trim() === email);
  if (email === SUPER_ADMIN) {
    return { email: email, name: (found && found['이름']) || '관리자', role: '관리자' };
  }
  if (!found || found['사용여부'] !== '사용') {
    throw new Error('등록되지 않은 계정이에요(' + email + '). 관리자에게 사용 등록을 요청해 주세요.');
  }
  return { email: email, name: found['이름'] || email.split('@')[0], role: ROLES.includes(found['역할']) ? found['역할'] : '사례관리자' };
}

function listUsers_(ss) {
  return read(ss, '사용자').map(u => ({
    email: String(u['이메일'] || '').toLowerCase().trim(),
    name: u['이름'] || '',
    role: ROLES.includes(u['역할']) ? u['역할'] : '사례관리자',
    active: u['사용여부'] === '사용',
  })).filter(u => u.email);
}

// ── 화면에서 부르는 내부 함수 (이름 끝에 _ 를 붙여 google.script.run 직접 호출을 막는다)
// 관리자는 전체 기록을 보고 담당자를 배정할 수 있으며, 사례관리자는 본인 담당 기록만 본다.
function apiList_(me) {
  const ss = db();
  const users = listUsers_(ss);
  const nameByEmail = {};
  users.forEach(u => { nameByEmail[u.email] = u.name || u.email; });
  const isAdmin = me.role === '관리자';
  const isDemo = !!me.demo;
  const items = read(ss, '상담기록')
    .filter(r => isAdmin || String(r['담당자'] || '').toLowerCase().trim() === me.email)
    .map(r => {
      const owner = String(r['담당자'] || '').toLowerCase().trim();
      return {
        id: r['상담ID'], caseId: r['대상자ID'], when: r['상담일시'], state: r['상태'],
        owner: isDemo ? '' : owner,
        ownerName: owner ? (nameByEmail[owner] || (isDemo ? '담당자' : owner)) : '',
        summary: r['주요상담내용'].replace(/^• /, '').split('\n')[0].slice(0, 50),
      };
    }).reverse();
  return {
    me: me,
    url: (isAdmin && !isDemo) ? ss.getUrl() : '',
    users: (isAdmin && !isDemo) ? users : [],
    items: items,
  };
}

function apiImport_(me) {
  // 새 초안 불러오기는 관리자·사례관리자 모두 트리거할 수 있지만, 목록 응답은 권한대로 필터링된다.
  return importDrafts(db());
}

function apiGet_(me, id) {
  const ss = db(), rec = read(ss, '상담기록').find(r => r['상담ID'] === id);
  if (!rec) throw new Error('기록을 찾을 수 없어요.');
  const owner = String(rec['담당자'] || '').toLowerCase().trim();
  if (me.role !== '관리자' && owner !== me.email) {
    throw new Error('본인 담당 기록만 열 수 있어요.');
  }
  delete rec._row;
  if (me.demo) {
    rec['담당자'] = '';
    rec['최종수정자'] = '';
    rec['승인자'] = '';
  }
  return {
    rec: rec,
    needs: read(ss, '욕구').filter(r => r['상담ID'] === id)
      .map(r => ({ area: r['욕구영역'], need: r['구체적욕구'], pri: r['우선순위'], plan: r['개입계획'], aiPlan: r['AI제안_개입계획'], due: r['목표기한'] || '' })),
    plans: read(ss, '후속조치').filter(r => r['상담ID'] === id)
      .map(r => ({ text: r['개입내용'], pri: r['우선순위'], due: r['예정일'], step: r['진행상태'], result: r['결과'] })),
  };
}

// 저장하면 '검토중', 관리자가 승인을 누르면 '승인'.
// 동시 수정 충돌 방지: 저장 시점의 수정일시가 다르면 덮어쓰지 않고 경고한다.
function apiSave_(me, id, rec, needs, plans, approve, expectedMod) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = db(), head = TABS['상담기록'], row = read(ss, '상담기록').find(r => r['상담ID'] === id);
    if (!row) throw new Error('기록을 찾을 수 없어요.');
    const isAdmin = me.role === '관리자';
    const owner = String(row['담당자'] || '').toLowerCase().trim();
    if (!isAdmin && owner !== me.email) throw new Error('본인 담당 기록만 수정할 수 있어요.');
    if (approve && !isAdmin) throw new Error('최종 승인은 관리자만 할 수 있어요.');
    if (!isAdmin && row['상태'] === '승인') throw new Error('이미 승인된 기록은 관리자만 다시 수정할 수 있어요.');
    if (expectedMod != null && String(expectedMod) !== String(row['수정일시'] || '')) {
      throw new Error('다른 담당자가 방금 이 기록을 수정했어요. 새로고침해서 최신 내용을 확인해 주세요.');
    }
    const now = stamp(new Date());
    const actor = me.demo ? '과제 체험' : (me.name ? me.name + ' (' + me.email + ')' : me.email);
    const vals = head.map(h => EDIT.includes(h) ? clean(rec[h]) : row[h]);
    if (isAdmin && !me.demo && rec && rec['담당자'] !== undefined) {
      vals[head.indexOf('담당자')] = clean(String(rec['담당자'] || '').toLowerCase().trim());
    }
    vals[head.indexOf('상태')] = approve ? '승인' : '검토중';
    vals[head.indexOf('수정일시')] = now;
    vals[head.indexOf('승인일시')] = approve ? now : '';
    vals[head.indexOf('최종수정자')] = actor;
    vals[head.indexOf('승인자')] = approve ? actor : '';
    ss.getSheetByName('상담기록').getRange(row._row, 1, 1, head.length).setValues([vals]);
    const c = row['대상자ID'];
    replace(ss, '욕구', id, (needs || []).map((n, i) =>
      [id + '_N' + (i + 1), id, c, clean(n.area), clean(n.need), PRI.includes(n.pri) ? n.pri : '', clean(n.plan), clean(n.aiPlan), clean(n.due)]));
    replace(ss, '후속조치', id, (plans || []).map((p, i) =>
      [id + '_P' + (i + 1), id, c, clean(p.text), PRI.includes(p.pri) ? p.pri : '', clean(p.due),
       STEP.includes(p.step) ? p.step : '예정', clean(p.result)]));
    return apiGet_(me, id);
  } finally {
    lock.releaseLock();
  }
}

function apiUsers_(me) {
  if (me.role !== '관리자') throw new Error('사용자 관리는 관리자만 할 수 있어요.');
  return listUsers_(db());
}

function apiSaveUser_(me, u) {
  if (me.role !== '관리자') throw new Error('사용자 관리는 관리자만 할 수 있어요.');
  const email = String(u && u.email || '').toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('올바른 이메일 주소를 입력해 주세요.');
  const name = clean(String(u && u.name || '').trim() || email.split('@')[0]);
  const role = email === SUPER_ADMIN ? '관리자' : (ROLES.includes(u && u.role) ? u.role : '사례관리자');
  const active = email === SUPER_ADMIN ? '사용' : (u && u.active === false ? '중지' : '사용');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = db(), sh = ss.getSheetByName('사용자');
    const existing = read(ss, '사용자').find(r => String(r['이메일'] || '').toLowerCase().trim() === email);
    const rowVals = [clean(email), name, role, active];
    if (existing) sh.getRange(existing._row, 1, 1, 4).setValues([rowVals]);
    else append(ss, '사용자', [rowVals]);
    return listUsers_(ss);
  } finally {
    lock.releaseLock();
  }
}

// ── 초안 불러오기: 아직 시트에 없는 draft.json만 시간순으로 추가한다.
// shortcut: 페이지를 열 때마다 Data 폴더를 훑는다. 사례가 수백 개로 늘면 시간 트리거로 바꾼다.
function importDrafts(ss) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = root().getFoldersByName('Data');
    if (!data.hasNext()) return { added: 0, filled: 0 };
    // 제안 파일의 마지막 수정 시각을 기억해 두고, hints.json이 새로 만들어지거나 갱신되면 AI제안 칸만 업데이트한다.
    const props = PropertiesService.getScriptProperties();
    const hintTs = JSON.parse(props.getProperty('HINT_TS') || '{}');
    let filled = 0;
    const records = read(ss, '상담기록'), byRun = {};
    records.forEach(r => { byRun[r['원본ID']] = r; });
    const found = [], stale = [], cases = data.next().getFolders();
    while (cases.hasNext()) {
      const cf = cases.next(), caseId = cf.getName();
      if (!/^CASE_[A-Za-z0-9_-]{1,64}$/.test(caseId)) continue;
      const runs = cf.getFolders();
      while (runs.hasNext()) {
        const run = runs.next(), files = run.getFilesByName('draft.json');
        if (!files.hasNext()) continue;
        const draftFile = files.next();
        const rec = byRun[run.getName()];
        if (!rec) {
          found.push({ caseId: caseId, run: run, file: draftFile });
        } else {
          const hf = run.getFilesByName('hints.json');
          const hintFile = hf.hasNext() ? hf.next() : null;
          const ts = (hintFile || draftFile).getLastUpdated().getTime();
          if (hintTs[run.getName()] !== ts) {
            stale.push({ rec: rec, run: run, file: draftFile, hintFile: hintFile, ts: ts });
          }
        }
      }
    }
    // 이미 불러온 기록인데 제안이 새로 생겼거나 갱신된 경우 AI제안 칸만 채운다(사용자가 고친 칸은 건드리지 않음).
    stale.forEach(s => {
      const ai = s.hintFile
        ? JSON.parse(s.hintFile.getBlob().getDataAsString('UTF-8'))
        : hintsOf(JSON.parse(s.file.getBlob().getDataAsString('UTF-8')), s.run);
      hintTs[s.run.getName()] = s.ts;
      if (!AI_KEYS.concat('개입계획').some(k => (ai[k] || []).length)) return;
      filled++;
      const head = TABS['상담기록'];
      ss.getSheetByName('상담기록').getRange(s.rec._row, head.indexOf('AI제안_관찰사항') + 1, 1, AI_KEYS.length)
        .setValues([AI_KEYS.map(k => bullets(ai[k], k))]);
      const needSh = ss.getSheetByName('욕구'), col = TABS['욕구'].indexOf('AI제안_개입계획') + 1;
      const dueCol = TABS['욕구'].indexOf('목표기한') + 1;
      let n = 0;
      needSh.getDataRange().getValues().forEach((r, i) => {
        if (i > 0 && r[1] === s.rec['상담ID']) {
          const plan = (ai['개입계획'] || [])[n++] || '';
          const normPlan = plan ? toEumseum_(plan, '개입계획') : '';
          needSh.getRange(i + 1, col).setValue(normPlan);
          if (!String(r[dueCol - 1] || '').trim()) {
            const tl = extractTimeline_(normPlan);
            if (tl) needSh.getRange(i + 1, dueCol).setValue(tl);
          }
        }
      });
    });
    // 기존 'AI 초안' 기록을 최신 보고서 음슴체·문맥 교정 규칙으로 1회 정리한다(검토중·승인은 보존).
    if (!props.getProperty('EUMSEUM_REPORT_V3')) {
      const recSh = ss.getSheetByName('상담기록'), rHead = TABS['상담기록'];
      const draftCols = ['주요상담내용', '대상자진술', '관찰사항', '위험징후', '제공서비스', '후속조치', '추가확인'];
      const draftIds = new Set();
      records.forEach(r => {
        if (r['상태'] !== 'AI 초안') return;
        draftIds.add(r['상담ID']);
        draftCols.forEach(colName => {
          if (!r[colName]) return;
          const conv = normalizeBullets_(r[colName], colName);
          if (conv !== r[colName]) recSh.getRange(r._row, rHead.indexOf(colName) + 1).setValue(conv);
        });
      });
      if (draftIds.size) {
        const needSh = ss.getSheetByName('욕구'), nCol = TABS['욕구'].indexOf('구체적욕구') + 1;
        needSh.getDataRange().getValues().forEach((r, i) => {
          if (i > 0 && draftIds.has(r[1]) && r[nCol - 1]) {
            const conv = toEumseum_(r[nCol - 1], '주요 욕구 및 문제');
            if (conv !== r[nCol - 1]) needSh.getRange(i + 1, nCol).setValue(conv);
          }
        });
        const planSh = ss.getSheetByName('후속조치'), pCol = TABS['후속조치'].indexOf('개입내용') + 1;
        planSh.getDataRange().getValues().forEach((r, i) => {
          if (i > 0 && draftIds.has(r[1]) && r[pCol - 1]) {
            const conv = toEumseum_(r[pCol - 1], '후속조치');
            if (conv !== r[pCol - 1]) planSh.getRange(i + 1, pCol).setValue(conv);
          }
        });
        filled += draftIds.size;
      }
      props.setProperty('EUMSEUM_REPORT_V3', '1');
    }
    // 기존 기록 중 '욕구영역'이 비어 있는 행에 11개 영역 후보를 1회 자동 체크한다(이미 입력된 값은 건드리지 않음).
    if (!props.getProperty('NEED_AREA_V1')) {
      const needSh = ss.getSheetByName('욕구');
      const aCol = TABS['욕구'].indexOf('욕구영역') + 1, tCol = TABS['욕구'].indexOf('구체적욕구') + 1;
      let areaUpdated = 0;
      needSh.getDataRange().getValues().forEach((r, i) => {
        if (i > 0 && !String(r[aCol - 1] || '').trim() && r[tCol - 1]) {
          const guessed = detectAreas_(r[tCol - 1]);
          if (guessed) { needSh.getRange(i + 1, aCol).setValue(guessed); areaUpdated++; }
        }
      });
      if (areaUpdated) filled++;
      props.setProperty('NEED_AREA_V1', '1');
    }
    found.sort((a, b) => a.file.getDateCreated() - b.file.getDateCreated());
    const recRows = [], needRows = [], planRows = [];
    const count = {};
    records.forEach(r => { count[r['대상자ID']] = (count[r['대상자ID']] || 0) + 1; });
    found.forEach(f => {
      const d = JSON.parse(f.file.getBlob().getDataAsString('UTF-8'));
      count[f.caseId] = (count[f.caseId] || 0) + 1;
      const id = f.caseId + '_C' + String(count[f.caseId]).padStart(3, '0');
      const lines = k => (d[k] || []).filter(i => i && i.segment_id);
      const text = (k, kind) => lines(k).map(i => '• ' + toEumseum_(i.text, kind || k)).join('\n');
      const tr = f.run.getFilesByName('transcript.json');
      const transcript = tr.hasNext() ? JSON.parse(tr.next().getBlob().getDataAsString('UTF-8')).segments
        .map(s => s.id + ' ' + s.text).join('\n') : '';
      const ai = hintsOf(d, f.run);
      recRows.push([id, f.caseId, stamp(f.file.getDateCreated()), '', text('주요 상담내용'), text('대상자 진술'),
        text('사회복지사 관찰', '관찰사항'), '', text('개입내용', '제공서비스'), text('향후 계획', '후속조치'),
        text('추가 확인 필요사항'), 'AI 초안', '', '', transcript, f.run.getName()]
        .concat(AI_KEYS.map(k => bullets(ai[k], k)))
        .concat(['', '', '']));
      // PC가 개입계획 제안을 욕구 문장과 같은 순서·개수로 만든다(main.py suggest).
      lines('주요 욕구 및 문제').forEach((i, n) => {
        const plan = (ai['개입계획'] || [])[n] || '';
        const normPlan = plan ? toEumseum_(plan, '개입계획') : '';
        const needText = toEumseum_(i.text, '주요 욕구 및 문제');
        needRows.push([id + '_N' + (n + 1), id, f.caseId, detectAreas_(needText), needText, '', '',
          normPlan, extractTimeline_(normPlan)]);
      });
      lines('향후 계획').forEach((i, n) =>
        planRows.push([id + '_P' + (n + 1), id, f.caseId, toEumseum_(i.text, '후속조치'), '', '', '예정', '']));
    });
    append(ss, '상담기록', recRows);
    append(ss, '욕구', needRows);
    append(ss, '후속조치', planRows);
    props.setProperty('HINT_TS', JSON.stringify(hintTs));
    return { added: recRows.length, filled: filled };
  } finally {
    lock.releaseLock();
  }
}

// ── 스프레드시트(DB) 다루기
let SS;
function db() {
  if (SS) return SS;
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('DB_ID');
  if (id) { try { SS = SpreadsheetApp.openById(id); } catch (e) { SS = null; } }
  let blank = null;
  if (!SS) {
    SS = SpreadsheetApp.create('CARE_FLOW_DB');
    blank = SS.getSheets()[0];  // 새로 만들 때 생기는 빈 '시트1'
    DriveApp.getFileById(SS.getId()).moveTo(root());
    props.setProperty('DB_ID', SS.getId());
  }
  Object.keys(TABS).forEach(name => {
    const old = SS.getSheetByName(name);
    if (old) {
      // 새 칸은 항상 맨 뒤에 추가하므로, 제목 줄만 새로 쓰면 기존 데이터와 칸이 맞는다.
      const head = TABS[name], cur = old.getRange(1, 1, 1, head.length).getValues()[0];
      if (cur.join('|') !== head.join('|')) {
        old.getRange(1, 1, 1000, head.length).setNumberFormat('@');
        old.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e8f3f0');
      }
      return;
    }
    const sh = SS.insertSheet(name), head = TABS[name];
    sh.getRange(1, 1, 1000, head.length).setNumberFormat('@');  // 날짜·숫자 자동변환 막기(전부 글자로 저장)
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e8f3f0');
    sh.setFrozenRows(1);
    const pick = (col, list) => sh.getRange(2, head.indexOf(col) + 1, 999).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build());
    if (name === '상담기록') pick('상태', STATE);
    else if (name === '사용자') { pick('역할', ROLES); pick('사용여부', ACTIVE); }
    else pick('우선순위', PRI);
    if (name === '후속조치') pick('진행상태', STEP);
  });
  // 사용자 탭이 비어 있으면 기본 최고 관리자(geenparkai)를 자동 등록한다.
  if (read(SS, '사용자').length === 0) {
    append(SS, '사용자', [[SUPER_ADMIN, '관리자', '관리자', '사용']]);
  }
  if (blank) SS.deleteSheet(blank);
  return SS;
}

function read(ss, name) {
  const v = ss.getSheetByName(name).getDataRange().getValues(), head = v.shift();
  return v.map((r, i) => {
    const o = { _row: i + 2 };
    head.forEach((h, j) => { o[h] = String(r[j] == null ? '' : r[j]); });
    return o;
  }).filter(o => o[head[0]] !== '');
}

function append(ss, name, rows) {
  if (!rows.length) return;
  const sh = ss.getSheetByName(name);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

// 한 상담의 욕구/후속조치 줄을 통째로 바꾼다. 줄 삭제 대신 다시 써서 '모든 행 삭제 불가' 오류와 드롭다운 손실을 피한다.
function replace(ss, name, id, rows) {
  const sh = ss.getSheetByName(name), w = TABS[name].length, last = sh.getLastRow();
  const keep = (last > 1 ? sh.getRange(2, 1, last - 1, w).getValues() : []).filter(r => r[0] !== '' && r[1] !== id).concat(rows);
  if (last > 1) sh.getRange(2, 1, last - 1, w).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, w).setValues(keep);
}

// 제안은 draft.json의 'AI 제안'에 있다. 그 기능 전에 만든 초안은 같은 폴더의 hints.json에 따로 만들어 둔다.
function hintsOf(draft, run) {
  if (draft['AI 제안'] && Object.keys(draft['AI 제안']).length) return draft['AI 제안'];
  const h = run.getFilesByName('hints.json');
  return h.hasNext() ? JSON.parse(h.next().getBlob().getDataAsString('UTF-8')) : {};
}

function clean(v) {
  const s = String(v == null ? '' : v).slice(0, 5000);
  return /^[=+@]/.test(s) ? "'" + s : s;  // 수식으로 실행되지 않게
}

function stamp(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd HH:mm'); }
function root() { return childFolder(DriveApp.getRootFolder(), 'CARE_FLOW'); }
function childFolder(parent, name) {
  const found = parent.getFoldersByName(name);
  return found.hasNext() ? found.next() : parent.createFolder(name);
}
