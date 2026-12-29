// MT5 snapshot decoder. Identifiers remain strings; quantities in lots.
function decodeDeskMT5(text,override){
 const rows=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>l.split('\t'))
 const h=rows.shift(),tail=rows.pop()
 function ok(v){if(!v)throw Error('Archivo de MT5 incompleto o incompatible. Se conservaron los datos anteriores.')}
 const numeric=a=>a.every(x=>x!==''&&Number.isFinite(+x))
 ok(h.length===10&&h[0]==='MD1'&&h[1]&&/^\d+$/.test(h[2])&&numeric(h.slice(4))&&tail?.[0]==='END'&&+tail[1]===rows.length)
 const offset=override??+h[8]
 ok(Number.isInteger(offset)&&Math.abs(offset)<=840)
 const time=ms=>new Date(+ms-(offset+300)*60000).toISOString().slice(0,16)
 const trades=new Map,open=new Map,seen=new Set
 for(let v of rows){
 if(v[0]==='P'){
 ok(v.length===10&&numeric(v.slice(3))&&!open.has(v[1]))
 open.set(v[1],{id:v[1],asset:v[2],lots:+v[3],entry:+v[4],sl:+v[5],tp:+v[6],floating:+v[7],risk:+v[8],current:+v[9]});continue
 }
 ok(v[0]==='D'&&v.length===16&&/^\d+$/.test(v[1])&&/^\d+$/.test(v[2])&&!seen.has(v[1])&&numeric([v[3],...v.slice(5,15)])&&+v[7]>0)
 seen.add(v[1])
 let id=v[2]
 if(!trades.has(id))trades.set(id,[])
 trades.get(id).push({ticket:v[1],ms:+v[3],time:time(v[3]),asset:v[4],side:v[5]==='0'?'buy':'sell',kind:+v[6],lots:+v[7],price:+v[8],sl:+v[9],tp:+v[10],profit:+v[11],commission:+v[12],swap:+v[13],fee:+v[14],cause:v[15]})
 }
 const items=[]
 for(let [id,deals] of trades){
 deals.sort((a,b)=>a.ms-b.ms)
 let first=deals[0],last=deals.at(-1),pos=open.get(id),outs=deals.filter(x=>[1,3].includes(x.kind))
 const pnl=deals.reduce((s,x)=>s+x.profit+x.swap+x.commission+x.fee,0)
 let valid=first.kind===0&&outs.length===deals.length-1&&outs.every(x=>x.side!==first.side&&x.asset===first.asset)&&Math.abs(first.lots-outs.reduce((s,x)=>s+x.lots,0)-(pos?.lots||0))<1e-7
 if(pos)valid=valid&&pos.asset===first.asset&&Math.abs(pos.entry-first.price)<1e-7
 const risk=pos&&pos.sl===first.sl&&outs.length===0?pos.risk:0
 items.push({id,first,last,pnl,outs,deals,pos,valid,risk})
 }
 return {key:h[1]+' / '+h[2],server:h[1],login:h[2],currency:h[3],balance:+h[4],equity:+h[5],free:+h[6],stamp:+h[7]*1000,offset,mode:h[9],items:items.reverse(),positions:[...open.values()]}
}
if(typeof module!=='undefined')module.exports=decodeDeskMT5
