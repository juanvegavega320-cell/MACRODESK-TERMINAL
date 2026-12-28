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
Object.assign(global,{document:{},indexedDB:{open:()=>({})},escapeHtml:String,bogotaDate:()=>'2026-10-01',bogotaTime:()=>'08:00',deskWeek:()=>'2026-09-28',offsetDay:()=>'2026-10-05',weekID:'2026-09-28',getAccounts:()=>[],getTrades:()=>[],universe:['USD'],sheet:()=>({}),getNote:()=>'',FormData:class{constructor(f){return Object.entries(f.body)}},store})
const lab=Function(src.replace(/async function io.*\n/,'async function io(k,a){if(a)store[k].push(...a);return store[k]}\n').replace('return {mount}','return {submit,trades,risk,show(i){root={};view=i;draw();return root.innerHTML}}')+';return JPResearch')()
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
console.log('OK · 9 vistas, flujo completo, importación, riesgo y simulaciones')
})()
