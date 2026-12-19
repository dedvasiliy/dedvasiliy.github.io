// Оповещения по расписанию (Cloud Scheduler внутри Firebase): каждый час с 7 до 17 по Киеву.
const { onSchedule } = require('firebase-functions/v2/scheduler');
const admin = require('firebase-admin');
const core = require('./notify_core.js');
admin.initializeApp({ databaseURL: 'https://myproductionapp-bd872-default-rtdb.firebaseio.com' });

exports.critNotify = onSchedule(
  { schedule: '0 7-17 * * 1-5', timeZone: 'Europe/Kiev', region: 'europe-west1', timeoutSeconds: 120, memory: '256MiB' },
  async () => {
    let html = '';
    try { html = await (await fetch('https://dedvasiliy.github.io/index.html', { cache: 'no-store' })).text(); } catch (e) { console.log('index.html не загрузился', e.message); }
    await core.run(admin, { manual: false, html });
  }
);
