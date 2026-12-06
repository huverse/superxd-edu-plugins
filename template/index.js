// 合成学校使用自己的字段和错误码，插件转换为 SuperXD 契约。
// 请求就地写固定范围，共用函数只检查响应，不隐藏请求的 url/method/purpose。
const parseJson = (text) => {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw sxd.fail('PAGE_CHANGED');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw sxd.fail('PAGE_CHANGED');
  }
  return parsed;
};
const checked = (response) => {
  if (response.status === 429) throw sxd.fail('RATE_LIMITED');
  const body = parseJson(response.text);
  if (body.result === 'expired') throw sxd.fail('SESSION_EXPIRED');
  if (body.result !== 'ok' && body.result !== 'empty') throw sxd.fail('PAGE_CHANGED');
  return body;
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
    const loginReply = parseJson(response.text);
    if (loginReply.result === 'wrong') throw sxd.fail('INVALID_CREDENTIALS');
    if (loginReply.result === 'captcha') return {status: 'captcha',
      captcha: {imageBase64: loginReply.image, contentType: 'image/png', prompt: '请输入示例验证码'}};
    if (loginReply.result !== 'ok') throw sxd.fail('PAGE_CHANGED');
    sxd.session.set('student', loginReply.student);
    return {status: 'ok', loginId: loginReply.student, terms: loginReply.semesters.map(termOf)};
  },
  refreshCaptcha: async () => {
    const captchaReply = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/captcha', method: 'GET', purpose: 'auth'}));
    return {imageBase64: captchaReply.image, contentType: 'image/png'};
  },
  profile: async () => {
    const profileReply = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/profile', method: 'GET', purpose: 'query'}));
    return {loginId: profileReply.student};
  },
  terms: async () => {
    const termsReply = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/terms', method: 'GET', purpose: 'query'}));
    return {terms: termsReply.semesters.map(termOf), currentTermId: termsReply.current};
  },
  schedule: async ({term}) => {
    const scheduleReply = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/schedule', method: 'POST', purpose: 'query',
      body: {form: {semester: term.id}}}));
    return {...coursesOf(scheduleReply), student: {loginId: sxd.session.get('student')}};
  },
  bells: async ({term}) => {
    const bellsReply = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/bells', method: 'POST', purpose: 'query',
      body: {form: {semester: term.id}}}));
    return {empty: bellsReply.result === 'empty', periods: bellsReply.rows.map((row) =>
      ({period: row.number, dayPart: row.part, start: row.from, end: row.to}))};
  },
  grades: async ({term}) => {
    const gradesReply = checked(await sxd.http.request({
      url: sxd.school.origin + '/api/grades', method: 'POST', purpose: 'query',
      body: {form: {semester: term.id}}}));
    return {effective: {empty: gradesReply.result === 'empty',
      header: {loginId: gradesReply.student, termId: gradesReply.semester},
      courses: gradesReply.rows.map((row) => ({code: row.course, name: row.title,
        credit: row.units, score: row.mark}))}};
  },
});
