const fs=require('fs'),assert=require('assert')
let src=fs.readFileSync('journal.js','utf8')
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
const lab=Function(src.replace(/async function io.*\n/,'async function io(k,a){if(a)store[k].push(...a);return store[k]}\n').replace(/return {mount,fromPair.*/,'return {accountMetrics,monitor,ingest,quick,submit,trades,risk,show(i){root={};view=i;draw();return root.innerHTML}}')+';return JPResearch')()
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
const decode=require('./bridge-core.js')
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
let mt={...f.data,stamp:clock,server:'WSFmarkets-Server',balance:4795.47,equity:4790,items:[{first:{time:'2026-12-28T16:12',kind:0},last:{time:'2026-12-28T16:13'}}]}
let rules={program:'Test',phase:'Evaluation',source:'test',measure:'Menor de ambas',mode:'Estático',initial:5000,max:8,daily:4700,reset:'2026-12-29T00:00'}
let v=lab.accountMetrics(mt,rules,clock)
assert.equal(v.total,190);assert.equal(v.daily,90);assert.equal(v.remaining,30)
assert.equal(v.deadline,'2027-01-27')
assert.equal(lab.accountMetrics(mt,{},clock).total,null)
assert.equal(lab.accountMetrics(mt,rules,clock+61000).total,null)
assert.equal(lab.accountMetrics(mt,{...rules,reset:'2026-12-28T20:00'},clock).daily,null)
assert.equal(lab.accountMetrics(mt,{...rules,mode:'Umbral del portal',floor:4800,expiry:'2026-12-28T20:10'},clock).total,-10)
assert.equal(lab.accountMetrics({...mt,server:'Pepperstone'}, {},clock).deadline,'')
assert.equal(lab.accountMetrics({...mt,items:[]},{},clock).remaining,null)
assert.equal(lab.accountMetrics(mt,{...rules,deadline:'2026-12-31'},clock).remaining,3)
console.log('OK · umbral estático, móvil, saldo desactualizado, reinicio y alertas')

console.log('OK MT5 · identidad, parcial, niveles, cierre, costos, idempotencia')

console.log('OK: registro rápido, ampliación, M5, MT5, duplicados, cierre y vistas')
})()
