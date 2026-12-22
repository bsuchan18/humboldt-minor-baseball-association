import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const config=JSON.parse(readFileSync('seed/site-data.json','utf8'))
mkdirSync('.wrangler',{recursive:true})
const sql="INSERT OR IGNORE INTO seasons (year,site) VALUES ("+Number(config.season)+",'"+JSON.stringify(config).replaceAll("'","''")+"');"
writeFileSync('.wrangler/site.sql',sql)
function local(...args){
  execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--local'],{stdio:'inherit'})
}
local('d1','execute','clubhouse','--file=.wrangler/site.sql')
for(const file of ['11u-champions.jpg','dodgers-huddle.jpg']){
  local('r2','object','put','hmba-media-local/'+file,'--file=seed/photos/'+file,'--content-type=image/jpeg')
}
