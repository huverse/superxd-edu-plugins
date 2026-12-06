// GPL-3.0-only. 协议规则参考 znjhahaha/zhengfang-apk 公开正方协议，按 SuperXD v1 只读契约重写。
(() => {
  const failWith = (code, message) => {
    throw sxd.fail(code, message);
  };
  const pageChanged = (message = '教务页面结构无法识别') => failWith('PAGE_CHANGED', message);
  const str = (value) => (value == null ? '' : String(value).trim());
  const pickField = (row, keys) => {
    for (let i = 0; i < keys.length; i++) {
      let text = str(row?.[keys[i]]);
      if (text && text !== 'null') return text;
    }
    return '';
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
  const numericValue = (value) => {
    let text = str(value);
    if (!text) return null;
    return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : text;
  };
  const isLoginMarkup = (bodyText) =>
    /<input[^>]*(?:id=["']?csrftoken|name=["']?mm["'\s>])/i.test(bodyText) ||
    /location(?:\.href)?\s*=\s*['"][^'"]*login_slogin/i.test(bodyText) ||
    /请先登录|登录超时|会话已?失效/.test(bodyText);
  const ensureQueryOk = (response) => {
    if (response.status === 429) failWith('RATE_LIMITED', '教务请求过于频繁，请稍后再试');
    if (response.status === 401 || response.status === 403) {
      failWith('SESSION_EXPIRED', '教务登录已失效，请重新登录');
    }
    if (response.status >= 300 && response.status < 400) {
      if (/login_slogin|\/cas\/login/i.test(response.location || '')) {
        failWith('SESSION_EXPIRED', '教务登录已失效，请重新登录');
      }
      failWith('NOT_AVAILABLE', '教务请求被重定向');
    }
    if (response.status >= 500) failWith('NOT_AVAILABLE', '教务服务暂时不可用');
    if (response.status !== 200) pageChanged();
    if (isLoginMarkup(response.text || '')) failWith('SESSION_EXPIRED', '教务登录已失效，请重新登录');
    return response.text || '';
  };
  const hasAttr = (node, attrName) => node !== null && node.attr(attrName) !== null;
  const xqmToSem = (value) => {
    if (value === '3' || value === '1') return 1;
    if (value === '12' || value === '2') return 2;
    if (value === '16') return 3;
    return /^[123]$/.test(value) ? Number(value) : 0;
  };
  const semToXqm = (sem) => ({'1': '3', '2': '12', '3': '16'}[String(sem)] || '');
  const splitTermId = (termId) => {
    let match = /^(\d{4})-([123])$/.exec(str(termId));
    if (!match) pageChanged('学期编号格式无效');
    return {year: match[1], sem: match[2], xqm: semToXqm(match[2])};
  };
  const makeTerm = (yearNum, semNum, customLabel) => {
    let id = String(yearNum) + '-' + String(semNum);
    let fallback = String(yearNum) + '-' + String(yearNum + 1) + '学年第' + String(semNum) + '学期';
    let clean = str(customLabel);
    let useCustom = clean && !/^\d{4}(?:-\d{4})?(?:-[123])?$/.test(clean) && !/^[123]$/.test(clean);
    return {
      id,
      name: (useCustom ? clean : fallback).slice(0, 40),
      year: String(yearNum),
      order: yearNum * 10 + semNum,
    };
  };
  const extractTermsFromHtml = (htmlText) => {
    let doc = sxd.html.parse(htmlText);
    let map = new Map();
    let currentId = '';
    let directOptions = doc.select('select option');
    for (let i = 0; i < directOptions.length; i++) {
      let opt = directOptions[i];
      if (hasAttr(opt, 'disabled')) continue;
      let rawVal = str(opt.attr('value'));
      let rawTxt = str(opt.text());
      let hit = /^(\d{4})-(\d{4})-([123])$/.exec(rawVal) || /(\d{4})\s*-\s*(\d{4})\D+([123])/.exec(rawTxt);
      if (hit && Number(hit[2]) === Number(hit[1]) + 1) {
        let built = makeTerm(Number(hit[1]), Number(hit[3]), rawTxt);
        if (!map.has(built.id)) map.set(built.id, built);
        if (!currentId && hasAttr(opt, 'selected')) currentId = built.id;
      }
    }
    if (!map.size) {
      let years = [];
      let sems = [];
      let yearLabels = new Map();
      let selYear = 0;
      let selSem = 0;
      let selSemText = '';
      let selects = doc.select('select[name]');
      for (let i = 0; i < selects.length; i++) {
        let sel = selects[i];
        let name = str(sel.attr('name')).split('$').pop() || '';
        let opts = sel.select('option');
        for (let j = 0; j < opts.length; j++) {
          let opt = opts[j];
          if (hasAttr(opt, 'disabled')) continue;
          let val = str(opt.attr('value'));
          let txt = str(opt.text());
          let selected = hasAttr(opt, 'selected');
          if (['xnm', 'xnd', 'xn'].includes(name) && /^\d{4}$/.test(val)) {
            let y = Number(val);
            if (!years.includes(y)) years.push(y);
            if (txt) yearLabels.set(y, txt);
            if (selected && !selYear) selYear = y;
          } else if (['xqm', 'xqd', 'xq'].includes(name)) {
            let s = name === 'xqm' ? xqmToSem(val) : /^[123]$/.test(val) ? Number(val) : 0;
            if (s >= 1 && s <= 3) {
              if (!sems.includes(s)) sems.push(s);
              if (selected && !selSem) {
                selSem = s;
                selSemText = txt;
              }
            }
          }
        }
      }
      for (let i = 0; i < years.length; i++) {
        for (let j = 0; j < sems.length; j++) {
          let y = years[i];
          let s = sems[j];
          let yText = yearLabels.get(y) || '';
          let label = y === selYear && s === selSem && selSemText && !/^[123]$/.test(selSemText) && yText
            ? yText + selSemText
            : '';
          let built = makeTerm(y, s, label);
          if (!map.has(built.id)) map.set(built.id, built);
        }
      }
      if (selYear && selSem) currentId = String(selYear) + '-' + String(selSem);
    }
    return {list: [...map.values()], currentId};
  };
  const parseIdentityHtml = (htmlText) => {
    let doc = sxd.html.parse(htmlText);
    let idNode = doc.selectOne('#sessionUserKey, input[name=xh], input[name=studentId], #studentId');
    let loginId = str(idNode ? idNode.attr('value') || idNode.text() : '');
    let nameNode = doc.selectOne('.media-heading, input[name=xm], #xhxm, .user-name, #studentName');
    let rawName = str(nameNode ? nameNode.attr('value') || nameNode.text() : '');
    let studentName = nameNode && nameNode.attr('value') ? rawName : rawName.replace(/\s+(?:同学|学生|教师|老师)$/, '').trim();
    let titles = doc.select('.middletopdwxxtit');
    let contents = doc.select('.middletopdwxxtit + .middletopdwxxcont');
    if (titles.length === contents.length) {
      for (let i = 0; i < titles.length; i++) {
        let key = str(titles[i].text()).replace(/[\s:：]/g, '');
        if (key === '学号' && !loginId) loginId = str(contents[i].text());
        if ((key === '学生姓名' || key === '姓名') && !studentName) studentName = str(contents[i].text());
      }
    }
    if (!loginId) {
      let badges = doc.select('.infoContentTitle, .userInfo, .user-info');
      for (let i = 0; i < badges.length; i++) {
        let hit = /^(.+?)[-\[]([A-Za-z0-9_-]{3,})\]?$/.exec(str(badges[i].text()));
        if (hit) {
          studentName = studentName || str(hit[1]);
          loginId = str(hit[2]);
          break;
        }
      }
    }
    return {loginId, name: studentName};
  };
  const readProfile = async () => {
    let primary = ensureQueryOk(
      await sxd.http.request({
        url: sxd.school.origin + '/xtgl/index_cxYhxxIndex.html?gnmkdm=index',
        method: 'GET',
        purpose: 'query',
      }),
    );
    let info = parseIdentityHtml(primary);
    if (!info.loginId) {
      let fallback = ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/xtgl/index_initMenu.html',
          method: 'GET',
          purpose: 'query',
        }),
      );
      let extra = parseIdentityHtml(fallback);
      info = {loginId: info.loginId || extra.loginId, name: info.name || extra.name};
    }
    if (!info.loginId) pageChanged('未识别到教务学号');
    sxd.session.set('loginId', info.loginId);
    if (info.name) sxd.session.set('studentName', info.name);
    let out = {loginId: info.loginId};
    if (info.name) out.name = info.name;
    return out;
  };
  const readTerms = async () => {
    let gnmkdm = str(sxd.school.options.scheduleGnmkdm) || 'N253508';
    let firstHtml = ensureQueryOk(
      gnmkdm === 'N2151'
        ? await sxd.http.request({
            url: sxd.school.origin + '/kbcx/xskbcx_cxXskbcxIndex.html?gnmkdm=' + encodeURIComponent(gnmkdm),
            method: 'GET',
            purpose: 'query',
          })
        : await sxd.http.request({
            url: sxd.school.origin + '/kbcx/xskbcx_cxXsKb.html?gnmkdm=' + encodeURIComponent(gnmkdm),
            method: 'GET',
            purpose: 'query',
          }),
    );
    let merged = new Map();
    let parsedFirst = extractTermsFromHtml(firstHtml);
    for (let i = 0; i < parsedFirst.list.length; i++) merged.set(parsedFirst.list[i].id, parsedFirst.list[i]);
    let chosenId = parsedFirst.currentId;
    let gradeHtml = ensureQueryOk(
      await sxd.http.request({
        url: sxd.school.origin + '/cjcx/cjcx_cxDgXscj.html?gnmkdm=N305005',
        method: 'GET',
        purpose: 'query',
      }),
    );
    let parsedGrade = extractTermsFromHtml(gradeHtml);
    for (let i = 0; i < parsedGrade.list.length; i++) {
      if (!merged.has(parsedGrade.list[i].id)) merged.set(parsedGrade.list[i].id, parsedGrade.list[i]);
    }
    if (!chosenId) chosenId = parsedGrade.currentId;
    let sorted = [...merged.values()].sort((a, b) => (b.order || 0) - (a.order || 0));
    if (!sorted.length) pageChanged('未获取到学期列表');
    if (!chosenId || !sorted.some((item) => item.id === chosenId)) chosenId = sorted[0].id;
    return {terms: sorted, currentTermId: chosenId};
  };
  const fetchCaptchaImage = async (hintText) => {
    let res = await sxd.http.request({
      url: sxd.school.origin + '/kaptcha?time=' + Date.now(),
      method: 'GET',
      purpose: 'auth',
      responseType: 'base64',
    });
    if (res.status === 429) failWith('RATE_LIMITED', '验证码请求过于频繁，请稍后再试');
    let mime = str(res.headers['content-type']).split(';')[0].toLowerCase() || 'image/jpeg';
    if (res.status !== 200 || !res.base64 || !['image/png', 'image/jpeg', 'image/gif', 'image/bmp'].includes(mime)) {
      pageChanged('教务未返回有效验证码图片');
    }
    let view = {imageBase64: res.base64, contentType: mime, prompt: '请输入图中的验证码'};
    if (hintText) view.hint = hintText;
    return view;
  };
  const parseLoginControls = (htmlText) => {
    let doc = sxd.html.parse(htmlText);
    let tokenNode = doc.selectOne('#csrftoken, input[name=csrftoken]');
    let csrftoken = str(tokenNode ? tokenNode.attr('value') : '');
    if (!csrftoken) pageChanged('登录页缺少安全令牌');
    let encNode = doc.selectOne('#mmsfjm, input[name=mmsfjm]');
    let mmsfjm = encNode ? str(encNode.attr('value')) || '1' : '1';
    let yzmDiv = doc.selectOne('#yzmDiv');
    let hiddenDiv = yzmDiv !== null && /display\s*:\s*none/i.test(str(yzmDiv.attr('style')));
    let yzmInput = doc.selectOne('#yzm, input[name=yzm]');
    let hasCaptcha = !hiddenDiv && yzmInput !== null && !hasAttr(yzmInput, 'disabled');
    return {csrftoken, mmsfjm, hasCaptcha, captchaName: yzmInput ? str(yzmInput.attr('name')) || 'yzm' : 'yzm'};
  };
  const parsePeriodsSpan = (rawValue) => {
    let set = new Set();
    let parts = str(rawValue).replace(/[第节\s]/g, '').replace(/[—–~至]/g, '-').split(/[,，、]/);
    for (let i = 0; i < parts.length; i++) {
      let hit = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(parts[i]);
      if (!hit) continue;
      let start = Number(hit[1]);
      let end = Number(hit[2] || hit[1]);
      if (start < 1 || end < start || end > 30) pageChanged('课表节次超出范围');
      for (let p = start; p <= end; p++) set.add(p);
    }
    let ordered = [...set].sort((a, b) => a - b);
    let spans = [];
    for (let i = 0; i < ordered.length; i++) {
      let cur = ordered[i];
      let prev = spans[spans.length - 1];
      if (prev && prev[1] + 1 === cur) prev[1] = cur;
      else spans.push([cur, cur]);
    }
    return spans;
  };
  const parseWeeksList = (rawValue) => {
    let normalized = str(rawValue)
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/—|－/g, '-')
      .replace(/第/g, '')
      .replace(/\(周\)/g, '周');
    let weeks = new Set();
    let re = /(\d+(?:\s*-\s*\d+)?(?:\s*[,，、]\s*\d+(?:\s*-\s*\d+)?)*)\s*(?:\(([单双])(?:周)?\))?\s*周?(?:\(([单双])(?:周)?\))?/g;
    let hit;
    while ((hit = re.exec(normalized)) !== null) {
      let parity = hit[2] || hit[3] || '';
      let segs = hit[1].split(/[,，、]/);
      for (let i = 0; i < segs.length; i++) {
        let pair = segs[i].trim().split('-').map(Number);
        let from = pair[0];
        let to = pair[1] ?? from;
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 53) {
          pageChanged('课表周次超出范围');
        }
        for (let w = from; w <= to; w++) {
          if (!parity || w % 2 === (parity === '单' ? 1 : 0)) weeks.add(w);
        }
      }
    }
    if (!weeks.size) pageChanged('课表缺少可识别的周次');
    return [...weeks].sort((a, b) => a - b);
  };

  defineAdapter({
    login: async ({account, password, captcha}) => {
      let user = str(account);
      let code = str(captcha);
      if (!user || !password) failWith('INVALID_CREDENTIALS', '请输入学号和密码');
      let csrftoken = code ? str(sxd.session.get('pendingCsrf')) : '';
      let mmsfjm = code ? str(sxd.session.get('pendingEnc')) || '1' : '1';
      let captchaField = code ? str(sxd.session.get('pendingCaptchaField')) || 'yzm' : 'yzm';
      if (!csrftoken) {
        sxd.session.delete('pendingCsrf');
        sxd.session.delete('pendingEnc');
        sxd.session.delete('pendingCaptchaField');
        let pageRes = await sxd.http.request({
          url: sxd.school.origin + '/xtgl/login_slogin.html',
          method: 'GET',
          purpose: 'auth',
        });
        if (pageRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
        if (pageRes.status !== 200) failWith('NOT_AVAILABLE', '无法打开教务登录页');
        let controls = parseLoginControls(pageRes.text || '');
        csrftoken = controls.csrftoken;
        mmsfjm = controls.mmsfjm;
        captchaField = controls.captchaName;
        if (controls.hasCaptcha && !code) {
          sxd.session.set('pendingCsrf', csrftoken);
          sxd.session.set('pendingEnc', mmsfjm);
          sxd.session.set('pendingCaptchaField', captchaField);
          return {status: 'captcha', captcha: await fetchCaptchaImage()};
        }
      }
      let encryptedPassword = password;
      if (mmsfjm !== '0') {
        let keyRes = await sxd.http.request({
          url: sxd.school.origin + '/xtgl/login_getPublicKey.html?time=' + Date.now(),
          method: 'GET',
          purpose: 'auth',
        });
        if (keyRes.status !== 200) failWith('NOT_AVAILABLE', '获取教务登录公钥失败');
        let pub = parseJson(keyRes.text || '');
        let modB64 = str(pub.modulus);
        let expB64 = str(pub.exponent);
        if (!modB64 || !expB64) pageChanged('教务公钥参数缺失');
        encryptedPassword = sxd.crypto.rsaEncrypt(
          {modulusHex: sxd.encoding.toHex(modB64), exponentHex: sxd.encoding.toHex(expB64)},
          sxd.encoding.encode(password, 'utf-8'),
        );
      }
      let form = {csrftoken, language: 'zh_CN', yhm: user, mm: encryptedPassword};
      if (code) form[captchaField] = code;
      let submitRes = await sxd.http.request({
        url: sxd.school.origin + '/xtgl/login_slogin.html?time=' + Date.now(),
        method: 'POST',
        purpose: 'auth',
        body: {form, charset: 'utf-8'},
      });
      if (submitRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
      if (submitRes.status >= 500) failWith('NOT_AVAILABLE', '教务登录服务暂时不可用');
      let submitBody = submitRes.text || '';
      if (submitRes.status === 200 && isLoginMarkup(submitBody)) {
        let doc = sxd.html.parse(submitBody);
        let tipNode = doc.selectOne('#tips, #msg, #errormsg, .alert-danger');
        let tip = str(tipNode ? tipNode.text() : '');
        if (/锁定|冻结|过多/.test(tip)) {
          sxd.session.delete('pendingCsrf');
          failWith('ACCOUNT_LOCKED', tip.slice(0, 50) || '账号已被暂时锁定');
        }
        let nextControls = parseLoginControls(submitBody);
        if (/验证码/.test(tip) || (nextControls.hasCaptcha && !code)) {
          sxd.session.set('pendingCsrf', nextControls.csrftoken);
          sxd.session.set('pendingEnc', nextControls.mmsfjm);
          sxd.session.set('pendingCaptchaField', nextControls.captchaName);
          return {
            status: 'captcha',
            captcha: await fetchCaptchaImage(/验证码/.test(tip) ? '验证码不正确，请重新输入' : undefined),
          };
        }
        sxd.session.delete('pendingCsrf');
        if (/用户名或密码|账号或密码|密码不正确|密码错误|用户不存在|未找到/.test(tip)) {
          failWith('INVALID_CREDENTIALS', '学号或密码不正确');
        }
        failWith('INVALID_CREDENTIALS', tip.slice(0, 50) || '学号或密码不正确');
      }
      if (submitRes.status !== 302 && submitRes.status !== 200) {
        failWith('NOT_AVAILABLE', '教务登录响应异常');
      }
      sxd.session.delete('pendingCsrf');
      sxd.session.delete('pendingEnc');
      sxd.session.delete('pendingCaptchaField');
      await sxd.http.request({
        url: sxd.school.origin + '/xtgl/index_initMenu.html',
        method: 'GET',
        purpose: 'auth',
      });
      let prof = await readProfile();
      let termData = await readTerms();
      let result = {
        status: 'ok',
        loginId: prof.loginId,
        terms: termData.terms,
        currentTermId: termData.currentTermId,
      };
      if (prof.name) result.name = prof.name;
      return result;
    },
    refreshCaptcha: async () => fetchCaptchaImage(),
    profile: async () => readProfile(),
    terms: async () => readTerms(),
    schedule: async ({term}) => {
      let parts = splitTermId(term.id);
      let gnmkdm = str(sxd.school.options.scheduleGnmkdm) || 'N253508';
      let primaryRes = await sxd.http.request({
        url: sxd.school.origin + '/kbcx/xskbcx_cxXsKb.html?gnmkdm=' + encodeURIComponent(gnmkdm),
        method: 'POST',
        purpose: 'query',
        headers: {'X-Requested-With': 'XMLHttpRequest'},
        body: {form: {xnm: parts.year, xqm: parts.xqm}, charset: 'utf-8'},
      });
      let bodyText = ensureQueryOk(primaryRes);
      if (/^(?:"?无访问权限"?|"?没有访问权限"?)[!！。\s]*$/.test(bodyText.trim())) {
        let personalRes = await sxd.http.request({
          url: sxd.school.origin + '/kbcx/xskbcx_cxXsgrkb.html?gnmkdm=' + encodeURIComponent(gnmkdm),
          method: 'POST',
          purpose: 'query',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
          body: {
            form: {xnm: parts.year, xqm: parts.xqm, kzlx: 'ck', xsdm: '', kclbdm: '', kclxdm: ''},
            charset: 'utf-8',
          },
        });
        bodyText = ensureQueryOk(personalRes);
      }
      let root = parseJson(bodyText);
      if (!Array.isArray(root.kbList)) pageChanged('教务未返回有效课表结构');
      let campusId = pickField(root.xsxx, ['XQH_ID', 'xqh_id']);
      let courseMap = new Map();
      for (let i = 0; i < root.kbList.length; i++) {
        let row = root.kbList[i];
        let name = pickField(row, ['kcmc', 'KCMC']);
        if (!name) continue;
        if (!campusId) campusId = pickField(row, ['xqh_id', 'XQH_ID']);
        let code = pickField(row, ['kch_id', 'kch', 'KCH']) || name;
        let sectionId = pickField(row, ['jxb_id', 'jxbmc', 'JXBMC']) || code;
        let teacher = pickField(row, ['xm', 'XM', 'jsxm']);
        let place = [pickField(row, ['xqmc', 'cdxqmc']), pickField(row, ['cdmc', 'CDMC', 'jxcdmc'])]
          .filter(Boolean)
          .join(' ');
        let day = Number(pickField(row, ['xqj', 'XQJ']));
        let spans = parsePeriodsSpan(pickField(row, ['jcs', 'JCS', 'jcor', 'JCOR']));
        if (!Number.isInteger(day) || day < 1 || day > 7 || !spans.length) pageChanged('课表缺少星期或节次');
        let weeks = parseWeeksList(pickField(row, ['zcd', 'ZCD']));
        let creditVal = numericValue(pickField(row, ['xf', 'XF']));
        let key = code + '\u0000' + sectionId;
        let course = courseMap.get(key);
        if (!course) {
          course = {code, name, sectionId, meetings: []};
          if (typeof creditVal === 'number') course.credit = creditVal;
          if (teacher) course.teacher = teacher;
          courseMap.set(key, course);
        }
        for (let j = 0; j < spans.length; j++) {
          let pStart = spans[j][0];
          let pEnd = spans[j][1];
          let existing = course.meetings.find(
            (m) => m.weekday === day && m.periodStart === pStart && m.periodEnd === pEnd && (m.place || '') === place,
          );
          if (existing) {
            let mergedWeeks = new Set([...existing.weeks, ...weeks]);
            existing.weeks = [...mergedWeeks].sort((a, b) => a - b);
          } else {
            let meeting = {weekday: day, periodStart: pStart, periodEnd: pEnd, weeks};
            if (place) meeting.place = place;
            course.meetings.push(meeting);
          }
        }
      }
      if (campusId) sxd.session.set('campusId', campusId);
      let courses = [...courseMap.values()];
      let out = {empty: courses.length === 0, courses, termName: term.name};
      let stuId = pickField(root.xsxx, ['XH', 'xh']) || str(sxd.session.get('loginId'));
      let stuName = pickField(root.xsxx, ['XM', 'xm']) || str(sxd.session.get('studentName'));
      let stuClass = pickField(root.xsxx, ['BJMC', 'bjmc']);
      if (stuId || stuName || stuClass) {
        out.student = {};
        if (stuId) out.student.loginId = stuId;
        if (stuName) out.student.name = stuName;
        if (stuClass) out.student.className = stuClass;
      }
      return out;
    },
    bells: async ({term}) => {
      let parts = splitTermId(term.id);
      let gnmkdm = str(sxd.school.options.scheduleGnmkdm) || 'N2151';
      let campusId = str(sxd.session.get('campusId')) || '1';
      let res = await sxd.http.request({
        url: sxd.school.origin + '/kbcx/xskbcx_cxRjc.html?gnmkdm=' + encodeURIComponent(gnmkdm),
        method: 'POST',
        purpose: 'query',
        headers: {'X-Requested-With': 'XMLHttpRequest'},
        body: {form: {xnm: parts.year, xqm: parts.xqm, xqh_id: campusId}, charset: 'utf-8'},
      });
      let bodyText = ensureQueryOk(res);
      let parsed = parseJson(bodyText);
      let rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed.items) ? parsed.items : null;
      if (!rows) pageChanged('教务未返回有效作息列表');
      if (!rows.length) {
        return {empty: true, periods: [], message: '教务系统当前学期未设置作息时间', termName: term.name};
      }
      let periods = [];
      let seen = new Set();
      for (let i = 0; i < rows.length; i++) {
        let row = rows[i];
        let label = pickField(row, ['jc', 'jcdm', 'jcmc']);
        let m = /^(?:第)?(\d{1,2})(?:节)?$/.exec(label);
        let num = Number(m?.[1]);
        let startRaw = pickField(row, ['qssj', 'kssj']).slice(0, 5);
        let endRaw = pickField(row, ['jssj']).slice(0, 5);
        if (
          !Number.isInteger(num) ||
          num < 1 ||
          num > 30 ||
          seen.has(num) ||
          !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startRaw) ||
          !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endRaw) ||
          startRaw >= endRaw
        ) {
          pageChanged('教务作息节次时间格式异常');
        }
        seen.add(num);
        let part = startRaw < '12:00' ? 'morning' : startRaw < '18:00' ? 'afternoon' : 'evening';
        periods.push({period: num, dayPart: part, start: startRaw, end: endRaw});
      }
      periods.sort((a, b) => a.period - b.period);
      return {empty: false, periods, termName: term.name};
    },
    grades: async ({term}) => {
      let parts = splitTermId(term.id);
      let res = await sxd.http.request({
        url: sxd.school.origin + '/cjcx/cjcx_cxDgXscj.html?doType=query&gnmkdm=N305005',
        method: 'POST',
        purpose: 'query',
        headers: {'X-Requested-With': 'XMLHttpRequest'},
        body: {
          form: {
            xnm: parts.year,
            xqm: parts.xqm,
            'queryModel.showCount': '500',
            'queryModel.currentPage': '1',
            'queryModel.sortName': '',
            'queryModel.sortOrder': 'asc',
            time: '0',
          },
          charset: 'utf-8',
        },
      });
      let root = parseJson(ensureQueryOk(res));
      if (!Array.isArray(root.items)) pageChanged('教务未返回有效成绩列表');
      let courses = [];
      let rowStudentId = '';
      let rowStudentName = '';
      let rowClassName = '';
      for (let i = 0; i < root.items.length; i++) {
        let row = root.items[i];
        let name = pickField(row, ['kcmc', 'KCMC']);
        if (!name) continue;
        let rowYear = pickField(row, ['xnm', 'xn']).slice(0, 4);
        let rowSem = xqmToSem(pickField(row, ['xqm', 'xq']));
        if (rowYear && rowSem && rowYear + '-' + String(rowSem) !== term.id) {
          pageChanged('教务返回的成绩学期与查询不一致');
        }
        if (!rowStudentId) rowStudentId = pickField(row, ['xh', 'XH']);
        if (!rowStudentName) rowStudentName = pickField(row, ['xm', 'XM']);
        if (!rowClassName) rowClassName = pickField(row, ['bj', 'bjmc', 'BJMC']);
        let item = {
          code: pickField(row, ['kch', 'kch_id', 'KCH']),
          name,
          credit: numericValue(pickField(row, ['xf', 'XF'])),
          score: numericValue(pickField(row, ['cj', 'zcj', 'CJ'])),
          gradePoint: numericValue(pickField(row, ['jd', 'xfjd', 'JD'])),
        };
        let earned = numericValue(pickField(row, ['hdxf', 'HDXF']));
        if (earned !== null) item.earnedCredit = earned;
        let attrs = {};
        let nature = pickField(row, ['kcxzmc', 'kclbmc']);
        let examKind = pickField(row, ['ksxz']);
        let college = pickField(row, ['kkbmmc', 'jgmc']);
        if (nature) attrs['课程性质'] = nature;
        if (examKind) attrs['考试性质'] = examKind;
        if (college) attrs['开课学院'] = college;
        if (Object.keys(attrs).length) item.attributes = attrs;
        courses.push(item);
      }
      let loginId = rowStudentId || str(sxd.session.get('loginId'));
      let studentName = rowStudentName || str(sxd.session.get('studentName'));
      if (!loginId) {
        let prof = await readProfile();
        loginId = prof.loginId;
        studentName = studentName || str(prof.name);
      }
      let header = {loginId, termId: term.id, termName: term.name};
      if (studentName) header.name = studentName;
      if (rowClassName) header.className = rowClassName;
      return {effective: {empty: courses.length === 0, header, courses}};
    },
  });
})();
