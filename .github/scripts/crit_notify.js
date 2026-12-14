// Проверка критических остатков и отправка сообщений на телефоны (FCM).
// Запускается по расписанию из .github/workflows/crit-notify.yml
const SECS=[
 {t:'Готовая',c:['Готовая'],u:'шт'},
 {t:'WeightStock',c:['WeightStock'],u:'кг'},
 {t:'Stock_DV',c:['Stock_DV'],u:'кг'},
 {t:'Stock_Semi',c:['Stock_Semi'],u:'кг',base:1},
 {t:'Stock_Feed',c:['Stock_Feed'],u:'кг'},
 {t:'Stock_Raw',c:['Stock_Raw'],u:'кг',base:1},
 {t:'PACK',c:['Пленка','Пакеты','Скотч 360 грамм','Мешки','Нитки','Этикетка','Стрейч пленка','Термо лента','Гофротара','Скотч'],u:''}
];
const NODES=[].concat(...SECS.map(s=>s.c));
const critKey=(cat,name)=>encodeURIComponent(cat+'|'+name).replace(/\./g,'%2E');
function critLow(data){
  const norms=data.CritNorms||{};const out=[];
  SECS.forEach(sec=>{
    const m={};
    sec.c.forEach(cat=>{
      Object.values(data[cat]||{}).forEach(v=>{
        if(!v||!v.name)return;
        const nm=sec.base?String(v.name).replace(/\s*\[.*?\]/g,'').trim():String(v.name).trim();
        if(!nm)return;
        const k=cat+'|'+nm;
        if(!m[k])m[k]={cat,name:nm,qty:0,u:sec.u||(cat==='Пленка'?'кг':'шт')};
        m[k].qty+=parseFloat(v.amount)||0;
      });
    });
    Object.values(m).forEach(it=>{
      const n=norms[critKey(it.cat,it.name)];const mn=n?parseFloat(n.min):NaN;
      if(mn>0&&it.qty<mn)out.push(Object.assign({min:mn,key:critKey(it.cat,it.name)},it));
    });
  });
  return out;
}
/* срок доступа к сайту: дата берётся из index.html (EXP_DATE_STR), предупреждаем за WARN_DAYS дней и после окончания */
function accessMsg(html,day){
  const m=/EXP_DATE_STR\s*=\s*'(\d{2})\.(\d{2})\.(\d{4})'/.exec(html);
  if(!m)return null;
  const w=/WARN_DAYS\s*=\s*(\d+)/.exec(html);const warn=w?parseInt(w[1],10):3;
  const exp=Date.UTC(+m[3],+m[2]-1,+m[1]);
  const t=day.split('-');const cur=Date.UTC(+t[0],+t[1]-1,+t[2]);
  const left=Math.round((exp-cur)/86400000);
  const ds=m[1]+'.'+m[2]+'.'+m[3];
  if(left>warn)return null;
  if(left>1)return 'Доступ к сайту истекает '+ds+' (осталось дней: '+left+'). Продли вовремя.';
  if(left===1)return 'Доступ к сайту истекает завтра, '+ds+'.';
  if(left===0)return 'Доступ к сайту истекает сегодня, '+ds+'.';
  return 'Срок доступа к сайту истёк '+ds+'!';
}
function kyiv(){
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  const g=t=>p.find(x=>x.type===t).value;
  return {day:g('year')+'-'+g('month')+'-'+g('day'),hour:parseInt(g('hour'),10)};
}
/* раз в день: сообщаем обо всём, что сейчас ниже минимума */
function decide(low){return {toSend:low};}
module.exports={critLow,decide,critKey,NODES,accessMsg};
if(require.main===module){
  (async()=>{
    if(!process.env.FIREBASE_SA){console.log('Ключ FIREBASE_SA ещё не добавлен, пропускаю');return;}
    const admin=require('firebase-admin');
    const sa=JSON.parse(process.env.FIREBASE_SA);
    admin.initializeApp({credential:admin.credential.cert(sa),databaseURL:'https://myproductionapp-bd872-default-rtdb.firebaseio.com'});
    const root=admin.database().ref('production');
    const data={};
    await Promise.all(NODES.concat(['CritNorms','PushTokens']).map(async n=>{data[n]=(await root.child(n).once('value')).val()||{};}));
    const low=critLow(data);
    const {toSend}=decide(low);
    const now=kyiv();
    if(process.env.GITHUB_EVENT_NAME==='schedule'&&now.hour!==7){console.log('Сейчас не 7 утра по Киеву, пропускаю');return;}
    const msgs=[];
    const f=v=>String(Math.round(v*100)/100);
    if(toSend.length){
      const lines=toSend.slice(0,6).map(x=>x.name+': '+f(x.qty)+' '+x.u+' (мин. '+x.min+')');
      if(toSend.length>6)lines.push('…и ещё '+(toSend.length-6));
      msgs.push({title:'🔔 Критический остаток',body:lines.join('\n'),tag:'crit-stock'});
    }
    const acc=accessMsg(require('fs').readFileSync('index.html','utf8'),now.day);
    if(acc)msgs.push({title:'⚠️ Срок доступа к сайту',body:acc,tag:'access-exp'});
    console.log('ниже минимума:',low.length,'сообщений:',msgs.length,'телефонов:',Object.keys(data.PushTokens).length);
    const tokens=Object.keys(data.PushTokens);
    if(!msgs.length||!tokens.length)return;
    for(const m of msgs){
      const res=await admin.messaging().sendEach(tokens.map(t=>({token:t,data:m,webpush:{headers:{Urgency:'high',TTL:'86400'}}})));
      for(let i=0;i<res.responses.length;i++){
        const r=res.responses[i];
        if(!r.success){
          console.log('ошибка отправки:',r.error&&r.error.code);
          if(r.error&&/registration-token-not-registered|invalid-argument|invalid-registration/.test(r.error.code))await root.child('PushTokens').child(tokens[i]).remove();
        }
      }
      console.log('отправлено:',m.title,res.successCount);
    }
  })().catch(e=>{console.error(e);process.exit(1);});
}
