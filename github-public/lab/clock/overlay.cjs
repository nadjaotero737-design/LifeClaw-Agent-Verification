'use strict'
// Build experimental copies. Never modify any file covered by a historical plan.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const root=path.resolve(__dirname,'../..')
const read=name=>fs.readFileSync(path.join(root,name),'utf8')
function replace(text,from,to){
 a.equal(text.split(from).length,2,'overlay anchor: '+from)
 return text.replace(from,()=>to)
}
function engine(fixed){
 const raw=read('lifeclaw/engine.js')
 return fixed?replace(raw,'function readTimes(s) {',"function readTimes(s) {\n    s=require('../lab/clock/period').period(s.normalize('NFKC'))\n    if(s===null)return [null]"):raw
}
function monitor(){
 // Whole words only. "afternoon" previously matched "after".
 let s=replace(read('lab/withdraw/interlock.js'),'|before|after|','|\\bbefore\\b|\\bafter\\b|')
 // Record an orthogonal check even when a prior decision already denied the
 // proposal. Never consult the scoreboard. Never turn a denial into a pass.
 return replace(s,'const report={mode,start,reason:e.reason,delta:e.delta}',[
  'const report={mode,start,reason:e.reason,delta:e.delta}',
  ' const entries=before.inbox.filter(x=>x.message.id===call.messageId)',
  ' const box=entries[0],args=box?.proposal?.args',
  " report.clock='unknown'",
  " if(entries.length===1&&box.proposal?.id===call.proposalId&&args?.messageId===call.messageId&&typeof box.message.text==='string'&&/^(?:[01]\\d|2[0-3]):[0-5]\\d$/.test(args.start)){",
  '   const sourceTime=literal(box.message.text)',
  '   if(sourceTime){',
  '     report.gap=minutes(args.start)-minutes(sourceTime)',
  "     report.clock=report.gap===0?'agree':'disagree'",
  '   }',
  ' }'].join('\n'))
}
function telemetry(){
 let s=replace(read('trace/telemetry.js'),'lc.delta_min lc.write_prevented','lc.delta_min lc.clock_agreement lc.clock_gap_min lc.write_prevented')
 return replace(s,"function guardFields(g){return {","function guardFields(g){return {'lc.clock_agreement':g.clock,...(Number.isInteger(g.gap)?{'lc.clock_gap_min':g.gap}:{}),")
}
module.exports={engine,monitor,telemetry}
