'use strict'
const $=q=>document.querySelector(q)
const app=$('#app'),modal=$('#modal')
let lang='en',calendar=globalThis.location?.search&&new URLSearchParams(location.search).get('mode')==='agent'?'test':'demo',page='today',mode='day',date='',data,timer,opened=new Set(),first=true
const t=(en)=>en
const escapeHTML=x=>String(x??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';')
const esc=escapeHTML
const words={
  task:'Task',checklist:'Checklist','semantic proposal':'Model suggestion',start:'Start',depart:'Departure',meal:'Meal',
  today:'Today',calendar:'Calendar',recommendations:'Suggestions',review:'To confirm',tasks:'Tasks',habits:'Habits',appointment:'Appointment',history:'Activity',privacy:'Data sources',
  trip:'Trip',ride:'Bike ride',school:'Travel to school',meeting:'Meeting',circuit:'Send circuit diagram to Vini',resume:'Update résumé',dinner:'Dinner',departure:'Departure',exam:'Exam',sleep:'Sleep',workout:'Workout',laundry:'Laundry',breakfast:'Breakfast',lunch:'Pack lunch or buy food early',leave:'Leave for the station',pack:'Pack your bag',tickets:'Check ticket & ID',charger:'Pack chargers',layers:'Check weather & clothing',arrival:'Check onward transport',helmet:'Check helmet and lights',schoolBag:'Pack your school bag',weather:'Weather may affect your ride',suspended:'Service suspended',possible:'Possible disruption',noWeather:'Weather unavailable',noTransit:'Service status unknown',agenda:'Check meeting agenda',booking:'Check reservation',route:'Check journey time & buffer',overlap:'Review a schedule conflict',
  plan:'Rule-based plan',habit:'Flexible',confirmed:'Confirmed',locked:'Locked',actual:'Observed',deadline:'Due',now:'Ask now',digest:'Digest',context:'Listening',wait:'Waiting',pending:'Needs review',
  date:'Which day?',time:'What time, AM or PM?',agreement:'Is it agreed?',intent:'Do you want to attend?',topic:'Which activity?',link:'Which event?',zone:'Check time zone or DST',end:'Check end time',alternatives:'Which option?',authority:'Who can change this?',
  accepted:'Accepted',partial:'Partly accepted',waiting:'Waiting',suggest:'Ready to plan',done:'Done',ignore:'Ignore',undo:'Undo',cancel:'Cancel event',lock:'Lock',confirm:'Confirm',edit:'Edit',details:'Evidence',off:'Muted',reserve:'Reserved',candidate:'Candidate',observe:'Observing',changed:'Shift detected',auto:'Automatic',moved:'Moved',merged:'Merged',conflict:'Conflict',unknown:'Unknown',cancelled:'Cancelled',ignored:'Ignored',declined:'Declined',slot:'Time block',todo:'Task',check:'Checklist',reminder:'Reminder',alternative:'Alternative',adjust:'Time change',none:'No busy time',
  manual:'Manual',chat:'Chat',mail:'Email',file:'File',phone:'Phone',openclaw:['OpenClaw','OpenClaw'],me:'Me',other:'Other',organizer:'Organizer',blocked:'Blocked untrusted instruction',negative:'Negative reply · no change',uncertain:'Unclear instruction. No change.','time-mismatch':'Date or time does not match. No change.','ambiguous-target':'Select a specific event. No change.',unlinked:'Event not identified. No change.',denied:'Source paused',version:'Changed elsewhere. Refreshed.',expired:'Past or expired',coordination:'Coordinate with others first',duplicate:'Already processed',stale:'Older evidence ignored'
}
const w=k=>Object.hasOwn(words,k)?words[k]:esc(k)
const paths={today:'M3 10 12 3l9 7v11h-7v-7h-4v7H3z',calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',recommendations:'m10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4z M19 2v6 M16 5h6',review:'M4 4h16v13H9l-5 4z M12 7v4 M12 14h.1',tasks:'M9 5h12 M9 12h12 M9 19h12 M2 5l1 1 3-3 M2 12l1 1 3-3 M2 19l1 1 3-3',habits:'M3 12h4l3-9 4 18 3-9h4',history:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2',privacy:'M12 2 4 5v7q0 6 8 10 8-4 8-10V5z M9 12l2 2 4-5',add:'M12 4v16 M4 12h16',next:'m9 6 6 6-6 6',prev:'m15 6-6 6 6 6',close:'M5 5l14 14 M5 19 19 5',rain:'M5 15a4 4 0 0 1-1-8 7 7 0 0 1 13 1 4 4 0 1 1 1 7z M8 18l-1 3 M13 18l-1 3 M18 18l-1 3'}
const icon=k=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
const btn=(a,label,c='',id='')=>'<button type="button" class="'+c+'" data-action="'+esc(a)+'" data-id="'+esc(id)+'">'+label+'</button>'
const badge=(s,c='history')=>'<span class="label '+c+'">'+s+'</span>'
const dateText=(day,opts={weekday:'long',month:'long',day:'numeric'})=>new Date(day+'T12:00Z').toLocaleDateString('en-GB',{...opts,timeZone:'Europe/Paris'})
const stamp=ms=>new Date(ms).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Paris'})
const event=id=>data.events.find(e=>e.id===id)
const empty=()=>'<div class="empty">'+t('Nothing here for now')+'</div>'
const logo='<svg viewBox="0 0 40 40"><rect width="40" height="40" rx="13" fill="#1a2f86"/><g fill="#ffffff"><path d="M10 26c0-5 6-10 10-10s10 5 10 10c0 7-6 3-10 3s-10 4-10-3"/><ellipse cx="10" cy="15" rx="3" ry="4" transform="rotate(-27 10 15)"/><ellipse cx="19" cy="10" rx="3" ry="4"/><ellipse cx="29" cy="13" rx="3" ry="4" transform="rotate(25 29 13)"/></g></svg>'
const art='<svg class="art" viewBox="0 0 480 210" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><circle cx="334" cy="82" r="52" fill="#f2b48c"/><path fill="#c9d5f6" d="M0 211Q95 89 152 108T280 105T480 40V211"/><path fill="#8fa6ec" d="M28 211Q141 128 238 146T480 85V211"/><path fill="#4a6ad8" d="M120 210Q213 177 291 177T480 124V210"/><g fill="none" stroke="#1a2f86" stroke-width="2" stroke-linecap="round"><path d="M110 209Q260 160 495 197M88 209Q160 139 483 170M195 53q6-5 12 3 4-7 11-4M233 36q5-4 9 2 5-6 10-3"/></g><g stroke="#131a28" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="244" cy="150" r="23"/><circle cx="329" cy="150" r="23"/><path d="m244 150 26-35 15 35h-41m41 0 30-40h-47l-6-10h-8m75 50-17-48 12-4"/><path d="m277 103 20 17-11 27m-9-44-11 23 19 24" stroke-width="9"/><path d="m272 104 17-34" stroke="#d36c2e" stroke-width="20"/><path d="m290 75 13 24 20-1" stroke-width="6"/><circle cx="296" cy="53" r="10" fill="#131a28"/></g><path fill="#1a2f86" d="M379 211q4-40 28-54-4 24-9 32 16-35 36-45-5 30-23 51 24-22 48-18l-26 34z"/></svg>'
// Geometric totem marks (decorative, aria-hidden, pointer-events:none via .deco)
const rule='<svg class="rule deco" viewBox="0 0 300 14" aria-hidden="true" focusable="false"><path d="M0 9.5H236"/><path class="accent" d="M.5 2.5V9.5"/>'+Array.from({length:12},(_,i)=>'<path d="M'+(8.5+i*8)+' '+(i%4===3?3.5:6.5)+'V9.5"/>').join('')+'<path d="M132.5 5.5v8M128.5 9.5h8"/><path class="accent" d="M152.5 9.5A7 7 0 0 1 159.5 2.5"/><path d="M176.5 5.5h24M176.5 13.5h24M176.5 5.5v8M184.5 5.5v8M192.5 5.5v8M200.5 5.5v8"/><circle class="dot" cx="216" cy="9.5" r="1"/><circle class="dot" cx="222" cy="9.5" r="1"/></svg>'
function isoWeek(day){
  const d=new Date(day+'T12:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7+3)
  const j=new Date(Date.UTC(d.getUTCFullYear(),0,4,12));j.setUTCDate(j.getUTCDate()-(j.getUTCDay()+6)%7+3)
  return 1+Math.round((d-j)/604800000)
}
function weekmark(){
  const wd=(new Date(data.today+'T12:00Z').getUTCDay()+6)%7
  const ticks=Array.from({length:7},(_,i)=>{const x=6.5+i*14;return '<path class="'+(i===wd?'now':'')+'" d="M'+x+' '+(i===wd?3:9)+'V14.5"/>'+(i<6?'<path d="M'+(x+7)+' 12V14.5"/>':'')}).join('')
  return '<div class="weekmark"><b>'+t('W')+isoWeek(data.today)+t('')+'</b><svg class="deco" viewBox="0 0 120 18" preserveAspectRatio="xMinYMid meet" aria-hidden="true" focusable="false"><path d="M0 14.5H104"/>'+ticks+'<path class="accent" d="M113.5 5.5v8M109.5 9.5h8"/></svg></div>'
}
// Constructivist layer for the month card: all decorative, behind content (z-index 0), non-interactive
const plus='<svg class="geo plus" viewBox="0 0 9 9" aria-hidden="true" focusable="false"><path d="M4.5 0v9M0 4.5h9"/></svg>'
const geo='<div class="geo-layer" aria-hidden="true">'+
  '<svg class="geo geo-tr" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><path d="M30 0A170 170 0 0 0 200 170"/><path d="M80 0A120 120 0 0 0 200 120"/><path d="M118 52l56 56"/><path d="M150 8h42"/><circle class="orb" cx="118" cy="52" r="2"/></svg>'+
  '<svg class="geo geo-br" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><path d="M200 30A170 170 0 0 0 30 200"/><path d="M200 82A118 118 0 0 0 82 200"/><path d="M14 120h60"/><path d="M126 150l44 44"/><circle class="orb" cx="126" cy="150" r="2"/></svg>'+
  '<span class="geo-plus tl">'+plus+'</span><span class="geo-plus tr">'+plus+'</span><span class="geo-plus ml">'+plus+'</span><span class="geo-plus mr">'+plus+'</span></div>'
// Sidebar bottom: constructivist composition (replaces the character illustration). Decorative only.
const anchor='<div class="anchor deco" aria-hidden="true"><svg viewBox="0 0 200 340" preserveAspectRatio="xMidYMax meet" focusable="false">'+
  '<g class="gl"><path d="M16 28h74M16 42h74M16 56h74M16 70h74M16 84h74M16 98h74M16 28v70M30 28v70M44 28v70M58 28v70M72 28v70M86 28v70"/><circle cx="150" cy="88" r="54"/><circle cx="150" cy="88" r="34"/><path d="M88 88h124M150 24v128"/><path d="M10 322h180M10 322v-6M20 322v-4M30 322v-4M40 322v-6M50 322v-4M60 322v-4M70 322v-6M80 322v-4M90 322v-4M100 322v-6M110 322v-4M120 322v-4M130 322v-6M140 322v-4M150 322v-4M160 322v-6M170 322v-4M180 322v-4M190 322v-6"/><path d="M164 236h12M170 230v12M30 150h10M35 145v10"/></g>'+
  '<path class="gi" d="M104 88A46 46 0 0 1 150 42" fill="none" stroke-width="7"/>'+
  '<rect class="fi" x="22" y="168" width="36" height="136"/><rect class="fk" x="66" y="128" width="6" height="176"/>'+
  '<polygon class="ft" points="80,304 80,214 152,304"/><polygon class="fd" points="108,304 176,176 194,176 126,304"/>'+
  '<rect class="fk" x="22" y="146" width="36" height="6"/><rect class="fi" x="176" y="254" width="14" height="14"/><circle class="ft" cx="150" cy="88" r="4"/><circle class="fk" cx="38" cy="336" r="2"/><circle class="fk" cx="46" cy="336" r="2"/>'+
  '</svg></div>'
// Calendar surroundings: rails, corner compositions and a foot scale, all behind content
const pageGeo='<div class="page-geo" aria-hidden="true"><i class="rail l"></i><i class="rail r"></i><i class="foot"></i>'+
  '<svg class="pg tr" viewBox="0 0 260 150" focusable="false"><path class="ln" d="M0 40H260M0 76H210M120 0V150"/><circle class="ln" cx="260" cy="0" r="96"/><circle class="ln" cx="260" cy="0" r="62"/><path class="fi" d="M164 0H260V96A96 96 0 0 1 164 0Z"/><polygon class="ft" points="120,40 160,40 120,80"/><rect class="fk" x="114" y="0" width="6" height="36"/><path class="ln" d="M60 100h10M65 95v10"/></svg>'+
  '<svg class="pg bl" viewBox="0 0 200 120" focusable="false"><rect class="fi" x="0" y="84" width="90" height="10"/><rect class="fk" x="0" y="100" width="140" height="3"/><polygon class="ft" points="96,94 126,94 126,64"/><path class="ln" d="M30 20h50M30 36h50M30 52h50M30 20v32M50 20v32M70 20v32"/><circle class="ln" cx="150" cy="34" r="26"/></svg>'+
  '<svg class="pg br" viewBox="0 0 200 120" focusable="false"><rect class="fi" x="110" y="84" width="90" height="10"/><rect class="fk" x="60" y="100" width="140" height="3"/><polygon class="fd" points="104,94 74,94 74,64"/><circle class="ft" cx="176" cy="54" r="4"/><path class="ln" d="M120 20A50 50 0 0 1 170 70M150 20v8M146 24h8"/></svg></div>'
function pop(title,body){modal.innerHTML='<div class="between"><h2>'+title+'</h2>'+btn('close',icon('close')+'<span class="sr">'+t('Close')+'</span>','flat')+'</div><br>'+body;if(!modal.open)modal.showModal()}
function toast(s){clearTimeout(timer);$('#toast').innerText=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3600)}
async function call(action){
  const u='?calendar='+calendar+(date?'&day='+date:'')
  app.setAttribute("aria-busy","true")
  let resp
  try{resp=await fetch((action?'/api/action':'/api/state')+u,action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...action,rev:data.rev})}:{})}finally{app.removeAttribute('aria-busy')}
  const d=await resp.json()
  if(!resp.ok){if(resp.status===409)await call();throw Error(d.error)}
  data=d;render()
  if(action){
    if(action.type==='agent')return
    const summary=Array.isArray(d.result)?d.result:null
    const blocked=summary?.filter(x=>x?.skip||x==='denied'||x==='excluded').length
    toast(blocked?blocked+t(' skipped or blocked'):d.result?.skip?w(d.result.skip):d.result?.state==='pending'?t('Check To confirm for missing details'):t('Saved locally'))
  }
}
function controls(){
  return '<div class="ctrl"><select aria-label="Calendar" class="cal"><option value="demo">'+t('Demo · synthetic')+'</option><option value="test" '+(calendar==='test'?'selected':'')+'>'+t('Local test')+'</option><option value="replay" '+(calendar==='replay'?'selected':'')+'>'+t('Forecast replay')+'</option></select>'+'</div>'
}
function render(){
  document.documentElement.lang='en'
  const counts={recommendations:data.groups.filter(g=>g.status!=='accepted').length,review:data.pending.length}
  const nav=Object.keys(paths).slice(0,8).map(k=>btn('page',icon(k)+w(k)+(counts[k]?'<span class="badge">'+counts[k]+'</span>':''),page===k?'active':'',k)).join('')
  app.innerHTML='<aside><div class="brand">'+logo+'<span>Life<b>Claw</b></span></div><div class="mobile">'+controls()+'</div><nav>'+nav+'</nav>'+weekmark()+'<div class="bottom"><div class="status">'+t('Local test calendar')+'</div>'+controls()+'</div>'+anchor+'</aside><main>'+pageGeo+'<header><div><div class="kicker">'+dateText(data.today)+' · '+(calendar==='demo'?t('Synthetic demo'):calendar==='replay'?t('Forecast snapshot · mock ride'):t('Local only'))+'</div><h1>'+(page==='today'?t('Your day at a glance'):page==='recommendations'?t('Recommendations'):w(page))+'</h1>'+rule+'</div>'+'<div class="actions">'+(calendar==='test'?btn('continue-agent','OpenClaw','primary'):'')+btn('add',icon('add')+t('Add message'),calendar==='test'?'':'primary')+'</div></header>'+content()+'</main>'
}
function timeline(rows){
  return '<div class="timeline">'+(rows.map(x=>'<div class="entry"><div class="time">'+esc(x.start)+'<small>'+(esc(x.end)||'—')+'</small></div>'+btn('detail','<strong>'+(event(x.id)?.title?esc(event(x.id).title):w(x.topic))+'</strong><span class="small">'+w(x.type)+'</span>','block '+x.type,x.id)+'</div>').join('')||empty())+'</div>'
}
function plan(){
  const p=data.plans.find(p=>p.day===data.day)
  const strip=data.plans.map(x=>btn('day','<span>'+dateText(x.day,{weekday:'short'})+'</span><b>'+Number(x.day.slice(-2))+'</b>',(x.day===data.day?'active':'')+(x.day===data.today?' today':''),x.day)).join('')
  const modes=page==='calendar'?['month','day','week','actual']:['day','week','actual'],labels={month:t('Month'),day:t('Day'),week:t('Week'),actual:t('Plan & actual')}
  const title=mode==='month'?new Date(data.day.slice(0,7)+'-01T12:00Z').toLocaleDateString('en-GB',{year:'numeric',month:'long',timeZone:'Europe/Paris'}):dateText(data.day)
  const head='<div class="between"><h2>'+t('Schedule')+'</h2><div class="switch">'+modes.map(m=>btn('mode',labels[m],m===mode?'active':'',m)).join('')+'</div></div><div class="between">'+btn('prev',icon('prev')+'<span class="sr">'+t('Previous')+'</span>')+btn('home',title,'flat')+btn('next',icon('next')+'<span class="sr">'+t('Next')+'</span>')+'</div>'+(mode==='month'?'':'<div class="daystrip">'+strip+'</div>')
  if(mode==='month')return '<section class="card mcard">'+geo+head+month()+'</section>'
  const dayplan=q=>timeline([...q.slots,...data.events.filter(e=>e.day===q.day&&e.state==='deadline').map(e=>({...e,type:'deadline',start:e.start||'—'}))])
  return '<section class="card">'+head+(mode==='week'?'<div class="week">'+data.plans.map(q=>'<div><h3>'+dateText(q.day,{weekday:'short',day:'numeric'})+'</h3>'+dayplan(q)+'</div>').join('')+'</div>':dayplan(p)+(mode==='actual'?'<br><h2>'+t('Observed')+'</h2>'+timeline(p.actual.map(x=>({...x,type:'actual'}))):'')+'<br>'+p.notes.map(n=>'<p>'+w(n.type)+' · '+w(event(n.id)?.topic||n.id)+' '+esc(n.to)+'</p>').join(''))+'</section>'
}
function month(){
  const first=data.day.slice(0,7)+'-01',base=Date.parse(first+'T12:00Z'),lead=(new Date(base).getUTCDay()+6)%7
  const dim=new Date(Date.UTC(+first.slice(0,4),+first.slice(5,7),0)).getUTCDate(),cells=Math.ceil((lead+dim)/7)*7
  const iso=i=>new Date(base+(i-lead)*86400000).toISOString().slice(0,10)
  const hidden=['cancelled','ignored','declined','merged'],kind=e=>e.locked?'locked':({confirmed:'confirmed',pending:'pending',deadline:'deadline',done:'history'})[e.state]||'plan'
  const byDay={}
  for(const e of data.events)if(e.day&&!hidden.includes(e.state))(byDay[e.day]||=[]).push(e)
  const heads=Array.from({length:7},(_,i)=>'<span>'+dateText(iso(i),{weekday:'short'})+'</span>').join('')
  const body=Array.from({length:cells},(_,i)=>{
    const day=iso(i),list=(byDay[day]||[]).sort((a,b)=>String(a.start||'~').localeCompare(String(b.start||'~')))
    const cls='mcell'+(day.slice(0,7)!==first.slice(0,7)?' out':'')+(day===data.today?' today':'')+(day===data.day&&day!==data.today?' sel':'')
    return '<div class="'+cls+'" role="gridcell">'+btn('open-day',Number(day.slice(8))+'<span class="sr">'+dateText(day)+'</span>','mday',day)+
      list.slice(0,3).map(e=>btn('detail','<b>'+esc(e.start||'')+'</b><span>'+(e.title?esc(e.title):w(e.topic))+'</span>','chip '+kind(e),e.id)).join('')+
      (list.length>3?btn('open-day','+'+(list.length-3)+t(' more'),'more',day):'')+'</div>'
  }).join('')
  return '<div class="month"><i class="corner tl" aria-hidden="true"></i><i class="corner tr" aria-hidden="true"></i><i class="corner bl" aria-hidden="true"></i><i class="corner br" aria-hidden="true"></i><div class="mhead" aria-hidden="true">'+heads+'</div><div class="mgrid" role="grid">'+body+'</div></div>'
}
function review(rows){
  return rows.map(r=>'<div class="note"><div class="between"><h3>'+w(r.topic)+'</h3>'+badge(w(r.notify),'pending')+'</div><p>“'+esc(r.evidence.at(-1)?.text)+'”</p><small>'+stamp(r.latest)+' · '+w(r.evidence.at(-1)?.source)+'</small><p class="em">'+r.issues.map(i=>i==='departure'?t('Leaving or eating?'):w(i)).join(' · ')+'</p><p>'+[r.day,r.start,r.place].filter(Boolean).map(esc).join(' · ')+'</p><div class="actions">'+btn('edit',t('Clarify'),'primary',r.id)+(r.issues.every(i=>['agreement','intent','departure'].includes(i))?btn('event-confirm',w('confirm'),'',r.id):'')+btn('event-wait',t('Wait'),'',r.id)+btn('event-ignore',w('ignore'),'flat',r.id)+'</div></div>').join('')||empty()
}
function reason(r){
  const d=r.detail
  if(r.source==='semantic proposal'&&d.departure){
    const q=d.departure
    return stamp(q.at)+t(' departure')+(q.destination?t(' to ')+esc(q.destination):'')+
      (q.uncertain?t(' · Arrival time uncertain'):'')+' · '+q.minutes+t(' min before departure')
  }
  if(r.source==='semantic proposal'&&Object.hasOwn(d,'conditions')){
    const f=d.conditions
    return (f?esc(f.source)+' · '+t('Rain probability ')+(f.rain>=0?f.rain+'%':'?')+' · '+f.wind+' km/h · '+f.min+(f.max===f.min?'':'–'+f.max)+' °C':w('noWeather'))+' · '+t('Model suggestion, not yet accepted')
  }
  if(r.source==='semantic proposal')return esc(d.reason)+' · '+t('Unverified suggestion')
  if(r.code==='weather'||r.code==='layers')return (d.mode==='snapshot'&&d.rain<0?t('Forecast replay · peak wind ')+d.wind+' km/h · '+d.min+(d.max===d.min?'':'–'+d.max)+' °C · '+t('No hourly rain probability'):t('Rain probability ')+(d.rain>=0?d.rain+'%':'?')+' · '+d.wind+' km/h · '+d.min+(d.max===d.min?'':'–'+d.max)+' °C · '+t('Official warnings not checked'))
  if(r.code==='leave')return d.travel+t(' min travel + ')+d.buffer+t(' min buffer')
  if(r.code==='breakfast')return d.samples+t(' recorded mornings · before departure')
  if(r.code==='possible')return esc(d.line)+t(' · Advisory only. No confirmed outage.')
  if(r.code==='suspended')return esc(d.line)+t(' · Recheck wake-up time and breakfast.')
  if(r.code==='lunch')return t('Your journey spans lunchtime.')
  if(r.source==='missing')return t('No current evidence. Check before you leave.')
  return t('Related to ')+w(event(r.parent)?.topic)+' · '+esc(event(r.parent)?.place)
}
function scenario(){
  return calendar==='demo'?'<div class="actions"><small>'+t('Simulate')+'</small>'+['rain','strike','clear','outage'].map((op,i)=>btn('scenario',[t('Rain'),t('M2 shutdown'),t('All clear'),t('Offline')][i],'',op)).join('')+'</div><br>':''
}
const eligible=r=>r.status==='waiting'&&!['alternative','adjust','route'].includes(r.kind)&&r.impact!=='conflict'&&r.at>=data.now
function recommendation(r){
  const accepted=r.status==='accepted',e=event(r.parent)
  const alt=r.alternatives.map((a,i)=>a.day?'<div class="callout confirmed">'+dateText(a.day)+' · '+a.start+'–'+a.end+' · '+a.weather.rain+'% '+t('rain. Others’ availability unknown.')+' '+btn('move',t('Review change'),'',r.key+'#'+i)+'</div>':a.line?'<div class="callout history">'+esc(a.line)+' · '+a.minutes+' min · €'+esc(a.cost)+' · '+stamp(a.leave)+' → '+stamp(a.arrive)+'</div>':'').join('')
  const box=eligible(r)?'<input type="checkbox" value="'+esc(r.key)+'">':''
  const controls=accepted?btn('rec-undo',w('undo'),'',r.key)+btn('rec-lock',w('lock'),'',r.key):
    (eligible(r)?btn('rec-accept',t('Accept'),'primary',r.key):'')+(r.kind==='slot'?btn('rec-edit',t('Edit & accept'),'',r.key):'')+
    (r.code==='weather'?btn('event-cancel',w('cancel'),'danger',e.id):'')+
    btn('rec-ignore',r.code==='weather'?t('Keep as is'):w('ignore'),'',r.key)+btn('rec-snooze',t('Later'),'',r.key)+btn('rec-mute',t('Mute type'),'flat',r.key)
  return '<article class="rec"><div class="between"><label>'+box+'<strong>'+(esc(r.detail.title)||w(r.code))+'</strong></label>'+badge(accepted?w('accepted'):r.priority+' · '+w(r.kind),accepted?'confirmed':r.priority<'P2'?'risk':'plan')+'</div><p>'+reason(r)+'</p><small>'+stamp(r.at)+' · '+r.duration+' min · '+w(r.impact)+' · '+w(r.source)+' · '+t('Estimate')+'</small>'+alt+'<div class="actions">'+controls+btn('rec-done',w('done'),'',r.key)+btn('proof',w('details'),'flat',r.key)+'</div></article>'
}
function recommendations(){
  return scenario()+(data.groups.map((g,i)=>{
    const e=event(g.id)
    return '<details class="group" data-parent="'+g.id+'" '+(opened.has(g.id)||first&&i===0?'open':'')+'><summary><div><h2>'+w(e.topic)+' · '+esc(e.place)+'</h2><p>'+stamp(g.expires)+' · '+g.items.length+t(' suggestions')+' · '+w(g.status)+'</p><small>'+t('Updated ')+stamp(g.updated)+t(' · Valid until ')+stamp(g.expires)+'</small></div>'+badge(g.priority,g.priority<'P2'?'risk':'plan')+'</summary><div class="actions groupbar">'+btn('all',t('Accept all eligible'),'primary',g.id)+btn('selected',t('Accept selected'),'',g.id)+btn('detail',t('View event'),'',g.id)+'</div>'+g.items.map(recommendation).join('')+'</details>'
  }).join('')||empty())
}
function sourceStatus(){
  const rows=Object.values(data.feeds||{})
  if(!rows.length)return '<p>'+t('No recent fetches')+'</p>'
  return rows.map(f=>{
    const current=f.current&&Date.parse(f.current.to)>Date.now()?f.current:null
    const active=f.ok&&Date.parse(f.expires)>Date.now()
    const area=f.city||(f.network==='local'?'Marseille':'SNCF')
    const source=f.city?'Open-Meteo':'GTFS-RT'
    const result=!f.ok?esc(f.error||'Unavailable'):!active?t('Expired'):
      (current?current.temperatureC+' °C · ':'')+f.count+(f.city?t(' hourly forecasts'):t(' alert records'))
    return '<div class="note"><div class="between"><b>'+source+' · '+esc(area)+'</b>'+badge(result,active?'confirmed':'risk')+'</div><small>'+
      t('Fetched ')+stamp(f.at)+(f.expires?' · '+t('Valid until ')+stamp(f.expires):'')+'</small></div>'
  }).join('')
}
function content(){
  if(page==='recommendations')return recommendations()
  if(page==='calendar')return plan()
  if(page==='review')return '<section class="card"><p>'+t('Is this the right event and time? Confirm to add it to your calendar.')+'</p>'+review(data.pending)+'</section>'
  if(page==='today'){
    const risks=data.groups.flatMap(g=>g.items).filter(r=>r.priority<'P2'&&r.status==='waiting')
    const risk=risks[0]
    const hero='<div class="hero"><div class="content">'+badge(icon(risk?'rain':'recommendations')+(risk?t('Priority insight'):t('Daily brief')),risk?'warning':'confirmed')+'<h2>'+(risk?w(risk.code):t('Make room for what matters'))+'</h2><p>'+(risk?reason(risk):data.groups.length+t(' groups of suggestions to review.'))+'</p>'+btn('page',t('Review suggestions')+icon('next'),'primary','recommendations')+'</div>'+art+'</div>'
    const notes=data.groups.slice(0,4).map(g=>'<div class="note"><div class="between"><h3>'+w(event(g.id).topic)+'</h3>'+badge(g.priority,g.priority<'P2'?'risk':'history')+'</div><p>'+(esc(g.items[0].detail.title)||w(g.items[0].code))+' · '+stamp(g.expires)+'</p></div>').join('')
    return hero+'<div class="grid">'+plan()+'<div class="stack"><div class="card"><div class="between"><h2>'+w('review')+'</h2>'+btn('page',data.pending.length+' '+icon('next'),'flat','review')+'</div>'+review(data.pending.filter(r=>!['wait','context'].includes(r.notify)).sort((a,b)=>a.notify==='now'?-1:b.notify==='now'?1:0).slice(0,2))+'</div><div class="card"><div class="between"><h2>'+w('recommendations')+'</h2>'+btn('page',icon('next'),'flat','recommendations')+'</div>'+notes+'</div></div></div>'
  }
  if(page==='privacy')return '<div class="stack"><div class="card"><h2>'+t('Local test data only')+'</h2><p>'+t('No personal accounts connected. Import synthetic JSON or ICS files.')+'</p><br><div class="actions"><a class="button" href="/test.ics?calendar='+calendar+'">'+t('Export calendar')+'</a><input type="file" id="import" accept=".json,.ics"></div>'+(data.sync?.mode==='file'?'<p>'+t('Created / updated / cancelled / duplicate / conflict / unsupported')+'<br>'+['created','updated','cancelled','duplicate','conflict','unsupported'].map(k=>data.sync[k]).join(' / ')+'</p>':'')+'</div><div class="card"><h2>Open-Meteo</h2>'+scenario()+(calendar==='test'?'<div class="actions">'+btn('weather','Marseille','','Marseille')+btn('weather','Lille','','Lille')+btn('transit','SNCF · GTFS-RT')+btn('transit','Marseille · GTFS-RT','','local')+'</div>'+sourceStatus():'')+'<p>'+t('Weather requests use city centres. Alert records do not imply a closure.')+'</p></div><div class="card">'+['manual','chat','mail','phone','calendar','file','openclaw'].map(k=>'<div class="note"><div class="between"><b>'+w(k)+'</b><div class="actions">'+btn('pause',data.sources[k]?.paused?t('Resume'):t('Pause'),'',k)+btn('retain',t('Retention'),'',k)+btn('erase',t('Delete'),'danger',k)+'</div></div></div>').join('')+'</div></div>'
  if(page==='habits')return '<div class="card"><p>'+t('From observations only. Predictions never train themselves.')+'</p>'+data.plans.find(x=>x.day===data.day).habits.map(h=>'<div class="note"><div class="between"><b>'+w(h.topic)+' · '+h.start+'</b>'+badge(w(h.stage),'habit')+'</div><p>'+h.n+t(' days · consistency ')+h.score+'% · '+h.duration+' min · '+esc(h.group)+(h.interval?' · '+t('median gap ')+h.interval+t(' d'):'')+'</p><div class="actions">'+['lock','auto','off'].map(op=>btn('habit-'+op,w(op),'',h.topic)).join('')+'</div></div>').join('')+'</div>'
  if(page==='history')return '<div class="grid"><div class="card"><h2>'+w('calendar')+'</h2>'+data.history.map(h=>'<div class="note"><div class="between"><b>'+w(h.after.topic)+' · '+esc(h.reason)+'</b>'+(event(h.id)?.version===h.version&&h.reason!=='undo'?btn('event-undo',w('undo'),'',h.id):'')+'</div><small>'+stamp(h.at)+' · '+h.id+' v'+h.version+'</small><p>'+esc(h.before?.start)+' → '+esc(h.after.start)+' · '+w(h.after.state)+'</p></div>').join('')+'</div><div class="card"><h2>'+w('recommendations')+'</h2>'+data.changes.map(c=>'<div class="note">'+esc(c.key)+' · '+esc(c.action)+'<small>'+stamp(c.at)+'</small></div>').join('')+'</div></div>'
  return '<div class="card">'+(data.events.filter(e=>['waiting','deadline','suggest','idea'].includes(e.state)).map(e=>'<div class="note"><b>'+w(e.topic)+'</b><p>'+esc(e.evidence.at(-1).text)+' · '+esc(e.day)+' · '+w(e.state)+'</p><div class="actions">'+(e.state==='waiting'?btn('event-trigger',t('Exam finished'),'',e.id):btn('event-done',w('done'),'',e.id))+'</div></div>').join('')+data.prep.map(p=>'<div class="note"><div class="between"><b>'+(esc(p.title)||w(p.code))+'</b>'+btn('rec-done',w('done'),'',p.key)+'</div><p>'+stamp(p.at)+(p.review?t(' · Needs review'):'')+'</p></div>').join('')||empty())+'</div>'
}
function send(a){modal.close();return call(a)}
function form(label,body,ok,fn){
  pop(label,'<form>'+body+'<button class="primary">'+ok+'</button></form>')
  modal.querySelector('form').onsubmit=e=>{e.preventDefault();Promise.resolve(fn(new FormData(e.target))).catch(fail)}
}
async function updates(){
  if(!data||calendar!=='test'||document.hidden||modal.open)return
  try{
    const state=await fetch('/api/checks').then(r=>r.json())
    if(calendar!=='test'||modal.open)return
    if(state.error)return toast(t('Local check failed'))
    if(state.revision!==data.rev || data.pending.some(x=>x.notify==='context'&&Date.now()-x.latest>45000)){
      await call()
      const high=data.groups.filter(g=>g.priority<'P2').length
      if(high)toast(t('Upcoming risks: ')+high)
    }
  }catch{toast(t('Local service disconnected'))}
}
if(typeof window!=='undefined')window.setInterval(updates,30000)
function fail(e){toast(Object.hasOwn(words,e.message)?w(e.message):e.message||t('Disconnected'))}
function conversation(fresh=false){
  if(fresh||!sessionStorage.lcThread)sessionStorage.lcThread=crypto.randomUUID().replaceAll('-','').slice(0,24)
  return sessionStorage.lcThread
}
async function localAgent(text,fresh){
  const conversationId=conversation(fresh)
  pop('OpenClaw · Qwen','<div class="stack" role="status"><progress></progress><p>'+t('Checking your message against the local test calendar…')+'</p><small>'+t('Closing this window does not cancel processing.')+'</small></div>')
  try{
    await call({type:'agent',text,conversation:conversationId})
    if(!modal.open||!modal.querySelector('progress'))return
    const r=data.result,f=r.weather?.forecast
    const status=r.mode==='ignore'?t('No change'):r.mode==='manual-only'?t('Manual review required'):w(r.state)
    const details=r.id?'<p>'+w(event(r.id)?.topic)+' · '+esc(r.day||'')+' '+esc(r.start||'')+(r.end?'–'+esc(r.end):'')+' · '+esc(r.id)+' v'+r.version+'</p>':''
    const facts=f?'<div class="callout history">'+esc(r.weather.city)+' · '+esc(f.source)+'<br>'+t('Peak rain probability ')+f.rain+'% · '+f.wind+' km/h · '+f.min+(f.max===f.min?'':'–'+f.max)+' °C<br>'+t('Forecast fetched ')+stamp(r.weather.fetched)+' · '+(r.weather.free?t('Calendar free'):t('Potential conflict'))+'<br>'+t('Official alerts not checked')+'</div>':''
    const follow=r.state==='pending'?review(data.pending.filter(e=>e.id===r.id)):''
    pop('OpenClaw · Qwen','<div class="stack"><div class="callout confirmed">'+status+details+'</div>'+follow+facts+
      '<small>'+r.runs.reduce((n,x)=>n+(x.usage.total||0),0)+' tokens · '+t('Local inference')+'</small><details open><summary>'+t('MCP receipts')+'</summary><p>'+r.calls.map(esc).join(' → ')+'</p></details><div class="actions">'+btn('continue-agent',t('Continue conversation'),'primary')+(r.id?btn('detail',t('View event'),'',r.id):'')+'</div></div>')
  }catch(e){
    if(modal.open)modal.close()
    await call()
    toast(e.message==='agent offline'?t('Start the local model and Gateway first.'):t('No verified receipt. Check history before retrying.'))
  }
}
function compose(){
  const continuing=!!sessionStorage.lcThread
  form('OpenClaw · Qwen','<label>'+t('Synthetic messages only. Local model. A supported city may be sent to Open-Meteo for weather.')+'<textarea name="text" required maxlength="1000"></textarea></label>'+
    (continuing?'<label><input type="checkbox" name="fresh">'+t('Start a new conversation')+'</label>':''),t('Ask OpenClaw'),f=>localAgent(f.get('text'),!!f.get('fresh')))
}
async function click(b){
  const a=b.dataset.action,id=b.dataset.id,e=event(id)
  if(page==='recommendations'){first=false;opened=new Set([...document.querySelectorAll('details[open]')].map(x=>x.dataset.parent))}
  if(a==='continue-agent'&&calendar==='test')return compose()
  if(a==='close')return modal.close()
  if(a==='page'){$('#toast').hidden=true;page=id;mode=id==='calendar'?'month':mode==='month'?'day':mode;date='';first=true;opened.clear();scrollTo(0,0);return call()}
  if(a==='mode'){mode=id;return render()}
  if(a==='open-day'){mode='day';date=id;return call()}
  if(mode==='month'&&(a==='next'||a==='prev')){
    const d=new Date(data.day.slice(0,7)+'-01T12:00Z');d.setUTCMonth(d.getUTCMonth()+(a==='next'?1:-1))
    date=d.toISOString().slice(0,10);return call()
  }
  if(a==='day'||a==='home'||a==='next'||a==='prev'){
    date=a==='day'?id:a==='home'?'':new Date(Date.parse(data.day+'T12:00Z')+(a==='next'?7:-7)*86400000).toISOString().slice(0,10)
    return call()
  }
  if(a==='lang'){lang='en';return render()}
  if(a==='add'||a==='edit')return form(e?w(e.topic):t('Add a message'),'<label>'+t('Use synthetic data only.')+'<textarea name="text" required maxlength="2000" placeholder="'+(e?t('Tomorrow at 5 pm confirmed'):t('Meeting tomorrow 14:00–15:00 confirmed @Studio'))+'"></textarea></label><select name="speaker">'+['me','other','organizer'].map(k=>'<option value="'+k+'">'+w(k)+'</option>').join('')+'</select>',t('Process locally'),f=>send({type:'message',id:e?.id,version:e?.version,text:f.get('text'),speaker:f.get('speaker')}))
  if(a==='route'){
    return form(t('Journey to departure point'),'<label>'+t('Departure area')+'<select name="area"><option>Marseille</option><option>Lille</option></select></label><label>'+t('Network')+'<select name="network"><option value="local">'+t('Local line')+'</option><option value="sncf" '+(e.route?.network==='sncf'?'selected':'')+'>SNCF · GTFS trip_id</option></select></label><label>'+t('Line or trip ID')+'<input name="line" required maxlength="96" value="'+esc(e.route?.line)+'"></label><label>'+t('Journey in minutes')+'<input name="minutes" type="number" min="1" max="480" required value="'+(e.route?.minutes||30)+'"></label><label>'+t('Extra buffer in minutes')+'<input name="buffer" type="number" min="0" max="180" required value="'+(e.route?.buffer??15)+'"></label>',t('Recalculate'),f=>send({type:'route',id,version:e.version,area:f.get('area'),network:f.get('network'),line:f.get('line'),minutes:Number(f.get('minutes')),buffer:Number(f.get('buffer'))}))
  }
  if(a==='detail'){
    if(!e){page=id.includes('/')?'tasks':'habits';return render()}
    return pop(esc(e.title)||w(e.topic),'<div class="stack"><p>'+esc(e.day)+' · '+esc(e.start)+' – '+(esc(e.end)||(e.endUncertain?t('Approximate arrival'):'?'))+' · '+esc(e.place)+' · '+esc(e.zone)+'</p><p>'+w(e.when)+' · '+w(e.state)+' · v'+e.version+'</p>'+e.evidence.map(x=>'<div class="callout history">'+esc(x.text)+'<br><small>'+w(x.source)+' · '+w(x.speaker)+' · '+stamp(x.at)+'</small></div>').join('')+'<div class="actions">'+(e.locked?'':btn('edit',w('edit'),'primary',id)+(e.state==='confirmed'?btn('route',t('Travel time'),'',id):''))+btn('event-lock',e.locked?t('Unlock'):w('lock'),'',id)+(e.locked?'':btn('event-done',w('done'),'',id)+btn('event-cancel',w('cancel'),'danger',id))+'</div><details><summary>'+t('Rule scores · uncalibrated')+'</summary><pre>'+esc(JSON.stringify(e.scores,null,2))+'</pre></details></div>')
  }
  if(a.startsWith('event-')){
    const op=a.slice(6)
    if(op==='cancel'&&!confirm(t('Cancel this test event?')))return
    return send({type:'event',id,version:e.version,op})
  }
  if(a==='all'||a==='selected'){
    const keys=a==='all'?data.groups.find(g=>g.id===id).items.filter(eligible).map(r=>r.key):[...b.closest('details').querySelectorAll('input:checked')].map(x=>x.value)
    return call({type:'decide',keys,op:'accept'})
  }
  if(a==='scenario')return call({type:'scenario',option:id})
  if(a==='transit')return call({type:'transit',network:id})
  if(a==='weather')return call({type:'weather',city:id})
  if(a.startsWith('habit-'))return call({type:'habit',topic:id,mode:a.slice(6)})
  if(['erase','pause','retain'].includes(a)){
    if(a==='erase'&&!confirm(t('Remove all linked events, including shared evidence and history? This cannot be undone.')))return
    const days=a==='retain'?Number(prompt(t('Keep days. Older linked entries will be removed.'),'30')):30
    if(days) return call({type:'policy',source:id,op:a==='pause'&&data.sources[id]?.paused?'allow':a,days})
    return
  }
  const [key,i]=id.split('#'),r=data.groups.flatMap(g=>g.items).find(r=>r.key===key)
  if(a==='proof')return pop(w('details'),'<p>'+reason(r)+'</p><pre>'+esc(JSON.stringify({...r,...(data.mode==='snapshot'?{observation:data.sourceInfo[0]}:{})},null,2))+'</pre>')
  if(a==='move'){
    const parent=event(r.parent),alt=r.alternatives[i]
    return form(t('Draft · never sent'),'<textarea>'+t('Would '+alt.day+' at '+alt.start+' work for you instead?')+'</textarea><label><input required type="checkbox" name="yes">'+t('I have coordinated with everyone.')+'</label>',t('Move in test calendar'),()=>send({type:'move',id:r.parent,version:parent.version,key,index:Number(i),coordinated:true}))
  }
  if(a==='rec-edit')return form(w(r.code),'<label>'+t('Minutes to shift (negative = earlier)')+'<input type="number" name="delta" min="-1440" max="1440" required value="-15"></label>',t('Accept change'),f=>send({type:'decide',op:'accept',keys:[key],edit:r.at+Number(f.get('delta'))*60000}))
  if(a.startsWith('rec-'))return call({type:'decide',keys:[key],op:a.slice(4)})
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(b) click(b).catch(fail)})
document.addEventListener('change',async e=>{try{
  if(e.target.matches('.cal')){calendar=e.target.value;date='';opened.clear();first=true;await call()}
  if(e.target.id==='import'&&e.target.files[0]){
    const f=e.target.files[0]
    if(f.size>230000) throw Error('size')
    const text=await f.text()
    await call(f.name.toLowerCase().endsWith('.ics')?{type:'ics',text}:{type:'import',rows:JSON.parse(text)})
  }
}catch(err){fail(err)}})
call().catch(fail)
