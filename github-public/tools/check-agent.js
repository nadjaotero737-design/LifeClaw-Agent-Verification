'use strict'
// A local one-shot, no outbound channel. Use the job id for the exact run.
const {runtime,write}=require('./runtime')
const r=runtime('local')
function call(args){
  const c=r.call(['cron',...args,'--json'])
  if(c.status!==0)throw Error((c.stderr||'').split('\n').filter(l=>!/token|key|auth|secret/i.test(l)).join(' ').slice(-190)||'Command failed')
  return JSON.parse(c.stdout)
}
async function check(){
  const job=call(['add','--name','LifeClaw test calendar check','--at',new Date(Date.now()+22000).toISOString(),
    '--session','isolated','--no-deliver','--message','Use only the LifeClaw MCP tool lifeclaw__check_upcoming once with {}. Return only number of upcoming events and groups. No changes.'])
  const id=job.id||job.job?.id
  if(!id)throw Error('Missing id, inspect local job history before creating any more jobs')
  const result={id,scheduled:job.schedule,at:new Date(),delivery:job.delivery?.mode}
  write('cron',result)
  console.log(result)
  for(let i=0;i<9;i++){
    await new Promise(resolve=>setTimeout(resolve,i===0?30000:12000))
    const runs=call(['runs','--id',id,'--limit','1'])
    const row=runs.entries?.[0]
    if(row){
      for(const k of ['ts','jobId','action','status','durationMs','deliveryStatus','model','provider','usage'])result[k]=row[k]
      const s=require('../lifeclaw/store').open()
      result.receipts=s.read('test').agentChecks?.filter(x=>Date.parse(x.at)>=+result.at)
      s.close()
      write('cron',result)
      console.log(result)
      return
    }
  }
  throw Error('Run not yet observed')
}
check().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1})
