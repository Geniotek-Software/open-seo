const key=d=>d.toISOString().slice(0,10);
const day=86400000;
const calendar=/^20\d\d-\d\d-\d\d$/;
export function validDate(s){if(typeof s!=='string'||!calendar.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&key(d)===s;}

export function changelogEntries(markdown){
 return Array.from(markdown.matchAll(/^## \[(20\d\d-\d\d-\d\d)\] ([^\r\n]+)(?:\r?\n|(?![\s\S]))([\s\S]*?)(?=^## |(?![\s\S]))/gm),([,listedDate,title,body])=>{
  const publication=body.match(/^\s*- \*\*(?:上线时间|发布时间|发布日期|上线日期)\*\*[：:]\s*(?:北京时间\s*)?(20\d\d-\d\d-\d\d)(?:[ T]((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d))?\s*(UTC\b|Z\b|[+-]\d\d:\d\d)?)?/m);
  let date=listedDate;
  if(publication&&validDate(publication[1])){
   const [,publishedDate,time,seconds='00',zone]=publication;
   date=publishedDate;
   if(time&&zone){
    const instant=Date.parse(publishedDate+'T'+time+':'+seconds+(zone==='UTC'?'Z':zone));
    if(Number.isFinite(instant))date=key(new Date(instant+8*3600000));
   }
  }
  return {date,title:title.trim(),body,...(date!==listedDate?{listedDate}:{})};
 }).filter(row=>validDate(row.date)&&row.title.length>0&&row.title.length<=200);
}
// Only explicit production timestamps and changed paths, never Git commit dates or QA-only links.
export function pageReleaseVersions(markdown){
 const aliases=new Map([
  ['首页','/'],['Homepage','/'],['About','/about'],['Contact','/contact'],
  ['Projects','/project'],['Academy','/academy'],['Pricing','/service/pricing'],['Launch','/service/product-launch'],
  ['Product Sourcing','/service/product-sourcing'],['Manufacturer Sourcing','/service/manufacturing-sourcing'],
  ['Design Studio','/partnership/design-studio'],['Preferred Manufacturing Network','/partnership/preferred-manufacturing-network']
 ]);
 const pathRe=/https:\/\/www\.geniotekdev\.com(\/[a-z0-9/-]*)?(?=[\s)\x60，。；、]|$)|`(\/(?:[a-z0-9][a-z0-9/-]*)?)`/gi;
 const collect=(text,targets)=>{for(const m of text.matchAll(pathRe))targets.add((m[1]||m[2]||'/').replace(/\/$/,'')||'/')};
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const readable=Object.create(null),seen=new Set();
 for(const {title,body} of changelogEntries(markdown)){
  const timing=body.match(/^\s*- \*\*(?:上线时间|发布时间|发布日期|上线日期|部署标识)\*\*\s*[：:]([^\n]+)/m)?.[1]??'';
  if(!timing||/待核实|待发布|仅已复核/.test(timing))continue;
  const dayMatch=timing.match(/20\d\d-\d\d-\d\d/)?.[0];
  const timeMatch=timing.match(/(20\d\d-\d\d-\d\d)\s+(\d\d:\d\d(?::\d\d)?)\s*UTC\b/)||
   timing.match(/\bUTC\s+(20\d\d-\d\d-\d\d)\s+(\d\d:\d\d(?::\d\d)?)/);
  const china=timing.match(/北京时间\s*(20\d\d-\d\d-\d\d)\s+(\d\d:\d\d(?::\d\d)?)/);
  const isExplicit=/^\s*- \*\*(?:上线时间|发布时间|发布日期|上线日期)\*\*/m.test(body);
  let date,minute=null,at=null;
  const parts=timeMatch??china;
  if(parts){
   if(!isExplicit&&/完成线上复核/.test(timing))continue;
   const text=parts[2].length===5?parts[2]+':00':parts[2];
   const instant=new Date(parts[1]+'T'+text+(timeMatch?'Z':'+08:00'));
   if(!Number.isFinite(+instant)||!validDate(parts[1]))continue;
   const l=Object.fromEntries(local.formatToParts(instant).map(({type,value})=>[type,value]));
   date=l.year+'-'+l.month+'-'+l.day;minute=Number(l.hour)*60+Number(l.minute);
   at=instant.toISOString();
  }else if(isExplicit&&validDate(dayMatch))date=dayMatch;
  if(!date)continue;

  const affected=new Set();
  const scopes=[...body.matchAll(/^\s*- \*\*(?:影响路径|影响范围|改动页面|涉及页面)\*\*\s*[：:]([^\n]+)/gm)].map(x=>x[1]).join(' ');
  const changed=body.match(/^\s*- \*\*变更内容\*\*\s*[：:]([\s\S]*?)(?=^\s*- \*\*|$(?![\s\S]))/m)?.[1]??'';
  const articlesOnly=/\/academy\/:slug|文章详情页|Academy\s*(?:文章|Blog)/.test(scopes+' '+changed)&&!/Academy\s*(?:列表|首页)/.test(changed);
  collect(scopes,affected);collect(changed,affected);
  const scopedAlias=(text,name)=>name==='首页'?/(?:^|[、，覆盖（])首页(?:[、，）\s]|$)/.test(text):
   new RegExp('(?:^|[、，、（\\s])'+name+'(?=$|[、，）\\s]|[^\\x00-\\x7F])','i').test(text);
  for(const [name,path] of aliases){
   const starts=title.startsWith(name+' ');
   const exactContact=/Contact[\s]*(?:页|手机端)/.test(changed)&&/修复|更新/.test(changed);
   const headingPage=(starts&&name!=='Academy'&&!/Navbar 的 About 链接/.test(title))||
    (name==='Academy'&&/Academy\s*(?:列表|首页)/.test(changed))||(name==='Contact'&&exactContact);
   if(headingPage||scopedAlias(scopes,name)||(/全站共享 FAQ/.test(changed)&&new RegExp('覆盖[^）\n]*'+name).test(changed)))affected.add(path);
  }
  // Linking to /academy while editing an article template does not change the hub page.
  if(articlesOnly)affected.delete('/academy');
  if(/Navbar 的 About 链接/.test(title))affected.delete('/about');
  const clean=title.replace(/[<>&\x60\r\n]/g,' ').replace(/https?:\/\/\S+/g,'').trim().slice(0,180);
  if(!clean)continue;
  for(const path of affected){
   const id=path+'|'+(at??date)+'|'+clean;
   if(seen.has(id))continue;seen.add(id);
   (readable[path]??=[]).push({date,minute,at,title:clean,note:releaseNote(changed)});
  }
 }
 // Number page-days before applying the chart filter. Same-day releases append details, not versions.
 return Object.fromEntries(Object.entries(readable).map(([path,items])=>{
  const days=new Map();
  for(const {date,...change} of items.sort((a,b)=>a.date.localeCompare(b.date)||(a.minute??1440)-(b.minute??1440)||(a.at??'').localeCompare(b.at??'')||a.title.localeCompare(b.title))){
   if(!days.has(date))days.set(date,{date,version:days.size+1,changes:[]});
   days.get(date).changes.push(change);
  }
  return [path,[...days.values()]];
 }));
}

function releaseNote(text){
 return text.replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/<[^>]*>/g,' ').replace(/https?:\/\/[^\s，。；、]+/g,'').replace(/\*\*|`/g,'').replace(/\s+/g,' ').trim();
}

// Clarity weekly snapshots are keyed by Monday; the displayed last day is inclusive.
export function clarityWeekCoverage(rows){
 const weeks=Object.keys(rows??{}).filter(d=>validDate(d)&&new Date(d).getUTCDay()===1).sort();
 if(!weeks.length)return null;
 const from=weeks[0],last=weeks.at(-1),to=key(new Date(+new Date(last)+6*day));
 return {count:weeks.length,from,to,hasGaps:(+new Date(last)-+new Date(from))/(7*day)+1>weeks.length};
}
// Page heatmaps and whole-site aggregates have different coverage. Count only
// exact Monday–Sunday page snapshots with real observations (including zero).
export function clarityHeatmapCoverage(...snapshots){
 const weeks=new Map();
 const value=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 function record(week,path){
  if(!validDate(week)||new Date(week).getUTCDay()!==1||!navSeoPath(path))return;
  if(!weeks.has(week))weeks.set(week,new Set());
  weeks.get(week).add(path);
 }
 for(const snapshot of snapshots){
  for(const kind of ['clarityScrollDepth','clarityHeatmaps']){
   for(const [span,pages] of Object.entries(snapshot?.[kind]??{})){
    const [from,to,extra]=span.split('/');
    if(extra!==undefined||!validDate(from)||!validDate(to)||key(new Date(+new Date(from)+6*day))!==to)continue;
    for(const [path,row] of Object.entries(pages??{})){
     if(kind==='clarityHeatmaps'?value(row):[25,50,75,100].some(depth=>value(row?.[depth])))record(from,path);
    }
   }
  }
  for(const [path,observed] of Object.entries(snapshot?.clarityAttentionWeeks??{})){
   for(const [week,bands] of Object.entries(observed??{})){
    if(Array.isArray(bands)&&bands.length===20&&bands.some(b=>Array.isArray(b)&&b.some(value)))record(week,path);
   }
  }
 }
 const coverage=clarityWeekCoverage(Object.fromEntries(weeks));
 if(!coverage)return null;
 const latest=weeks.get([...weeks.keys()].sort().at(-1));
 return {...coverage,latestPageCount:latest.size};
}
const count=n=>Number.isSafeInteger(n)&&n>=0;
const scalar=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const rules={ga4:{sessions:count,activeUsers:count,views:count,engaged:count,whatsapp:count,appointments:count},gsc:{clicks:count,impressions:count,positionWeight:scalar},clarityWeeks:{scroll:n=>scalar(n)&&n<=100,dead:count,rage:count,quick:count}};
// Dashboard-only attribution. The archived GA4 rows remain unchanged.
const emailChannelMembers=['Email','Unassigned','Organic Shopping'];
export const dashboardChannel=name=>emailChannelMembers.includes(name)?'Email':name;
export const rawChannelMembers=name=>dashboardChannel(name)==='Email'?[...emailChannelMembers]:[name];
export const channelSourceSep=' ␟ ';
export function dashboardChannelRows(rows,joint=false){
 const merged=new Map();
 for(const {name,value} of rows){
  if(typeof name!=='string'||!Number.isFinite(value))continue;
  const split=joint?name.indexOf(channelSourceSep):-1;
  if(joint&&split<1)continue;
  const label=split<0?dashboardChannel(name):dashboardChannel(name.slice(0,split))+name.slice(split);
  merged.set(label,(merged.get(label)??0)+value);
 }
 return [...merged].map(([name,value])=>({name,value}));
}
export function cleanRows(source,raw){
 const rule=rules[source],result={};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid data');
 for(const [d,v] of Object.entries(raw)){
  if(!validDate(d)||!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid row');
  if(source==='clarityWeeks'&&new Date(d).getUTCDay()!==1)throw Error('week must start Monday');
  const item={};
  for(const [k,validate] of Object.entries(rule))if(v[k]!=null){
   if(!validate(v[k]))throw Error('invalid value');
   item[k]=v[k];
  }
  if(source==='ga4'&&item.sessions!=null&&item.engaged>item.sessions)throw Error('engaged exceeds sessions');
  if(source==='gsc'&&item.impressions!=null&&item.clicks>item.impressions)throw Error('clicks exceed impressions');
  if(Object.keys(item).length)result[d]=item;
 }
 return result;
}
export const seoArticlePath=p=>typeof p==='string'&&/^\/academy\/[a-z0-9][a-z0-9-]{0,178}$/.test(p);
const navSeoPath=p=>/^\/(?:service(?:\/(?:product-launch|manufacturing-sourcing|product-sourcing|launch-scale-support|pricing))?|academy|hardware-guide|project|about|partnership(?:\/(?:design-studio|preferred-manufacturing-network))?)?$/.test(p);
export function rankSeoArticles(pages,span){
 return Object.entries(pages).flatMap(([path,rows])=>{
  if(!seoArticlePath(path))return [];
  const sample=Object.entries(rows).filter(([d,r])=>d>=span.from&&d<=span.to&&Number.isFinite(r.clicks)&&Number.isFinite(r.impressions));
  if(!sample.length)return [];
  return [{path,clicks:sample.reduce((n,[,r])=>n+r.clicks,0),impressions:sample.reduce((n,[,r])=>n+r.impressions,0)}];
 }).sort((a,b)=>b.clicks-a.clicks||b.impressions-a.impressions||a.path.localeCompare(b.path)).slice(0,20);
}
export function readImport(s){
 const data=JSON.parse(s);
 if(data?.schema!=='geniotek-trends-v1'||data.site!=='www.geniotekdev.com')throw Error('wrong site or schema');
 const r=Object.fromEntries(Object.keys(rules).map(k=>[k,cleanRows(k,data[k]??{})]));
 if(data.gscPages&&typeof data.gscPages==='object'&&!Array.isArray(data.gscPages)){
  r.gscPages={};
  const entries=Object.entries(data.gscPages);
  if(entries.length>400)throw Error('too many SEO paths');
  for(const [path,days] of entries){
   if(!navSeoPath(path)&&!seoArticlePath(path))throw Error('invalid SEO path');
   const cleaned=cleanRows('gsc',days);
   if(Object.keys(cleaned).length)r.gscPages[path]=cleaned;
  }
 }
 const pages={};
 for(const [path,weeks] of Object.entries(data.clarityPageWeeks??{})){
  if(!/^\/(?!\/)[^?#\\\s<>]{0,249}$/.test(path))throw Error('invalid page');
  pages[path]=cleanRows('clarityWeeks',weeks);
 }
 if(Object.keys(pages).length)r.clarityPageWeeks=pages;
 if(data.segments&&typeof data.segments==='object'&&!Array.isArray(data.segments)){
  r.segments={};
  for(const [span,groups] of Object.entries(data.segments)){
   const [from,to,extra]=span.split('/');
   if(extra!==undefined||!validDate(from)||!validDate(to)||from>to)continue;
   const cleaned={};
   for(const kind of ['channel','channelSource','sourceMedium','landing','pageViews','pageTime','pageEngagement','pageBounce','navPageViews','navPageTime','navPageEngagement','navPageBounce']){
    const list=groups?.[kind];
    if(Array.isArray(list))cleaned[kind]=list.filter(x=>typeof x?.name==='string'&&x.name.length<=250&&scalar(x.value)).slice(0,100).map(({name,value})=>({name,value}));
   }
   if(Object.keys(cleaned).length)r.segments[span]=cleaned;
  }
 }
 if(data.clarityHeatmaps&&typeof data.clarityHeatmaps==='object'&&!Array.isArray(data.clarityHeatmaps)){
  r.clarityHeatmaps={};
  for(const [span,paths] of Object.entries(data.clarityHeatmaps)){
   const [from,to,extra]=span.split('/');
   if(extra!==undefined||!validDate(from)||!validDate(to)||from>to)continue;
   const clean=Object.fromEntries(Object.entries(paths??{}).filter(([p,n])=>/^\/(?!\/)[^?#\\\s@<>]{0,249}$/.test(p)&&scalar(n)&&n<=100));
   if(Object.keys(clean).length)r.clarityHeatmaps[span]=clean;
  }
 }
 if(data.clarityScrollDepth!=null){
  const raw=data.clarityScrollDepth;
  if(typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>400)throw Error('invalid scroll periods');
  r.clarityScrollDepth={};
  for(const [span,paths] of Object.entries(raw)){
   const [from,to,extra]=span.split('/');
   if(extra!==undefined||!validDate(from)||!validDate(to)||from>to||!paths||typeof paths!=='object'||Array.isArray(paths)||Object.keys(paths).length>14)throw Error('invalid scroll period');
   const clean={};
   for(const [path,depths] of Object.entries(paths)){
    if(!navSeoPath(path)||!depths||typeof depths!=='object'||Array.isArray(depths))throw Error('invalid scroll page');
    const entries=Object.entries(depths);
    if(entries.some(([k,n])=>!['25','50','75','100'].includes(k)||!scalar(n)||n>100))throw Error('invalid scroll value');
    if(entries.length)clean[path]=Object.fromEntries(entries);
   }
   if(Object.keys(clean).length)r.clarityScrollDepth[span]=clean;
  }
 }
 if(data.clarityAttentionWeeks!=null){
  const raw=data.clarityAttentionWeeks;
  if(typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>14)throw Error('invalid attention pages');
  r.clarityAttentionWeeks={};
  for(const [path,weeks] of Object.entries(raw)){
   if(!navSeoPath(path)||!weeks||typeof weeks!=='object'||Array.isArray(weeks)||Object.keys(weeks).length>156)throw Error('invalid attention page');
   const entries=Object.entries(weeks);
   for(const [date,bands] of entries){
    if(!validDate(date)||new Date(date).getUTCDay()!==1||!Array.isArray(bands)||bands.length!==20)throw Error('invalid attention week');
    if(bands.some(b=>!Array.isArray(b)||b.length!==2||!(b[0]===null||(count(b[0])&&b[0]<86400))||!(b[1]===null||(scalar(b[1])&&b[1]<=100))))throw Error('invalid attention band');
   }
   if(entries.length)r.clarityAttentionWeeks[path]=Object.fromEntries(entries);
  }
 }
 if(data.clarityClickNotes){
  r.clarityClickNotes={};
  for(const [path,weeks] of Object.entries(data.clarityClickNotes)){
   if(!navSeoPath(path)||!weeks||typeof weeks!=='object'||Array.isArray(weeks))throw Error('invalid click page');
   for(const [date,note] of Object.entries(weeks))if(!validDate(date)||new Date(date).getUTCDay()!==1||(note!==null&&(typeof note!=='string'||note.length>500)))throw Error('invalid click record');
   r.clarityClickNotes[path]=weeks;
  }
 }
 const snap=data.clarityRecent;
 if(validDate(snap?.endDay)&&Array.isArray(snap.metrics)){
  const allowed=['Traffic','Scroll Depth','Dead Click Count','Rage Click Count','Quickback Click'];
  const keys=['sessionsCount','totalSessionCount','totalBotSessionCount','sessionsWithMetricPercentage','averageScrollDepth','subTotal'];
  r.clarityRecent={endDay:snap.endDay,metrics:snap.metrics.filter(m=>allowed.includes(m?.metricName)).map(m=>({metricName:m.metricName,fields:Object.fromEntries(Object.entries(m.fields??{}).filter(([k,v])=>keys.includes(k)&&scalar(v)))}))};
 }
 if(!Object.values(r).some(x=>Object.keys(x).length))throw Error('empty file');
 return {schema:data.schema,site:data.site,...r};
}
export function dailyBucket(p,k,data,partial=false){
 if(!p)return {value:null,observed:0,expected:0};
 // Daily active user counts cannot be used as multi-day unique counts.
 if(k==='activeUsers'&&p.from!==p.to)return {value:null,observed:0,expected:Math.max(0,(+new Date(p.to)-+new Date(p.from))/day+1)};
 const from=new Date(p.from),to=new Date(p.to);
 const keys=({engagement:['engaged','sessions'],ctr:['clicks','impressions'],position:['positionWeight','impressions']})[k]||[k];
 const sums=keys.map(()=>0);
 let observed=0,expected=0;
 for(let d=from;d<=to;d=new Date(+d+day)){
  expected++;
  const row=data?.[key(d)];
  if(!row||!keys.every(x=>Number.isFinite(row[x])))continue;
  observed++;
  keys.forEach((x,i)=>sums[i]+=row[x]);
 }
 const value=observed&&((partial&&expected>1)||observed===expected)?keys.length===1?sums[0]:sums[1]>0?sums[0]/sums[1]*(k==='position'?1:100):null:null;
 return {value,observed,expected};
}
export function monthlyVisitors(p,report){
 if(!p)return {value:null,observed:0,expected:0};
 const start=new Date(p.from),end=new Date(p.to),expected=(+end-+start)/day+1;
 const n=report?.rows?.[p.from.slice(0,7)];
 const covered=report?.from<=p.from&&report.through>=p.from;
 const observed=covered&&count(n)?(+new Date(report.through<p.to?report.through:p.to)-+start)/day+1:0;
 return {value:observed?n:null,observed,expected};
}
// A date range can only use provider snapshots whose whole Mon–Sun week is inside it.
export function completeWeekStarts({from,to}){
 if(!validDate(from)||!validDate(to)||from>to)return [];
 const step=86400000, start=new Date(from+'T00:00:00Z'), end=+new Date(to+'T00:00:00Z');
 const out=[];
 for(let t=+start+((8-start.getUTCDay())%7)*step;t+6*step<=end;t+=7*step)out.push(new Date(t).toISOString().slice(0,10));
 return out;
}
export function weekHistory(to){
 if(!validDate(to))return [];
 const end=new Date(to), start=new Date(+end-(end.getUTCDay()+6)%7*day);
 return Array.from({length:8},(_,i)=>{const d=new Date(+start-(7-i)*7*day);return {from:key(d),to:key(new Date(+d+6*day))}});
}

// Only exact Monday-to-Sunday snapshots become historical trend points.
export function archivedSegmentWeeks(current,previous,kind,hosted={},local={}){
 const bounds=[current,previous].filter(p=>validDate(p?.from)&&validDate(p?.to)&&p.from<=p.to);
 if(!bounds.length)return [];
 const from=bounds.map(p=>p.from).sort()[0],to=bounds.map(p=>p.to).sort().at(-1);
 const start=new Date(from+'T00:00:00Z'),end=new Date(to+'T00:00:00Z');
 const first=new Date(+start+((8-start.getUTCDay())%7)*day);
 const weeks=[];
 for(let d=first;+d+6*day<=+end;d=new Date(+d+7*day)){
  const begin=key(d),finish=key(new Date(+d+6*day));
  if(!bounds.some(p=>p.from<=begin&&p.to>=finish))continue;
  const tag=begin+'/'+finish;
  weeks.push({from:begin,to:finish,rows:hosted[tag]?.[kind]??local[tag]?.[kind]??[]});
 }
 return weeks;
}
