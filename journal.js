// Research routines. All timestamps in the UI are Bogotá wall time.
const JPResearch=(()=>{
const n=v=>v==null||v===''||!Number.isFinite(+v)?'—':(+v).toFixed(2),sum=a=>a.reduce((s,x)=>s+x,0),avg=a=>a.length?sum(a)/a.length:null
const symbol=x=>String(x).toUpperCase().replace('/','').trim(),stamp=t=>new Date(Date.parse(t+'-05:00')-18000000).toISOString().slice(0,16),shift=(t,h)=>new Date(Date.parse(t+'Z')+36e5*h).toISOString().slice(0,16)
function stats(a){
 let p=0,hi=0,dd=0,st=0,loss=0
 for(let x of a){p+=x;hi=Math.max(p,hi);dd=Math.max(dd,hi-p);st=x<0?st+1:0;loss=Math.max(loss,st)}
 let w=a.filter(x=>x>0),l=a.filter(x=>x<0)
 return {p,dd,loss,rate:a.length?100*w.length/a.length:null,mean:avg(a),win:avg(w),fail:avg(l),pf:l.length?-sum(w)/sum(l):null,pay:w.length&&l.length?-avg(w)/avg(l):null}
}
function parse(raw,offset){
 let lines=raw.replace(/^\uFEFF/,'').trim().split(/\r?\n/),sep=lines[0].includes('\t')?'\t':lines[0].includes(';')?';':','
 let keys=lines.shift().replace(/[<>" ]/g,'').toLowerCase().split(sep)
 if(!keys.length||new Set(keys).size!==keys.length)throw Error('Revisa los encabezados.')
 return lines.filter(x=>x.trim()).map((l,i)=>{
 let vals=l.split(sep).map(v=>v.trim().replace(/^"|"$/g,''))
 if(vals.length!==keys.length)throw Error('Columnas incorrectas en fila '+(i+2))
 let r=Object.fromEntries(keys.map((k,j)=>[k,vals[j]]))
 function dt(t){if(!/^\d{4}[-.]\d\d[-.]\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(t))throw Error('Fecha inválida en fila '+(i+2));return shift(t.replaceAll('.','-').replace(' ','T'),-5-offset)}
 if(r.date&&r.time){
 let [o,h,b,c]=['open','high','low','close'].map(k=>Number(r[k]?.replace(',','.'))),t=dt(r.date+' '+r.time)
 if(!(b>0&&b<=Math.min(o,c)&&h>=Math.max(o,c)&&isFinite(h))||+t.slice(-2)%5)throw Error('OHLC M5 incorrecto en fila '+(i+2))
 return {t,o,h,b,c}
 }
 if(!r.ticket||!r.symbol||!/^(buy|sell)$/i.test(r.side)||!['entry','exit','risk','pnl','sl','tp'].every(k=>r[k]&&isFinite(+r[k]))||+r.risk<=0)throw Error('Usa la plantilla de cierres. Fila '+(i+2))
 return {...r,start:dt(r.start),end:dt(r.end),side:r.side.toLowerCase()}
 })
}
const dir=p=>p.side==='buy'?1:-1
function valid(p){let s=dir(p);return Math.min(+p.entry,+p.sl,+p.tp,+p.risk)>0&&s*(p.entry-p.sl)>0&&s*(p.tp-p.entry)>0}
function path(p,bars,end){
 const start=p.start.slice(0,14)+String(Math.floor(+p.start.slice(-2)/5)*5).padStart(2,'0')
 let a=bars.filter(x=>x.t>=start&&x.t<end)
 if(!a.length||a[0].t!==start||shift(a.at(-1).t,5/60)<end||a.some((x,i)=>i&&shift(a[i-1].t,5/60)!==x.t))return []
 return a
}
function replay(p,bars,mode='Fijo',cost=0,width=1,delay=0){
 let s=dir(p),entry=+p.entry,d=Math.abs(entry-p.sl)*width,goal=s*(p.tp-entry)/d,stop=-1,peak=0,bank=0,size=1
 if(!bars.length||!valid(p))return null
 bars=bars.slice(delay)
 if(!bars.length)return null
 if(delay){entry=bars[0].o;d=s*(entry-p.sl);goal=s*(p.tp-entry)/d;if(d<=0||goal<=0)return null}
 if(mode==='Evento'&&!(p.eventAt>p.start&&p.eventAt<=p.until))return null
 if(mode==='NY'&&!bars.some(x=>x.t.endsWith('T17:00')))return null
 if(mode==='1.5R')goal=1.5
 if(mode==='3R')goal=3
 let confirmed=false,r=v=>s*(v-entry)/d
 for(let x of bars){
 if((mode==='Evento'&&x.t>=p.eventAt)||(mode==='NY'&&x.t.endsWith('T17:00')))return bank+size*r(x.o)-cost
 let high=r(s>0?x.h:x.b),low=r(s>0?x.b:x.h)
 if(low<=stop)return bank+size*Math.min(stop,r(x.o))-cost
 if(high>=goal)return bank+size*goal-cost
 peak=Math.max(peak,high)
 if(mode==='Parcial'&&size===1&&peak>=1){size=.5;bank=.5}
 if(p.bos&&r(x.c)>r(p.bos))confirmed=true
 if((mode==='BOS'&&confirmed&&peak>=1&&r(x.c)>0)||mode.startsWith('BE')&&peak>=Number(mode.slice(2)))stop=0
 }
 return bank+size*r(bars.at(-1).c)-cost
}
if(typeof document==='undefined')return {parse,path,replay,stats,valid}
const $=id=>document.getElementById(id),e=escapeHtml,now=()=>bogotaDate()+'T'+bogotaTime().slice(0,5),uid=()=>crypto.randomUUID()
let db,records=[],prices=Object.create(null),view=0,filter={},version='',scope='Forward',root,selected='',busy=false
const tabs=['Resumen','Macro','Planificar','Operaciones','Omitidas','Estadísticas','Simulador','Auditoría','Datos']
const group=(a,k)=>{let m=new Map;for(let x of a){let v=x[k]||'Sin dato';if(!m.has(v))m.set(v,[]);m.get(v).push(x)}return [...m]}
const dbReady=new Promise((ok,fail)=>{let q=indexedDB.open('macrodesk-research-1',1);q.onupgradeneeded=()=>{for(let k of ['events','prices'])q.result.createObjectStore(k,{keyPath:'id'})};q.onerror=()=>fail(q.error);q.onsuccess=()=>{db=q.result;ok()}})
async function io(k,a){await dbReady;return new Promise((ok,fail)=>{let t=db.transaction(k,a?'readwrite':'readonly'),s=t.objectStore(k),q;if(a)a.forEach(x=>s.add(x));else q=s.getAll();t.oncomplete=()=>ok(q?.result);t.onabort=()=>fail(t.error)})}
async function read(){
 records=(await io('events')).sort((a,b)=>a.at.localeCompare(b.at))
 prices=Object.create(null)
 for(let x of await io('prices')){let k=x.asset;prices[k]??=[];prices[k]=prices[k].concat(x.bars)}
 for(let k in prices)prices[k]=[...new Map(prices[k].map(x=>[x.t,x])).values()].sort((a,b)=>a.t.localeCompare(b.t))
}
const wrap=(kind,data)=>({...data,kind,id:uid(),at:new Date().toISOString(),scope})
async function save(...a){await io('events',a);await read()}
const local=()=>records.filter(x=>x.scope===scope)
function trades(){
 return local().filter(x=>x.kind==='plan').map(p=>{
 let history=local().filter(x=>x.parent===p.id),last=k=>history.findLast(x=>x.kind===k),c=last('close'),o=last('open'),m=last('miss')
 let x={...p,...o,...c,id:p.id,history,plan:p,status:c?'Cerrada':m?'Omitida':o?'Abierta':'Pendiente',miss:m}
 if(c){x.r=c.pnl/(o?.initialExposure||p.risk);x.month=c.end.slice(0,7);x.hour=x.start.slice(11,13);x.day=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][new Date(x.start+'Z').getUTCDay()];x.duration=(Date.parse(c.end+'Z')-Date.parse(x.start+'Z'))/60000}
 return x})
}
const card=(h,b)=>`<article><h3>${e(h)}</h3>${b}</article>`,btn=(t,k,v='')=>`<button type="button" data-do="${k}" data-v="${e(v)}">${e(t)}</button>`
const field=(k,l,v='',type='text',req=false)=>`<label>${e(l)}${Array.isArray(type)?`<select name="${k}" ${req?'required':''}>${type.map(x=>{let [a,b]=Array.isArray(x)?x:[x,x];return `<option value="${e(a)}" ${a==v?'selected':''}>${e(b||'—')}</option>`}).join('')}</select>`:type==='area'?`<textarea name="${k}" ${req?'required':''}>${e(v)}</textarea>`:`<input type="${type}" name="${k}" value="${e(v)}" ${type==='number'?'step="any"':''} ${req?'required':''}>`}</label>`
const num=(k,l,v='',req=true)=>field(k,l,v,'number',req),dt=(k,l,v=now())=>field(k,l,v,'datetime-local',true)
const form=(k,b,t)=>`<form data-form="${k}"><div class="jg">${b}</div><output></output><button class="primary">${t}</button></form>`
const table=(heads,rows)=>rows.length?`<div class="jt"><table><thead><tr>${heads.split('|').map(h=>'<th>'+e(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+e(v??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p>Sin registros para esta selección.</p>'
const tiles=a=>'<div class="jg">'+a.map(([k,v])=>`<div class="jstat">${e(k)}<strong>${e(v)}</strong></div>`).join('')+'</div>'
const fmt=p=>p.asset+' · '+p.side+' · '+p.start.replace('T',' ')+' · '+p.account
const models=['Divergencia','Expectativas','Reacción'],types=['Límite','Absorción','BOS','BOS + retroceso','Barrido','CHoCH','SMT','Desplazamiento']
const keys={asset:'Par',account:'Cuenta',model:'Modelo',type:'Entrada',tf:'Marco',session:'Sesión',day:'Día',hour:'Hora',month:'Mes',confidence:'Convicción',mood:'Estado',sleep:'Horas de sueño',intent:'Origen',stress:'Estrés',focus:'Foco',grade:'Nota',rules:'Disciplina',news:'Evento',vol:'Volatilidad',cot:'COT',yields:'Bonos',zone:'Zona',reason:'Salida',error:'Error',manual:'Versión',side:'Dirección',deviation:'Tamaño',idea:'Idea',rr:'R/R'}
function filters(a){return '<div class="jg">'+Object.entries(keys).filter(([k])=>filter[k]||group(a,k).length>1).map(([k,l])=>field(k,l,filter[k],['',...group(a,k).map(x=>x[0])])).join('')+'</div>'+btn('Limpiar filtros','clear')}
const filtered=a=>a.filter(x=>Object.entries(filter).every(([k,v])=>!v||(x[k]||'Sin dato')==v))
function risk(p){
 let a=trades().filter(x=>x.account===p.account&&!x.miss),idea=a.filter(x=>x.idea===p.idea),open=a.filter(x=>!x.end),used=sum(idea.map(x=>+x.pct)),live=sum(open.map(x=>+x.pct)),week=deskWeek(p.start.slice(0,10)),closed=a.filter(x=>x.end),net=k=>sum(closed.filter(k).map(x=>+x.pnl)),w=net(x=>x.end.slice(0,10)>=week&&x.end.slice(0,10)<offsetDay(week,7)),mo=net(x=>x.end.startsWith(p.start.slice(0,7))),rr=+(Math.abs((p.tp-p.entry)/(p.entry-p.sl))).toFixed(4)
 let cap=Math.max(0,Math.min(rr<1.5||open.length>=3||mo<=-.04*p.monthBase?0:rr<2||mo<=-.025*p.monthBase?.5:1,1.5-used,2.5-live,2.5+100*(w-sum(open.map(x=>+x.risk)))/p.base))
 return {cap,rr,msg:'R/R '+n(rr)+' · Idea usada '+n(used)+'% · Exposición '+n(live)+'% · Máximo adicional '+n(cap)+'% · Riesgo '+n(p.base*p.pct/100)+' · Tamaño '+n((p.base*p.pct/100)/(Math.abs(p.entry-p.sl)/p.pip*p.pipValue))+' lotes antes de costos'}
}

const theses=()=>local().filter(x=>x.kind==='macro'),pairs=['EURUSD','GBPUSD','USDJPY','USDCAD','GBPJPY','XAUUSD','AUDUSD','NZDUSD','USDCHF']
function measure(p,h){
 let bars=prices[p.asset]||[],t=shift(p.start,h),x=bars.find(b=>b.t>=p.start),y=bars.find(b=>b.t>=t)
 if(!x||!y||x.t>shift(p.start,5/60)||y.t>shift(t,5/60))return null
 return 100*dir(p)*(y.o/x.o-1)
}
function macro(){
 let a=theses().reverse(),v=a.find(x=>x.id===version)||{},code=v.code||'USD',d=sheet(code)
 return card(v.id?'Nueva versión · se conserva el original':'Nueva tesis · '+weekID,form('macro',
 field('code','Divisa',code,universe)+field('asset','Par de evaluación',v.asset||'EURUSD','text',true)+field('side','Pronóstico sobre el par',v.side,[['buy','Sube'],['sell','Baja']])+field('model','Modelo',v.model,models)+dt('start','Inicio en Bogotá')+field('h','Horizonte en horas',v.h||120,[4,24,48,72,120])+field('confidence','Confianza',v.confidence||7,[1,2,3,4,5,6,7,8,9,10])+field('thesis','Fundamento',v.thesis||getNote(code),'area',true)+field('news','Catalizador',v.news||d.catalyst)+field('invalid','Invalidación',v.invalid||d.fragility,'area',true)+['Consenso','Mi expectativa','Ya descontado','Alternativa','Política','Inflación','Empleo','Crecimiento','Rendimientos','COT'].map((l,i)=>field('m'+i,l,v['m'+i])).join(''),'Fijar pronóstico'))+
 card('Retorno a favor del pronóstico · %',`<p>Precios de apertura M5 importados. Las celdas vacías requieren una vela en ambos extremos. Las versiones y los registros retrospectivos se separan del acierto prospectivo.</p>`+table('Par|Inicio|Dirección|4 h|24 h|48 h|72 h|120 h|Registro',a.map(p=>[p.asset,p.start,p.side,...[4,24,48,72,120].map(h=>n(measure(p,h))),p.parent?'Revisión':p.retro?'Retrospectivo':'Inicial']))+
 table('Convicción|Evaluables|Acierto %',group(a.filter(x=>!x.parent&&!x.retro&&measure(x,+x.h)!=null),'confidence').map(([k,g])=>[k,g.length,n(100*g.filter(x=>measure(x,+x.h)>0).length/g.length)])))+
 a.map(p=>card(p.asset+' · '+p.start+' · '+p.confidence+'/10',`<p>${e(p.thesis)} · Invalidación — ${e(p.invalid)}</p>${btn('Revisar tesis','version',p.id)}${btn('Crear plan','plan',p.id)}`+detail(p))).join('')
}
const detail=x=>'<details><summary>Ficha completa</summary><pre>'+e(JSON.stringify(x,(k,v)=>['photo','history','plan'].includes(k)?undefined:v,2))+'</pre></details>'
const photo='<label>Captura opcional · PNG/JPEG<input type="file" accept="image/png,image/jpeg" name="photo"></label>'
function planner(){
 let t=theses().find(x=>x.id===selected)||{},a=getAccounts()[0],align=['Neutral','Confirma','Contradice']
 return card('01   /   Tesis, cuenta y exposición',`<p>Manual 1.0 con pausa experimental al 4% mensual. Incluye órdenes pendientes y reserva el riesgo inicial completo. Registra todas las posiciones de la cuenta. No envía órdenes.</p>`+
 form('plan',field('link','Tesis',t.id,[['','Independiente'],...theses().reverse().map(x=>[x.id,x.asset+' · '+x.start])])+field('account','Cuenta · una moneda',a?.name||'Demo','text',true)+field('idea','Idea compartida entre pares',t.origin||t.parent||t.id||'','text',true)+num('base','Saldo inicial semanal',a?.size)+num('monthBase','Saldo inicial mensual',a?.size)+num('pct','Riesgo %',.25)+field('asset','Símbolo',t.asset||'EURUSD','text',true)+field('side','Dirección',t.side,['buy','sell'])+dt('start','Inicio previsto')+dt('until','Fin del escenario',shift(now(),24))+field('eventAt','Cierre previo al dato','', 'datetime-local')+num('atr','ATR en precio · opcional','',false)+field('model','Modelo',t.model,models)+field('confidence','Convicción',t.confidence||7,[1,2,3,4,5,6,7,8,9,10])+field('news','Catalizador',t.news)+
 '<h3>02   /   Ejecución y estructura</h3>'+num('entry','Entrada')+num('sl','Stop')+num('tp','Objetivo')+num('bos','Nivel BOS posterior','',false)+num('pip','Tamaño pip',t.asset?.endsWith('JPY')?.01:.0001)+num('pipValue','Valor pip por lote · verifica',10)+field('type','Confirmación','',types)+field('tf','Marco','M5',['M1','M3','M5','M15','M30','H1'])+field('session','Sesión','Nueva York',['Asia','Londres','Nueva York','Otra'])+field('zone','Zona','',['HVN','LVN','POC','VAH','VAL','OB','FVG','Liquidez','Número redondo','Otra'])+field('tags','Confluencias adicionales')+['D1','H4','H1'].map(k=>field(k,k,'',['Sin evaluar','Alcista','Lateral','Bajista'])).join('')+field('vol','Volatilidad','',['Media','Baja','Alta'])+field('cot','COT','',align)+field('yields','Bonos','',align)+field('strength','Fortaleza','',align)+field('why','Entrada, cancelación e invalidación',t.invalid,'area',true)+
 '<h3>03   /   Preparación</h3>'+field('mood','Estado','',['Concentrado','Cansancio','FOMO','Estrés','Revancha','Presión económica'])+num('sleep','Sueño · horas','',false)+num('stress','Estrés 1–10','',false)+num('focus','Foco 1–10','',false)+field('intent','Origen','',['Planificada','Espontánea'])+field('manual','Manual','1.0')+photo,'Guardar plan'))
}
function excursions(x){
 let a=path(x,prices[x.asset]||[],x.end),d=Math.abs(x.entry-x.sl)
 if(!a.length)return ['—','—']
 let r=v=>dir(x)*(v-x.entry)/d
 return [n(Math.max(0,...a.map(b=>r(dir(x)>0?b.h:b.b)))),n(Math.min(0,...a.map(b=>r(dir(x)>0?b.b:b.h))))]
}
function journal(missed){
 let a=trades().filter(x=>!!x.miss===missed).reverse()
 return card(missed?'Oportunidades descartadas':'Registro de ejecución',`<p>Las excursiones son aproximaciones con extremos de velas M5 completas, incluidos los minutos de entrada y salida. R usa la distancia al stop para excursiones y el presupuesto monetario para cierres.</p>`+table('Par|Inicio|Estado|Riesgo|P&L neto|R|MFE|MAE|Min',a.map(x=>[x.asset,x.start,x.status,n(x.risk),n(x.pnl),n(x.r),...x.end?excursions(x):[],x.duration])))+
 a.map(x=>{
 let b=x.status==='Pendiente'?form('open',dt('start','Ejecución')+num('entry','Precio real',x.entry)+num('lots','Lotes · verifica valor pip del plan')+photo,'Registrar apertura')+form('miss',field('reason','Motivo del descarte','','text',true),'Descartar'):
 x.status==='Abierta'?form('event',dt('time','Momento')+field('action','Acción','',['BE','Stop','Parcial','Noticias','Nota'])+field('note','Precio, cantidad y motivo','','text',true)+photo,'Anotar cambio')+
 form('close',dt('end','Salida')+num('exit','Precio final')+num('gross','P&L bruto total')+num('commission','Comisión como gasto',0)+num('spread','Spread no incluido',0)+num('swap','Swap con signo',0)+field('reason','Salida','',['TP','SL','BE','Evento','Plazo','Manual'])+field('rules','Respeté el plan','',['Sí','No'])+field('grade','Calificación','',['A+','A','B','C','D'])+field('error','Diagnóstico','',['Indeterminado','Varianza','Macro','Par','Entrada temprana','Entrada tardía','Stop','Objetivo','Emoción','Exposición','Incumplimiento','Ninguno'])+field('lesson','Lección','','area')+photo,'Cerrar registro'):''
 let post=x.end&&x.until>x.end?path({...x,start:x.end},prices[x.asset]||[],x.until):[],hit=post.find(z=>dir(x)>0?z.h>=x.tp:z.b<=x.tp)
 return `<details data-parent="${e(x.id)}"><summary>${e((x.deviation||'')+'  '+x.status+'    /    '+fmt(x))}</summary>${post.length?'<p>TP tras el cierre · '+(hit?e(hit.t):'No alcanzado')+'</p>':''}${[x.plan,...x.history].map(y=>`<p>${e(y.at+' · '+y.kind+' · '+(y.note||y.reason||y.why||''))}</p>${y.photo?.startsWith('data:image/jpeg;base64,')?'<img src="'+e(y.photo)+'">':''}${detail(y)}`).join('')}${b}</details>`
 }).join('')
}
function curve(a){
 let p=0,b=[0,...a.map(x=>p+=x.r)],lo=Math.min(...b),hi=Math.max(...b),y=v=>145-130*(v-lo)/(hi-lo||1)
 return `<svg viewBox="0 0 800 165" width="100%" role="img" aria-label="R netas acumuladas"><path d="M0 ${y(0)}H800" stroke="#758493" stroke-dasharray="4 5"/><polyline fill="none" points="${b.map((v,i)=>800*i/a.length+','+y(v)).join(' ')}" stroke="#57dfc2" stroke-width="3"/></svg>`
}
function overview(a){
 let s=stats(a.map(x=>x.r)),all=trades()
 return tiles([['Cierres',a.length],['Expectativa · R',n(s.mean)],['Acierto %',n(s.rate)],['Resultado · R',n(s.p)],['Caída máxima · R',n(s.dd)],['Factor de beneficio · R',n(s.pf)]])+
 card('Evolución acumulada · R por cierre',a.length?curve(a):'<p>Crea una tesis y vincula tu primer plan, o importa cierres desde Datos. El histórico anterior sigue en Journal.</p>'+btn('Nueva tesis','tab',1)+btn('Importar','tab',8))+
 tiles([['Ganancia media',n(s.win)],['Pérdida media',n(s.fail)],['Payoff',n(s.pay)],['Racha negativa',s.loss],['Recuperación',s.dd?n(s.p/s.dd):'—'],['Abiertas',all.filter(x=>x.status==='Abierta').length],['Omitidas',all.filter(x=>x.miss).length]])+
 card('Por cuenta · moneda propia',table('Cuenta|Cierres|Neto|R',group(a,'account').map(([k,g])=>[k,g.length,n(sum(g.map(x=>+x.pnl))),n(sum(g.map(x=>x.r)))])))
}
const breakdown=(a,k)=>table(keys[k]+'|N|Acierto %|Media R|Total R|DD R|PF',group(a,k).map(([l,g])=>{let s=stats(g.map(x=>x.r));return [l,g.length,n(s.rate),n(s.mean),n(s.p),n(s.dd),n(s.pf)]}))
let cost=0,results=[]
function simulator(a){
 results=[]
 let modes=['Fijo','BE0.5','BE1','BOS','BE1.5','Parcial','1.5R','3R','SL +10%','SL +20%','SL +30%','ATR','Evento','NY','+5 min','+10 min','+15 min']
 let rows=a.map(x=>{
 let b=path(x,prices[x.asset]||[],x.until||x.end)
 if(!b.length||x.start!==b[0].t||x.miss&&!(b[0].b<=x.entry&&b[0].h>=x.entry)||x.end&&x.end>x.until)return [x.asset,x.start,'Sin cobertura exacta']
 let m=modes.map(k=>(k==='BOS'&&!x.bos||k==='ATR'&&!(+x.atr>0))?null:replay(x,b,k,cost,k==='ATR'?+x.atr/Math.abs(x.entry-x.sl):k.startsWith('SL')?1+parseInt(k.slice(4))/100:1,k.startsWith('+')?parseInt(k)/5:0))
 results.push({id:x.id,status:x.status,real:x.r,m})
 return [x.asset,x.start,x.status,n(x.r),...m.map(n)]
 })
 return card('Simulaciones · '+scope,form('sim',num('cost','Costo por vuelta en R',cost),'Comparar')+
 '<p>Precio de entrada asumido desde la primera vela, incluido el de las omitidas. En omitidas exige que la primera vela toque la entrada. Usa velas continuas hasta el fin del escenario. SL primero si hay ambigüedad, BE desde la vela siguiente, BOS con cierre y +1R en la misma vela o antes. Parcial del 50% a 1R. Retrasos a apertura con stop original. NY cierra a las 17:00 de Bogotá como aproximación fija. Evento usa la hora registrada. ATR usa una unidad. El riesgo monetario se mantiene al ampliar el stop. Verifica el costo supuesto.</p>'+
 table('Variante|N cerradas|Media R|Total R|DD R|Δ vs real R|N omitidas|Media omitidas',modes.map((k,i)=>{
 let g=results.filter(x=>x.m[i]!=null&&x.real!=null),z=results.filter(x=>x.m[i]!=null&&x.real==null),s=stats(g.map(x=>x.m[i]))
 return [k,g.length,n(s.mean),n(s.p),n(s.dd),n(s.p-sum(g.map(x=>x.real))),z.length,n(avg(z.map(x=>x.m[i])))]
 }))+table('Par|Inicio|Estado|Real|'+modes.join('|'),rows)+(results.length?btn('Archivar ensayo','run'):''))
}

let period='Semana',cut=bogotaDate(),report
function audit(a){
 let start=period==='Semana'?deskWeek(cut):cut.slice(0,7)+'-01',g=a.filter(x=>x.end>=start&&x.end.slice(0,10)<=cut),s=stats(g.map(x=>x.r)),rated=g.filter(x=>['Sí','No'].includes(x.rules))
 report={period,start,cut,scope,filter,total:g.length,netR:n(s.p),meanR:n(s.mean),drawdown:n(s.dd),rated:rated.length,compliance:rated.length?n(100*rated.filter(x=>x.rules==='Sí').length/rated.length):null,errors:group(g,'error').map(([k,b])=>[k,b.length]),models:group(g,'model').map(([k,b])=>[k,b.length,n(avg(b.map(x=>x.r)))])}
 return card('Revisión de disciplina',form('period',field('period','Periodo',period,['Semana','Mes'])+field('cut','Hasta',cut,'date',true),'Revisar')+tiles([['Desde',start],['Operaciones',g.length],['R netas',report.netR],['Disciplina %',report.compliance??'—'],['Evaluadas',rated.length]])+breakdown(g,'error')+breakdown(g,'model')+'<p>Revisa una variable por vez. Las muestras pequeñas y los cruces de filtros son exploratorios.</p>'+form('review',field('note','Aprendizajes y próxima prueba','','area',true),'Archivar revisión'))+
 card('Segunda lectura · IA','<p>Envía únicamente el siguiente resumen a la función privada de MacroDesk y a OpenAI. Requiere el código de acceso del servidor.</p>'+detail(report)+form('ai',field('token','Código de IA','','password',true),'Solicitar auditoría')+'<pre id="janswer"></pre>')+local().filter(x=>['review','run'].includes(x.kind)).reverse().map(x=>card(x.at,detail(x))).join('')
}
const header='ticket,symbol,side,start,end,entry,exit,sl,tp,risk,pnl'
function data(){
 return card('Historial · '+scope,`<p>CSV UTF-8 o TSV. Usa una fila por posición cerrada, P&L neto firmado y riesgo inicial en dinero. Convierte el historial de MT5 a estas columnas. Fechas AAAA-MM-DD HH:mm. Para M5 usa la exportación de barras de MT5. Separa archivos si cambia el horario del servidor. Verifica el símbolo exacto del bróker.</p><pre>${header}</pre>`+btn('Plantilla CSV','template')+form('import',field('format','Contenido','',['Velas M5','Cierres'])+field('account','Cuenta','Demo','text',true)+field('asset','Símbolo de velas','EURUSD','text',true)+num('offset','Servidor UTC ±',2)+field('upload','Archivo','','file',true),'Validar e importar')+table('Símbolo|Barras|Inicio|Última',Object.entries(prices).map(([k,a])=>[k,a.length,a[0].t,a.at(-1).t])))+
 card('Journal anterior · solo lectura','<p>Para incorporar al estudio una operación anterior, registra sus niveles y riesgo inicial con la plantilla. No se infieren datos faltantes.</p>'+table('ID|Fecha|Par|Entrada|Salida|Neto',getTrades().map(x=>[x.id,x.date,x.asset,x.entryPrice,x.exitPrice,x.pnl])))+
 card('Respaldo local',`<p>${records.length} registros en este navegador. El respaldo contiene todos los grupos, notas y capturas. Las velas se vuelven a importar desde su archivo original.</p>`+btn('Descargar respaldo JSON','backup')+form('restore',field('upload','Respaldo propio','','file',true),'Agregar registros faltantes'))+
 card('Supabase · sincronización manual','<p>Cuenta de Supabase Auth del proyecto, independiente del código IA. Requiere clave pública configurada en Cloud Sync. Combina todas las muestras locales, incluidas capturas, sin sustituir registros. Usa un perfil de navegador personal. Las velas permanecen locales.</p>'+form('sync',field('email','Correo','','email',true)+field('password','Contraseña','','password',true)+field('action','Acción','',['Sincronizar','Crear cuenta']),'Continuar'))
}
function draw(){
 let a=trades().filter(x=>x.end).sort((a,b)=>a.end.localeCompare(b.end)),g=filtered(a)
 const pages=[()=>overview(g),macro,planner,()=>journal(false),()=>journal(true),()=>overview(g)+Object.keys(keys).map(k=>card(keys[k],breakdown(g,k))).join(''),()=>simulator([...g,...filtered(trades().filter(x=>x.miss))]),()=>audit(g),data]
 root.innerHTML=`<div class="jhead"><div><small>MACRODESK   /   INVESTIGACIÓN     •     BOGOTÁ</small><h2>${tabs[view]}</h2></div>${field('scope','Muestra',scope,['Forward','Histórico','Real'])}</div><nav>${tabs.map((x,i)=>`<button data-do="tab" data-v="${i}" aria-pressed="${i===view}">${x}</button>`).join('')}</nav><p id="jmsg" role="status"></p>${[0,5,6,7].includes(view)?'<details id="jfilter"><summary>Filtros · '+g.length+' de '+a.length+' cierres</summary>'+filters(a)+'</details>':''}${pages[view]()}`
}
function download(name,data){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function check(ok,msg){if(!ok)throw Error(msg)}
async function merge(a){
 let ids=new Set(records.map(x=>x.id))
 check(Array.isArray(a)&&a.every(x=>x&&typeof x.at==='string'&&typeof x.id==='string'&&typeof x.kind==='string'&&typeof x.scope==='string'),'Formato de respaldo no válido')
 check(a.every(x=>x.kind!=='macro'||(x.start&&[4,24,48,72,120].includes(+x.h)&&isFinite(Date.parse(x.start+'Z')))),'Tesis inválida')
 let extra=a.filter(x=>!ids.has(x.id))
 if(extra.length)await save(...extra)
 return extra.length
}
async function sync(p){
 let base='https://tvtlxuzndyfbzpwfhbtc.supabase.co'
 check(_CLOUD_URL.replace(/\/$/,'')===base&&_CLOUD_KEY,'Configura Cloud Sync con el proyecto MACRODESK TERMINAL.')
 let headers={apikey:_CLOUD_KEY,'Content-Type':'application/json'}
 async function call(path,body){
 let r=await fetch(base+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined})
 if(!r.ok)throw Error('Supabase '+r.status+' · Revisa acceso, correo y configuración.')
 return r.status===201?null:r.json()
 }
 let signup=p.action==='Crear cuenta',auth=await call('/auth/v1/'+(signup?'signup':'token?grant_type=password'),{email:p.email,password:p.password})
 if(signup)return 'Revisa tu correo antes de sincronizar.'
 check(auth.access_token,'Confirma el correo.')
 const key='jr-owner-v1'
 check(!localStorage.getItem(key)||localStorage.getItem(key)===auth.user.id,'Este navegador está vinculado a otra cuenta.')
 localStorage.setItem(key,auth.user.id)
 headers.Authorization='Bearer '+auth.access_token
 let endpoint='/rest/v1/journal_events_v1',remote=[]
 for(;;){let page=await call(endpoint+'?select=body&order=received,id&limit=50&offset='+remote.length);remote.push(...page.map(x=>x.body));if(page.length<50)break}
 let added=await merge(remote),ids=new Set(remote.map(x=>x.id)),pending=records.filter(x=>!ids.has(x.id))
 for(let i=0;i<pending.length;i+=10)await call(endpoint,pending.slice(i,i+10).map(body=>({id:body.id,body})))
 return 'Descargados '+added+' · Subidos '+pending.length
}
async function submit(f){
 let k=f.dataset.form,p=Object.fromEntries(new FormData(f)),parent=f.closest('[data-parent]')?.dataset.parent,x=trades().find(v=>v.id===parent)
 if(parent)p.parent=parent
 if(p.photo?.size){
 check(['image/png','image/jpeg'].includes(p.photo.type)&&p.photo.size<12000000,'Usa JPEG o PNG inferior a 12 MB.')
 let b=await createImageBitmap(p.photo),c=document.createElement('canvas'),scale=Math.min(1,1440/b.width);c.width=b.width*scale;c.height=b.height*scale;c.getContext('2d').drawImage(b,0,0,c.width,c.height);p.photo=c.toDataURL('image/jpeg',.8)
 }else delete p.photo
 if(p.asset){p.asset=symbol(p.asset);check(/^[A-Z0-9._-]{2,30}$/.test(p.asset),'Símbolo inválido')}
 if(k==='period'){period=p.period;cut=p.cut}
 else if(k==='sim'){check(+p.cost>=0,'Costo negativo');cost=+p.cost}
 else if(k==='sync'){f.reset();return await sync(p)}
 else if(k==='ai'){
 f.reset()
 let r=await fetch('/api/journal-review',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+p.token},body:JSON.stringify(report)})
 let data=await r.json().catch(()=>null);check(r.ok&&data?.review,data?.error||'Función privada no disponible')
 $('janswer').textContent=data.review;return false
 }
 else if(k==='restore')return 'Registros añadidos · '+await merge(JSON.parse(await p.upload.text()))
 else if(k==='import'){
 let raw=await p.upload.arrayBuffer(),a=parse(new TextDecoder(new Uint8Array(raw)[0]===255?'utf-16le':'utf-8').decode(raw),+p.offset)
 check(a.length,'Archivo vacío')
 if(p.format==='Velas M5'){
 check(a.every((x,i)=>x.t&&(!i||x.t>a[i-1].t)),'Se requieren velas ordenadas sin duplicados.')
 let old=new Set((prices[p.asset]||[]).map(x=>x.t))
 check(!a.some(x=>old.has(x.t)),'Hay fechas ya importadas. Separa los tramos.')
 await io('prices',[{id:uid(),asset:p.asset,bars:a}]);await read()
 }else{
 let rows=[],used=new Set(local().filter(x=>x.account===p.account).map(x=>x.ticket))
 for(let x of a){
 check(x.ticket&&!used.has(x.ticket)&&x.start<x.end&&valid(x)&&+x.exit>0,'Ticket duplicado, niveles o fechas inválidas.');used.add(x.ticket)
 let plan=wrap('plan',{ticket:x.ticket,account:p.account,entry:x.entry,sl:x.sl,tp:x.tp,start:x.start,until:x.end,asset:symbol(x.symbol),side:x.side,risk:x.risk})
 rows.push(plan,wrap('close',{parent:plan.id,end:x.end,exit:x.exit,pnl:x.pnl,reason:'MT5'}))
 }
 await io('events',rows);await read()
 }
 return 'Importación completa · '+a.length
 }
 else{
 if(k==='macro'){p.parent=version;p.origin=theses().find(t=>t.id===version)?.origin||version;p.retro=p.start<now();p.week=weekID}
 if(k==='plan'){
 p.risk=+p.base*p.pct/100
 let r=risk(p)
 check(valid(p)&&p.start<p.until&&+p.monthBase>0&&+p.pip>0&&+p.pipValue>0&&+p.pct>0&&+p.pct<=r.cap+1e-9,'Revisa precios, plazo y límites. '+r.msg)
 p.rr=n(r.rr)
 }
 if(k==='open'){p.initialExposure=+p.lots*x.pipValue*Math.abs(p.entry-x.sl)/x.pip;p.deviation=p.initialExposure>x.risk*1.001?'Sobre presupuesto':'En límite'}
 if(k==='open')check(x.status==='Pendiente'&&valid({...x,...p})&&p.start<x.until&&+p.lots>0,'Apertura inválida')
 if(k==='event')check(p.time>=x.start,'Momento anterior a la entrada')
 if(k==='close'){check(x.status==='Abierta'&&p.end>x.start&&+p.exit>0&&+p.commission>=0&&+p.spread>=0,'Verifica salida y costos');p.pnl=+p.gross-p.commission-p.spread+Number(p.swap)}
 if(k==='review')p.report=report
 await save(wrap(k,p))
 if(k==='macro')version=''
 if(k==='plan'||k==='open'||k==='close')view=3
 if(k==='miss')view=4
 if(k==='event')selected=parent
 }
 return 'Registro actualizado'
}
async function act(fn,f){
 if(busy)return
 busy=true
 try{let msg=await fn();if(msg!==false){draw();$('jmsg').textContent=msg||'';root.parentElement.scrollTop=0}}
 catch(err){(f?.querySelector('output')||$('jmsg')).textContent=err.message}
 finally{busy=false}
}
async function mount(el){
 root=el;root.className='jr'
 root.innerHTML='<p id="jmsg">Abriendo registro local…</p>'
 root.onclick=ev=>{let b=ev.target.closest('button[data-do]');if(!b)return
 let {do:k,v}=b.dataset
 act(async()=>{
 if(k==='tab'){view=+v;version='';selected=''}
 if(k==='clear')filter={}
 if(k==='version')version=v
 if(k==='plan'){view=2;selected=v}
 if(k==='backup'){download('Journal-Pro-'+bogotaDate()+'.json',JSON.stringify(records));return false}
 if(k==='template'){download('MT5.csv',header+'\n');return false}
 if(k==='run'){await save(wrap('run',{cost,results,filter}));return 'Ensayo archivado en Auditoría'}
 })}
 root.onchange=ev=>{let b=ev.target
 if(b.name==='scope'){scope=b.value;selected=version='';filter={};draw()}
 if(b.closest('#jfilter')){filter[b.name]=b.value;draw();$('jfilter').open=true}
 if(b.name==='code'){let d=sheet(b.value),f=b.form.elements;f.thesis.value=getNote(b.value);f.news.value=d.catalyst||'';f.invalid.value=d.fragility||''}
 if(b.name==='link'){selected=b.value;draw()}
 }
 root.oninput=ev=>{let f=ev.target.form;if(f?.dataset.form==='plan'&&f.elements.start.value)f.querySelector('output').textContent=risk(Object.fromEntries(new FormData(f))).msg}
 root.onsubmit=ev=>{ev.preventDefault();let f=ev.target;act(()=>submit(f),f)}
 try{await read();draw()}catch(err){root.textContent='Journal · '+err.message}
}
return {mount}
})()

