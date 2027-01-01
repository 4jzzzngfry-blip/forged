// episode01.mjs -> JSON for the Python tools. Usage: node tools/dump.mjs out.json
import * as e from '../episode01.mjs'; import fs from 'fs';
const lines=[]; for(const s of e.scenes)for(const h of s.shots)(h.lines||[]).forEach((l,i)=>lines.push({id:h.id+'_'+i,c:l[0],t:l[1],d:l[2],...l[3]}));
fs.writeFileSync(process.argv[2],JSON.stringify({meta:e.meta,scenes:e.scenes,voices:e.voices,lines}));
