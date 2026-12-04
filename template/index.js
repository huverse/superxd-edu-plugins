// 合成接口。请求数据格式仅作教程示范，各校需按公开契约自行解析。
defineAdapter({
  login: async ({account, password, captcha}) => {
    const response = await sxd.http.request({url: sxd.school.origin + '/api/login', method: 'POST',
      purpose: 'auth', body: JSON.stringify({account, password, captcha})});
    return JSON.parse(response.text);
  },
  refreshCaptcha: async () => JSON.parse((await sxd.http.request({
    url: sxd.school.origin + '/api/captcha', method: 'GET', purpose: 'auth'})).text),
  profile: async () => JSON.parse((await sxd.http.request({
    url: sxd.school.origin + '/api/profile', method: 'GET', purpose: 'query'})).text),
  terms: async () => JSON.parse((await sxd.http.request({
    url: sxd.school.origin + '/api/terms', method: 'GET', purpose: 'query'})).text),
  schedule: async ({term}) => JSON.parse((await sxd.http.request({
    url: sxd.school.origin + '/api/schedule', method: 'POST', purpose: 'query', body: JSON.stringify({term})})).text),
  bells: async ({term}) => JSON.parse((await sxd.http.request({
    url: sxd.school.origin + '/api/bells', method: 'POST', purpose: 'query', body: JSON.stringify({term})})).text),
  grades: async ({term}) => JSON.parse((await sxd.http.request({
    url: sxd.school.origin + '/api/grades', method: 'POST', purpose: 'query', body: JSON.stringify({term})})).text),
});
