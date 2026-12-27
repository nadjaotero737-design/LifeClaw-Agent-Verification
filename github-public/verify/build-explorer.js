'use strict'
// Build from the same artifacts the independent reviewer uses. No network or third party dependencies.
const fs=require('node:fs'),path=require('node:path')
const {checkRuns,checkController}=require('./audit')
const {entry}=require('./schedule'),{load}=require('./design')
const pack=path.resolve(process.argv[2]||'..')
const read=name=>JSON.parse(fs.readFileSync(path.join(pack,'evidence',name+'.json')))
const runs=read('runs'),controller=read('controller'),screens=read('screens'),probes=read('probes')
const summary=checkRuns(runs,true)
checkController(controller)
const turns=runs.flatMap(r=>r.turns.map((t,i)=>({...t,spec:entry(r.index).rows[i],cohort:r.cohort,delivery:r.delivery[i]})))
for(const shot of screens){
  const img=fs.readFileSync(path.join(pack,'dev-upload','sentry',shot.name+'.png'))
  if(require('node:crypto').createHash('sha256').update(img).digest('hex')!==shot.sha256)throw Error('capture hash')
  shot.src='data:image/png;base64,'+img.toString('base64')
}
const data={turns,controller,screens,summary,probes,chosen:load().chosen,
  hash:fs.readFileSync(path.join(__dirname,'frozen.json.sha256'),'utf8').trim()}
const page=fs.readFileSync(path.join(__dirname,'explorer.html'),'utf8').replace('/*PAYLOAD*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
fs.writeFileSync(path.join(pack,'Evidence-Explorer.html'),page)
console.log('Explorer',turns.length,'turns',screens.length,'captures')
