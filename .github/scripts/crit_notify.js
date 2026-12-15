// Ручной запуск оповещений из GitHub (Actions → Run workflow). Основной запуск по часам — функция Firebase (functions/index.js).
const core=require('../../functions/notify_core.js');
module.exports=core;
if(require.main===module){
  (async()=>{
    if(!process.env.FIREBASE_SA){console.log('Ключ FIREBASE_SA ещё не добавлен, пропускаю');return;}
    const admin=require('firebase-admin');
    admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)),databaseURL:'https://myproductionapp-bd872-default-rtdb.firebaseio.com'});
    await core.run(admin,{manual:process.env.GITHUB_EVENT_NAME==='workflow_dispatch',html:require('fs').readFileSync('index.html','utf8')});
  })().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
}
