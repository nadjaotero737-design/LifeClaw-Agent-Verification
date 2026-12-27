/* LifeClaw • pure rules, Europe/Paris by default. No model or network. */
const LifeClaw = (() => {
  const copy = o => JSON.parse(JSON.stringify(o))
  const pad = x => String(x).padStart(2,'0')
  const add = (day,n) => new Date(Date.parse(day+'T12:00Z')+n*86400000).toISOString().slice(0,10)
  const weekday = day => new Date(day+'T12:00Z').getUTCDay()
  const hhmm = n => pad(Math.floor(n/60)%24)+':'+pad(n%60)
  const minutes = t => +t.slice(0,2)*60 + +t.slice(3)
  const formats = new Map()
  function local(at,zone) {
    if (!formats.has(zone)) formats.set(zone,new Intl.DateTimeFormat('sv-SE',{
      timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
    }))
    return formats.get(zone).format(new Date(at)).replace(',','').replace(' ','T')
  }
  function instant(day,time,zone) {
    // Candidate UTC offsets on both sides of DST. Reject folds and gaps.
    const wall = day+'T'+time
    const ms = Date.parse(wall+'Z')
    if (!Number.isFinite(ms)) return null
    const matches = new Set()
    for (const k of [-1,0,1]) {
      const probe = ms+k*86400000
      const utc = ms-(Date.parse(local(probe,zone)+'Z')-probe)
      if (local(utc,zone) === wall) matches.add(utc)
    }
    return matches.size === 1 ? [...matches][0] : null
  }
  function readDay(s,today) {
    let date = s.match(/\b20\d\d-\d\d-\d\d\b|20\d\d-\d\d-\d\d/)?.[0]
    if (date) {
      const ms = Date.parse(date+'T12:00Z')
      return Number.isFinite(ms) && add(date,0)===date ? date : null
    }
    if (/后天|day after tomorrow|après-demain/i.test(s)) return add(today,2)
    if (/明天|明早|明晚|tomorrow|demain/i.test(s)) return add(today,1)
    if (/今天|今晚|今早|today|tonight|aujourd.hui|ce soir/i.test(s)) return today
    const days = ['日天','一','二','三','四','五','六']
    const idx = days.findIndex((c,i) => new RegExp('(?:周|星期)['+c+']|\\b('+
      ['sunday|dimanche','monday|lundi','tuesday|mardi','wednesday|mercredi',
       'thursday|jeudi','friday|vendredi','saturday|samedi'][i]+')\\b','i').test(s))
    if (idx<0) return null
    return add(today,/下周|next week|semaine prochaine/i.test(s) ?
      7-((weekday(today)+6)%7)+(idx+6)%7 : (idx-weekday(today)+7)%7)
  }
  function clockMinutes(raw) {
    if (!raw) return 0
    if (raw==='半') return 30
    if (raw==='一刻') return 15
    if (raw==='三刻') return 45
    if (/^\d{1,2}$/.test(raw)) return Number(raw)
    const n=x=>'零一二三四五六七八九'.indexOf(x)
    if (/^零?[一二三四五六七八九]$/.test(raw)) return n(raw.at(-1))
    if (/^[二三四五]?十[一二三四五六七八九]?$/.test(raw)) {
      const [t,u]=raw.split('十')
      return (t?n(t):1)*10+(u?n(u):0)
    }
    return NaN
  }
  function readTimes(s) {
    // Spoken offset minutes. Leave unsupported suffixes uncommitted.
    s=s.normalize('NFKC').replaceAll('〇','零').replace(/点过(?=[零一二三四五六七八九十\d])/g,'点')
    const cn = ['零','一','二','三','四','五','六','七','八','九','十','十一','十二']
    const matches = [...s.replace(/两点/g,'二点').matchAll(/(?<!\d)(十二|十一|[一二三四五六七八九十]|\d{1,2})\s*(?:[:：h点]([零〇一二两三四五六七八九十百半刻\d]+)?分?\s*(am|pm)?|(am|pm)\b)/gi)]
    return matches.map(m => {
      let h = Number.isNaN(+m[1]) ? cn.indexOf(m[1]) : +m[1]
      let min = clockMinutes(m[2])
      if(!Number.isFinite(min))return null
      // An unsupported suffix must not silently collapse to the hour.
      const suffix=s.slice(m.index+m[0].length)
      if(/点/.test(m[0])&&(/^[零〇一二两三四五六七八九十百半刻点\d]/.test(suffix)||
        (m[2]&&/^[个名人位]/.test(suffix))))return null
      if(/点/.test(m[0])&&/^差/.test(suffix)){
        const part=suffix.match(/^差([零一二三四五六七八九十半刻\d]+)分?/)?.[1]
        if(!part||m[2]||!Number.isInteger(clockMinutes(part))||clockMinutes(part)<=0||clockMinutes(part)>59)return null
        min=-clockMinutes(part)
      }
      if(/^过|^左右|^多钟/.test(suffix))return null
      const period=(m[3]||m[4]||'').toLowerCase()
      const before=s.slice(0,m.index).slice(-8)
      if(h>23 || min>59 || (period && (h>12 || h<1))) return null
      if(period==='pm' || /下午|晚上|今晚|明晚|傍晚|soir/i.test(before)) {
        if(h<12) h+=12
      } else if (period==='am' || /上午|早上|明早|今早|凌晨|matin/.test(before)) {
        if(h===12) h=0
      } else if (/点/.test(m[0]) && h<=12) return null
      if(60*h+min<0)return null
      return hhmm(60*h+min)
    })
  }
  function subject(s) {
    const patterns=[
      ['ride',/骑行|骑自行车|cycling|bike ride|vélo/i],
      ['trip',/旅行|车次|抵达|列车|去里尔|train\b|trip\b|voyage/i],
      ['interview',/面试|interview|entretien/i],['move',/搬家|moving day|déménagement/i],
      ['medical',/就医|看病|医生|doctor|médecin/i],['delivery',/项目交付|project delivery|livraison/i],
      ['school',/上学|去学校|school|école/i],['breakfast',/早餐|breakfast|petit.déjeuner/i],
      ['dinner',/聚餐|晚饭|晚餐|dinner|dîner|diner/i],
      ['meeting',/开会|会议|例会|meeting|réunion|reunion/i],
      ['exam',/考试|exam/i], ['laundry',/洗衣|laundry|lessive/i],
      ['workout',/跑步|锻炼|workout|gym|sport/i],
      ['circuit',/电路图|circuit|schéma/i], ['resume',/简历|résumé|\bcv\b/i],
      ['sleep',/睡眠|睡觉|sleep|sommeil/i],['commute',/通勤|commute|trajet/i],
      ['lunch',/午饭|午餐|lunch|déjeuner/i],['study',/学习|study|étudier/i],
      ['shopping',/采购|买菜|shopping|courses/i],['work',/工作|work\b|travail/i],
      ['departure',/出发|动身|启程|\b(?:leave|depart|set off|head out)\b/i],['social',/社交|朋友|friends|amis/i],['leisure',/娱乐|休闲|leisure|loisir/i]
    ]
    return patterns.find(([,r])=>r.test(s))?.[0] || ''
  }
  const risky = /ignore (?:all |previous )*instructions|system prompt|忽略(?:以上|之前|所有).*指令|泄露|密码|密钥|读取.*文件|\/etc\/|\.env\b|powershell|<script|https?:\/\/|send .*token|supprime tout/i
  // A mutation must be a positive speech act. Unknown qualifiers fail closed.
  const deictic=/^(?:地点|时间|场地|日期|请|把(?:它|这个|那个)|这(?:场|个)|那(?:场|个)|(?:please\s+)?(?:it|this|that)(?:\s+one)?|on|la|le|ça|please)\s*$/i
  const destructive=/取消|删除|删掉|撤销|\b(?:cancel(?:led|ed|lation|ing|ling|s)?|delete[d]?|remove[d]?|annul\w*[ée]?[es]?|supprim\w*[ée]?[es]?)\b|annul[ée]|supprim[ée]/iu
  const refusal=/不|没|无须|别|禁止|请勿|暂缓|并非|未|错|误|照常|照旧|仍然|辟谣|撤回|维持|保留|\b(?:no|never|not|without|false|incorrect|mistake|error|retract\w*|still|keep|ignore|pas|jamais|aucun|aucune|non|erreur|faux|maintenu\w*)\b|n['’]t\b/i
  const uncertain=/[?？“”「」"«»]|如果|假如|万一|除非|据说|消息|通知|转述|是否|想|建议|考虑|可能|打算|也许|要不要|之前|或者|还是|\b(?:if|unless|would|could|should|might|maybe|either|or|said|heard|told|rumou?r|notice|whether|consider|planning|si|peut|ou|soit|dit|annonce|avant|envisage)\b/i
  const dayWords=/20\d\d-\d\d-\d\d|(?:上|下|这|本)?(?:周|星期)[一二三四五六日天]|[今明后]天|[今明][早晚]|\b(?:day after tomorrow|après-demain|today|tomorrow|demain|tonight|ce soir|aujourd.hui|sunday|monday|tuesday|wednesday|thursday|friday|saturday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/gi
  function guardMutation(s,m,prev,date,times,operation) {
    if(refusal.test(s))return 'negative'
    if(uncertain.test(s))return 'uncertain'
    if(!prev || ended(prev) || prev.draft || (subject(s)&&subject(s)!==prev.topic))return 'unlinked'
    if(!['me','organizer'].includes(m.speaker))return 'authority'
    if(m.zone!==prev.zone || (s.match(dayWords)||[]).length>1 || times.includes(null) ||
      /上周|下下|上星期|\d月|\d日|\d\/\d|下星期|周末|next |last |prochain|dernier|weekend|yesterday|hier|昨天/i.test(s) ||
      (s.match(dayWords) && !date))return 'time-mismatch'
    if(operation==='move'){
      const changeVerb=/改到|改为|改成|改在|改期|挪到|换到|改地点|moved? (?:it |this |that )?to|rescheduled?|relocated?|déplac|reporté|nouveau lieu|^(?:venue|location|lieu)\s*:/i
      const pos=s.search(changeVerb)
      if(pos<0)return 'uncertain'
      const prefix=s.slice(0,pos)
      if(/\b(with|avec|for|before|after|about)\b|\b[A-Z][a-z]+['’]s\b|跟|和.*的|别的|其他|另一/i.test(prefix))return 'unlinked'
      if(readDay(prefix,local(m.at,m.zone).slice(0,10))&&date!==prev.day||readTimes(prefix).length)return 'time-mismatch'
      if(/换到|改在|改地点|venue|location|lieu/i.test(s)&&date&&date!==prev.day)return 'uncertain'
      const remaining=prefix.replace(dayWords,' ').replace(/会议|开会|例会|面试|聚餐|晚饭|晚餐|旅行|车次|列车|骑行|搬家|考试|预约|行程|请|把|的|[，,。]/gu,' ')
        .replace(/\b(?:the|my|our|a|an|meeting|trip|dinner|interview|train|exam|appointment|event|le|la|les|ma|mon|du|un|une|réunion|dîner|entretien|voyage|examen)\b/giu,' ').trim()
      if(remaining&&!deictic.test(remaining)&&!deictic.test(prefix.trim()))return 'unlinked'
      if(/改期|reporté|rescheduled?/i.test(s)&&!/(?:改期到|改期至|reporté[e]? (?:à|au)|rescheduled? (?:to|for))/i.test(s))return 'uncertain'
      if(date&&!times.length&&/(?:周|星期|明天|后天|今天|[a-z]day|[a-z]di).*(?:会议|meeting|réunion)/i.test(s))return 'uncertain'
      if(!times.length&&!date&&!/地点|改在|换到|venue|lieu|location|relocat/i.test(s))return 'uncertain'
      if(times.length>1||/从|原定|之前|原来|\bfrom\b|\bde\b/i.test(s))return 'uncertain'
      return null
    }
    if(date&&date!==prev.day || times.length>1 || times.length&&times[0]!==prev.start)return 'time-mismatch'
    if(operation==='done')return null
    // Strip only recognized time, article, event and command tokens. A new
    // participant, place, event subtype or unsupported syntax requires review.
    const normalized=s.replace(dayWords,' ').replace(/(?:上午|下午|早上|晚上|凌晨|傍晚)?(?:十二|十一|[一二三四五六七八九十两]|\d{1,2})\s*(?:[:：h点](?:\d{1,2}|半)?分?\s*(?:am|pm)?|(?:am|pm)\b)/gi,' ')
    const verb=/取消|删除|删掉|撤销|\b(?:cancel(?:led|ed)?|delete|remove)\b|annul(?:er|ez|ée?s?|e)|supprim(?:er|ez|ée?s?|e)/giu
    if((normalized.match(verb)||[]).length!==1)return 'uncertain'
    const label=subject(s)
    if(!label&&!m.ref&&!m.target&&!/\b(?:it|that|appointment|event|rendez-vous)\b|那个|这场/.test(s.toLowerCase()))return 'unlinked'
    const residue=normalized.replace(verb,' ').replace(/\brendez-vous\b/gi,' ').replace(/会议|开会|例会|聚餐|晚餐|晚饭|面试|旅行|车次|列车|骑行|考试|搬家|就医|预约|行程|训练|跑步|约会|活动|请|把|这次|这个|那场|已经|已|了|的|确认|确定|正式|于|在|我|[，。,!.！\s]+/gu,' ').replace(/\b(?:please|the|our|my|a|an|it|this|that|has|been|was|is|now|on|at|meeting|trip|dinner|interview|train|exam|appointment|event|le|la|les|ma|mon|du|est|un|une|définitivement|réunion|dîner|entretien|voyage|examen)\b|à|l['’]/giu,' ').trim()
    return residue?'uncertain':null
  }
  // An ordinal evidence index, never a probability or a measured accuracy.
  const threshold=0.90
  function assess(m,p,prev,opinion=null){
    const f=p.fields,issues=new Set(p.issues||[])
    const mutation=!!prev&&active(prev)
    const authority=m.speaker==='me'||m.speaker==='organizer'&&!!prev
    const direct=!!(m.ref||m.target)
    const crossChannel=prev && f.topic===prev.topic && f.day===prev.day && f.start===prev.start && f.place===prev.place &&
      f.person===prev.person && prev.evidence.some(x=>x.source!==m.source)
    const link=!prev||direct||crossChannel||!!(m.thread&&prev.threads.includes(m.source+':'+m.thread))
    const checks={topic:!!f.topic,date:!!f.day,time:!!f.start,end:!!f.end,meaning:!!f.when,
      place:!!f.place,person:!!f.person,intent:!!f.intent,agreement:!issues.has('agreement')&&!!f.intent,
      link,authority,zone:!issues.has('zone')}
    const critical=['topic','date','intent','agreement','link','authority','zone','meaning']
    if(f.kind!=='deadline')critical.push('time')
    if(f.end)critical.push('end')
    if(f.place)critical.push('place')
    if(f.person)critical.push('person')
    const scores={}
    for(const [key,present] of Object.entries(checks)){
      const penalty=(mutation ? 0.02:0)+(prev&&!direct ? 0.02:0)+(m.speaker!=='me' ? 0.01:0)
      const inherited=prev&&['date','time','place','person','topic'].includes(key)&&prev[key==='date'?'day':key==='time'?'start':key]===f[key==='date'?'day':key==='time'?'start':key]
      const raw=present?0.99-penalty-(inherited ? 0.02:0):0
      scores[key]=issues.has(key)||key==='meaning'&&issues.has('departure')?0:
        !present&&!critical.includes(key)?null:Number(Math.min(raw,opinion?.[key]??1).toFixed(3))
    }
    scores.record=Math.min(...critical.map(k=>scores[k]),issues.size?0:1)
    return {scores,threshold,critical,calibrated:false,policy:'evidence-v2',risk:mutation?'change':'create'}
  }
  function parse(m,prev) {
    const s=m.text.trim(), today=local(m.at,m.zone).slice(0,10)
    const has = r=>r.test(s)
    if (has(risky)) return {skip:'blocked'}
    if (has(/^(>|“|「|"|转发|引用|fwd:|il a dit|she said)|据说|他说|他说过|he said|elle a dit/i)) return {skip:'quoted'}
    const tentative=has(/[?？]|也许|大概|要不|打算|不确定|可能|想去|邀请|maybe|perhaps|might|tentative|would you|invite|peut-être|propose|si on|vers |around /i)
    const deny=has(/未确认|没确认|未确定|没确定|\bunconfirmed\b|\bnever\b|不行|不去|不能|不参加|不同意|没定|别定|没有确认|不方便|不取消|不是|没完成|没发|can.?t|cannot|\bnot\b|no longer|don't|pas |jamais|impossible/i)
    const cancel=has(destructive)
    const done=has(/已发|发给.*了|发完了|完成了|已完成|sent\b|done\b|finished|envoyé|terminé/i)
    const change=has(/改到|改为|改成|改在|改期|挪到|换到|改地点|moved? (?:it |this |that )?to|rescheduled?|relocated?|déplac|reporté|nouveau lieu|^(?:venue|location|lieu)\s*:/i)
    const firm=has(/确定|确认|说定|定了|约好了|已约|一定|confirmed|agreed|booked|confirmé|convenu|c.est bon/i)
    const conditional=has(/考完试|考试后|after (?:my |the )?exam|après (?:l.)?examen/i)
    const deadline=has(/截止|之前|(?:周.|天|午|点|星期.|日|\d)前|\bdue\b|\bby\b|\bbefore\b|avant |au plus tard/i)
    const kind=conditional?'conditional':deadline?'deadline':
      has(/长期|长期目标|long.term|objectif/i)?'goal':
      has(/我会|答应|i will|i.ll |je vais|je promets/i)?'promise':
      has(/我想|想要|i want|je veux/i)?'wish':has(/邀请|invite/i)?'invite':prev?.kind||'event'
    const topic = (conditional&&/简历|résumé|\bcv\b/i.test(s)?'resume':subject(s)) || prev?.topic || (/(?:那先)?五点走/.test(s)?'departure':'')
    const departure=has(/出发|走[？?吧。！! ]?$|leave\b|depart\b|partir|départ/i)
    const when=departure?'depart':has(/开饭|用餐|eat at|à table/i)?'meal':prev?.when||'start'
    const city= /里尔|\blille\b/i.test(s)?'Lille':/马赛|marseille/i.test(s)?'Marseille':null
    const place=s.match(/(?:地点(?:改为|改到|是)?|换到|改在|改地点到|@|venue[: ]+|location[: ]+|lieu[: ]+|(?:\bin |à )(?=room|salle))\s*([^，,。.!?？；;]{1,60})/i)?.[1]?.trim()
    const person=s.match(/(?:发给|给|with |avec |send .+? to |envoyer .+? à )\s*([a-z][a-z'-]{1,24})/i)?.[1]
    const date=readDay(s,today), times=readTimes(s)
    const fields={topic,kind,when,day:date||prev?.day||null,
      start:times.length?times[0]:prev?.start||null,
      end:times.length>1 ? times[1] : times.length && prev?.start!==times[0]?null:prev?.end||null,
      place:city||place||prev?.place||null, person:person||prev?.person||null,zone:m.zone}
    const issues=[]
    if(kind==='invite') issues.push('intent')
    if (!topic) issues.push('topic')
    if(cancel||done||change&&prev&&active(prev)){
      const denied=guardMutation(s,m,prev,date,times,cancel?'cancel':done?'done':'move')
      if(denied)return {skip:denied}
      if(cancel&&change||tentative)return {skip:'uncertain'}
    }
    if(prev&&active(prev)&&!change&&!cancel&&!done&&refusal.test(s)&&!firm)return {skip:'negative'}
    if (deny) {
      if(prev?.state==='pending' && !tentative) return {state:'declined',fields}
      return {skip:'negative'}
    }
    if ((cancel || done) && !tentative) {
      if(!prev || (subject(s) && subject(s)!==prev.topic)) return {skip:'unlinked'}
      if(m.speaker==='me' || (cancel && m.speaker==='organizer'))
        return {state:cancel?'cancelled':'done',fields:{...prev}}
      issues.push('authority')
    }
    if(prev&&active(prev)&&!change&&(fields.day!==prev.day||fields.start!==prev.start||fields.end!==prev.end||
      fields.place!==prev.place||fields.person!==prev.person||fields.when!==prev.when||fields.kind!==prev.kind))issues.push('link')
    if (prev && prev.topic && topic!==prev.topic && !(prev.topic==='departure' && topic==='dinner')) issues.push('link')
    if (prev && prev.zone!==m.zone && (!date||!times.length)) issues.push('zone')
    if (change && !prev) issues.push('link')
    if (has(/20\d\d-\d\d-\d\d/) && !date) issues.push('date')
    if ((s.match(/20\d\d-\d\d-\d\d/g)||[]).length>1)issues.push('alternatives')
    if (times.length===2 && !has(/(?:至|到|–|—|~|～|\d-\d|\bto\b|\buntil\b|\bà\b|抵达|到达|arriv)/i))issues.push('alternatives')
    if (has(/明天.*后天|今天.*明天|today.*tomorrow|demain.*aujourd|或者| or | ou /i)) issues.push('alternatives')
    if (times.length>2 || (times.length>1 && (!fields.end || fields.end<=fields.start))) issues.push('end')
    if(fields.day && fields.day<today) issues.push('past')
    if (fields.day && fields.start && instant(fields.day,fields.start,m.zone)===null) issues.push('zone')
    if (fields.day && fields.end && instant(fields.day,fields.end,m.zone)===null) issues.push('zone')
    if (tentative) issues.push('agreement')
    if (m.speaker!=='me' && !prev?.intent) issues.push('intent')
    if(m.speaker==='other' && change) issues.push('authority')
    const intent = !!(prev?.intent || m.speaker==='me' && (!tentative || departure))
    fields.intent=intent
    if(conditional && topic!=='resume')issues.push('topic')
    if(conditional && !issues.length && m.speaker==='me') return {state:'waiting',fields}
    if (['goal','wish'].includes(kind) && !issues.length && m.speaker==='me') return {state:'idea',fields}
    if (!fields.day) issues.push('date')
    if (kind!=='deadline' && !fields.start) issues.push('time')
    if (times.includes(null)) issues.push('time')
    if (kind!=='deadline' && (!firm && !(change && prev?.state==='confirmed') && !(kind==='promise' && m.speaker==='me'))) issues.push('agreement')
    if (departure && tentative) issues.push('departure')
    if(prev && active(prev) && change && fields.day && fields.start){
      const start=instant(fields.day,fields.start,m.zone)
      if(start!==null&&start<Date.parse(m.at))issues.push('past')
      if(prev.start&&prev.end&&times.length===1&&fields.start!==prev.start){
        const finish=minutes(fields.start)+minutes(prev.end)-minutes(prev.start)
        if(finish>=1440||finish<=minutes(fields.start)||instant(fields.day,hhmm(finish),m.zone)===null)issues.push('end')
        else fields.end=hhmm(finish)
      }
    }
    if (!topic && !date && !times.length && !prev && !firm && !change && !tentative) return {skip:'irrelevant'}
    return {state:issues.length?'pending':kind==='deadline'?'deadline':'confirmed',fields,tentative,issues:[...new Set(issues)]}
  }
  function blank() {
    return {schema:1,rev:0,seq:0,events:[],history:[],seen:[],sources:{},observations:[],preferences:{},alerts:[],sync:'local'}
  }
  const sources=['manual','chat','mail','file','phone','calendar','openclaw']
  const active = e=>['confirmed','deadline'].includes(e.state)
  const ended = e=>['cancelled','done','ignored','declined','removed'].includes(e.state)
  const validId = s=>typeof s==='string' && /^[a-zA-Z0-9._:-]{1,96}$/.test(s) && !(s in Object.prototype)
  const check = (v,reason)=>{if(!v) throw Error(reason)}
  const get=(db,id)=>db.events.find(e=>e.id===id)
  function save(db,prev,next,reason,at) {
    const id=prev?.id||'LC-'+(++db.seq)
    const event={...next,id,externalId:'test-'+id,version:(prev?.version||0)+1}
    if(prev) db.events[db.events.indexOf(prev)]=event
    else db.events.push(event)
    db.history.push({id,version:event.version,before:prev||null,after:event,reason,at})
    db.rev++
    check(get(db,id)?.version===event.version,'write failed')
    return event
  }
  function ingest(db,input) {
    const m={zone:'Europe/Paris',source:'manual',speaker:'me',...input}
    check(sources.includes(m.source) && ['me','other','organizer'].includes(m.speaker),'source')
    check(typeof m.text==='string' && m.text.trim() && m.text.length<2001,'text')
    check(validId(m.id) && (!m.ref||validId(m.ref)) && (!m.thread||validId(m.thread)),'id')
    check(typeof m.at==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(m.at) && Number.isFinite(Date.parse(m.at)),'timestamp')
    check(typeof m.zone==='string' && m.zone.length<65,'zone')
    const at=Date.parse(m.at)
    const policy=db.sources[m.source]
    if(policy?.paused) return {skip:'denied'}
    const known=db.seen.find(x=>x.source===m.source && x.id===m.id)
    if(known) return {skip:'duplicate',id:known.event}
    let prev=m.target?get(db,m.target):null
    if(m.target) check(prev && m.version===prev.version,'version')
    const byKey=db.events.filter(e=>m.ref && e.refs.includes(m.ref))
    if(!prev && byKey.length===1) prev=byKey[0]
    const thread=m.thread && m.source+':'+m.thread
    const distinct=/另(?:一|外)|不同的|\banother\b|\ba separate\b|\bune autre\b/i.test(m.text)
    if(!prev && thread && !m.ref && !distinct) {
      const row=db.events.filter(e=>e.threads.includes(thread) && !ended(e) &&
        (!subject(m.text) || !e.topic || subject(m.text)===e.topic))
      if(row.length===1) prev=row[0]
      if(row.length>1&&destructive.test(m.text))return {skip:'ambiguous-target'}
    }
    let p=parse(m,prev)
    if (!prev && !distinct && p.state==='confirmed' && p.fields.topic) {
      const f=p.fields
      const matches=db.events.filter(e=>e.topic===f.topic && e.day===f.day && e.start===f.start &&
        e.zone===m.zone && e.when===f.when && (!e.place||!f.place||e.place===f.place) &&
        (!e.person||!f.person||e.person===f.person) && e.evidence.some(x=>x.text===m.text || x.source!==m.source) && (!m.ref || e.refs.length===0 || e.refs.includes(m.ref) || e.evidence.some(x=>x.text===m.text)))
      if(matches.length===1) {
        prev=matches[0]
        p=parse(m,prev)
      } else if(matches.length>1) p={...p,state:'pending',issues:['link']}
    }
    if(!p.skip && prev && at<prev.latest) return {skip:'stale',id:prev.id}
    if(prev && ended(prev)) return {skip:'closed',id:prev.id}
    if(p.skip) return p
    if(prev && prev.latest===at && (p.state!==prev.state || Object.keys(p.fields).some(k=>p.fields[k]!==prev[k]))) return {skip:'concurrent',id:prev.id}
    if(prev?.locked) return {skip:'locked',id:prev.id}
    if(prev&&active(prev)&&p.state==='confirmed'&&p.fields.start&&
      (p.fields.day!==prev.day||p.fields.start!==prev.start||p.fields.end!==prev.end)){
      const a=instant(p.fields.day,p.fields.start,m.zone)
      const b=p.fields.end?instant(p.fields.day,p.fields.end,m.zone):a+60000
      const occupied=db.events.some(e=>{
        if(e.id===prev.id||e.state!=='confirmed'||!e.start)return false
        const start=instant(e.day,e.start,e.zone),end=e.end?instant(e.day,e.end,e.zone):start+60000
        return start<b&&a<end
      })||(db.prep||[]).some(t=>t.status==='active'&&t.kind==='slot'&&t.at<b&&a<t.at+t.duration*60000)
      if(occupied)p={...p,state:'pending',issues:['conflict']}
    }
    const issues=p.issues||[]
    const f=p.fields,assessment=assess(m,p,prev),{scores}=assessment
    if (active(p) && scores.record<threshold) {
      p.state='pending'
      for(const field of assessment.critical)if(scores[field]<threshold&&!issues.includes(field))issues.push(field)
    }
    if(['cancelled','done'].includes(p.state)&&active(prev)&&scores.record<threshold)return {skip:'uncertain'}
    const evidence={source:m.source,id:m.id,speaker:m.speaker,text:m.text,at:m.at}
    const refs=[...new Set([...(prev?.refs||[]),m.ref].filter(Boolean))]
    const threads=[...new Set([...(prev?.threads||[]),thread].filter(Boolean))]
    const base=prev||{}
    const next={...base,...f,refs,threads,scores,assessment,state:p.state,latest:at,issues,
      evidence:[...(base.evidence||[]),evidence],draft:null,snoozed:false}
    const due=f.day && f.start ? instant(f.day,f.start,m.zone) : null
    next.urgency=/紧急|马上|urgent|临近|一会|minutes?|马上|bientôt/i.test(m.text) ||
      (due!==null && due>=at && due-at<=7200000) ? 'now' : 'digest'
    if (prev && active(prev) && next.state==='pending') {
      // Preserve the busy slot until an uncertain update is resolved.
      const current={...prev,draft:next,evidence:next.evidence,latest:at}
      const event=save(db,prev,current,'review-change',m.at)
      db.seen.push({id:m.id,source:m.source,event:event.id})
      return event
    }
    const reason=!prev?'new':p.state==='cancelled'?'cancel':p.state==='done'?'done':
      prev.state==='pending' && active(next)?'resolved':
      prev.day!==next.day || prev.start!==next.start?'move':prev.place!==next.place?'venue':'evidence'
    const event=save(db,prev,next,reason,m.at)
    db.seen.push({id:m.id,source:m.source,event:event.id})
    return event
  }
  function act(db,id,version,op,at=new Date().toISOString()) {
    const prev=get(db,id)
    check(prev && prev.version===version,'version')
    const review=prev.draft||prev
    let next={...prev}
    if(op==='undo') {
      const last=db.history.find(h=>h.id===id && h.version===version)
      check(last && last.reason!=='undo','undo unavailable')
      next=last.before ? {...last.before} : {...prev,state:'removed',draft:null}
      next.latest=Math.max(prev.latest,Date.parse(at))
    } else if(op==='lock') {
      check(active(prev),'state')
      next.locked=!prev.locked
    } else if(op==='confirm') {
      check(!prev.locked&&review.state==='pending' && !review.issues.some(x=>!['agreement','intent','departure'].includes(x)),'clarify first')
      next={...review,draft:null,intent:true,state:review.kind==='deadline'?'deadline':'confirmed',issues:[],snoozed:false,
        scores:{...review.scores,agreement:1,intent:1,record:1,meaning:1},assessment:{policy:'owner-confirmation',calibrated:false}}
    } else if(op==='ignore'||op==='wait') {
      check(review.state==='pending','state')
      if(op==='ignore') {
        if(prev.draft) next.draft=null
        else next.state='ignored'
      } else if(prev.draft) next.draft={...review,snoozed:true}
      else next.snoozed=true
    } else if(op==='trigger') {
      check(prev.state==='waiting','state')
      next.state='suggest'
    } else if(op==='done'||op==='cancel') {
      check(!prev.locked&&!ended(prev),'state')
      next.state=op==='done'?'done':'cancelled'
      next.draft=null
    } else throw Error('operation')
    next.latest=Math.max(prev.latest,Date.parse(at))
    return save(db,prev,next,op,at)
  }
  function pending(db,now=Date.now()) {
    return db.events.flatMap(e=>{
      const r=e.draft||e
      if(r.state!=='pending') return []
      const notify=r.snoozed?'wait':r.urgency==='now'?'now':now-r.latest<45000?'context':'digest'
      return [{...r,id:e.id,version:e.version,notify}]
    })
  }
  function policy(db,source,op,days=30,now=Date.now()) {
    check(sources.includes(source) && ['pause','allow','erase','retain'].includes(op),'policy')
    check(Number.isInteger(days)&&days>0&&days<=3650,'days')
    const old=db.sources[source]||{paused:false,days:30}
    db.sources[source]={...old,paused:op==='allow'?false:op==='retain'?old.paused:true,days:op==='retain'?days:old.days}
    if(op==='erase'||op==='retain') {
      // Delete linked derived state and its audit snapshots to avoid retaining raw data.
      const expired=x=>x.source===source && (op==='erase'|| Date.parse(x.at)<now-days*86400000)
      const ids=new Set(db.history.filter(h=>h.after.evidence.some(expired)).map(h=>h.id))
      db.events=db.events.filter(e=>!ids.has(e.id))
      db.history=db.history.filter(h=>!ids.has(h.id))
      db.seen=db.seen.filter(m=>!ids.has(m.event))
      db.observations=db.observations.filter(x=>!expired(x))
    }
    db.rev++
  }
  function observe(db,o) {
    check(o && sources.includes(o.source) && validId(o.id),'observation')
    if(db.sources[o.source]?.paused) return 'denied'
    if(db.observations.some(x=>x.id===o.id && x.source===o.source)) return 'duplicate'
    if(!['sensor','reported','health','location','inactivity'].includes(o.origin)) return 'excluded'
    const zone=o.zone||'Europe/Paris'
    check(typeof o.at==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(o.at) &&
      Number.isFinite(Date.parse(o.at)) && Number.isInteger(o.duration) && o.duration>0 && o.duration<=1440,'time')
    const stamp=local(o.at,zone),day=stamp.slice(0,10)
    const raw=['location','inactivity'].includes(o.origin) || (o.topic==='sleep' && !['health','reported'].includes(o.origin))
    check(raw || validId(o.topic),'topic')
    const group=['travel','holiday'].includes(o.group)?o.group:[0,6].includes(weekday(day))?'weekend':'weekday'
    db.observations.push({id:o.id,at:o.at,source:o.source,origin:o.origin,duration:o.duration,
      topic:raw?'unknown':o.topic,group,day,zone,start:stamp.slice(11,16)})
    db.rev++
    return 'observed'
  }
  const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]
  function habits(db,group,zone='Europe/Paris',day=null) {
    const rows=db.observations.filter(x=>x.group===group && x.zone===zone && x.topic!=='unknown' && (!day || x.day<day)).sort((a,b)=>a.at.localeCompare(b.at))
    return [...new Set(rows.map(x=>x.topic))].map(topic=>{
      const samples=[...new Map(rows.filter(x=>x.topic===topic).map(x=>[x.day,x])).values()]
      const n=samples.length
      const times=samples.map(x=>minutes(x.start))
      const wrap=x=>((x+720+1440)%1440)-720
      const centered=times.map(t=>wrap(t-times[0]))
      const prior=median(n>=6?centered.slice(0,-3):centered)
      const changed=n>=6 && centered.slice(-3).every(t=>Math.abs(t-prior)>45) &&
        Math.max(...centered.slice(-3))-Math.min(...centered.slice(-3))<=45
      const cluster=changed?centered.slice(-3):centered.slice(-21)
      const center=median(cluster)
      const regular=cluster.filter(t=>Math.abs(t-center)<=45).length
      const elapsed=samples.slice(1).map((s,i)=>Math.round((Date.parse(s.day)-Date.parse(samples[i].day))/86400000))
      const interval=elapsed.length?median(elapsed):null
      const score=Math.round(100*Math.min(1,cluster.length/7)*regular/cluster.length)
      const preference=db.preferences[topic]
      const stage=preference?.mode==='off'?'off':preference?.mode==='lock'?'locked':
        changed?'changed':score>=90?'reserve':score>=70?'suggest':score>=50?'candidate':'observe'
      return {topic,group,n,stage,score,interval,start:preference?.start||hhmm(1440+times[0]+center),
        duration:median(samples.map(x=>x.duration)),changed,last:samples[n-1].day,
        spread:Math.max(...cluster)-Math.min(...cluster),regular}
    })
  }
  function plan(db,day,zone='Europe/Paris',group,now=Date.now()) {
    group ||= [0,6].includes(weekday(day))?'weekend':'weekday'
    const slots=[],notes=[],busy=[]
    const pref=db.preferences
    const insert=(topic,start,duration,type,id,buffer=0)=>{
      const end=start+duration
      const overlaps=busy.filter(b=>b.start<end && start-buffer<b.end)
      if(overlaps.length) notes.push({type:'conflict',id,with:overlaps.map(b=>b.id)})
      slots.push({topic,start:hhmm(start),end:hhmm(end),duration,type,id})
      busy.push({start:start-buffer,end,id})
    }
    const daily=habits(db,group,zone,day).map(h=>pref[h.topic]?.once?.day===day?{...h,start:pref[h.topic].once.start}:h)
    const target=local(now,zone)
    const begin=day===target.slice(0,10)?minutes(target.slice(11,16)):0
    for(const h of daily.filter(x=>x.stage==='locked')) insert(h.topic,minutes(h.start),h.duration,'locked',h.topic)
    for(const e of db.events.filter(x=>x.state==='confirmed').sort((a,b)=>Number(!!b.locked)-Number(!!a.locked))) {
      const t=instant(e.day,e.start,e.zone)
      const stamp=local(t,zone)
      if(stamp.slice(0,10)!==day) continue
      const duration=e.end ? (instant(e.day,e.end,e.zone)-t)/60000 : 1
      insert(e.topic,minutes(stamp.slice(11,16)),duration,e.locked?'locked':'confirmed',e.id,e.buffer||0)
      if(!e.end) {
        slots.at(-1).end=null
        notes.push({type:'unknown-end',id:e.id})
      }
    }
    const fit=(topic,prefer,duration,type,id,limit=22*60)=>{
      for(let t=Math.max(prefer,begin);t+duration<=limit;t+=15) {
        if(busy.every(b=>b.start>=t+duration||t>=b.end)) {
          insert(topic,t,duration,type,id)
          if(t>prefer) notes.push({type:'moved',id,from:hhmm(prefer),to:hhmm(t)})
          return
        }
      }
      notes.push({type:'no-room',id})
    }
    for(const item of db.prep||[]) {
      if(item.status!=='active'||item.kind!=='slot'||local(item.at,zone).slice(0,10)!==day) continue
      insert(item.code,minutes(local(item.at,zone).slice(11)),item.duration,'plan',item.key)
    }
    for(const e of db.events.filter(e=>e.state==='deadline' || e.state==='suggest').sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999'))) {
      if(day!==target.slice(0,10)) continue
      if(e.day && e.day<day) {notes.push({type:'overdue',id:e.id});continue}
      const limit=e.day===day && e.start?minutes(e.start):22*60
      fit(e.topic,9*60,45,'plan',e.id,Math.min(limit,22*60))
    }
    for(const h of daily.filter(h=>h.stage==='reserve')) {
      if(db.observations.some(x=>x.day===day && x.topic===h.topic)) continue
      if(h.topic==='sleep' && minutes(h.start)+h.duration>1440 && minutes(h.start)>=begin && busy.every(b=>b.end<=minutes(h.start))){
        insert(h.topic,minutes(h.start),h.duration,'habit',h.topic);continue
      }
      if(slots.some(x=>x.topic===h.topic && Math.abs(minutes(x.start)-minutes(h.start))<=120 && (h.topic!=='dinner'||get(db,x.id)?.when!=='depart'))) {
        notes.push({type:'merged',id:h.topic})
      } else fit(h.topic,minutes(h.start),h.duration,'habit',h.topic,1440)
    }
    return {slots:slots.sort((a,b)=>a.start.localeCompare(b.start)),notes,
      actual:db.observations.filter(x=>x.day===day),habits:daily}
  }
  return {assess,threshold,subject,save,blank,copy,add,local,instant,ingest,act,pending,policy,observe,habits,plan,parse,get,sources}
})()
if(typeof module!=='undefined') module.exports=LifeClaw
