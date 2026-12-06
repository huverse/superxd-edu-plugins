// GPL-3.0-only. 协议规则参考社区公开插件 cn.edu.hbmu.chengfang（GPL-3.0-only），改用宿主 sxd.crypto.cipher 并适配 SuperXD v1 只读契约。
(() => {
  const casEntryUrl = 'https://sso.hbmu.edu.cn/cas/login?service=https%3A%2F%2Fjw.hbmu.edu.cn%2Fnew%2FssoLogin';
  const failWith = (code, message) => {
    throw sxd.fail(code, message);
  };
  const pageChanged = (message = '乘方教务页面结构无法识别') => failWith('PAGE_CHANGED', message);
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
  const isJwLoginMarkup = (bodyText) => /立即登录|使用统一认证中心登录|id=["']?fm1["']?/i.test(bodyText);
  const ensureQueryOk = (response) => {
    if (response.status === 429) failWith('RATE_LIMITED', '教务请求过于频繁，请稍后再试');
    if (response.status === 401 || response.status === 403) {
      failWith('SESSION_EXPIRED', '教务会话已失效，请重新登录');
    }
    if (response.status >= 300 && response.status < 400) {
      let loc = response.location || '';
      if (/\/cas\/|ssoLogin/i.test(loc) || loc.replace(/\/+$/, '') === sxd.school.origin) {
        failWith('SESSION_EXPIRED', '教务会话已失效，请重新登录');
      }
      failWith('NOT_AVAILABLE', '教务请求被重定向');
    }
    if (response.status >= 500) failWith('NOT_AVAILABLE', '教务服务暂时不可用');
    if (response.status !== 200) pageChanged();
    if (isJwLoginMarkup(response.text || '')) failWith('SESSION_EXPIRED', '教务会话已失效，请重新登录');
    return response.text || '';
  };
  const toUpstreamTermCode = (termId) => {
    let hit = /^(\d{4})-(\d{2})$/.exec(str(termId));
    if (!hit) pageChanged('学期编号格式无效');
    return hit[1] + hit[2];
  };
  const fromUpstreamTermCode = (code, rawLabel) => {
    let hit = /^(\d{4})(\d{2})$/.exec(str(code));
    if (!hit) return null;
    let y = Number(hit[1]);
    let s = Number(hit[2]);
    let clean = str(rawLabel);
    let fallback = String(y) + '-' + String(y + 1) + '学年第' + String(s) + '学期';
    let useCustom = clean && !/^\d{6}$/.test(clean) && !/^\d{4}-\d{4}-\d+$/.test(clean);
    return {
      id: hit[1] + '-' + hit[2],
      name: (useCustom ? clean : fallback).slice(0, 40),
      year: hit[1],
      order: y * 100 + s,
    };
  };
  const encryptCasPassword = (keyAscii, plainPassword) => {
    if (keyAscii.length !== 16 || [...keyAscii].some((ch) => ch.charCodeAt(0) > 0x7f)) {
      pageChanged('统一认证密钥长度异常');
    }
    let encryptedB64 = sxd.crypto.cipher({
      algorithm: 'aes',
      mode: 'ecb',
      padding: 'pkcs7',
      key: sxd.encoding.encode(keyAscii, 'utf-8'),
      data: sxd.encoding.encode(plainPassword, 'utf-8'),
    });
    return sxd.encoding.toHex(encryptedB64).toUpperCase();
  };
  const readIdentity = async (purposeKind) => {
    let studentId = '';
    let studentName = '';
    let gradeProbe =
      purposeKind === 'auth'
        ? await sxd.http.request({
            url: sxd.school.origin + '/xskccjxx!getDataList.action',
            method: 'POST',
            purpose: 'auth',
            headers: {'X-Requested-With': 'XMLHttpRequest'},
            body: {
              form: {
                xnxqdm: '',
                primarySort: ' cjdm asc ',
                sort: 'xnxqdm,cjdm',
                order: 'asc',
                page: '1',
                rows: '1',
              },
              charset: 'utf-8',
            },
          })
        : await sxd.http.request({
            url: sxd.school.origin + '/xskccjxx!getDataList.action',
            method: 'POST',
            purpose: 'query',
            headers: {'X-Requested-With': 'XMLHttpRequest'},
            body: {
              form: {
                xnxqdm: '',
                primarySort: ' cjdm asc ',
                sort: 'xnxqdm,cjdm',
                order: 'asc',
                page: '1',
                rows: '1',
              },
              charset: 'utf-8',
            },
          });
    let gradeBody = ensureQueryOk(gradeProbe);
    let gradeJson = parseJson(gradeBody);
    if (Array.isArray(gradeJson.rows) && gradeJson.rows[0]) {
      studentId = str(gradeJson.rows[0].xsbh);
      studentName = str(gradeJson.rows[0].xsxm);
    }
    if (!studentId || !studentName) {
      let examProbe =
        purposeKind === 'auth'
          ? await sxd.http.request({
              url: sxd.school.origin + '/xsksap!getDataList.action',
              method: 'POST',
              purpose: 'auth',
              headers: {'X-Requested-With': 'XMLHttpRequest'},
              body: {form: {xnxqdm: '', sort: 'zc,xq,jcdm2', order: 'asc', page: '1', rows: '1'}, charset: 'utf-8'},
            })
          : await sxd.http.request({
              url: sxd.school.origin + '/xsksap!getDataList.action',
              method: 'POST',
              purpose: 'query',
              headers: {'X-Requested-With': 'XMLHttpRequest'},
              body: {form: {xnxqdm: '', sort: 'zc,xq,jcdm2', order: 'asc', page: '1', rows: '1'}, charset: 'utf-8'},
            });
      let examJson = parseJson(ensureQueryOk(examProbe));
      if (Array.isArray(examJson.rows) && examJson.rows[0]) {
        studentId = studentId || str(examJson.rows[0].xsbh);
        studentName = studentName || str(examJson.rows[0].xsxm);
      }
    }
    if (!studentId || !studentName) {
      let termProbe =
        purposeKind === 'auth'
          ? await sxd.http.request({
              url: sxd.school.origin + '/xsgrkbcx!getXsgrbkList.action',
              method: 'GET',
              purpose: 'auth',
              headers: {'X-Requested-With': 'XMLHttpRequest'},
            })
          : await sxd.http.request({
              url: sxd.school.origin + '/xsgrkbcx!getXsgrbkList.action',
              method: 'GET',
              purpose: 'query',
              headers: {'X-Requested-With': 'XMLHttpRequest'},
            });
      let termDoc = sxd.html.parse(ensureQueryOk(termProbe));
      let xsdmNode = termDoc.selectOne('#xsdm');
      let xsxmNode = termDoc.selectOne('#xsxm');
      studentId = studentId || str(xsdmNode ? xsdmNode.attr('value') : '');
      studentName = studentName || str(xsxmNode ? xsxmNode.attr('value') : '');
    }
    if (!studentId) pageChanged('未能识别学生本人学号');
    sxd.session.set('loginId', studentId);
    if (studentName) sxd.session.set('studentName', studentName);
    let out = {loginId: studentId};
    if (studentName) out.name = studentName;
    return out;
  };
  const readTerms = async () => {
    let htmlText = ensureQueryOk(
      await sxd.http.request({
        url: sxd.school.origin + '/xsgrkbcx!getXsgrbkList.action',
        method: 'GET',
        purpose: 'query',
        headers: {'X-Requested-With': 'XMLHttpRequest'},
      }),
    );
    let doc = sxd.html.parse(htmlText);
    let opts = doc.select('#xnxqdm option, select[name=xnxqdm] option, #xnxq option');
    if (!opts.length) opts = doc.select('select option');
    let list = [];
    let seen = new Set();
    let currentId = '';
    for (let i = 0; i < opts.length; i++) {
      let opt = opts[i];
      if (hasAttr(opt, 'disabled')) continue;
      let built = fromUpstreamTermCode(opt.attr('value'), opt.text());
      if (!built || seen.has(built.id)) continue;
      seen.add(built.id);
      list.push(built);
      if (!currentId && hasAttr(opt, 'selected')) currentId = built.id;
    }
    if (!list.length) pageChanged('课表页未找到学期下拉列表');
    list.sort((a, b) => (b.order || 0) - (a.order || 0));
    if (!currentId || !list.some((t) => t.id === currentId)) currentId = list[0].id;
    return {terms: list, currentTermId: currentId};
  };
  const parsePeriodsRange = (rawValue) => {
    let parts = str(rawValue).split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length || parts.length > 30) return null;
    let nums = [];
    for (let i = 0; i < parts.length; i++) {
      if (!/^\d{1,2}$/.test(parts[i])) return null;
      let n = Number(parts[i]);
      if (n < 1 || n > 30) return null;
      nums.push(n);
    }
    return [Math.min(...nums), Math.max(...nums)];
  };

  defineAdapter({
    login: async ({account, password}) => {
      let user = str(account);
      if (!user || !password) failWith('INVALID_CREDENTIALS', '请输入学号和密码');
      let entryRes = await sxd.http.request({
        url: casEntryUrl,
        method: 'GET',
        purpose: 'auth',
      });
      if (entryRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
      let ticket = '';
      if (entryRes.status >= 300 && entryRes.status < 400) {
        ticket = /[?&]ticket=([^&#]+)/.exec(entryRes.location || '')?.[1] || '';
      } else if (entryRes.status === 200 && /id=["']?fm1["']?/i.test(entryRes.text || '')) {
        let casHtml = entryRes.text || '';
        let casDoc = sxd.html.parse(casHtml);
        let lt = str(casDoc.selectOne('input[name=lt]')?.attr('value'));
        let execution = str(casDoc.selectOne('input[name=execution]')?.attr('value'));
        let eventId = str(casDoc.selectOne('input[name=_eventId]')?.attr('value')) || 'submit';
        let keyMatch = /CryptoJS\.enc\.Utf8\.parse\(\s*["']([\x20-\x7e]{16})["']\s*\)/.exec(casHtml);
        if (!lt || !execution || !keyMatch) pageChanged('统一认证登录表单参数变化');
        let postRes = await sxd.http.request({
          url: casEntryUrl,
          method: 'POST',
          purpose: 'auth',
          body: {
            form: {
              username: user,
              password: encryptCasPassword(keyMatch[1], password),
              lt,
              execution,
              _eventId: eventId,
              openid: '',
            },
            charset: 'utf-8',
          },
        });
        if (postRes.status === 429) failWith('RATE_LIMITED', '登录请求过于频繁，请稍后再试');
        if (postRes.status >= 500) failWith('NOT_AVAILABLE', '统一认证服务暂时不可用');
        let postText = postRes.text || '';
        if (postRes.status === 200 && /id=["']?fm1["']?/i.test(postText)) {
          let postDoc = sxd.html.parse(postText);
          let errTip = str(postDoc.selectOne('#error-tip-div, #msg, .errors')?.text());
          if (/验证码|短信|动态码|手机号|扫码|二次/.test(errTip)) {
            failWith('UNSUPPORTED', '统一认证要求二次验证，暂不支持直登');
          }
          if (/锁定|冻结/.test(errTip)) {
            failWith('ACCOUNT_LOCKED', errTip.slice(0, 50) || '账号已被暂时锁定');
          }
          failWith('INVALID_CREDENTIALS', errTip.slice(0, 50) || '学号或密码不正确');
        }
        if (postRes.status >= 300 && postRes.status < 400) {
          ticket = /[?&]ticket=([^&#]+)/.exec(postRes.location || '')?.[1] || '';
        }
      } else if (entryRes.status !== 200) {
        failWith('NOT_AVAILABLE', '无法连接学校统一认证');
      }
      if (ticket) {
        let ssoRes = await sxd.http.request({
          url: sxd.school.origin + '/new/ssoLogin?ticket=' + encodeURIComponent(decodeURIComponent(ticket)),
          method: 'GET',
          purpose: 'auth',
        });
        if (ssoRes.status >= 300 && ssoRes.status < 400 && /welcome\.action/i.test(ssoRes.location || '')) {
          await sxd.http.request({
            url: sxd.school.origin + '/login!welcome.action',
            method: 'GET',
            purpose: 'auth',
          });
        }
      }
      let prof = await readIdentity('auth');
      if (prof.loginId !== user) failWith('INVALID_CREDENTIALS', '教务返回学号与登录账号不一致');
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
    profile: async () => readIdentity('query'),
    terms: async () => readTerms(),
    schedule: async ({term}) => {
      let termCode = toUpstreamTermCode(term.id);
      let pageHtml = ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/xsgrkbcx!getXsgrbkList.action?xnxqdm=' + encodeURIComponent(termCode),
          method: 'GET',
          purpose: 'query',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
        }),
      );
      let doc = sxd.html.parse(pageHtml);
      let weekNums = doc
        .select('#zc option')
        .map((opt) => str(opt.attr('value')))
        .filter((v) => /^\d{1,2}$/.test(v))
        .map(Number)
        .filter((n) => n >= 1 && n <= 28);
      let weeks = [...new Set(weekNums)].sort((a, b) => a - b);
      if (!weeks.length) weeks = Array.from({length: 22}, (_, idx) => idx + 1);
      let courseMap = new Map();
      let checkedWeeks = 0;
      for (let wIdx = 0; wIdx < weeks.length; wIdx++) {
        let week = weeks[wIdx];
        let bodyText = ensureQueryOk(
          await sxd.http.request({
            url:
              sxd.school.origin +
              '/xsgrkbcx!getKbRq.action?xnxqdm=' +
              encodeURIComponent(termCode) +
              '&zc=' +
              String(week),
            method: 'GET',
            purpose: 'query',
            headers: {'X-Requested-With': 'XMLHttpRequest'},
          }),
        );
        let parsed = parseJson(bodyText);
        if (!Array.isArray(parsed) || parsed.length !== 2 || !Array.isArray(parsed[0]) || !Array.isArray(parsed[1])) {
          pageChanged('乘方教务课表周数据格式变化');
        }
        if (parsed[1].length === 0) break;
        checkedWeeks++;
        let rows = parsed[0];
        for (let r = 0; r < rows.length; r++) {
          let row = rows[r];
          let name = str(row.kcmc);
          if (!name) continue;
          let day = Number(str(row.xq));
          let span = parsePeriodsRange(row.jcdm2);
          if (!Number.isInteger(day) || day < 1 || day > 7 || !span) continue;
          let code = str(row.kcbh) || name;
          let sectionId = str(row.jxbdm) || code;
          let teacher = str(row.teaxms);
          let place = str(row.jxcdmc);
          let key = code + '\u0000' + sectionId;
          let rec = courseMap.get(key);
          if (!rec) {
            rec = {code, name, sectionId, meetings: []};
            if (teacher) rec.teacher = teacher;
            courseMap.set(key, rec);
          }
          let found = rec.meetings.find(
            (m) => m.weekday === day && m.periodStart === span[0] && m.periodEnd === span[1] && (m.place || '') === place,
          );
          if (found) {
            if (!found.weeks.includes(week)) {
              found.weeks.push(week);
              found.weeks.sort((a, b) => a - b);
            }
          } else {
            let mtg = {weekday: day, periodStart: span[0], periodEnd: span[1], weeks: [week]};
            if (place) mtg.place = place;
            rec.meetings.push(mtg);
          }
        }
      }
      if (!checkedWeeks) pageChanged('该学期没有任何有效周次');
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
    grades: async ({term}) => {
      let termCode = toUpstreamTermCode(term.id);
      let bodyText = ensureQueryOk(
        await sxd.http.request({
          url: sxd.school.origin + '/xskccjxx!getDataList.action',
          method: 'POST',
          purpose: 'query',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
          body: {
            form: {
              xnxqdm: termCode,
              primarySort: ' cjdm asc ',
              sort: 'xnxqdm,cjdm',
              order: 'asc',
              page: '1',
              rows: '200',
            },
            charset: 'utf-8',
          },
        }),
      );
      let data = parseJson(bodyText);
      if (!Array.isArray(data.rows)) pageChanged('乘方教务成绩列表格式变化');
      let courses = [];
      let rowStuId = '';
      let rowStuName = '';
      for (let i = 0; i < data.rows.length; i++) {
        let row = data.rows[i];
        let name = str(row.kcmc);
        if (!name) continue;
        if (str(row.xnxqdm) && str(row.xnxqdm) !== termCode) {
          pageChanged('成绩单学期与查询不一致');
        }
        if (!rowStuId) rowStuId = str(row.xsbh);
        if (!rowStuName) rowStuName = str(row.xsxm);
        let published = str(row.cjdm) !== '';
        let item = {
          code: str(row.kcbh || row.kcdm),
          name,
          credit: numericValue(row.xf),
          score: published ? numericValue(row.zcj) ?? '未公布' : '未公布',
          gradePoint: published ? numericValue(row.cjjd) : null,
        };
        let nature = str(row.ksxzmc);
        if (nature) item.attributes = {'考试性质': nature};
        courses.push(item);
      }
      let loginId = rowStuId || str(sxd.session.get('loginId'));
      let studentName = rowStuName || str(sxd.session.get('studentName'));
      if (!loginId) {
        let prof = await readIdentity('query');
        loginId = prof.loginId;
        studentName = prof.name || '';
      }
      let header = {loginId, termId: term.id, termName: term.name};
      if (studentName) header.name = studentName;
      return {effective: {empty: courses.length === 0, header, courses}};
    },
  });
})();
