// 示例理工学院（合成学校）：接口用学校自己的缩写字段，这里转成公开契约的形状。
// 每个请求就地写地址、方法与用途（投稿扫描要能静态看出来）；共用的只有检查响应。
const checked = (response) => {
  if (response.status === 429) throw sxd.fail('RATE_LIMITED');
  const data = JSON.parse(response.text);
  if (data.code === 401) throw sxd.fail('SESSION_EXPIRED');
  if (data.code !== 0) throw sxd.fail('PAGE_CHANGED', '接口返回 ' + data.code);
  return data;
};

// 「1-8,10」→ [1..8, 10]
const parseWeeks = (text) => text.split(',').flatMap((part) => {
  const [from, to] = part.split('-').map(Number);
  return Array.from({length: (to || from) - from + 1}, (_, index) => from + index);
});

const loginId = () => sxd.session.get('xh');

defineAdapter({
  login: async ({account, password, captcha}) => {
    const response = await sxd.http.request({url: sxd.school.origin + '/jw/auth', method: 'POST', purpose: 'auth',
      body: {form: {xh: account, pwd: password, yzm: captcha}}});
    const data = JSON.parse(response.text);
    if (data.code === 1) throw sxd.fail('INVALID_CREDENTIALS');
    if (data.code === 2) {
      const image = await sxd.http.request({url: sxd.school.origin + '/jw/captcha', method: 'GET', purpose: 'auth', responseType: 'base64'});
      return {status: 'captcha', captcha: {imageBase64: image.base64, contentType: 'image/png'}};
    }
    if (data.code !== 0) throw sxd.fail('PAGE_CHANGED', '登录返回 ' + data.code);
    sxd.session.set('xh', data.data.xh);
    return {status: 'ok', loginId: data.data.xh};
  },
  refreshCaptcha: async () => {
    const image = await sxd.http.request({url: sxd.school.origin + '/jw/captcha', method: 'GET', purpose: 'auth', responseType: 'base64'});
    return {imageBase64: image.base64, contentType: 'image/png'};
  },
  profile: async () => ({loginId: loginId()}),
  terms: async () => {
    const data = checked(await sxd.http.request({url: sxd.school.origin + '/jw/xq', method: 'GET', purpose: 'query'}));
    return {
      terms: data.list.map((item) => ({id: item.dm, name: item.mc, year: item.nd})),
      currentTermId: data.list.find((item) => item.dq).dm,
    };
  },
  schedule: async ({term}) => {
    const data = checked(await sxd.http.request({url: sxd.school.origin + '/jw/kb', method: 'POST', purpose: 'query', body: {form: {xq: term.id}}}));
    return {
      empty: data.rows.length === 0,
      courses: data.rows.map((row) => {
        const [periodStart, periodEnd] = row.jc.split('-').map(Number);
        return {code: row.kch, name: row.kcmc, sectionId: row.jxb, teacher: row.jsxm,
          meetings: [{weekday: Number(row.xqj), periodStart, periodEnd, weeks: parseWeeks(row.zcd), place: row.cdmc}]};
      }),
      student: {loginId: loginId()},
    };
  },
  bells: async () => {
    const data = checked(await sxd.http.request({url: sxd.school.origin + '/jw/zxsj', method: 'GET', purpose: 'query'}));
    return {
      empty: data.rows.length === 0,
      periods: data.rows.map((row) => ({period: row.jc, dayPart: row.jc <= 4 ? 'morning' : row.jc <= 8 ? 'afternoon' : 'evening', start: row.kssj, end: row.jssj})),
    };
  },
  grades: async ({term}) => {
    const data = checked(await sxd.http.request({url: sxd.school.origin + '/jw/cj', method: 'POST', purpose: 'query', body: {form: {xq: term.id}}}));
    return {effective: {
      empty: data.rows.length === 0,
      header: {loginId: loginId(), termId: term.id},
      courses: data.rows.map((row) => ({code: row.kch, name: row.kcmc, credit: Number(row.xf), score: Number(row.cj)})),
    }};
  },
});
