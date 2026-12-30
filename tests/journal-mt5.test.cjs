// Node 24. Run node tests/journal-mt5.test.cjs. In-memory data only. No broker connection.
const fs=require('fs'),assert=require('assert')
let src=fs.readFileSync(require("node:path").join(__dirname,"..","journal.js"),'utf8')
const {parse,path,replay,stats}=Function(src+';return JPResearch')()
const data='DATE,TIME,OPEN,HIGH,LOW,CLOSE\n2026.10.01,15:00,100,111,99,110\n2026.10.01,15:05,110,121,99,120'
let bars=parse(data,2),p={start:'2026-10-01T08:00',until:'2026-10-01T08:10',entry:100,sl:90,tp:120,side:'buy',risk:25,asset:'EURUSD',account:'test',idea:'1',pct:.25,base:10000,monthBase:10000,pip:.0001,pipValue:10}
assert.equal(path(p,bars,p.until).length,2)
assert.equal(replay(p,bars),2)
assert.equal(replay(p,bars,'BE1'),0)
assert.equal(replay(p,bars,'Parcial'),1.5)
assert.equal(replay(p,[{o:100,b:88,h:122,c:100}]),-1)
assert.equal(replay({...p,sl:110,tp:80,side:'sell'},[{o:100,b:79,h:100,c:82}]),2)
assert.equal(stats([1,-1,-1,3]).dd,2)
let store={prices:[],events:[]}
Object.assign(global,{document:{getElementById:()=>null},indexedDB:{open:()=>({})},escapeHtml:String,bogotaDate:()=>'2026-10-01',bogotaTime:()=>'08:00',deskWeek:()=>'2026-09-28',offsetDay:()=>'2026-10-05',weekID:'2026-09-28',getAccounts:()=>[],getTrades:()=>[],universe:['USD'],sheet:()=>({}),getNote:()=>'',FormData:class{constructor(f){return Object.entries(f.body)}},store})
const lab=Function(src.replace(/async function io.*\n/,'async function io(k,a){if(a)store[k].push(...a);return store[k]}\n').replace(/return {mount,fromPair.*/,'return {manualLinks,manualIndex,feeds,activateKnown,liveLine,choose(id){diary=true;chosen=id},localReview,rapidGuard,parseCuts,dayEstimate,summaryFor,ledgerGroups,reconciliation,archiveRows,overviewLedger,allRows,orionDefaults,historical(){scope="Histórico";chosen="";diary=true},filtered,diaryPage,startDiary(){diary=true},stopDiary(){diary=false},accountMetrics,monitor,ingest,quick,submit,trades,risk,show(i){root={};view=i;draw();return root.innerHTML}}')+';return JPResearch')()
async function go(kind,body,id){return lab.submit({dataset:{form:kind},body,closest:()=>id?{dataset:{parent:id}}:null})}
;(async()=>{
for(let j=0;j<9;j++)assert(lab.show(j).length>400)
await go('macro',{code:'USD',h:24,asset:'EURUSD',start:p.start})
await go('plan',p)
let id=lab.trades()[0].id
await go('open',{entry:100,start:p.start,lots:.000025},id)
await go('event',{time:p.start,note:'Test'},id)
await go('close',{end:p.until,exit:120,gross:53,commission:2,swap:-1,spread:0},id)
assert.equal(lab.trades()[0].r,2)
await go('plan',p)
await go('miss',{reason:'test'},lab.trades()[1].id)
await go('import',{upload:{arrayBuffer:async()=>new TextEncoder().encode(data).buffer},offset:2,asset:'EURUSD',format:'Velas M5'})
for(let j=0;j<9;j++)assert(lab.show(j).length>400)

assert(lab.quick().includes('jp-paste'))
let fast={...p,side:'',entry:'100',risk:'25',state:'Ya ejecutada',ticket:'88'}
await go('quick',fast)
let z=lab.trades().at(-1)
assert.equal(z.status,'Abierta')
assert.equal(z.side,'buy')
assert.equal(z.stopPips,'100000.00')
await go('extra',{sweep:'Máximos',signal_SMT:'Sí'},z.id)
let csv='ticket,symbol,side,start,end,entry,exit,sl,tp,risk,pnl\n88,EURUSD,buy,2026-10-01 08:00,2026-10-01 08:10,100,120,90,120,25,48'
let upload={upload:{arrayBuffer:async()=>new TextEncoder().encode(csv).buffer},offset:-5,account:'test',asset:'EURUSD',format:'Cierres'}
await go('import',upload)
z=lab.trades().at(-1)
assert.equal(z.status,'Cerrada')
assert.equal(z.signal_SMT,'Sí')
assert.equal(z.r,1.92)
assert.equal(z.oneMin,0)
assert.equal(lab.trades().length,3)
await assert.rejects(()=>go('import',upload))
await go('quick',{...fast,sl:110,tp:80,ticket:'89'})
z=lab.trades().at(-1)
assert.equal(z.side,'sell')
await go('fastclose',{end:p.until,exit:110,pnl:'-25'},z.id)
assert.equal(lab.trades().at(-1).r,-1)
for(let j=0;j<9;j++)assert(lab.show(j).length>400)
const decode=require('../bridge-core.js')
const head='MD1\tTest\t888\tUSD\t5000\t5000\t5000\t1800000000\t120\t0\n'
const D='D\t112233445566778899\t201\t1790866800000\tEURUSDc\t0\t0\t1\t1.11\t1.10\t1.13\t0\t-2\t0\t0\tENTRY\n'
const P='P\t201\tEURUSDc\t1\t1.11\t1.10\t1.13\t0\t100\t1.11\n'
let f={account:'demo-x',scope:'Forward',data:decode(head+D+P+'END\t2')}
assert.equal(f.data.items[0].first.ticket,'112233445566778899')
assert.throws(()=>decode(head+D))
assert.equal(await lab.ingest(f),2)
assert.equal(await lab.ingest(f),0)
f.data=decode(head+D+P.replace('1.10','1.11')+'END\t2')
assert.equal(await lab.ingest(f),1)
const part='D\t3\t201\t1790867100000\tEURUSDc\t1\t1\t0.5\t1.12\t1.10\t1.13\t50\t-1\t0\t0\tEXIT\n'
f.data=decode(head+D+part+P.replace('USDc\t1\t','USDc\t0.5\t').replace('1.10','1.11')+'END\t3')
assert.equal(await lab.ingest(f),1)
f.data=decode(head+D+part+part.replace('D\t3','D\t4').replace('7100000','7400000')+'END\t3')
assert.equal(await lab.ingest(f),1)
assert.equal(await lab.ingest(f),0)
assert.equal(lab.trades().find(x=>x.account==='demo-x').pnl,96)
assert(lab.monitor().includes('Elegir archivos MT5'))
let clock=Date.parse('2026-12-28T20:00:00-05:00')
let mt={...f.data,stamp:clock,server:'WSFmarkets-Server',balance:4800.25,equity:4790,items:[{first:{time:'2026-12-28T13:34',kind:0},last:{time:'2026-12-28T13:35'}}]}
let rules={program:'Test',phase:'Evaluation',source:'test',measure:'Menor de ambas',mode:'Estático',initial:5000,max:8,daily:4700,reset:'2026-12-29T00:00'}
let v=lab.accountMetrics(mt,rules,clock)
assert.equal(v.total,190);assert.equal(v.daily,90);assert.equal(v.remaining,30)
assert.equal(v.deadline,'2027-01-27')
assert.equal(lab.accountMetrics(mt,{},clock).total,null)
assert.equal(lab.accountMetrics(mt,rules,clock+61000).total,null)
assert.equal(lab.accountMetrics(mt,{...rules,reset:'2026-12-28T20:00'},clock).daily,null)
assert.equal(lab.accountMetrics(mt,{...rules,mode:'Umbral del portal',floor:4800,expiry:'2026-12-28T20:10'},clock).total,-10)
assert.equal(lab.accountMetrics({...mt,server:'UnrelatedTestServer'}, {},clock).deadline,'')
assert.equal(lab.accountMetrics({...mt,items:[]},{},clock).remaining,null)
assert.equal(lab.accountMetrics(mt,{...rules,deadline:'2026-12-31'},clock).remaining,3)
console.log('OK · umbral estático, móvil, saldo desactualizado, reinicio y alertas')

lab.startDiary()
const countBefore=lab.trades(false).length
assert(lab.diaryPage().includes('Mi reflexión'))
await go('reflection',{note:'Mi reflexión de prueba',category:'Mantenimiento',stage:'Después'})
assert.equal(lab.trades(false).length,countBefore)
assert(lab.diaryPage().includes('Mi reflexión de prueba'))
assert(lab.trades(false).some(t=>t.category==='Mantenimiento'))
assert(!lab.filtered(lab.trades(false)).some(t=>t.category==='Mantenimiento'))
lab.stopDiary()
assert(lab.show(3).includes('Mi reflexión de prueba'))
console.log('OK diario compartido')
let other={...f,account:'Demo 2',data:{...f.data,key:'Test / 222'}}
assert.equal(await lab.ingest(other),1)
assert.equal(await lab.ingest(other),0)
assert.equal(lab.archiveRows().length,1)
assert(lab.overviewLedger().includes('Demo 2'))
lab.historical()
assert(lab.diaryPage().includes('Archivo MT5'))
assert(lab.diaryPage().includes('Revisar texto'))
await go('reflection',{note:'archivo',category:'Estrategia',stage:'Después'})
assert.equal(lab.archiveRows()[0].category,'Estrategia')
assert.equal(await lab.ingest(other,{position:'201',risk:100,sl:1.1,tp:1.13}),4)
assert.equal(lab.archiveRows().length,0)
assert(lab.allRows().find(t=>t.account==='Demo 2').history.some(x=>x.note==='archivo'))
assert.equal(lab.allRows().find(t=>t.account==='Demo 2').scope,'Histórico')
let imported={...other,account:'Test offline',data:{...f.data,key:'Test / 444'}}
let lock=Promise.resolve()
Object.defineProperty(global.navigator,'locks',{value:{request:(key,fn)=>{let r=lock.then(fn);lock=r.catch(()=>{});return r}}})
assert.deepEqual(await Promise.all([lab.ingest(imported),lab.ingest(imported)]),[1,0])
lab.stopDiary()
assert(lab.show(3).includes('Test offline'))
assert(lab.show(5).includes('Test offline'))
const rec=lab.archiveRows().find(x=>x.account==='Test offline')
lab.choose(rec.id)
assert(lab.diaryPage().includes('Documentar riesgo inicial'))
await go('reflection',{note:'check partial',discipline:'Sí',category:'Estrategia',feeling:'calma'})
await go('extra',{tf:'M5',signal_BOS:'Sí'})
let confirm={record:rec.id,risk:100,sl:1.1,tp:1.13,evidence:'test'}
await assert.rejects(()=>go('confirmArchive',{...confirm,sl:1.2}))
await assert.rejects(()=>go('confirmArchive',{...confirm,risk:0}))
await assert.rejects(()=>go('confirmArchive',{...confirm,evidence:''}))
await go('confirmArchive',confirm)
await assert.rejects(()=>go('confirmArchive',confirm))
assert.equal(await lab.ingest(imported),0)
let promoted=lab.allRows().filter(t=>t.account==='Test offline')
assert.equal(promoted.length,1)
let [position]=promoted
assert.equal(position.scope,'Histórico')
assert.equal(position.deals.length,3)
assert.equal(position.r,.96)
assert.equal(position.signal_BOS,'Sí')
assert.equal(position.rules,'Sí')
assert.equal(position.feeling,'calma')
assert.equal(position.category,'Estrategia')
assert(lab.diaryPage().includes('check partial'))
lab.stopDiary()
for(let j=0;j<9;j++)assert(lab.show(j).length>400)
const noLevels=txt=>txt.replaceAll('1.10','0').replaceAll('1.13','0').replaceAll('\t100\t','\t0\t')
const feed3={account:'No levels',scope:'Forward',data:decode(noLevels(head.replace('888','777')+D+P+'END\t2'))}
assert.equal(await lab.ingest(feed3),1)
assert.equal(await lab.ingest(feed3),0)
assert.equal(lab.allRows().find(t=>t.account==='No levels').status,'Por verificar')
feed3.data={...f.data,key:feed3.data.key}
assert.equal(await lab.ingest(feed3),1)
assert.equal(await lab.ingest(feed3),0)
let closed=lab.allRows().filter(t=>t.account==='No levels')
assert.equal(closed.length,1)
assert.equal(closed[0].scope,'Forward')
assert.equal(closed[0].r,undefined)
console.log('OK archivo sin terminal, nota, criterios, R, parciales, simultaneidad, apertura sin niveles y muestra')
global.decodeDeskMT5=decode
global.getAccounts=()=>[{name:'Auto'}]
global.localStorage={getItem:k=>k.startsWith('macrodesk.monitor')?JSON.stringify({account:'Auto',dest:'Forward',offset:120}):null}
const fileText=head.replace('888','999')+D+part+part.replace('D\t3','D\t4').replace('7100000','7400000')+'END\t3'
const auto={account:'Auto',handle:{getFile:async()=>({text:async()=>fileText})}}
lab.feeds.set('Test / 999',auto)
assert((await lab.activateKnown()).includes('reactivadas · 1'))
assert(auto.active)
assert((await lab.activateKnown()).includes('reactivadas · 0'))
assert.equal(lab.allRows().filter(t=>t.account==='Auto').length,1)
assert.equal(lab.allRows().find(t=>t.account==='Auto').scope,'Histórico')
lab.feeds.clear()
delete global.localStorage
console.log('OK reanudar identidad conocida, importación sin repetición')
const sampleManual={id:'A',accountsUsed:[2],date:'2026-11-23',side:'buy',asset:'EUR/USD',entryPrice:1.12,exitPrice:1.13}
global.getAccounts=()=>[{id:2,name:'demo-x'}]
global.getTrades=()=>[sampleManual]
let base={account:'demo-x',mtKey:'Demo / 222#12',asset:'EURUSDC',side:'buy',entry:1.12,exit:1.13,start:'2026-11-23T09:30'}
assert(lab.manualLinks(base)[0].linked&&lab.manualLinks(base)[0].prices)
assert(!lab.manualLinks({...base,account:'other'})[0].linked)
assert(!lab.manualLinks({...base,entry:1.14})[0].prices)
assert(!lab.manualLinks({...base,side:'sell'}).length)
assert(!lab.manualLinks({...base,start:'2026-11-24T09:30'}).length)
assert(!lab.manualLinks({...base,asset:'AUDUSD'}).length)
assert.equal(lab.manualLinks({...base,start:'2026-11-22T09:30',end:'2026-11-23T11:40'})[0].dateBasis,'Cierre')
assert.equal(lab.manualLinks({...base,end:'2026-11-23T11:40'}).length,1)
assert(lab.manualIndex().includes('Cruce con el archivo manual'))
global.getTrades=()=>[]
console.log('OK comparación manual sin combinar cuentas, precios, fechas o direcciones')
let d1={server:'OGMInternational-Server',currency:'USD'}
assert.equal(lab.orionDefaults(d1,'25K NEW').phase,'3')
assert.equal(lab.orionDefaults(d1,'25k OLD').max,5)
assert.equal(lab.orionDefaults(d1,'10K SWING 1').max,10)
assert.deepEqual(lab.orionDefaults(d1,'5K WSF'),{})
let ws=lab.orionDefaults({server:'WSFmarkets-Server',currency:'USD'},'5K WSF')
assert.equal(ws.max,6)
let output={}
await lab.localReview('moví el stop',output)
assert(output.textContent.includes('BOS'))
global.LanguageModel={availability:async()=>'available',create:async()=>({prompt:async()=> 'prueba local',destroy(){}})}
await lab.localReview('moví el stop',output)
assert(output.textContent.includes('prueba local'))
assert(lab.rapidGuard({positions:[{sl:0,asset:'GBPUSD'}]},ws,{stale:false})[0].includes('sin SL'))
assert.equal(lab.rapidGuard({positions:[{sl:0,asset:'GBPUSD'}]},ws,{stale:true}).length,0)

assert.equal(ws.pctDaily,4)
const groups=lab.ledgerGroups()
assert(groups.length>=2)
assert(lab.reconciliation(groups).includes('Conciliación'))
let line='Demo 2|2026-09-30|4800.25|4800.25|4700|2026-09-30T17:00'
assert.equal(lab.parseCuts(groups,line).size,1)
assert.throws(()=>lab.parseCuts(groups,line+'\n'+line))
assert.throws(()=>lab.parseCuts(groups,line.replace('4800','x')))
let time=Date.parse('2026-10-01T18:00Z')
let frame={...d1,stamp:time,balance:9900,items:[{valid:true,first:{time:'2026-09-29T12:30'},last:{time:'2026-09-29T15:30'}},{valid:true,first:{time:'2026-10-01T01:00'},last:{time:'2026-10-01T01:30'},pnl:-100}]}
assert.equal(lab.dayEstimate(frame,{pctDaily:5},time),9500)
frame.items[0].pos={}
assert.equal(lab.dayEstimate(frame,{pctDaily:5},time),null)
console.log('OK archivo, métricas, promoción, notas y Orion')
console.log('OK MT5 · identidad, parcial, niveles, cierre, costos, idempotencia')

console.log('OK: registro rápido, ampliación, M5, MT5, duplicados, cierre y vistas')
})()
