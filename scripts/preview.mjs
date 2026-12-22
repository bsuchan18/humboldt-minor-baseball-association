import { build } from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'
const out='.wrangler/preview'
const legacyEntry={name:'offline-registrar',enforce:'pre',transformIndexHtml:{order:'pre',handler:html=>html.replace('./main.tsx','./legacy-registrar.tsx')}}
await build({plugins:[legacyEntry],base:'./',build:{outDir:out,copyPublicDir:false,rollupOptions:{output:{inlineDynamicImports:true}}}})
const read=name=>readFileSync(out+'/admin/'+name,'utf8')
const html=read('index.html')
const js=read(html.match(/src="([^"]+\.js)"/)[1])
const css=read(html.match(/href="([^"]+\.css)"/)[1])
const crest='data:image/png;base64,'+readFileSync('public/assets/HMBA_Logo_white.png').toString('base64')
const demo=`
const local = new Map();
window.fetch=async(path,options={})=>{
 if(!/^\\/api\\/(forms|totals)\\/\\d+$/.test(path))throw Error("Offline preview");
 const rows=local.get(path)||{};
 if(options.method==='PUT'){
   Object.assign(rows,JSON.parse(options.body))
   local.set(path, rows)
   return Response.json({ok:true})
 }
 return Response.json(Object.entries(rows).map(([division,v])=>({division,count:v,url:v,updated:new Date().toISOString()})))
};
`
const content=js.replaceAll('/assets/HMBA_Logo_white.png',crest).replaceAll('</script','<\\/script')
writeFileSync('Clubhouse-Registrar.html',html.replace(/<script.*?<\/script>/,'').replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+css+'header a{display:none}</style>').replace('<body>','<body><div style="background:#ffdf94;text-align:center;padding:10px;font-weight:bold">Offline demo · Changes reset when you refresh · Use sample data</div>').replace('</body>',()=>'<script type="module">'+demo+'\n'+content+'</script></body>'))
