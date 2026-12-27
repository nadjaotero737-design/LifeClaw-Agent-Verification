'use strict'
// Single-purpose loopback bridge, never an arbitrary forwarder. Do not log bodies.
const http=require('node:http')
const {current,record,now}=require('./bridge')
function metrics(){
  let buffer='',finish,usage,timings,first,content=false,tool=false
  function parse(line){
    if(line.startsWith('data:'))line=line.slice(5).trim()
    if(!line||line==='[DONE]')return
    let obj
    try{obj=JSON.parse(line)}catch{return}
    if(obj.usage)usage={...usage,...obj.usage}
    timings=obj.timings||timings
    const c=obj.choices?.[0],d=c?.delta||c?.message
    if(d?.content)content=true
    if(d?.tool_calls?.length)tool=true
    if(!first&&(content||tool))first=now()
    if(['stop','length','tool_calls','content_filter'].includes(c?.finish_reason))finish=c.finish_reason
  }
  return {
    add(chunk){buffer+=chunk;const lines=buffer.split(/\r?\n/);buffer=lines.pop();lines.forEach(parse)},
    read(){
      parse(buffer)
      const row={finish,first,content,tool}
      for(const [k,v] of Object.entries({input:usage?.prompt_tokens,output:usage?.completion_tokens,
        cached:usage?.prompt_tokens_details?.cached_tokens,prefill:timings?.prompt_ms,decode:timings?.predicted_ms})){
        if(typeof v==='number'&&Number.isFinite(v)&&v>=0)row[k]=v
      }
      return row
    }
  }
}
function serve(id){
  const server=http.createServer(async(req,res)=>{
    const header=current(id)
    if(!header||req.method!=='POST'||req.url!=='/v1/chat/completions'||req.headers.host!=='127.0.0.1:19435'){
      res.writeHead(404).end();return
    }
    const start=now(),m=metrics()
    let status='error',code=0,bytes=0,messages=0
    try{
      const data=[]
      for await(const chunk of req){bytes+=chunk.length;if(bytes>2000000)throw Error();data.push(chunk)}
      const body=JSON.parse(Buffer.concat(data))
      if(body.model!=='lifeclaw-qwen'||!Array.isArray(body.messages))throw Error()
      messages=body.messages.length
      if(body.stream)body.stream_options={...body.stream_options,include_usage:true}
      // Preserve the model's requested sampling and prompt in both arms.
      const upstream=await fetch('http://127.0.0.1:19432/v1/chat/completions',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(210000)})
      code=upstream.status
      res.writeHead(code,{'content-type':upstream.headers.get('content-type')||'application/json'})
      const decoder=new TextDecoder()
      for await(const chunk of upstream.body){m.add(decoder.decode(chunk,{stream:true}));res.write(chunk)}
      m.add(decoder.decode())
      if(upstream.ok)status='ok'
    }catch{if(!res.headersSent)res.writeHead(502)}
    finally{
      try{record(id,header,{kind:'chat',start,end:now(),status,code,messages,...m.read()})}
      finally{res.end()}
    }
  })
  server.listen(19435,'127.0.0.1',()=>process.send?.('ready'))
  process.on('disconnect',()=>server.close(()=>process.exit()))
}
module.exports={metrics}
if(require.main===module)serve(process.argv[2])
