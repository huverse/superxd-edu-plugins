// MIT License. Copyright (c) 2026 roxyyn0304. 按 SuperXD v1 只读契约移植自公开插件 local.cqcvc。
(() => {
  const rsaPublicKeyPem =
    '-----BEGIN PUBLIC KEY-----\n' +
    'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCwC58ftEM2SJHu2H/IIF7DfAi7\n' +
    '4AtaQSXjGy9PWEb5qD2s0+uh+n1YZBEKDBwwLWZL6T2wVC26pGJuniTOPzGxe5AR\n' +
    'TwMATsGKkDTKVNNxkZWxZJS8tuxlJoNP9RD5/u9H3wYJKxcv4VsnH1CwFqlEq7Ni\n' +
    'hIjxvwk7F0omsIbphwIDAQAB\n' +
    '-----END PUBLIC KEY-----';
  const natureMap = {
    '01': '公共必修课',
    '02': '第二课堂',
    '03': '学科基础课',
    '04': '专业核心课',
    '05': '专业拓展课',
    '06': '顶岗实习',
    '07': '军训',
    '08': '实习实训',
    '12': '专业基础课',
    '17': '通识选修课',
    '99': '公共选修课',
  };
  const fallbackPeriods = [
    {period: 1, dayPart: 'morning', start: '08:20', end: '09:05'},
    {period: 2, dayPart: 'morning', start: '09:15', end: '10:00'},
    {period: 3, dayPart: 'morning', start: '10:30', end: '11:15'},
    {period: 4, dayPart: 'morning', start: '11:25', end: '12:10'},
    {period: 5, dayPart: 'afternoon', start: '14:00', end: '14:45'},
    {period: 6, dayPart: 'afternoon', start: '14:55', end: '15:40'},
    {period: 7, dayPart: 'afternoon', start: '16:10', end: '16:55'},
    {period: 8, dayPart: 'afternoon', start: '17:05', end: '17:50'},
    {period: 9, dayPart: 'evening', start: '19:30', end: '20:15'},
    {period: 10, dayPart: 'evening', start: '20:25', end: '21:10'},
  ];
  const failWith = (code, message) => {
    throw sxd.fail(code, message);
  };
  const pageChanged = (message = '超星教务返回的数据格式无法识别') => failWith('PAGE_CHANGED', message);
  const str = (value) => (value == null ? '' : String(value).trim());
  const numericValue = (value) => {
    let text = str(value);
    if (!text) return null;
    return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : text;
  };
  const parseJson = (rawText) => {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      pageChanged();
    }
    if (parsed === null || typeof parsed !== 'object') pageChanged();
    return parsed;
  };
  const pointsToLogin = (res) => {
    if (res.status >= 300 && res.status < 400) {
      let loc = (res.location || '').split('?')[0].split('#')[0];
      return !loc || /\/login$/i.test(loc);
    }
    return /action=["'][^"']*\/admin\/login["']/i.test(res.text || '');
  };
  const ensureQueryOk = (res) => {
    if (res.status === 429) failWith('RATE_LIMITED', '教务请求过于频繁，请稍后再试');
    if (res.status === 401 || res.status === 403 || pointsToLogin(res)) {
      failWith('SESSION_EXPIRED', '教务会话已失效，请重新登录');
    }
    if (res.status >= 500) failWith('NOT_AVAILABLE', '教务服务暂时不可用');
    if (res.status < 200 || res.status >= 300) pageChanged();
    return res.text || '';
  };
  const toUpstreamXnxq = (termId) => {
    let hit = /^(\d{4})-(\d+)$/.exec(str(termId));
    if (!hit) pageChanged('学期编号格式无效');
    let y = Number(hit[1]);
    return String(y) + '-' + String(y + 1) + '-' + hit[2];
  };
  const fromUpstreamXnxq = (rawVal, rawText) => {
    let hit = /^(\d{4})-(\d{4})-(\d+)$/.exec(str(rawVal));
    if (!hit || Number(hit[2]) !== Number(hit[1]) + 1) return null;
    let y = Number(hit[1]);
    let s = Number(hit[3]);
    let clean = str(rawText);
    let cnSem = s === 1 ? '一' : s === 2 ? '二' : String(s);
    let fallback = hit[1] + '-' + hit[2] + ' 第' + cnSem + '学期';
    let useCustom = clean && !/^\d{4}-\d{4}-\d+$/.test(clean);
    return {
      id: hit[1] + '-' + hit[3],
      name: (useCustom ? clean : fallback).slice(0, 40),
      year: hit[1],
      order: y * 10 + s,
    };
  };
  const readIdentity = async (purposeKind) => {
    let jsonHeaders = {
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    let ajaxHeaders = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
    let listRes =
      purposeKind === 'auth'
        ? await sxd.http.request({
            url: sxd.school.origin + '/admin/xsd/xk/listV2',
            method: 'POST',
            purpose: 'auth',
            headers: jsonHeaders,
            body: '{}',
          })
        : await sxd.http.request({
            url: sxd.school.origin + '/admin/xsd/xk/listV2',
            method: 'POST',
            purpose: 'query',
            headers: jsonHeaders,
            body: '{}',
          });
    if (listRes.status === 429) failWith('RATE_LIMITED', '教务请求过于频繁，请稍后再试');
    if (listRes.status === 401 || listRes.status === 403 || pointsToLogin(listRes)) {
      if (purposeKind === 'query') failWith('SESSION_EXPIRED', '教务会话已失效，请重新登录');
      return null;
    }
    if (listRes.status === 200) {
      let parsed = parseJson(listRes.text || '');
      let d = parsed.data && typeof parsed.data === 'object' ? parsed.data : null;
      let xsxh = str(d?.xsxh);
      if (xsxh) {
        let xsxm = str(d?.xsxm);
        sxd.session.set('loginId', xsxh);
        if (xsxm) sxd.session.set('studentName', xsxm);
        let out = {loginId: xsxh};
        if (xsxm) out.name = xsxm;
        return out;
      }
    }
    let xqRes =
      purposeKind === 'auth'
        ? await sxd.http.request({
            url: sxd.school.origin + '/admin/api/jcsj/xqsj/getXqList',
            method: 'GET',
            purpose: 'auth',
            headers: ajaxHeaders,
          })
        : await sxd.http.request({
            url: sxd.school.origin + '/admin/api/jcsj/xqsj/getXqList',
            method: 'GET',
            purpose: 'query',
            headers: ajaxHeaders,
          });
    if (xqRes.status === 200 && !pointsToLogin(xqRes)) {
      let parsed = parseJson(xqRes.text || '');
      let row = Array.isArray(parsed.data) ? parsed.data[0] : null;
      let xqid = str(row?.id);
      if (xqid) sxd.session.set('campusId', xqid);
      let userCode = str(row?.currentUserName);
      if (userCode) {
        sxd.session.set('loginId', userCode);
        return {loginId: userCode};
      }
    }
    if (purposeKind === 'query') pageChanged('未能识别超星教务学生身份');
    return null;
  };
  const readTerms = async () => {
    let ajaxHeaders = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
    let frameHtml = ensureQueryOk(
      await sxd.http.request({
        url: sxd.school.origin + '/admin/xsd/xsdcjcx/qbcjcx',
        method: 'GET',
        purpose: 'query',
        headers: ajaxHeaders,
      }),
    );
    let doc = sxd.html.parse(frameHtml);
    let opts = doc.select('#startXnxq option');
    if (!opts.length) opts = doc.select('select option');
    let list = [];
    let seen = new Set();
    for (let i = 0; i < opts.length; i++) {
      let opt = opts[i];
      let built = fromUpstreamXnxq(opt.attr('value'), opt.text());
      if (!built || seen.has(built.id)) continue;
      seen.add(built.id);
      list.push(built);
    }
    if (!list.length) pageChanged('未获取到学期列表');
    list.sort((a, b) => (b.order || 0) - (a.order || 0));
    let curJson = parseJson(
      ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/admin/xsd/xsdcjcx/getCurrentXnxq',
          method: 'GET',
          purpose: 'query',
          headers: ajaxHeaders,
        }),
      ),
    );
    if (Number(curJson.ret) !== 0) pageChanged('当前学期查询返回异常');
    let curBuilt = fromUpstreamXnxq(curJson.data, '');
    let currentId = curBuilt && list.some((t) => t.id === curBuilt.id) ? curBuilt.id : list[0].id;
    sxd.session.set('currentTermId', currentId);
    return {terms: list, currentTermId: currentId};
  };
  const parseWeeksSpec = (rawVal, maxWeeks) => {
    let cap = Math.min(53, Math.max(1, maxWeeks));
    let allWeeks = () => Array.from({length: cap}, (_, idx) => idx + 1);
    let txt = str(rawVal).replace(/\s+/g, '');
    if (!txt || txt === '-' || txt === '全部' || txt === '整学期') return allWeeks();
    let set = new Set();
    let tokens = txt.split(/[,，、]/);
    for (let i = 0; i < tokens.length; i++) {
      let tk = tokens[i];
      if (!tk) continue;
      let hitParity = /^(\d+)-(\d+)(双|单)周?$/.exec(tk);
      if (hitParity) {
        let a = Number(hitParity[1]);
        let b = Number(hitParity[2]);
        let even = hitParity[3] === '双';
        for (let w = a; w <= b; w++) {
          if (w >= 1 && w <= cap && (even ? w % 2 === 0 : w % 2 === 1)) set.add(w);
        }
        continue;
      }
      let hitRange = /^(\d+)-(\d+)(?:周|星期)?$/.exec(tk);
      if (hitRange) {
        let a = Number(hitRange[1]);
        let b = Number(hitRange[2]);
        for (let w = a; w <= b; w++) if (w >= 1 && w <= cap) set.add(w);
        continue;
      }
      let hitSingle = /^(\d+)周?$/.exec(tk);
      if (hitSingle) {
        let w = Number(hitSingle[1]);
        if (w >= 1 && w <= cap) set.add(w);
      }
    }
    return set.size ? [...set].sort((x, y) => x - y) : allWeeks();
  };

  defineAdapter({
    login: async ({account, password}) => {
      let user = str(account);
      if (!user || !password) failWith('INVALID_CREDENTIALS', '请输入学号和密码');
      await sxd.http.request({
        url: sxd.school.origin + '/admin/login',
        method: 'GET',
        purpose: 'auth',
        headers: {Accept: 'text/html'},
      });
      let encrypted = sxd.crypto.rsaEncrypt(
        {publicKeyPem: rsaPublicKeyPem},
        sxd.encoding.encode(password, 'utf-8'),
      );
      let loginRes = await sxd.http.request({
        url: sxd.school.origin + '/admin/login',
        method: 'POST',
        purpose: 'auth',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
        body: {
          form: {username: user, password: encrypted, jcaptchaCode: '', rememberMe: '1'},
          charset: 'utf-8',
        },
      });
      if (loginRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
      if (loginRes.status === 403) failWith('NOT_AVAILABLE', '请求被学校防火墙拦截，请稍后再试');
      if ((loginRes.status >= 400 && loginRes.status < 500) || pointsToLogin(loginRes)) {
        failWith('INVALID_CREDENTIALS', '学号或密码不正确');
      }
      let identity = await readIdentity('auth');
      if (!identity) {
        if (loginRes.status >= 500) failWith('NOT_AVAILABLE', '学校教务服务器暂时不可用');
        failWith('INVALID_CREDENTIALS', '学号或密码不正确');
      }
      let termData = await readTerms();
      let result = {
        status: 'ok',
        loginId: identity.loginId,
        terms: termData.terms,
        currentTermId: termData.currentTermId,
      };
      if (identity.name) result.name = identity.name;
      return result;
    },
    profile: async () => {
      let ajaxHeaders = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
      ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/admin/xsd/xsdcjcx/getCurrentXnxq',
          method: 'GET',
          purpose: 'query',
          headers: ajaxHeaders,
        }),
      );
      let cachedId = str(sxd.session.get('loginId'));
      let cachedName = str(sxd.session.get('studentName'));
      if (cachedId) {
        let out = {loginId: cachedId};
        if (cachedName) out.name = cachedName;
        return out;
      }
      return (await readIdentity('query')) || pageChanged();
    },
    terms: async () => readTerms(),
    schedule: async ({term}) => {
      let xnxq = toUpstreamXnxq(term.id);
      let ajaxHeaders = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
      let pkJson = parseJson(
        ensureQueryOk(
          await sxd.http.request({
            url: sxd.school.origin + '/admin/getCurrentPkZc',
            method: 'GET',
            purpose: 'query',
            headers: ajaxHeaders,
          }),
        ),
      );
      let maxWeeks = 16;
      if (Array.isArray(pkJson.data)) {
        for (let i = 0; i < pkJson.data.length; i++) {
          let w = Number(pkJson.data[i]);
          if (Number.isFinite(w) && w >= 1 && w <= 53 && w > maxWeeks) maxWeeks = w;
        }
      }
      let kbPageHtml = ensureQueryOk(
        await sxd.http.request({
          url:
            sxd.school.origin +
            '/admin/pkgl/xskb/queryKbForXsd?xnxq=' +
            encodeURIComponent(xnxq) +
            '&zxzc=&zdzc=&xskbxslx=0',
          method: 'GET',
          purpose: 'query',
          headers: {Accept: 'text/html'},
        }),
      );
      let kbDoc = sxd.html.parse(kbPageHtml);
      let xhid = str(kbDoc.selectOne('#xhid')?.attr('value'));
      let xqdm = str(kbDoc.selectOne('#xqdm')?.attr('value'));
      if (xqdm) sxd.session.set('campusId', xqdm);
      let skCells = [];
      if (xhid) {
        let skRes = await sxd.http.request({
          url:
            sxd.school.origin +
            '/admin/pkgl/xskb/sdpkkbList?xnxq=' +
            encodeURIComponent(xnxq) +
            '&xhid=' +
            encodeURIComponent(xhid) +
            '&xqdm=' +
            encodeURIComponent(xqdm) +
            '&zdzc=&zxzc=&xskbxslx=0',
          method: 'GET',
          purpose: 'query',
          headers: ajaxHeaders,
        });
        if (skRes.status === 200 && !pointsToLogin(skRes)) {
          let skJson = parseJson(skRes.text || '');
          if (Array.isArray(skJson.data)) {
            for (let i = 0; i < skJson.data.length; i++) {
              let r = skJson.data[i];
              let day = Number(r?.xingqi);
              let period = Number(r?.djc);
              let kcmc = str(String(r?.kcmc ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&'));
              if (!Number.isInteger(day) || day < 1 || day > 7 || !Number.isInteger(period) || period < 1 || !kcmc) {
                continue;
              }
              let room = str(String(r?.croommc ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&'));
              let jsxm = str(String(r?.tmc ?? r?.jsxm ?? '').replace(/<[^>]*>/g, ''));
              let maxSpan = Number(r?.skcd) || 1;
              skCells.push({
                day,
                period,
                endPeriod: Math.min(30, period + Math.max(1, maxSpan) - 1),
                kcmc,
                room,
                teacher: jsxm,
                code: str(r?.kch || r?.kcdm) || kcmc,
                weeks: parseWeeksSpec(r?.zcstr ?? r?.zc, maxWeeks),
              });
            }
          }
        }
      }
      let currentTerm = str(sxd.session.get('currentTermId'));
      if (currentTerm && currentTerm !== term.id) {
        let histMap = new Map();
        for (let i = 0; i < skCells.length; i++) {
          let c = skCells[i];
          let secId = c.teacher ? c.code + '-' + c.teacher : c.code;
          let key = c.code + '\u0000' + secId;
          let rec = histMap.get(key);
          if (!rec) {
            rec = {code: c.code, name: c.kcmc, sectionId: secId, meetings: []};
            if (c.teacher) rec.teacher = c.teacher;
            histMap.set(key, rec);
          }
          let found = rec.meetings.find(
            (m) => m.weekday === c.day && m.periodStart === c.period && m.periodEnd === c.endPeriod && (m.place || '') === c.room,
          );
          if (found) {
            found.weeks = [...new Set([...found.weeks, ...c.weeks])].sort((x, y) => x - y);
          } else {
            let mtg = {weekday: c.day, periodStart: c.period, periodEnd: c.endPeriod, weeks: c.weeks};
            if (c.room) mtg.place = c.room;
            rec.meetings.push(mtg);
          }
        }
        let histCourses = [...histMap.values()];
        return {empty: histCourses.length === 0, courses: histCourses, termName: term.name};
      }
      let syJson = parseJson(
        ensureQueryOk(
          await sxd.http.request({
            url: sxd.school.origin + '/admin/getXsdSykb',
            method: 'POST',
            purpose: 'query',
            headers: ajaxHeaders,
            body: {form: {}, charset: 'utf-8'},
          }),
        ),
      );
      if (Number(syJson.ret) !== 0) pageChanged('超星课表接口返回异常');
      let normRoom = (v) => str(v).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')').toLowerCase();
      let weeksForCell = (day, period, kcmc, room) => {
        let cands = skCells.filter((c) => c.day === day && c.kcmc === kcmc && c.period <= period);
        if (!cands.length) return null;
        let nr = normRoom(room);
        let byRoom = nr ? cands.filter((c) => normRoom(c.room) === nr) : [];
        let pool = byRoom.length ? byRoom : cands;
        let maxP = Math.max(...pool.map((c) => c.period));
        let set = new Set();
        for (let i = 0; i < pool.length; i++) {
          if (pool[i].period === maxP) {
            for (let j = 0; j < pool[i].weeks.length; j++) set.add(pool[i].weeks[j]);
          }
        }
        return [...set].sort((x, y) => x - y);
      };
      let drafts = [];
      let blocks = Array.isArray(syJson.data?.jcKcxx) ? syJson.data.jcKcxx : null;
      if (!blocks) pageChanged('超星课表缺少网格数据');
      for (let b = 0; b < blocks.length; b++) {
        let block = blocks[b];
        let period = Number(block?.jc);
        if (!Number.isInteger(period) || period < 1 || period > 30) continue;
        let days = Array.isArray(block?.kbxx) ? block.kbxx : [];
        for (let d = 0; d < days.length; d++) {
          let dayBlock = days[d];
          let day = Number(dayBlock?.yzxq);
          if (!Number.isInteger(day) || day < 1 || day > 7) continue;
          let items = Array.isArray(dayBlock?.kcxx) ? dayBlock.kcxx : [];
          for (let k = 0; k < items.length; k++) {
            let item = items[k];
            let name = str(item?.kcmc);
            if (!name || name === '-') continue;
            let teacher = str(item?.teacher);
            let place = str(item?.classroom);
            let weeks =
              weeksForCell(day, period, name, place) ??
              parseWeeksSpec(item?.zcstr ?? dayBlock?.zcstr ?? block?.zcstr, maxWeeks);
            drafts.push({name, teacher, place, day, period, weeks});
          }
        }
      }
      let groupSlots = new Map();
      for (let i = 0; i < drafts.length; i++) {
        let dr = drafts[i];
        let gk = [dr.day, dr.name, dr.teacher, dr.place, dr.weeks.join(',')].join('\u0001');
        let arr = groupSlots.get(gk);
        if (arr) arr.push(dr);
        else groupSlots.set(gk, [dr]);
      }
      let courseMap = new Map();
      for (let arr of groupSlots.values()) {
        arr.sort((a, b) => a.period - b.period);
        let spans = [];
        for (let i = 0; i < arr.length; i++) {
          let cur = arr[i];
          let prev = spans[spans.length - 1];
          if (prev && prev.periodEnd + 1 === cur.period) prev.periodEnd = cur.period;
          else spans.push({...cur, periodStart: cur.period, periodEnd: cur.period});
        }
        for (let i = 0; i < spans.length; i++) {
          let sp = spans[i];
          let code = sp.name;
          let secId = sp.teacher ? code + '-' + sp.teacher : code;
          let ck = code + '\u0000' + secId;
          let rec = courseMap.get(ck);
          if (!rec) {
            rec = {code, name: sp.name, sectionId: secId, meetings: []};
            if (sp.teacher) rec.teacher = sp.teacher;
            courseMap.set(ck, rec);
          }
          let found = rec.meetings.find(
            (m) =>
              m.weekday === sp.day &&
              m.periodStart === sp.periodStart &&
              m.periodEnd === sp.periodEnd &&
              (m.place || '') === sp.place,
          );
          if (found) {
            found.weeks = [...new Set([...found.weeks, ...sp.weeks])].sort((x, y) => x - y);
          } else {
            let mtg = {weekday: sp.day, periodStart: sp.periodStart, periodEnd: sp.periodEnd, weeks: sp.weeks};
            if (sp.place) mtg.place = sp.place;
            rec.meetings.push(mtg);
          }
        }
      }
      let courses = [...courseMap.values()];
      let out = {empty: courses.length === 0, courses, termName: term.name};
      let stuId = str(sxd.session.get('loginId'));
      let stuName = str(sxd.session.get('studentName'));
      if (stuId || stuName) {
        out.student = {};
        if (stuId) out.student.loginId = stuId;
        if (stuName) out.student.name = stuName;
      }
      return out;
    },
    bells: async ({term}) => {
      let xnxq = toUpstreamXnxq(term.id);
      let ajaxHeaders = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
      let campusId = str(sxd.session.get('campusId'));
      if (!campusId) {
        let xqRes = await sxd.http.request({
          url: sxd.school.origin + '/admin/api/jcsj/xqsj/getXqList',
          method: 'GET',
          purpose: 'query',
          headers: ajaxHeaders,
        });
        let xqJson = parseJson(ensureQueryOk(xqRes));
        campusId = str(Array.isArray(xqJson.data) ? xqJson.data[0]?.id : '');
        if (campusId) sxd.session.set('campusId', campusId);
      }
      let zcRes = await sxd.http.request({
        url:
          sxd.school.origin +
          '/admin/api/getZclistByXnxq?xnxq=' +
          encodeURIComponent(xnxq) +
          '&role=&userId=&xqid=' +
          encodeURIComponent(campusId),
        method: 'GET',
        purpose: 'query',
        headers: ajaxHeaders,
      });
      let zcJson = parseJson(ensureQueryOk(zcRes));
      let rawList = zcJson.data?.jcsjszList;
      let dynamicPeriods = [];
      let seen = new Set();
      if (Array.isArray(rawList)) {
        for (let i = 0; i < rawList.length; i++) {
          let r = rawList[i];
          let num = Number(r?.jc);
          let sHit = /^(\d{1,2}):(\d{1,2})$/.exec(str(r?.kssj));
          let eHit = /^(\d{1,2}):(\d{1,2})$/.exec(str(r?.jssj));
          if (!Number.isInteger(num) || num < 1 || num > 30 || seen.has(num) || !sHit || !eHit) continue;
          let sClock = sHit[1].padStart(2, '0') + ':' + sHit[2].padStart(2, '0');
          let eClock = eHit[1].padStart(2, '0') + ':' + eHit[2].padStart(2, '0');
          if (sClock >= eClock) continue;
          seen.add(num);
          let part = sClock < '12:00' ? 'morning' : sClock < '18:00' ? 'afternoon' : 'evening';
          dynamicPeriods.push({period: num, dayPart: part, start: sClock, end: eClock});
        }
        dynamicPeriods.sort((a, b) => a.period - b.period);
      }
      let periods = dynamicPeriods.length ? dynamicPeriods : fallbackPeriods;
      return {empty: false, periods, termName: term.name};
    },
    grades: async ({term}) => {
      let xnxq = toUpstreamXnxq(term.id);
      let ajaxHeaders = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
      let gradeJson = parseJson(
        ensureQueryOk(
          await sxd.http.request({
            url: sxd.school.origin + '/admin/xsd/xsdcjcx/xsdQueryXscjList?fxbz=0&gridtype=jqgrid',
            method: 'POST',
            purpose: 'query',
            headers: ajaxHeaders,
            body: {
              form: {
                'page.pn': '1',
                'page.size': '200',
                startXnxq: xnxq,
                endXnxq: xnxq,
                sort: 'xnxq',
                order: 'desc',
              },
              charset: 'utf-8',
            },
          }),
        ),
      );
      if (Number(gradeJson.ret) !== 0) pageChanged('成绩查询返回异常');
      let rows = Array.isArray(gradeJson.results) ? gradeJson.results : null;
      if (!rows) pageChanged('成绩列表格式异常');
      let courses = [];
      for (let i = 0; i < rows.length; i++) {
        let r = rows[i];
        let name = str(r?.kcmc);
        if (!name) continue;
        let rowTerm = fromUpstreamXnxq(r?.xnxq, '');
        if (rowTerm && rowTerm.id !== term.id) pageChanged('成绩单学期与查询不一致');
        let item = {
          code: str(r?.kch || r?.kcdm || r?.id),
          name,
          credit: numericValue(r?.xf),
          score: numericValue(r?.zhcj ?? r?.fxcj),
          gradePoint: numericValue(r?.jd),
          earnedCredit: numericValue(r?.hdxf),
        };
        let attrs = {};
        let kcxz = str(r?.kcxz);
        if (kcxz) attrs['课程性质'] = natureMap[kcxz] || kcxz;
        let college = str(r?.kkyxmc);
        if (college) attrs['开课学院'] = college;
        if (Object.keys(attrs).length) item.attributes = attrs;
        courses.push(item);
      }
      let summaries = [];
      let gpaRes = await sxd.http.request({
        url: sxd.school.origin + '/admin/xsd/xsdzgcjcx/getXspjxfjd',
        method: 'GET',
        purpose: 'query',
        headers: ajaxHeaders,
      });
      if (gpaRes.status === 200 && !pointsToLogin(gpaRes)) {
        let gpaJson = parseJson(gpaRes.text || '');
        let gpaVal = numericValue(gpaJson.data);
        if (typeof gpaVal === 'number') summaries.push({category: '合计', gpa: gpaVal});
      }
      let loginId = str(sxd.session.get('loginId'));
      let studentName = str(sxd.session.get('studentName'));
      if (!loginId) {
        let identity = await readIdentity('query');
        loginId = identity?.loginId || '';
        studentName = identity?.name || '';
      }
      if (!loginId) pageChanged('缺少成绩单学号抬头');
      let header = {loginId, termId: term.id, termName: term.name};
      if (studentName) header.name = studentName;
      let page = {empty: courses.length === 0, header, courses};
      if (summaries.length) page.summaries = summaries;
      return {effective: page};
    },
  });
})();
