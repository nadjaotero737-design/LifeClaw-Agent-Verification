'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
function entry(index){
  if(!Number.isInteger(index)||index< -1||index>31)throw Error('schedule index')
  if(index>=30){
    const p=path.join(__dirname,'repair.json'),b=fs.readFileSync(p)
    if(crypto.createHash('sha256').update(b).digest('hex')!==fs.readFileSync(p+'.sha256','utf8').trim())throw Error('repair hash')
    return JSON.parse(b).schedule[index-30]
  }
  const plan=require('./design').load()
  if(index===-1)return {...plan.schedule[0],type:'pilot',rows:plan.schedule[0].rows.slice(0,1)}
  if(index<20)return plan.schedule[require('./recovery.json').replacement[index]??require('./amendment.json').replacement[index]??index]
  const file=path.join(__dirname,'extension.json'),raw=fs.readFileSync(file)
  if(crypto.createHash('sha256').update(raw).digest('hex')!==fs.readFileSync(file+'.sha256','utf8').trim())throw Error('extension hash')
  return JSON.parse(raw).schedule[index-20]
}
function cohort(i){
  if(i<0)return 'pilot'
  if(i<3)return 'calibration'
  if(i===4)return 'interrupted'
  if(require('./recovery.json').primary.includes(i))return 'primary'
  return entry(i).type
}
module.exports={entry,cohort}