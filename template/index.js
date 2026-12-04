// 合成学校使用自己的字段和错误码，插件转换为 SuperXD 契约。
// 请求就地写固定范围，共用函数只检查响应，不隐藏请求的 url/method/purpose。
const checked = (response) => {
  if (response.status === 429) throw sxd.fail('RATE_LIMITED');
  const data = JSON.parse(response.text);
  if (data.result === 'expired') throw sxd.fail('SESSION_EXPIRED');
  if (data.result !== 'ok' && data.result !== 'empty') throw sxd.fail('PAGE_CHANGED');
  return data;
};
const termOf = (row) => ({id: row.key, name: row.title, year: row.year});
const coursesOf = (data) => {
  // 只有服务端明确返回 empty 才算无课；ok 却没有课程会被宿主当作格式错误。
  if (data.result === 'empty') return {empty: true, courses: []};
  return {empty: false, courses: data.rows.map((row) => ({
    code: row.course, name: row.title, sectionId: row.group, teacher: row.instructor,
    meetings: [{weekday: row.day, periodStart: row.first, periodEnd: row.last,
      weeks: row.weeks.split(',').map(Number), place: row.room}],
  }))};
};
defineAdapter({
  login: async ({account, password, captcha}) => {
    const response = await sxd.http.request({
      url: sxd.school.origin + '/api/login', method: 'POST', purpose: 'auth',
      body: {form: {user: account, password, captcha}, charset: 'utf-8'},
    });
    if (response.status === 429) throw sxd.fail('RATE_LIMITED');
    const data = JSON.parse(response.text);
    if (data.result === 'wrong') throw sxd.fail('INVALID_CREDENTIALS');
    if (data.result === 'captcha') return {status: 'captcha',
      captcha: {imageBase64: data.image, contentType: 'image/png', prompt: '请输入示例验证码'}};
    if (data.result !== 'ok') throw sxd.fail('PAGE_CHANGED');
    sxd.session.set('student', data.student);
    return {status: 'ok', loginId: data.student, terms: data.semesters.map(termOf)};
  },
  refreshCaptcha: async () => {
    const data = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/captcha', method: 'GET', purpose: 'auth'}));
    return {imageBase64: data.image, contentType: 'image/png'};
  },
  profile: async () => {
    const data = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/profile', method: 'GET', purpose: 'query'}));
    return {loginId: data.student};
  },
  terms: async () => {
    const data = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/terms', method: 'GET', purpose: 'query'}));
    return {terms: data.semesters.map(termOf), currentTermId: data.current};
  },
  schedule: async ({term}) => {
    const data = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/schedule', method: 'POST', purpose: 'query',
      body: {form: {semester: term.id}}}));
    return {...coursesOf(data), student: {loginId: sxd.session.get('student')}};
  },
  bells: async ({term}) => {
    const data = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/bells', method: 'POST', purpose: 'query',
      body: {form: {semester: term.id}}}));
    return {empty: data.result === 'empty', periods: data.rows.map((row) =>
      ({period: row.number, dayPart: row.part, start: row.from, end: row.to}))};
  },
  grades: async ({term}) => {
    const data = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/grades', method: 'POST', purpose: 'query',
      body: {form: {semester: term.id}}}));
    return {effective: {empty: data.result === 'empty',
      header: {loginId: data.student, termId: data.semester},
      courses: data.rows.map((row) => ({code: row.course, name: row.title,
        credit: row.units, score: row.mark}))}};
  },
});
