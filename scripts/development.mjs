import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const config=JSON.parse(readFileSync('seed/site-data.json','utf8'))
mkdirSync('dist/assets/photos',{recursive:true})
for(const file of ['11u-champions.jpg','dodgers-huddle.jpg']){
  copyFileSync('seed/photos/'+file,'dist/assets/photos/'+file)
}
const remote=process.argv.includes('--publish')
const wrangler=(...args)=>execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--config','wrangler.dev.toml'],{stdio:'inherit'})
if(remote){
  wrangler('d1','execute','hmba-dev','--remote','--file=migrations/0002_website_content.sql','--yes')
  wrangler('d1','execute','hmba-dev','--remote','--file=migrations/0003_media_tags.sql','--yes')
  wrangler('d1','execute','hmba-dev','--remote','--file=migrations/0004_volunteer_administration.sql','--yes')
  wrangler('d1','execute','hmba-dev','--remote','--file=migrations/0005_contact_messages.sql','--yes')
  const seed=JSON.stringify(config).replaceAll("'","''")
  mkdirSync('.wrangler',{recursive:true})
  writeFileSync('.wrangler/development-seed.sql', "INSERT OR IGNORE INTO seasons (year,site) VALUES ("+Number(config.season)+",'"+seed+"');")
  wrangler('d1','execute','hmba-dev','--remote','--file=.wrangler/development-seed.sql','--yes')
  wrangler('deploy')
}else wrangler('deploy','--dry-run')
