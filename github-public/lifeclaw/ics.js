'use strict'
const R=require('./recommend'),L=require('./engine')
const stamp=t=>new Date(t).toISOString().replaceAll(/[-:]/g,'').slice(0,15)+'Z'
const escape=s=>String(s).replaceAll('\\','\\\\').replaceAll(/[;\,]/g,m=>'\\'+m).replaceAll(/[\n\r]/g,' ')
function calendar(db){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LifeClaw//Test Calendar//EN']
  for(const e of db.events.filter(x=>['confirmed','deadline'].includes(x.state))){
    const kind=e.state==='deadline'?'VTODO':'VEVENT'
    lines.push('BEGIN:'+kind,'UID:'+(e.importUid?escape(e.importUid):e.externalId+'@lifeclaw.test'),'SEQUENCE:'+(e.importSequence??e.version),'DTSTAMP:'+stamp(e.latest),'SUMMARY:'+escape(e.title||e.topic))
    if(kind==='VTODO') lines.push(e.start?'DUE:'+stamp(R.start(e)):'DUE;VALUE=DATE:'+e.day.replaceAll('-',''))
    else {
      lines.push('DTSTART:'+stamp(R.start(e)))
      if(e.end) lines.push('DTEND:'+stamp(R.end(e)))
      if(e.place) lines.push('LOCATION:'+escape(e.place))
    }
    lines.push('END:'+kind)
  }
  for(const p of (db.prep||[]).filter(p=>p.status==='active'&&p.kind==='slot')){
    lines.push('BEGIN:VEVENT','UID:'+p.key+'@lifeclaw.test','DTSTAMP:'+stamp(Date.now()),'SUMMARY:'+p.code,
      'DTSTART:'+stamp(p.at),'DTEND:'+stamp(p.at+p.duration*60000),'END:VEVENT')
  }
  return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n')
}
function fold(line){
  let bytes=0,out=''
  for(const char of line){
    const len=Buffer.byteLength(char)
    if(bytes+len>75){out+='\r\n ';bytes=1}
    bytes+=len
    out+=char
  }
  return out
}
function readStamp(prop,zone){
  if(!prop)throw Error('missing date')
  const m=prop.value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/)
  if(!m)throw Error('date')
  const day=m[1]+'-'+m[2]+'-'+m[3]
  if(L.add(day,0)!==day)throw Error('date')
  if(!m[4])return {day,time:null}
  const time=m[4]+':'+m[5]
  if(m[6]!=='00'||m[7]&&prop.zone)throw Error('precision or zone')
  const at=L.instant(day,time,m[7]?'UTC':prop.zone||zone)
  if(at===null)throw Error('DST')
  const wall=L.local(at,zone)
  if(L.instant(wall.slice(0,10),wall.slice(11),zone)!==at)throw Error('ambiguous wall time')
  return {day:wall.slice(0,10),time:wall.slice(11)}
}
function readComponents(input){
  if(typeof input!=='string'||input.length>230000||!/^BEGIN:VCALENDAR\r?\n/i.test(input)||!/END:VCALENDAR\s*$/i.test(input))throw Error('invalid calendar')
  const list=[]
  let row
  for(const line of input.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)){
    const index=line.indexOf(':')
    if(index<0)continue
    const [name,...args]=line.slice(0,index).split(';'),k=name.toUpperCase(),v=line.slice(index+1)
    if(k==='METHOD'&&!['PUBLISH','CANCEL'].includes(v.toUpperCase()))throw Error('invitation')
    if(k==='BEGIN'&&['VEVENT','VTODO'].includes(v)){
      if(row)throw Error('nested')
      row={type:v,fields:Object.create(null)}
    }else if(row&&k==='END'&&v===row.type){list.push(row);row=null}
    else if(row){
      if(['BEGIN','RRULE','RDATE','EXDATE','RECURRENCE-ID','DURATION','ATTENDEE','ATTACH','URL'].includes(k))row.unsupported=true
      if(!['UID','SUMMARY','LOCATION','DTSTART','DTEND','STATUS','SEQUENCE','DUE','DTSTAMP'].includes(k))continue
      if(row.fields[k])row.unsupported=true
      const zone=args.find(a=>/^TZID=/i.test(a))?.slice(5).replace(/^"|"$/g,'')
      row.fields[k]={zone,value:v.replace(/\\([\\;,])/g,'$1').replace(/\\n/gi,' ')}
    }
  }
  if(row||list.length>500||!list.length)throw Error('incomplete calendar')
  return list
}
function importCalendar(db,text,now){
  if(db.sources.calendar?.paused)return {skip:'denied'}
  const result={created:0,updated:0,cancelled:0,duplicate:0,conflict:0,unsupported:0}
  const at=new Date(now).toISOString()
  for(const component of readComponents(text)){
    const f=component.fields,uid=f.UID?.value,seq=Number(f.SEQUENCE?.value??0)
    if(component.unsupported||!uid||uid.length>200||!Number.isSafeInteger(seq)||seq<0){result.unsupported++;continue}
    if(uid.endsWith('@lifeclaw.test')&&(
      db.events.some(e=>!e.importUid&&uid===e.externalId+'@lifeclaw.test')||
      db.prep?.some(p=>uid===p.key+'@lifeclaw.test'))){
      result.duplicate++
      continue
    }
    const previous=db.events.find(e=>e.importUid===uid)
    const snapshot=JSON.stringify(f)
    if(previous&&seq<=previous.importSequence){
      if(previous.importSnapshot===snapshot||seq===previous.importSequence&&f.SUMMARY?.value===previous.title&&
         f.DTSTAMP?.value===stamp(previous.latest)&&!f.STATUS&&
         (previous.state==='confirmed'?f.DTSTART?.value===stamp(R.start(previous))&&(!previous.end&&!f.DTEND||previous.end&&f.DTEND?.value===stamp(R.end(previous))):
          previous.state==='deadline'&&f.DUE?.value===(previous.start?stamp(R.start(previous)):previous.day.replaceAll('-','')))&&
          (f.LOCATION?.value||null)===previous.place)result.duplicate++
      else result.conflict++
      continue
    }
    if(previous&&(previous.locked||previous.version!==previous.importVersion||previous.state==='cancelled')){
      result.conflict++;continue
    }
    const status=f.STATUS?.value,task=component.type==='VTODO',cancelled=status==='CANCELLED'
    if(cancelled&&!previous){result.unsupported++;continue}
    if(!cancelled&&status&&!(task?['NEEDS-ACTION','COMPLETED']:['CONFIRMED','TENTATIVE']).includes(status)){result.unsupported++;continue}
    const title=f.SUMMARY?.value||previous?.title
    if(!title||title.length>160){result.unsupported++;continue}
    const zone='Europe/Paris'
    let next={...previous}
    if(!cancelled){
      let from,to
      try{
        from=readStamp(task?f.DUE:f.DTSTART,zone)
        to=!task&&f.DTEND?readStamp(f.DTEND,zone):null
        if(!task&&(!from.time||to&&(to.day!==from.day||!to.time||to.time<=from.time)))throw Error('range')
      }catch{result.unsupported++;continue}
      const pending=status==='TENTATIVE'
      const topic=L.subject(title)||'appointment'
      next={...next,title,topic,day:from.day,start:from.time,end:to?.time||null,zone,
        state:pending?'pending':task?status==='COMPLETED'?'done':'deadline':'confirmed',
        kind:task?'deadline':'event',place:f.LOCATION?.value||null,when:'start',person:null,
        issues:pending?['agreement']:[],intent:!pending,scores:{record:pending?0.35:1,link:1},refs:[],threads:[]}
    }else next.state='cancelled'
    const evidence={source:'calendar',speaker:'me',id:uid,text:title,at}
    Object.assign(next,{latest:now,importUid:uid,importSequence:seq,importSnapshot:snapshot,importVersion:(previous?.version||0)+1,
      evidence:[...(previous?.evidence||[]),evidence]})
    L.save(db,previous,next,cancelled?'ics-cancel':previous?'ics-update':'ics-import',at)
    if(cancelled)result.cancelled++
    else if(previous)result.updated++
    else result.created++
  }
  db.sync={at,mode:'file',...result}
  db.rev++
  return result
}
module.exports={calendar,importCalendar}
