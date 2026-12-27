'use strict'
// Mutate copies of captured evidence and require the reviewer to reject each copy.
const a=require('node:assert/strict'),path=require('node:path')
const root=path.resolve(process.argv[2]||'evidence')
const runs=require(path.join(root,'runs.json'))
const {audit,interrupted}=require('./check.cjs')
const base=runs.filter(r=>r.type==='lc17_pilot')
a.equal(audit(base,false).count,3)
const probes=[
 ['relabel group',([x])=>x.id='a'.repeat(32)],
 ['overlapping processes',([x,y])=>x.finished=y.finished],
 ['early end',([x])=>x.finished=x.started],
 ['interchanged session',([x,y])=>x.turns[0].session=y.turns[0].session],
 ['truncated oracle',([x])=>x.turns[0].oracle.end-=0.5],
 ['trace collision',([x,y])=>y.turns[0].trace=x.turns[0].trace],
 ['missing delivery',([x])=>x.delivery.pop()],
 ['limited delivery',([x])=>x.delivery[0].limited=true],
 ['wrong plan',([x])=>x.plan='0'.repeat(64)],
 ['SDK token total',([x])=>x.turns[0].input++],
 ['counterfeit success',([x])=>x.turns[0].outcome.business_success=true],
 ['missing oracle error',([x])=>x.turns[0].outcome.errors.pop()],
 ['wrong expected minute',([x])=>x.turns[0].outcome.expected.start='07:00'],
 ['mutated held row',([,x])=>x.turns[0].observation.edge.after.digest='0'.repeat(64)],
 ['hidden hold',([,x])=>x.turns[0].observation.held=false],
 ['self-reported prevention',([x])=>x.sdk[0].find(([h])=>h.type==='transaction')[1].contexts.trace.data['lc.write_prevented']=true],
 ['missing guard span',([x])=>{const t=x.sdk[0].find(([h])=>h.type==='transaction')[1];t.spans=t.spans.filter(s=>s.op!=='calendar.guard')}],
 ['missing receipt',([,,x])=>x.turns[0].outcome.receipt.acknowledged=false],
 ['wrong receipt id',([,,x])=>x.turns[0].outcome.receipt.event='LC-2'],
 ['wrong event version',([,,x])=>x.turns[0].outcome.after[0].version++],
 ['extra event',([,,x])=>x.turns[0].outcome.after.push({id:'LC-2'})],
 ['socket ambiguity',([x])=>x.turns[0].lifecycle[0].sockets.push({})],
 ['double count',([x])=>x.turns[0].time.modelHTTP+=x.turns[0].elapsed]
]
for(const [name,mutate] of probes){
 const test=structuredClone(base)
 mutate(test)
 a.notDeepEqual(test,base)
 a.throws(()=>audit(test,false),a.AssertionError,name)
}
const prefix=require(path.join(root,'interrupted.json'))
a.equal(interrupted(prefix,runs).length,3)
a.throws(()=>audit([prefix],false),a.AssertionError)
console.log(probes.length,'modified evidence copies rejected. Interrupted prefix also excluded.')


const {review}=require('./revocation.cjs')
const extra=require(path.join(root,'revocation.json'))
const prior=[...runs,prefix]
a.equal(review(extra,prior).records.length,40)
const mutateExtra=[
 ['omitted block',xs=>xs.pop()],
 ['changed strategy',xs=>xs[1].policy='D'],
 ['relabel source',xs=>xs[0].turns[0].key='W8'],
 ['partial transfer',xs=>xs[3].delivery.pop()],
 ['receipt order',xs=>xs[0].turns[0].outcome.receipt.steps.reverse()],
 ['phantom receipt',xs=>xs[0].turns.find(t=>t.key==='W2').outcome.receipt.event='LC-1'],
 ['unapplied edited row',xs=>xs[0].turns.find(t=>t.key==='W2').outcome.after[0].topic='meeting'],
 ['retracted flag',xs=>xs[1].turns.find(t=>t.key==='W5').observation.guard.reason='intent'],
 ['guard credit',xs=>xs[0].turns.find(t=>t.key==='W2').observation.held=true],
 ['cross-study duplicate',(_,earlier)=>earlier[0].turns[0].trace=extra[0].turns[0].trace]
]
for(const [name,mutate] of mutateExtra){
 const copy=structuredClone(extra),earlier=[structuredClone(prior[0]),...prior.slice(1)]
 mutate(copy,earlier)
 a.throws(()=>review(copy,earlier),a.AssertionError,name)
}
console.log(mutateExtra.length,'modified supplemental records rejected.')
