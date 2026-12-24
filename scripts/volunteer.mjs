import { build } from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'
const out='.wrangler/preview'
await build({mode:'demo',base:'./',build:{outDir:out,copyPublicDir:false}})
const read=name=>readFileSync(out+'/admin/'+name,'utf8')
const html=read('index.html')
const js=read(html.match(/src="([^"]+\.js)"/)[1])
const css=read(html.match(/href="([^"]+\.css)"/)[1])
const crest='data:image/png;base64,'+readFileSync('public/assets/HMBA_Logo_white.png').toString('base64')
const content=js.replaceAll('/assets/HMBA_Logo_white.png',crest).replaceAll('</script','<\\/script')
writeFileSync('Clubhouse-Volunteer.html',html.replace(/<script.*?<\/script>/,'').replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+css+'</style>').replace('<body>','<body><div style="background:#ffdf94;text-align:center;padding:10px;font-weight:bold">Offline demo &middot; Changes reset on refresh &middot; Use sample data</div>').replace('</body>',()=>'<script type="module">\n'+content+'</script></body>'))
