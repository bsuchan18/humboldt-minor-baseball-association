import type {PhotoTags} from './media.ts'
import {defaultDiamonds,validateDiamondRoster} from './diamonds.ts'
// The shared content model drives both server-side validation and the editor forms.
// Keep layout and markup in the site, and editable language and records in this model.
export type ContentRecord = Record<string, unknown>
export type SiteDocument = ContentRecord
export type Field = { key:string; label:string; type?:'text'|'long'|'number'|'checkbox'|'url'|'registration'|'widget'|'image'|'select'|'date'|'phone'; optional?:boolean; max?:number; min?:number; choices?:readonly string[]; help?:string }
export type Group = { path:string; title:string; fields:Field[]; list?:boolean; limit?:number; itemLabel?:string }
export type Page = { title:string; description:string; groups:Group[] }
const text = (key:string,label:string,max=100,optional=false):Field=>({key,label,max,optional})
const long = (key:string,label:string,max=500,optional=false):Field=>({key,label,type:'long',max,optional})
const url = (key:string,label:string,optional=false):Field=>({key,label,type:'url',max:1000,optional})
const num = (key:string,label:string,min:number,max:number,optional=false):Field=>({key,label,type:'number',min,max,optional})
const check = (key:string,label:string):Field=>({key,label,type:'checkbox'})
const select = (key:string,label:string,choices:readonly string[],optional=false):Field=>({key,label,type:'select',choices,optional})
const image = (key:string,label:string):Field=>({key,label,type:'image',optional:true})
export const linkLabels = {registration:'Registration directory',schedule:'Schedule',standings:'Scores and standings',locations:'TeamLinkt locations',contact:'HMBA contact form',app:'TeamLinkt app',facebook:'Facebook',hatProduct:'Team cap product',baseballSask:'Baseball Saskatchewan',batRules:'Bat rules',baseballCanada:'Baseball Canada',kidsport:'KidSport Saskatchewan'}
const linkKeys=Object.keys(linkLabels)
export const visibilityLabels = {registrationCta:'Registration buttons',diamondReport:'Diamond report',noticeboard:'Noticeboard',stories:'Photo carousel, cards and trophies',divisions:'Division guide',operationsDesk:'Schedules and scores',ballparks:'Ballparks',headwearCard:'Team cap guide',sponsors:'Sponsors and support',familyGuide:'Family guide',alumni:'Alumni (needs at least one alumni entry)'}
// Junior and Senior are HMBA groupings; Baseball Sask publishes one Rally Cap age band.
export const rallyIds=['rally-junior','rally-senior'] as const
export const divisionIds=[...rallyIds,'11u','13u','15u','18u'] as const
export const alumniPaths={college:'College baseball',teamSask:'Team Sask',nationals:'National championships'}
export const copyDefaults = {
  tagline:'Our city. Our team. Our Dodgers.', welcomeEyebrow:'WELCOME TO THE CLUBHOUSE',welcomeTitle:'More than a game.',welcomeAccent:'A place to belong.',welcomeText:'First-time families, returning players, coaches and fans. This is your home base for Humboldt Minor Baseball (Rally Cap, 11U & 13U) and our pathway into East Central Baseball (15U & 18U).',
  trophyTitle:'THE TROPHY ROOM.',trophyIntro:'Choose a banner to see the championship final.',alumniTitle:'WHERE OUR DODGERS WENT NEXT.',alumniIntro:'Players who got their start in Humboldt and went on to college baseball, Team Sask or national championships.',cardsTitle:'DODGERS BASEBALL CARDS.',cardsFooter:'Have a team photo or a favourite Dodgers memory?',noticeTitle:'THE NOTICEBOARD',divisionsTitle:'FIND YOUR DIVISION.',divisionIntro:'Find whether your player plays locally with HMBA (Rally Cap–13U) or regionally with East Central Baseball (15U–18U).',deskTitle:'THE OPERATIONS DESK.',deskNote:'HMBA registration, schedules and team communications stay with TeamLinkt. 15U & 18U are coordinated by East Central Baseball Association.',parksTitle:'OUR HOME TURF.',familyTitle:'AROUND THE CLUBHOUSE.',faqTitle:'New season. Good questions.',volunteerTitle:'GOOD BASEBALL.',volunteerAccent:'GREAT PEOPLE.',volunteerText:'Coaches. Umpires. Volunteers. Local supporters. A baseball community takes all of us.',supportTitle:'BACK THE NEXT',supportAccent:'GENERATION.',supportText:'Help keep baseball growing in Humboldt. Connect with HMBA to ask about sponsorship and ways to support our players.',mailingAddress:'Box 1706 · Humboldt, SK · S0K 2A0',phone:'639-535-0217',seoTitle:'Humboldt Minor Baseball • Dodgers Nation',seoDescription:'Your Humboldt Minor Baseball clubhouse. Rally Cap, 11U and 13U divisions, 15U & 18U East Central Baseball pathway, local ballparks, and TeamLinkt registration and schedules.'
}
export const faqDefaults = [
 {question:'How do I register my player?',answer:'For Rally Cap, 11U and 13U, use the registration button to visit Humboldt Minor Baseball’s TeamLinkt forms. If your player is in 15U or 18U, baseball is run by East Central Baseball Association (ECBA) — contact HMBA for the current ECBA registration link.',link:'registration',action:'Registration'},
 {question:'Which divisions does HMBA run vs. East Central Baseball?',answer:'Humboldt Minor Baseball Association operates Junior Rally Cap, Senior Rally Cap, 11U and 13U locally in Humboldt. Regional 15U and 18U teams are operated by East Central Baseball Association (ECBA), uniting players from Humboldt and surrounding communities.',link:'',action:''},
 {question:'What equipment and hat will my player need?',answer:'Players bring their own glove, batting helmet, athletic supporter/cup, grey baseball pants (11U+) and cleats (runners are fine for Rally Cap). Ask your coach before buying a bat, as rules vary by division. For official team caps, HMBA typically uses the Richardson PTS20 Pulse R-Flex ordered through your team or association.',link:'batRules',action:'Check current Baseball Sask bat rules'},
 {question:'Where do I find schedule or weather updates?',answer:'Check your team’s TeamLinkt schedule and team chat. For weather or field changes, confirm with your coach before travelling. An unposted diamond status does not mean a field is open.',link:'schedule',action:'TeamLinkt schedule'},
 {question:'Is financial assistance available?',answer:'Yes. Families can apply through KidSport Saskatchewan or Canadian Tire Jumpstart. Let the HMBA registrar know when registering so we can help coordinate your funding application.',link:'kidsport',action:'KidSport Saskatchewan'},
]
export const packingDefaults=['Glove','Batting helmet','Uniform & cap','Cleats or runners','Supporter / cup','Water bottle'].map(name=>({name}))
export const deskDefaults = {
 schedule:{title:'THE NEXT FIRST PITCH.',eyebrow:'SCHEDULES & GAME DETAILS',description:'Find your team, game times and locations on the official Humboldt Minor Baseball schedule for Rally Cap, 11U and 13U.',action:'Open the team schedule',sideTitle:'YOUR TEAM. YOUR SCHEDULE.',sideText:'Use the team and division filters in TeamLinkt. Check your team messages for weather updates before leaving for the diamond.'},
 standings:{title:'FOLLOW THE GAME.',eyebrow:'SCORES & SEASON RESULTS',description:'Head to HMBA’s published TeamLinkt results to see the latest available scores.',action:'View published results',sideTitle:'EVERY INNING COUNTS.',sideText:'Published results depend on updates from the team or league. Ask your coach where your league’s standings are maintained.'},
 registration:{title:'YOUR NEXT INNING.',eyebrow:'HMBA · RALLY CAP, 11U & 13U',description:'Explore available HMBA registration forms in TeamLinkt. (For 15U and 18U, players register through East Central Baseball Association.)',action:'Register on TeamLinkt',sideTitle:'BEFORE YOU SIGN UP.',sideText:'Have your player’s details ready. Looking for KidSport or Jumpstart support, or 15U/18U ECBA contacts? Reach out to HMBA.'},
 app:{title:'TAKE THE TEAM WITH YOU.',eyebrow:'THE TEAMLINKT TEAM APP',description:'Keep team communications and schedules close at hand. Access your team through the TeamLinkt app.',action:'Get the TeamLinkt app',sideTitle:'ALREADY ON A TEAM?',sideText:'Sign in with the email associated with your player or team invitation. If you cannot find your team, contact your coach or HMBA.'},
}
const deskFields = [text('eyebrow','Small heading'),text('title','Headline'),long('description','Description'),text('action','Button text'),text('sideTitle','Helpful tip headline'),long('sideText','Helpful tip')]
export const pages:Page[] = [
 {title:'Homepage',description:'Headline, welcome message and visible sections.',groups:[
  {path:'copy',title:'Welcome and homepage',fields:[text('tagline','Hero tagline',160),text('welcomeEyebrow','Welcome label'),text('welcomeTitle','Welcome headline'),text('welcomeAccent','Welcome second line'),long('welcomeText','Welcome message'),text('noticeTitle','Noticeboard heading'),text('trophyTitle','Trophy room heading'),text('trophyIntro','Trophy room instructions',180),text('cardsTitle','Baseball cards heading'),text('cardsFooter','Story invitation',180),text('divisionsTitle','Division guide heading'),long('divisionIntro','Division guide introduction'),text('deskTitle','Operations desk heading'),long('deskNote','TeamLinkt footer note'),text('parksTitle','Ballparks heading')]},
  {path:'visibility',title:'Show on website',fields:Object.entries(visibilityLabels).map(([key,label])=>check(key,label))},
  {path:'bulletins',title:'Permanent noticeboard information',list:true,limit:12,itemLabel:'Notice',fields:[text('category','Category'),text('title','Headline'),long('text','Message',400),select('link','Link destination',linkKeys,true),text('action','Link text',100,true)]},
 ]},
 {title:'Photo stories',description:'Create and reorder photo stories for the hero carousel and baseball cards.',groups:[{path:'stories',title:'Photo stories',list:true,limit:40,itemLabel:'Story',fields:[text('eyebrow','Category',80),text('title','Card headline',90),long('summary','Card story',300),image('image','Photo'),text('alt','Image description (alt text)',180,true),check('hero','Show photo in homepage carousel'),check('card','Show as baseball card'),text('actionLabel','Story link label',80,true),select('actionUrlKey','Link destination',linkKeys,true),url('actionUrl','Or custom link',true),text('creditLabel','Photo credit',160,true),url('creditUrl','Photo credit link',true)]}]},
 {title:'Trophy room',description:'Add confirmed championships, final scores and archive stories.',groups:[{path:'championships',title:'Championships',list:true,limit:40,itemLabel:'Championship',fields:[num('year','Championship year',1900,2100),text('division','Division'),text('opponent','Final opponent'),num('runs','Dodgers final score',0,99),num('against','Opponent final score',0,99),text('title','Story headline'),long('story','Championship story',900),url('source','Official result or source'),check('featureCard','Include an archive baseball card')]}]},
 {title:'Alumni',description:'Celebrate players who developed with HMBA. Entries stay off the public website until you turn on Alumni under Homepage → Show on website, then publish.',groups:[
  {path:'copy',title:'Alumni section',fields:[text('alumniTitle','Alumni heading'),long('alumniIntro','Alumni introduction',300)]},
  {path:'alumni',title:'Alumni players',list:true,limit:100,itemLabel:'Alumni player',fields:[text('name','Player name',80),check('college','Played college baseball'),check('teamSask','Played for Team Sask'),check('nationals','Played at a national championship'),text('headline','School, team or event',120,true),text('years','Years with HMBA',40,true),long('story','Their story',600,true),image('image','Photo'),text('alt','Image description (alt text)',180,true),url('source','Link to an article or roster',true),check('permission','The player, or a parent if under 18, agreed to be featured')]},
 ]},
 {title:'Season & divisions',description:'Update the public age guide and division descriptions. Junior and Senior Rally Cap can share the same birth years until HMBA sets the split. Registration remains with TeamLinkt.',groups:[{path:'',title:'Season guide',fields:[num('season','Guide year',2000,2100),text('divisionalChartLabel','Official age chart label',150),url('divisionalChartUrl','Official age chart URL')]},{path:'divisions',title:'Division age bands',list:true,limit:6,itemLabel:'Division',fields:[select('id','Division code',divisionIds),text('name','Display name'),num('minYear','Youngest birth year in range (numeric minimum)',1900,2100),num('maxYear','Numeric maximum birth year (blank = or later)',1900,2100,true),select('operator','Association',['HMBA','ECBA']),text('focus','Focus',140),long('description','Description',600)]}]},
 {title:'TeamLinkt & links',description:'Keep registration, schedules and external resources up to date.',groups:[{path:'links',title:'Official links',fields:Object.entries(linkLabels).filter(([key])=>key!=='contact').map(([key,label])=>key==='registration'?{key,label,type:'registration',max:1000}:url(key,label))},{path:'teamlinktWidgets',title:'Optional TeamLinkt embeds',fields:['scheduleUrl','standingsUrl'].map(key=>({key,label:key==='scheduleUrl'?'Schedule widget URL':'Scores widget URL',type:'widget',optional:true,max:1000}))},...Object.keys(deskDefaults).map(key=>({path:'desk.'+key,title:key[0].toUpperCase()+key.slice(1)+' panel',fields:deskFields})),{path:'tonightGames',title:'Optional game-day highlights',list:true,limit:30,itemLabel:'Game',fields:[{key:'date',label:'Date (Saskatchewan)',type:'date'},text('title','Game title'),text('detail','Game details',180)]}]},
 {title:'Ballparks',description:'Maintain ballpark directions and the individual fields available in the Diamond Report. Publish the field list before Grounds volunteers can update it.',groups:[{path:'diamondLocations',title:'Diamond Report fields',list:true,limit:25,itemLabel:'Diamond',fields:[text('name','Diamond name',70),text('park','Park / location',100,true)]},{path:'parks',title:'Ballparks',list:true,limit:25,itemLabel:'Ballpark',fields:[text('name','Park name'),text('label','Diamond / field label'),text('location','Map search address',200),long('detail','Location notes',400)]}]},
 {title:'Family guide',description:'Update FAQs, equipment, volunteer information and the team cap guide.',groups:[{path:'copy',title:'Family and volunteer section',fields:[text('familyTitle','Section heading'),text('faqTitle','FAQ heading'),text('volunteerTitle','Volunteer headline'),text('volunteerAccent','Volunteer second line'),long('volunteerText','Volunteer message')]},{path:'faqs',title:'Questions and answers',list:true,limit:30,itemLabel:'FAQ',fields:[text('question','Question',160),long('answer','Answer',1000),select('link','Optional resource link',linkKeys,true),text('action','Link label',100,true)]},{path:'packingList',title:'Game-day packing checklist',list:true,limit:20,itemLabel:'Item',fields:[text('name','Equipment item',80)]},{path:'headwear',title:'Team cap',fields:[text('eyebrow','Cap label'),text('model','Cap model'),long('summary','Cap details'),url('url','Product URL')]},{path:'headwear.specs',title:'Cap specifications',list:true,limit:12,itemLabel:'Specification',fields:[text('label','Label',60),text('value','Value',200)]}]},
 {title:'Sponsors & contact',description:'Add sponsors and update association contact and support information.',groups:[{path:'sponsors',title:'Sponsors',list:true,limit:40,itemLabel:'Sponsor',fields:[text('name','Sponsor name'),url('url','Website',true),image('logo','Logo (optional)')]},{path:'copy',title:'Support, contact and search details',fields:[text('supportTitle','Support headline'),text('supportAccent','Support second line'),long('supportText','Support message'),text('mailingAddress','Mailing address',200),{key:'phone',label:'Public phone number',type:'phone',optional:true,max:30},text('seoTitle','Website title',120),long('seoDescription','Search description',300)]}]}
]
export function getPath(source:unknown,path:string):unknown { return path ? path.split('.').reduce<unknown>((v,k)=>v && typeof v==='object' ? (v as ContentRecord)[k] : undefined,source):source }
export function setPath(source:ContentRecord,path:string,value:unknown):ContentRecord { if(!path)return value as ContentRecord; const [first,...rest]=path.split('.'); return {...source,[first]:rest.length?setPath((source[first]??{}) as ContentRecord,rest.join('.'),value):value} }
export const builtinPhotos = ['assets/photos/dodgers-huddle.jpg','assets/photos/11u-champions.jpg','assets/HMBA_Logo_white.png'] as const
export const uploadPath = /^assets\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/
export const maxPhotoBytes=300_000, maxPhotos=500
const record=(v:unknown):ContentRecord=>v && typeof v==='object' && !Array.isArray(v) ? v as ContentRecord : {}
// Content saved before the split has one Rally Cap entry. Keep its wording and birth years for both groups.
function splitRallyCap(divisions:unknown):unknown {
 if(!Array.isArray(divisions))return divisions
 return divisions.flatMap(d=>record(d).id!=='rally'?[d]:[
  {...d,id:'rally-junior',name:'Junior Rally Cap'},
  {...d,id:'rally-senior',name:'Senior Rally Cap',focus:'The next step before 11U.'},
 ])
}
export function withDefaults(base:unknown):SiteDocument {
 const site=structuredClone(record(base))
 site.copy={...copyDefaults,...record(site.copy)}; site.visibility={familyGuide:true,alumni:false,...record(site.visibility)}
 // Contact is the form on our own site. This also replaces the TeamLinkt address in content saved earlier.
 site.links={...record(site.links),contact:'#contact'}
 site.faqs=site.faqs??structuredClone(faqDefaults);site.packingList=site.packingList??structuredClone(packingDefaults)
 site.desk=Object.fromEntries(Object.entries(deskDefaults).map(([key,defaults])=>[key,{...defaults,...record(record(site.desk)[key])}]))
 site.stories=Array.isArray(site.stories)?site.stories.map(x=>({hero:true,card:true,...record(x)})):[]
 site.championships=Array.isArray(site.championships)?site.championships.map(x=>({featureCard:false,...record(x)})):[]
 site.divisions=splitRallyCap(site.divisions)
 site.alumni=Array.isArray(site.alumni)?site.alumni:[]
 site.diamondLocations=site.diamondLocations??structuredClone(defaultDiamonds)
 return site
}
function https(v:string) { try {const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password} catch{return false} }
function validDate(v:string){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v}
export function validateSite(raw:unknown, previous:SiteDocument):SiteDocument {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Website content must be an object.')
 // Copy fields from known forms only; keep non-editor-managed field status and future seed fields from published base.
 let next=structuredClone(previous)
 const source=raw as ContentRecord
 for(const page of pages) for(const group of page.groups){
  const value=getPath(source,group.path)
  if(group.path==='diamondLocations'){next=setPath(next,group.path,validateDiamondRoster(value??previous.diamondLocations??defaultDiamonds));continue}
  function fields(input:unknown,context:string):ContentRecord {
   if(!input||typeof input!=='object'||Array.isArray(input))throw Error(`${context} is missing.`)
   const out:ContentRecord={}
   for(const f of group.fields){
    let v=(input as ContentRecord)[f.key]
    const label=`${context}: ${f.label}`
    if(f.type==='checkbox'){if(typeof v!=='boolean')throw Error(`${label} must be true or false.`);out[f.key]=v;continue}
    if(f.type==='number'){
     if(f.optional&&(v===null||v==='')){out[f.key]=null;continue}
     if(typeof v!=='number'||!Number.isInteger(v)||v<(f.min??0)||v>(f.max??2100))throw Error(`${label} must be a whole number from ${f.min} to ${f.max}.`)
     out[f.key]=v;continue
    }
    if(v===undefined&&f.optional)v=''
    if(typeof v!=='string'||v.length>(f.max??2000))throw Error(`${label} is missing or too long.`)
    v=v.trim(); const s=v as string
    if(!s&&!f.optional)throw Error(`${label} is required.`)
    if(s&&['url','registration','widget'].includes(f.type??'')&&!https(s))throw Error(`${label} must be a valid HTTPS link.`)
    if(s&&f.type==='registration'){const u=new URL(s);if(u.origin!=='https://app.teamlinkt.com'||!u.pathname.startsWith('/register/'))throw Error('Registration must link directly to TeamLinkt registration.')}
    if(s&&f.type==='widget'){const h=new URL(s).hostname;if(h!=='teamlinkt.com'&&!h.endsWith('.teamlinkt.com'))throw Error(`${label} must be a TeamLinkt embed.`)}
    if(s&&f.type==='select'&&!f.choices?.includes(s))throw Error(`${label} is not a valid option.`)
    if(s&&f.type==='date'&&!validDate(s))throw Error(`${label} is invalid.`)
    if(s&&f.type==='phone'&&!/^\+?[\d ()-]{7,30}$/.test(s))throw Error(`${label} must contain a phone number.`)
    if(s&&f.type==='image'&&!builtinPhotos.includes(s as typeof builtinPhotos[number])&&!uploadPath.test(s))throw Error(`${label} must be selected from the photo library.`)
    out[f.key]=s
   }return out
  }
  if(group.list){if(!Array.isArray(value)||value.length>(group.limit??40))throw Error(`${group.title} has too many or missing items.`);next=setPath(next,group.path,value.map((item,i)=>fields(item,`${group.title} #${i+1}`)))}
  else next=setPath(next,group.path,{...record(getPath(next,group.path)),...fields(value,group.title)})
 }
 const season=next.season as number, divisions=next.divisions as ContentRecord[]
 if(divisions.length!==divisionIds.length||divisionIds.some(id=>divisions.filter(d=>d.id===id).length!==1))throw Error('Keep exactly one of each of the six division codes.')
 for(const d of divisions){
  const min=d.minYear as number,max=d.maxYear as number|null
  if(min>season||(max!==null&&(max<min||max>season)))throw Error(`Invalid birth-year range for ${d.name}.`)
  if(d.operator!== (['15u','18u'].includes(String(d.id))?'ECBA':'HMBA'))throw Error(`Check the association for ${d.name}.`)
  d.years=max===null?`${min} or later`:min===max?String(min):`${min}-${max}`;d.operatorLabel=d.operator==='HMBA'?'Humboldt Minor Baseball':'East Central Baseball Association'
 }
 const [junior,senior]=rallyIds.map(id=>divisions.find(d=>d.id===id)!)
 // An identical Junior/Senior range means HMBA has not set the split yet; it counts as one band.
 const shared=junior.minYear===senior.minYear&&junior.maxYear===senior.maxYear
 if(!shared&&Number(junior.minYear)<=Number(senior.minYear))throw Error('Junior Rally Cap must have later birth years than Senior Rally Cap, or exactly the same range.')
 const ordered=divisions.filter(d=>!shared||d!==senior).sort((a,b)=>Number(a.minYear)-Number(b.minYear));for(let i=1;i<ordered.length;i++)if(Number(ordered[i-1].maxYear??season)>=Number(ordered[i].minYear))throw Error('Division birth-year ranges must not overlap.')
 for(const s of next.stories as ContentRecord[]){if(s.image&&!s.alt)throw Error(`Add image alt text for ${s.title}.`);if(s.hero&&!s.image)throw Error(`Choose a photo or turn off the hero carousel for ${s.title}.`);if(s.actionUrl&&s.actionUrlKey)throw Error(`Choose one link destination for ${s.title}.`);if((s.actionUrl||s.actionUrlKey)&&!s.actionLabel)throw Error(`Add a story link label for ${s.title}.`);if(s.creditUrl&&!s.creditLabel)throw Error(`Add a photo credit label for ${s.title}.`)}
 for(const a of next.alumni as ContentRecord[]){
  if(!Object.keys(alumniPaths).some(key=>a[key]))throw Error(`Choose college, Team Sask or a national championship for ${a.name}.`)
  if(a.image&&!a.alt)throw Error(`Add image alt text for ${a.name}.`)
  if(record(next.visibility).alumni&&!a.permission)throw Error(`Confirm that ${a.name} agreed to be featured before showing Alumni on the website.`)
 }
 for(const g of next.championships as ContentRecord[])if(Number(g.runs)<=Number(g.against))throw Error(`The championship final for ${g.division} must be a Dodgers win.`)
 for(const f of [...next.faqs as ContentRecord[],...next.bulletins as ContentRecord[]])if(f.link&&!f.action)throw Error('Add a label for every optional resource link.')
 ;(next.parks as ContentRecord[]).forEach((p,i)=>p.number=String(i+1).padStart(2,'0'))
 if(!(next.packingList as unknown[]).length)throw Error('Keep at least one game-day packing item.')
 return next
}
export function photoIds(site:SiteDocument):string[]{return [...new Set([...([...(site.stories??[]) as ContentRecord[],...(site.alumni??[]) as ContentRecord[]]).map(x=>x.image),...((site.sponsors??[]) as ContentRecord[]).map(x=>x.logo)].flatMap(x=>typeof x==='string'&&uploadPath.test(x)?[uploadPath.exec(x)![1]]:[]))]}
export type MediaItem={id:string;name:string;alt:string;bytes:number;width:number;height:number;createdAt:string;path:string;tags:PhotoTags}
export type WebsiteState={revision:number;published:SiteDocument;draft:SiteDocument|null;hasPrevious:boolean;updatedAt:string|null;guideYear:number}
