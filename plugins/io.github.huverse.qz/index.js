// GPL-3.0-only. 协议规则参考 znjhahaha/zhengfang-apk 公开新强智协议与海南大学适配，按 SuperXD v1 只读契约重写。
(() => {
  const failWith = (code, message) => {
    throw sxd.fail(code, message);
  };
  const pageChanged = (message = '教务页面结构无法识别') => failWith('PAGE_CHANGED', message);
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
  const hasAttr = (node, name) => node !== null && node.attr(name) !== null;
  const encodeInp = (input) => {
    let table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
    let out = '';
    let idx = 0;
    do {
      let c1 = input.charCodeAt(idx++);
      let c2 = input.charCodeAt(idx++);
      let c3 = input.charCodeAt(idx++);
      let e3 = ((c2 & 15) << 2) | (c3 >> 6);
      let e4 = c3 & 63;
      if (Number.isNaN(c2)) {
        e3 = 64;
        e4 = 64;
      } else if (Number.isNaN(c3)) {
        e4 = 64;
      }
      out +=
        table.charAt(c1 >> 2) +
        table.charAt(((c1 & 3) << 4) | (c2 >> 4)) +
        table.charAt(e3) +
        table.charAt(e4);
    } while (idx < input.length);
    return out;
  };
  const permuteInsert = (code, source, sxh, limit) => {
    let out = '';
    let cursor = 0;
    for (let i = 0; i < code.length; i++) {
      if (i >= limit || i >= sxh.length) {
        out += code.slice(i);
        break;
      }
      let count = /^[1-9]$/.test(sxh[i]) ? Number(sxh[i]) : 0;
      out += code[i] + source.slice(cursor, cursor + count);
      cursor += count;
    }
    return out;
  };
  const isLoginMarkup = (bodyText) =>
    /<input[^>]*type=["']?password["'\s>]/i.test(bodyText) ||
    /id=["']?loginForm["'\s>]|LoginToXk|Logon\.do\?method=logon/i.test(bodyText) ||
    /请先登录|登录超时|会话已?失效|notLogin/i.test(bodyText);
  const ensureQueryOk = (response) => {
    if (response.status === 429) failWith('RATE_LIMITED', '教务请求过于频繁，请稍后再试');
    if (response.status === 401 || response.status === 403) {
      failWith('SESSION_EXPIRED', '教务登录已失效，请重新登录');
    }
    if (response.status >= 300 && response.status < 400) {
      let loc = response.location || '';
      if (/LoginToXk|Logon\.do|\/cas\/login|\/login/i.test(loc) || loc === sxd.school.origin + '/') {
        failWith('SESSION_EXPIRED', '教务登录已失效，请重新登录');
      }
      failWith('NOT_AVAILABLE', '教务请求被重定向');
    }
    if (response.status >= 500) failWith('NOT_AVAILABLE', '教务服务暂时不可用');
    if (response.status !== 200) pageChanged();
    if (isLoginMarkup(response.text || '')) failWith('SESSION_EXPIRED', '教务登录已失效，请重新登录');
    return response.text || '';
  };
  const toUpstreamTerm = (termId) => {
    let hit = /^(\d{4})-([123])$/.exec(str(termId));
    if (!hit) pageChanged('学期编号格式无效');
    let y = Number(hit[1]);
    return String(y) + '-' + String(y + 1) + '-' + hit[2];
  };
  const parseTermOption = (rawVal, rawText) => {
    let hit =
      /^(\d{4})-(\d{4})-([123])$/.exec(str(rawVal)) ||
      /(\d{4})\s*-\s*(\d{4})\D+([123])/.exec(str(rawText));
    if (!hit || Number(hit[2]) !== Number(hit[1]) + 1) return null;
    let y = Number(hit[1]);
    let s = Number(hit[3]);
    let clean = str(rawText);
    let fallback = String(y) + '-' + String(y + 1) + ' 第' + String(s) + '学期';
    let useCustom = clean && !/^\d{4}-\d{4}-[123]$/.test(clean);
    return {
      id: String(y) + '-' + String(s),
      name: (useCustom ? clean : fallback).slice(0, 40),
      year: String(y),
      order: y * 10 + s,
    };
  };
  const extractTermsFromHtml = (htmlText) => {
    let doc = sxd.html.parse(htmlText);
    let map = new Map();
    let currentId = '';
    let opts = doc.select('select option');
    for (let i = 0; i < opts.length; i++) {
      let opt = opts[i];
      if (hasAttr(opt, 'disabled')) continue;
      let built = parseTermOption(opt.attr('value'), opt.text());
      if (!built) continue;
      if (!map.has(built.id)) map.set(built.id, built);
      if (!currentId && hasAttr(opt, 'selected')) currentId = built.id;
    }
    return {list: [...map.values()], currentId};
  };
  const parseIdentityHtml = (htmlText) => {
    let doc = sxd.html.parse(htmlText);
    let badges = doc.select('.infoContentTitle, .userInfo, .user-info');
    for (let i = 0; i < badges.length; i++) {
      let hit = /^(.+?)[-\[]([A-Za-z0-9_-]{3,})\]?$/.exec(str(badges[i].text()));
      if (hit) return {loginId: str(hit[2]), name: str(hit[1])};
    }
    let idNode = doc.selectOne('input[name=xh], input[name=studentId], #sessionUserKey, #studentId');
    let loginId = str(idNode ? idNode.attr('value') || idNode.text() : '');
    let nameNode = doc.selectOne('input[name=xm], .media-heading, [name=studentName], #xhxm, .user-name, #studentName');
    let rawName = str(nameNode ? nameNode.attr('value') || nameNode.text() : '');
    let studentName = nameNode && nameNode.attr('value') ? rawName : rawName.replace(/\s+(?:同学|学生|教师|老师)$/, '').trim();
    let labels = doc.select('.middletopdwxxtit');
    let values = doc.select('.middletopdwxxtit + .middletopdwxxcont');
    if (labels.length === values.length) {
      for (let i = 0; i < labels.length; i++) {
        let k = str(labels[i].text()).replace(/[\s:：]/g, '');
        if (k === '学号' && !loginId) loginId = str(values[i].text());
        if ((k === '学生姓名' || k === '姓名') && !studentName) studentName = str(values[i].text());
      }
    }
    if (!loginId) {
      let bodyText = doc.text();
      let xhMatch = /学号\s*[：:]\s*([^\s<,，;；|()（）]+)/.exec(bodyText);
      if (xhMatch) loginId = str(xhMatch[1]);
      let xmMatch = /姓名\s*[：:]\s*([^\s<,，;；|()（）]+)/.exec(bodyText);
      if (xmMatch && !studentName) studentName = str(xmMatch[1]);
    }
    return {loginId, name: studentName};
  };
  const readProfile = async () => {
    let res = await sxd.http.request({
      url: sxd.school.origin + '/framework/xsMainV_new.htmlx?t1=1',
      method: 'GET',
      purpose: 'query',
    });
    let htmlText = '';
    if (res.status === 404) {
      htmlText = ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/framework/xsMain.jsp',
          method: 'GET',
          purpose: 'query',
        }),
      );
    } else {
      htmlText = ensureQueryOk(res);
    }
    let info = parseIdentityHtml(htmlText);
    if (!info.loginId) {
      let cached = str(sxd.session.get('loginId'));
      if (cached && /学生个人中心|退出登录|学期理论课表|选课结果|培养方案|我的课程/.test(htmlText)) {
        info.loginId = cached;
      }
    }
    if (!info.loginId) pageChanged('未识别到教务学号');
    sxd.session.set('loginId', info.loginId);
    if (info.name) sxd.session.set('studentName', info.name);
    let out = {loginId: info.loginId};
    if (info.name) out.name = info.name;
    return out;
  };
  const readTerms = async () => {
    let kbHtml = ensureQueryOk(
      await sxd.http.request({
        url: sxd.school.origin + '/xskb/xskb_list.do',
        method: 'GET',
        purpose: 'query',
      }),
    );
    let merged = new Map();
    let parsedKb = extractTermsFromHtml(kbHtml);
    for (let i = 0; i < parsedKb.list.length; i++) merged.set(parsedKb.list[i].id, parsedKb.list[i]);
    let chosenId = parsedKb.currentId;
    let cjRes = await sxd.http.request({
      url: sxd.school.origin + '/kscj/cjcx_frm',
      method: 'GET',
      purpose: 'query',
    });
    if (cjRes.status === 200 && !isLoginMarkup(cjRes.text || '')) {
      let cjHtml = cjRes.text || '';
      let cjDoc = sxd.html.parse(cjHtml);
      let queryFrame = cjDoc.select('iframe[src]').find((n) => (n.attr('src') || '').split('?')[0].endsWith('/kscj/cjcx_query'));
      if (queryFrame) {
        let qRes = await sxd.http.request({
          url: sxd.school.origin + '/kscj/cjcx_query',
          method: 'GET',
          purpose: 'query',
        });
        if (qRes.status === 200 && !isLoginMarkup(qRes.text || '')) cjHtml = qRes.text || '';
      }
      let parsedCj = extractTermsFromHtml(cjHtml);
      for (let i = 0; i < parsedCj.list.length; i++) {
        if (!merged.has(parsedCj.list[i].id)) merged.set(parsedCj.list[i].id, parsedCj.list[i]);
      }
      if (!chosenId) chosenId = parsedCj.currentId;
    }
    let sorted = [...merged.values()].sort((a, b) => (b.order || 0) - (a.order || 0));
    if (!sorted.length) pageChanged('未获取到学期列表');
    if (!chosenId || !sorted.some((t) => t.id === chosenId)) chosenId = sorted[0].id;
    return {terms: sorted, currentTermId: chosenId};
  };
  const fetchCaptchaImage = async (hintText) => {
    let res = await sxd.http.request({
      url: sxd.school.origin + '/verifycode.servlet?t=' + Date.now(),
      method: 'GET',
      purpose: 'auth',
      responseType: 'base64',
    });
    if (res.status === 429) failWith('RATE_LIMITED', '验证码请求过于频繁，请稍后再试');
    let mime = str(res.headers['content-type']).split(';')[0].toLowerCase() || 'image/jpeg';
    if (res.status !== 200 || !res.base64 || !['image/png', 'image/jpeg', 'image/gif', 'image/bmp'].includes(mime)) {
      pageChanged('教务未返回有效验证码图片');
    }
    let out = {imageBase64: res.base64, contentType: mime, prompt: '请输入图中的验证码'};
    if (hintText) out.hint = hintText;
    return out;
  };
  const parseLoginForm = (htmlText) => {
    let doc = sxd.html.parse(htmlText);
    let inputs = doc.select('input[name]');
    let passInput = inputs.find(
      (n) => (n.attr('type') || '').toLowerCase() === 'password' || /^(userPassword|PASSWORD|password)$/i.test(str(n.attr('name'))),
    );
    if (!passInput) return null;
    let userInput = inputs.find((n) => /^(userAccount|USERNAME|username|account)$/i.test(str(n.attr('name'))));
    if (!userInput) return null;
    let capInput = inputs.find(
      (n) => /^(RANDOMCODE|yzm|authcode|captcha|verifycode)$/i.test(str(n.attr('name'))) && !hasAttr(n, 'disabled'),
    );
    let hiddenFields = {};
    for (let i = 0; i < inputs.length; i++) {
      let inp = inputs[i];
      if ((inp.attr('type') || '').toLowerCase() === 'hidden') {
        let nm = str(inp.attr('name'));
        if (nm) hiddenFields[nm] = str(inp.attr('value'));
      }
    }
    let formNode = doc.selectOne('form#loginForm, form[name=loginForm], form');
    let rawAction = str(formNode ? formNode.attr('action') : '');
    let actionKind = 'LoginToXk';
    if (/LoginToXkLdap/i.test(rawAction) || /\/xk\/LoginToXkLdap/i.test(htmlText)) {
      actionKind = 'LoginToXkLdap';
    } else if (/Logon\.do/i.test(rawAction)) {
      actionKind = 'LogonDo';
    }
    let scode = /\bscode\s*=\s*['"]([^'"]+)['"]/.exec(htmlText)?.[1] || '';
    let sxh = /\bsxh\s*=\s*['"]([^'"]+)['"]/.exec(htmlText)?.[1] || '';
    let usesSess = !scode && /flag=sess/i.test(htmlText);
    return {
      accountField: str(userInput.attr('name')),
      passwordField: str(passInput.attr('name')),
      captchaField: capInput ? str(capInput.attr('name')) : '',
      hidden: hiddenFields,
      actionKind,
      scode,
      sxh,
      usesSess,
    };
  };
  const parsePeriodsSpan = (rawValue) => {
    let set = new Set();
    let parts = str(rawValue).replace(/[第节\[\]\s]/g, '').replace(/[—–~至]/g, '-').split(/[,，、]/);
    for (let i = 0; i < parts.length; i++) {
      let hit = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(parts[i]);
      if (!hit) continue;
      let a = Number(hit[1]);
      let b = Number(hit[2] || hit[1]);
      if (a < 1 || b < a || b > 30) pageChanged('课表节次超出范围');
      for (let n = a; n <= b; n++) set.add(n);
    }
    let sorted = [...set].sort((x, y) => x - y);
    let spans = [];
    for (let i = 0; i < sorted.length; i++) {
      let cur = sorted[i];
      let last = spans[spans.length - 1];
      if (last && last[1] + 1 === cur) last[1] = cur;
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
      let ranges = hit[1].split(/[,，、]/);
      for (let i = 0; i < ranges.length; i++) {
        let bounds = ranges[i].trim().split('-').map(Number);
        let a = bounds[0];
        let b = bounds[1] ?? a;
        if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a || b > 53) {
          pageChanged('课表周次超出范围');
        }
        for (let w = a; w <= b; w++) {
          if (!parity || w % 2 === (parity === '单' ? 1 : 0)) weeks.add(w);
        }
      }
    }
    if (!weeks.size) pageChanged('课表缺少可识别的周次');
    return [...weeks].sort((a, b) => a - b);
  };
  const rowPeriodLabel = (cellText) => {
    let clean = str(cellText).replace(/\s+/g, '');
    let pairs = {'一二': '1-2', '三四': '3-4', '五六': '5-6', '七八': '7-8', '九十': '9-10'};
    if (pairs[clean]) return pairs[clean];
    let hit = /(\d{1,2}(?:[-,，]\d{1,2})+)/.exec(clean) || /^第?(\d{1,2})节?$/.exec(clean);
    if (hit) return hit[1];
    if (/^(?:[0-2]\d|30){2,6}$/.test(clean)) {
      let chunks = clean.match(/../g).map(Number);
      return chunks[0] + '-' + chunks[chunks.length - 1];
    }
    return '';
  };
  const parseHtmlSchedule = (htmlText, termName) => {
    let prepared = htmlText
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<hr[^>]*>/gi, '\n-----\n');
    let doc = sxd.html.parse(prepared);
    let tables = doc.select('table');
    let targetTable = null;
    for (let i = 0; i < tables.length; i++) {
      let t = tables[i];
      if (t.select('table').length > 0) continue;
      if (t.select('th, td').some((c) => /^(?:星期|周)[一二三四五六日天]$/.test(str(c.text())))) {
        targetTable = t;
      }
    }
    if (!targetTable) pageChanged('未找到可识别的课表表格');
    let occupied = new Set();
    let grid = [];
    let trs = targetTable.select('tr');
    for (let r = 0; r < trs.length; r++) {
      let col = 0;
      let cells = trs[r].children().filter((c) => c.tag === 'td' || c.tag === 'th');
      for (let k = 0; k < cells.length; k++) {
        while (occupied.has(r + ',' + col)) col++;
        let cell = cells[k];
        grid.push({row: r, col, cell});
        let rSpan = Math.min(30, Math.max(1, Number(cell.attr('rowspan') || 1)));
        let cSpan = Math.min(14, Math.max(1, Number(cell.attr('colspan') || 1)));
        for (let dr = 0; dr < rSpan; dr++) {
          for (let dc = 0; dc < cSpan; dc++) occupied.add(r + dr + ',' + (col + dc));
        }
        col += cSpan;
      }
    }
    let headerCell = grid.find((g) => /^(?:星期|周)[一二三四五六日天]$/.test(str(g.cell.text())));
    if (!headerCell) pageChanged('课表缺少星期表头');
    let dayCols = new Map();
    for (let i = 0; i < grid.length; i++) {
      let g = grid[i];
      if (g.row !== headerCell.row) continue;
      let m = /^(?:星期|周)([一二三四五六日天])$/.exec(str(g.cell.text()));
      if (m) dayCols.set(g.col, '一二三四五六日'.indexOf(m[1].replace('天', '日')) + 1);
    }
    let minDayCol = Math.min(...dayCols.keys());
    let courseMap = new Map();
    for (let i = 0; i < grid.length; i++) {
      let g = grid[i];
      if (g.row <= headerCell.row || !dayCols.has(g.col)) continue;
      let weekday = dayCols.get(g.col);
      let rowPeriods = grid
        .filter((x) => x.row === g.row && x.col < minDayCol)
        .map((x) => rowPeriodLabel(x.cell.text()))
        .find(Boolean) || '';
      let blocks = g.cell.select('.kbcontent, .courselists-item');
      let candidates = blocks.length ? blocks : [g.cell];
      for (let b = 0; b < candidates.length; b++) {
        let block = candidates[b];
        let titleAttrNodes = block.select('[title]');
        let teacherFromTitle = '';
        let placeFromTitle = '';
        let weekFromTitle = '';
        for (let t = 0; t < titleAttrNodes.length; t++) {
          let tn = titleAttrNodes[t];
          let titleName = str(tn.attr('title'));
          if (/老师|教师/.test(titleName)) teacherFromTitle = str(tn.text());
          else if (/教室|地点/.test(titleName)) placeFromTitle = str(tn.text());
          else if (/周次/.test(titleName)) weekFromTitle = str(tn.text());
        }
        let rawBlock = (block.text() || '').trim();
        if (!rawBlock || rawBlock === '-' || rawBlock === '&nbsp;') continue;
        let segments = String(rawBlock).split(/\s*-{4,}\s*/).map(str).filter(Boolean);
        for (let s = 0; s < segments.length; s++) {
          let seg = segments[s];
          let tokens = seg.split(/\s+/).filter(Boolean);
          let courseTitle = tokens[0] || '';
          if (!courseTitle || courseTitle === '-') continue;
          let combinedText = seg + ' ' + weekFromTitle + (rowPeriods ? ' [' + rowPeriods + '节]' : '');
          let periodMatch = /\[?(\d{1,2}(?:[-,，]\d{1,2})*)\s*节\]?/.exec(combinedText);
          let spans = parsePeriodsSpan(periodMatch ? periodMatch[1] : rowPeriods);
          if (!spans.length) pageChanged('课表单元格缺少节次');
          let weeks = parseWeeksList(weekFromTitle || combinedText);
          let teacher = teacherFromTitle || (/教师[：:]\s*(\S+)/.exec(seg)?.[1] ?? '');
          let place = placeFromTitle || (/教室[：:]\s*(\S+)/.exec(seg)?.[1] ?? '');
          let codeMatch = /^\[([^\]]+)\](.+)$/.exec(courseTitle);
          let code = codeMatch ? str(codeMatch[1]) : courseTitle;
          let cleanName = codeMatch ? str(codeMatch[2]) : courseTitle;
          let sectionId = teacher ? code + '-' + teacher : code;
          let mapKey = code + '\u0000' + sectionId;
          let rec = courseMap.get(mapKey);
          if (!rec) {
            rec = {code, name: cleanName, sectionId, meetings: []};
            if (teacher) rec.teacher = teacher;
            courseMap.set(mapKey, rec);
          }
          for (let p = 0; p < spans.length; p++) {
            let pStart = spans[p][0];
            let pEnd = spans[p][1];
            let found = rec.meetings.find(
              (m) => m.weekday === weekday && m.periodStart === pStart && m.periodEnd === pEnd && (m.place || '') === place,
            );
            if (found) {
              found.weeks = [...new Set([...found.weeks, ...weeks])].sort((x, y) => x - y);
            } else {
              let mtg = {weekday, periodStart: pStart, periodEnd: pEnd, weeks};
              if (place) mtg.place = place;
              rec.meetings.push(mtg);
            }
          }
        }
      }
    }
    let courses = [...courseMap.values()];
    let out = {empty: courses.length === 0, courses, termName};
    let stuId = str(sxd.session.get('loginId'));
    let stuName = str(sxd.session.get('studentName'));
    if (stuId || stuName) {
      out.student = {};
      if (stuId) out.student.loginId = stuId;
      if (stuName) out.student.name = stuName;
    }
    return out;
  };

  defineAdapter({
    login: async ({account, password, captcha}) => {
      let user = str(account);
      let code = str(captcha);
      if (!user || !password) failWith('INVALID_CREDENTIALS', '请输入学号和密码');
      let savedJson = code ? str(sxd.session.get('pendingLogin')) : '';
      let parsedForm = savedJson ? parseJson(savedJson) : null;
      if (!parsedForm) {
        sxd.session.delete('pendingLogin');
        let rootRes = await sxd.http.request({
          url: sxd.school.origin + '/',
          method: 'GET',
          purpose: 'auth',
        });
        if (rootRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
        let loginHtml = rootRes.status === 200 ? rootRes.text || '' : '';
        parsedForm = loginHtml ? parseLoginForm(loginHtml) : null;
        if (!parsedForm) {
          let xkRes = await sxd.http.request({
            url: sxd.school.origin + '/xk/LoginToXk',
            method: 'GET',
            purpose: 'auth',
          });
          if (xkRes.status !== 200) failWith('NOT_AVAILABLE', '无法打开强智登录页');
          parsedForm = parseLoginForm(xkRes.text || '');
        }
        if (!parsedForm) pageChanged('无法识别强智登录表单');
        if (parsedForm.captchaField && !code) {
          sxd.session.set('pendingLogin', JSON.stringify(parsedForm));
          return {status: 'captcha', captcha: await fetchCaptchaImage()};
        }
      }
      let encoded = '';
      if (parsedForm.scode && parsedForm.sxh) {
        encoded = permuteInsert(
          sxd.encoding.encode(user, 'utf-8') +
            '%%%' +
            sxd.encoding.encode(password, 'utf-8') +
            '%%%' +
            sxd.encoding.encode(' ', 'utf-8'),
          parsedForm.scode,
          parsedForm.sxh,
          55,
        );
      } else if (parsedForm.usesSess) {
        let sessRes = await sxd.http.request({
          url: sxd.school.origin + '/Logon.do?method=logon&flag=sess',
          method: 'POST',
          purpose: 'auth',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
          body: {form: {}, charset: 'utf-8'},
        });
        if (sessRes.status !== 200) failWith('NOT_AVAILABLE', '获取登录会话参数失败');
        let token = str(sessRes.text).replace(/^"|"$/g, '');
        let pair = token.split('#');
        if (pair.length !== 2 || !/^\d+$/.test(pair[1])) pageChanged('强智登录编码参数异常');
        encoded = permuteInsert(user + '%%%' + password, pair[0], pair[1], 20);
      } else {
        encoded = encodeInp(user) + '%%%' + encodeInp(password);
      }
      let form = {...parsedForm.hidden};
      form[parsedForm.accountField] = user;
      form[parsedForm.passwordField] = '';
      form.encoded = encoded;
      if (parsedForm.captchaField) form[parsedForm.captchaField] = code;
      let submitRes;
      if (parsedForm.actionKind === 'LoginToXkLdap') {
        submitRes = await sxd.http.request({
          url: sxd.school.origin + '/xk/LoginToXkLdap',
          method: 'POST',
          purpose: 'auth',
          body: {form, charset: 'utf-8'},
        });
      } else if (parsedForm.actionKind === 'LogonDo') {
        submitRes = await sxd.http.request({
          url: sxd.school.origin + '/Logon.do?method=logon',
          method: 'POST',
          purpose: 'auth',
          body: {form, charset: 'utf-8'},
        });
      } else {
        submitRes = await sxd.http.request({
          url: sxd.school.origin + '/xk/LoginToXk',
          method: 'POST',
          purpose: 'auth',
          body: {form, charset: 'utf-8'},
        });
      }
      if (submitRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
      if (submitRes.status >= 500) failWith('NOT_AVAILABLE', '教务登录服务暂时不可用');
      let submitText = submitRes.text || '';
      if (submitRes.status === 200 && isLoginMarkup(submitText)) {
        let doc = sxd.html.parse(submitText);
        let msgNode = doc.selectOne('#showMsg, #msg, #errormsg, .alert-danger');
        let alertMatch = /alert\s*\(\s*['"]([^'"]+)['"]\s*\)/.exec(submitText);
        let tip = str((msgNode ? msgNode.text() : '') + ' ' + (alertMatch ? alertMatch[1] : ''));
        if (/锁定|冻结|过多/.test(tip)) {
          sxd.session.delete('pendingLogin');
          failWith('ACCOUNT_LOCKED', tip.slice(0, 50) || '账号已被暂时锁定');
        }
        let refreshed = parseLoginForm(submitText) || parsedForm;
        if (/验证码|校验码|附加码/.test(tip)) {
          sxd.session.set('pendingLogin', JSON.stringify(refreshed));
          return {status: 'captcha', captcha: await fetchCaptchaImage('验证码不正确，请重新输入')};
        }
        sxd.session.delete('pendingLogin');
        failWith('INVALID_CREDENTIALS', '学号或密码不正确');
      }
      if (submitRes.status !== 302 && submitRes.status !== 200) {
        failWith('NOT_AVAILABLE', '教务登录响应异常');
      }
      sxd.session.delete('pendingLogin');
      sxd.session.set('loginId', user);
      let prof = await readProfile();
      let termData = await readTerms();
      let out = {
        status: 'ok',
        loginId: prof.loginId,
        terms: termData.terms,
        currentTermId: termData.currentTermId,
      };
      if (prof.name) out.name = prof.name;
      return out;
    },
    refreshCaptcha: async () => fetchCaptchaImage(),
    profile: async () => readProfile(),
    terms: async () => readTerms(),
    schedule: async ({term}) => {
      let xnxq = toUpstreamTerm(term.id);
      let res = await sxd.http.request({
        url: sxd.school.origin + '/xskb/xskb_list.do',
        method: 'POST',
        purpose: 'query',
        body: {form: {xnxq01id: xnxq, zc: ''}, charset: 'utf-8'},
      });
      let htmlText = ensureQueryOk(res);
      let returnedTerms = extractTermsFromHtml(htmlText);
      if (returnedTerms.currentId && returnedTerms.currentId !== term.id) {
        pageChanged('教务未返回所查询学期的课表');
      }
      return parseHtmlSchedule(htmlText, term.name);
    },
    grades: async ({term}) => {
      let xnxq = toUpstreamTerm(term.id);
      let frmText = ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/kscj/cjcx_frm',
          method: 'GET',
          purpose: 'query',
        }),
      );
      let courses = [];
      let summaries = [];
      if (/qzTable|\/assets_newL\//.test(frmText)) {
        let jsonRes = await sxd.http.request({
          url:
            sxd.school.origin +
            '/kscj/cjcx_list?kksj=' +
            encodeURIComponent(xnxq) +
            '&kcmc=&kcxz=&kcsx=&xsfs=all&pageNum=1&pageSize=200',
          method: 'GET',
          purpose: 'query',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
        });
        let root = parseJson(ensureQueryOk(jsonRes));
        let rows = Array.isArray(root.data) ? root.data : Array.isArray(root.rows) ? root.rows : null;
        if (!rows) pageChanged('强智未返回有效成绩数据');
        for (let i = 0; i < rows.length; i++) {
          let r = rows[i];
          let name = str(r.kc_mc || r.kcmc || r.courseName);
          if (!name) continue;
          let rowTerm = parseTermOption(r.xnxqid || r.xnxq01id || r.xnxq || '', '');
          if (rowTerm && rowTerm.id !== term.id) pageChanged('成绩单学期与查询不一致');
          let item = {
            code: str(r.kch || r.kch_id),
            name,
            credit: numericValue(r.xf),
            score: numericValue(r.zcjstr || r.cj || r.zcj),
            gradePoint: numericValue(r.jd || r.xfjd),
          };
          let attrs = {};
          if (str(r.kcsx || r.kcxzmc)) attrs['课程性质'] = str(r.kcsx || r.kcxzmc);
          if (str(r.ksxz)) attrs['考试性质'] = str(r.ksxz);
          if (Object.keys(attrs).length) item.attributes = attrs;
          courses.push(item);
        }
        let gpaVal = numericValue(root.pjxfjd);
        let creditTotal = numericValue(root.sxzxf);
        if (gpaVal !== null || creditTotal !== null) {
          let sum = {category: '合计'};
          if (gpaVal !== null) sum.gpa = gpaVal;
          if (creditTotal !== null) sum.earnedCredit = creditTotal;
          summaries.push(sum);
        }
      } else {
        let listRes = await sxd.http.request({
          url: sxd.school.origin + '/kscj/cjcx_list',
          method: 'POST',
          purpose: 'query',
          body: {
            form: {kksj: xnxq, kcmc: '', kcxz: '', kcsx: '', xsfs: 'all'},
            charset: 'utf-8',
          },
        });
        let listHtml = ensureQueryOk(listRes);
        let doc = sxd.html.parse(listHtml);
        let tables = doc.select('table').filter((t) => t.select('table').length === 0);
        let matchedTable = false;
        for (let t = 0; t < tables.length; t++) {
          let trs = tables[t].select('tr');
          let headings = [];
          for (let r = 0; r < trs.length; r++) {
            let cells = trs[r].children().filter((c) => c.tag === 'th' || c.tag === 'td');
            let texts = cells.map((c) => str(c.text()));
            if (texts.some((v) => v === '课程名称' || v === '课程名')) {
              headings = texts.map((v) => v.replace(/\s+/g, ''));
              matchedTable = true;
              continue;
            }
            if (!headings.length) continue;
            if (cells.length === 1 && /未查询到|没有检索到|暂无|无数据/.test(texts[0])) continue;
            if (cells.length !== headings.length) continue;
            let rowObj = {};
            for (let c = 0; c < headings.length; c++) rowObj[headings[c]] = texts[c];
            let name = rowObj['课程名称'] || rowObj['课程名'] || '';
            if (!name) continue;
            let rowTerm = parseTermOption(rowObj['开课学期'] || rowObj['学期'] || '', '');
            if (rowTerm && rowTerm.id !== term.id) pageChanged('成绩单学期与查询不一致');
            let item = {
              code: rowObj['课程编号'] || rowObj['课程代码'] || '',
              name,
              credit: numericValue(rowObj['学分']),
              score: numericValue(rowObj['总成绩'] || rowObj['成绩'] || rowObj['总评成绩']),
              gradePoint: numericValue(rowObj['绩点'] || rowObj['学分绩点']),
              usualScore: numericValue(rowObj['平时成绩'] || rowObj['平时']),
              midtermScore: numericValue(rowObj['期中成绩'] || rowObj['期中']),
              finalScore: numericValue(rowObj['期末成绩'] || rowObj['期末']),
            };
            let attrs = {};
            let nature = rowObj['课程性质'] || rowObj['课程属性'] || '';
            let examKind = rowObj['考试性质'] || rowObj['考核方式'] || '';
            if (nature) attrs['课程性质'] = nature;
            if (examKind) attrs['考试性质'] = examKind;
            if (Object.keys(attrs).length) item.attributes = attrs;
            courses.push(item);
          }
        }
        if (!matchedTable && !/未查询到|没有检索到|暂无成绩/.test(listHtml)) {
          pageChanged('强智未返回可识别的成绩表格');
        }
      }
      let loginId = str(sxd.session.get('loginId'));
      let studentName = str(sxd.session.get('studentName'));
      if (!loginId) {
        let prof = await readProfile();
        loginId = prof.loginId;
        studentName = prof.name || '';
      }
      let header = {loginId, termId: term.id, termName: term.name};
      if (studentName) header.name = studentName;
      let page = {empty: courses.length === 0, header, courses};
      if (summaries.length) page.summaries = summaries;
      return {effective: page};
    },
  });
})();
