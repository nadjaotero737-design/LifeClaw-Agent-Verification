'use strict'
// A local-only entry point. The archived slot must never be relaunched.
const slots={pilot:[0,1,2],matched:[10,11,12,13,14,15,16,17,18,20,21,22,23,24,25],
 recovery:[26],blind:[30,31,32,33,34,35,36,37],boundary:[40,41],retest:[42,43],followup:[44],validation:[45,46,47,48]}
const i=Number(process.argv[2])
const group=Object.keys(slots).find(g=>slots[g].includes(i))
if(!group||String(i)!==process.argv[2]||process.argv.length!==3)throw Error('Choose one complete run index from review/REPRODUCE.md. Local mode only.')
require('../lab/validation').launch(i,'local',group)
