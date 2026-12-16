import {readReport} from './read.mjs';
import {groups,metrics,options as demoOptions,periods,value,breakdowns,distribute,currentCalendar,customPeriod,segmentTypes,dateTickIndices,missingDateLinks,addDailyBreakdown} from './trends-data.en.mjs';
import {readImport,cleanRows,clarityWeekCoverage,dailyBucket,monthlyVisitors,weekHistory,archivedSegmentWeeks,completeWeekStarts,rankSeoArticles,dashboardChannel,dashboardChannelRows,channelSourceSep} from './import-data.mjs';
import {createWeeklyView,weeklyLabel} from './weekly-report.mjs';
const isDemo=false;
const liveCalendar=isDemo?null:currentCalendar();
const options=isDemo?demoOptions:liveCalendar.options;
const el=id=>document.getElementById(id);
const nf=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const fmt=(n,k)=>n==null?'Unavailable':nf.format(n)+(metrics[k][1]==='%'?'%':'');
const fmtRange=p=>p.from.replaceAll('-','/')+' to '+p.to.replaceAll('-','/');
const customLimits={min:isDemo?'2025-01-01':liveCalendar.start.toISOString().slice(0,10),max:isDemo?'2026-11-30':liveCalendar.end.toISOString().slice(0,10)};
const datesBack=(d,n)=>new Date(+new Date(d)-n*86400000).toISOString().slice(0,10);
let customDates={from:[customLimits.min,datesBack(customLimits.max,6)].sort().at(-1),to:customLimits.max};
const currentDates=Object.fromEntries(Object.keys(options).map(k=>[k,options[k][0]]));

let archive={}, hosted={}, online={}, statuses={};

const sources={ga4:'GA4',gsc:'Search Console',clarity:'Clarity'};
const sourceKey=k=>['impressions','clicks','position','ctr'].includes(k)?'gsc':'ga4';
const states={not_configured:'Disconnected',ready:'Ready',ok:'Connected',empty:'No data returned',unavailable:'Connection unavailable',quota:'Quota exhausted',not_authorized:'Authorization failed',upstream_error:'Source error',invalid_config:'Invalid configuration',invalid_data:'Invalid response',timezone_mismatch:'GA4 reporting time zone mismatch',loading:'Loading'};
let mode='week',group='traffic',metric='sessions',period,lastWidth=0;
let weeklyOpen=!isDemo&&new URLSearchParams(location.search).get('view')==='weekly';
const weeklyView=()=>createWeeklyView(el('weeklyReport'),()=>({ga4:actualRows('ga4'),gsc:actualRows('gsc'),gscPages:historical('gscPages'),clarity:historical('clarityWeeks'),segments:historical('segments'),weeks:liveCalendar.options.week,through:customLimits.max}));
let weekly;
const hostScopeChange='2026-11-02';
const legacyScopeNote='Some older GA4 acquisition and page snapshots excluded Chinese but have an unverified hostname filter.';
const periodSpans=()=>[period.current,period.previous].filter(Boolean);
// Date-only UTC arithmetic matches the calendar keys stored by GA4.
const segmentDays=()=>periodSpans().slice().reverse().flatMap(span=>
 Array.from({length:Math.max(0,(+new Date(span.to)-+new Date(span.from))/86400000+1)},(_,i)=>{
  const date=datesBack(span.from,-i);
  return {from:date,to:date};
 }));
const periodLabels=()=>mode==='custom'?['Selected dates']:period.previous?['Current','Previous']:[period.title];
const touchesLegacy=()=>!isDemo&&periodSpans().some(x=>x.from<hostScopeChange&&x.to>='2026-09-01');
const INITIAL={traffic:'sessions',acquisition:'channel',pages:'pageViews',seo:'clicks',experience:'scroll'};
const corePages=['/','/service','/project','/academy','/about','/partnership','/contact','/appointment'];
const knownPages=new Set(corePages);
const validPage=s=>/^\/(?!\/)[^?#\\\s<>]{0,249}$/.test(s);
let pagePath='',linked=null,clarityNavPage='/';
const linkTitles={page:'Page',landing:'Landing page',channel:'渠道',sourceMedium:'Source / Medium'};
const validLink=(kind,val)=>typeof val==='string'&&Object.hasOwn(linkTitles,kind)&&(['page','landing'].includes(kind)?validPage(val)&&!val.includes('@'):val.trim()&&val.length<=150&&!/[<>@\x00-\x1f]/.test(val));
function setLink(kind,val){
 if(!validLink(kind,val))return;
 linked={kind,value:!isDemo&&kind==='channel'?dashboardChannel(val):val};pagePath=['page','landing'].includes(kind)?val:'';
 if(pagePath)knownPages.add(pagePath);
 draw();
}
function linkButton(kind,name){
 const label=escapeHTML(name);
 return !isDemo&&validLink(kind,name)?'<button type="button" class="linked-item" data-link-kind="'+kind+'" data-link-value="'+label+'" aria-pressed="'+(linked?.kind===kind&&linked.value===name)+'">'+label+'</button>':label;
}
const linkKind=metric=>['channel','sourceMedium','landing'].includes(metric)?metric:'page';
const selectionKey=(c,r)=>new URLSearchParams({kind:metric,from:c.from,to:c.to,...(r?{before:r.from,beforeTo:r.to}:{single:'1'}),...(mode==='year'&&metric!=='landing'?{grain:'month'}:{}),...(linked?{filterKind:linked.kind,filterValue:linked.value}:{})});
const dateCache=new Map();
function dateReport(key){
 if(dateCache.size>=32&&!dateCache.has(key))dateCache.delete(dateCache.keys().next().value);
 if(!dateCache.has(key))dateCache.set(key,readReport('/api/date-report?'+key,{credentials:'same-origin',cache:'no-store',redirect:'error'}).then(r=>r.ok?r.json():{state:'unavailable'}).catch(()=>({state:'unavailable'})));
 return dateCache.get(key);
}

function pageOptions(paths=[]){
 for(const path of paths)if(validPage(path))knownPages.add(path);
 el('pageOptions').replaceChildren(...[...knownPages].sort().map(path=>new Option(path,path)));
}
const segmentCache=new Map();let segmentEpoch=0;
function svg(width,height,body){return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`}
const mergedRows=(older,newer)=>({...older,...Object.fromEntries(Object.entries(newer??{}).map(([d,v])=>[d,{...older?.[d],...v}]))});
const historical=s=>mergedRows(archive[s],hosted[s]);
const actualRows=s=>mergedRows(historical(s),online[s]?.state==='ok'?online[s].rows:null);
function measure(p,k,partial=false){
 if(!p)return {value:null,observed:0,expected:0};
 if(isDemo&&group==='experience'&&pagePath){
  const i=corePages.indexOf(pagePath),shares=[.32,.21,.15,.12,.08,.05,.04,.03];
  if(i<0)return {value:null,observed:0,expected:p.rows.length};
  const part=(n)=>distribute(n,shares)[i];
  const rows=p.rows.map(row=>({sample:part(row.sample),scrolled:Math.min(part(row.sample),part(row.scrolled)),dead:part(row.dead),rage:part(row.rage),quick:part(row.quick)}));
  return {value:value(k,rows),observed:rows.length,expected:rows.length};
 }
 if(isDemo)return {value:value(k,p.rows),observed:p.rows.length,expected:p.rows.length};
 if(k==='activeUsers'&&mode==='year')return monthlyVisitors(p,online.ga4?.visitorMonths);
 return dailyBucket(p,k,actualRows(sourceKey(k)),partial);
}
function series(a,m,partial=false){return a.map(x=>measure(x,m,partial).value)}
function sourceDetails(s){
 const source=s==='clarity'?'clarityWeeks':s;
 const rows=historical(source),days=Object.keys(rows).sort();
 const prefix=Object.keys(hosted[source]??{}).length?'Maintained ':'Imported ';
 const coverage=s==='clarity'?clarityWeekCoverage(rows):null;
 const lines=s==='clarity'
  ?coverage?['Site-wide summary: '+prefix+coverage.count+' complete weeks('+coverage.from+' to '+coverage.to+')'+(coverage.hasGaps?' · Some weeks missing':'')]:[]
  :days.length?[prefix+days.length+' days('+days[0]+' to '+days.at(-1)+')']:[];
 const onlineState=statuses[s]??'not_configured';
 if(onlineState!=='ok'&&s==='clarity'&&archive.clarityRecent)return [...lines,'Composio · 72h · UTC · '+archive.clarityRecent.endDay];
 if(onlineState!=='ok'&&lines.length)return lines;
 const live=onlineState==='ok'&&online[s]?.through?(s==='clarity'?'Last 72 hours':'Through '+online[s].through):'';
 return [[states[onlineState]??states.unavailable,live].filter(Boolean).join(' · '),...lines];
}
function renderSources(){

 el('data-mode').textContent=isDemo?'Demo data':Object.values(online).some(r=>r.state==='ok')?'Live data':
  Object.keys(hosted).length?'Auto-updated':Object.keys(archive).length?'Historical snapshot':'Awaiting data';
 el('source-panel').hidden=isDemo;

 el('sourceRows').replaceChildren(...Object.entries(sources).map(([s,label])=>{
  const d=document.createElement('div'),strong=document.createElement('strong');
  strong.textContent=label;d.append(strong,...sourceDetails(s).map(line=>{const body=document.createElement('span');body.textContent=line;return body;}));return d;
 }));
}
async function fetchSource(path){
 const r=await readReport('/api/sources'+path,{credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(path===''){
  const signIn=el('reportSignIn');if(signIn)signIn.hidden=![401,403].includes(r.status);
 }
 if(!r.ok)throw Error();return await r.json();
}

async function refresh(){
 if(isDemo)return;
 el('refresh').disabled=true;segmentCache.clear();dateCache.clear();segmentEpoch++;releasePending=releaseLog=null;
 try{
  const [configs]=await Promise.all([fetchSource(''),fetchSource('/snapshot').then(r=>{
   if(r.state==='ok')hosted=readImport(JSON.stringify(r.snapshot));
  }).catch(()=>{})]);
  await Promise.all(Object.keys(sources).map(async s=>{
   statuses[s]=configs[s];
   if(configs[s]!=='ready'){delete online[s];return}
   statuses[s]='loading';renderSources();
   try{
    const r=await fetchSource('/'+s);
    if(r.state==='ok'&&s!=='clarity')r.rows=cleanRows(s,r.rows);
    online[s]=r;statuses[s]=r.state;
   }catch{delete online[s];statuses[s]='unavailable'}
  }));
 }catch{for(const s of Object.keys(sources)){delete online[s];statuses[s]='unavailable'}}
 finally{el('refresh').disabled=false;draw()}
}
const clarityDepths=[25,50,75,100];
const desktopAttentionBand=depth=>depth/5-1;
function clarityHistory(){
 const node=el('chart'),path=clarityNavPage,spans=periodSpans();
 const inside=(from,to)=>spans.some(p=>from>=p.from&&to<=p.to);
 const weekKeys=[...new Set(spans.flatMap(completeWeekStarts))].sort();
 const weekSlots=weekKeys.map(from=>({from,to:datesBack(from,-6)}));
 const legacy=mergedRows(archive.clarityHeatmaps,hosted.clarityHeatmaps);
 const scroll={};
 for(const side of [archive,hosted])for(const [span,pages] of Object.entries(side.clarityScrollDepth??{})){
  if(pages[path])scroll[span]={...scroll[span],...pages[path]};
 }
 for(const [span,pages] of Object.entries(legacy)){
  if(Number.isFinite(pages[path]))scroll[span]={50:pages[path],...scroll[span]};
 }
 const attention={...archive.clarityAttentionWeeks?.[path],...hosted.clarityAttentionWeeks?.[path]};
 const scrollValue=(w,d)=>scroll[w.from+'/'+w.to]?.[d]??null;
 const attentionValue=(w,d)=>w.to===datesBack(w.from,-6)&&weekKeys.includes(w.from)?attention[w.from]?.[desktopAttentionBand(d)]??null:null;
 const depthLabel=d=>d+'%';
 const sectionLabel=d=>(d-5)+'–'+d+'%';
 const attentionUnit=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
 const formatAttention=([seconds,share])=>(seconds===null?'<1 s':nf.format(seconds)+' s')+' / '+(share===null?'<0.01%':attentionUnit.format(share)+'%');
 const scrollSeries=clarityDepths.map(d=>({name:depthLabel(d),values:weekSlots.map(w=>scrollValue(w,d))}));
 const attentionSeries=clarityDepths.map(d=>({name:depthLabel(d),values:weekSlots.map(w=>{const band=attentionValue(w,d);return band?(band[0]??1):null}),
  pointValues:weekSlots.map(w=>{const band=attentionValue(w,d);return band?sectionLabel(d)+' · '+formatAttention(band):null})}));
 const exact=Object.entries(scroll).flatMap(([span,depth])=>{
  const [from,to]=span.split('/');
  return Object.keys(depth).length&&inside(from,to)?[{from,to}]:[];
 });
 const observedWeeks=weekSlots.filter(w=>clarityDepths.some(d=>scrollValue(w,d)!==null||attentionValue(w,d)!==null));
 const periods=[...new Map([...exact,...observedWeeks,...(mode==='week'?weekSlots:[])].map(w=>[w.from+'/'+w.to,w])).values()].sort((a,b)=>b.from.localeCompare(a.from)||b.to.localeCompare(a.to));
 const titles=['Page scroll depth','Attention'];
 const plotWidth=window.innerWidth>850?(node.clientWidth-60)/2:node.clientWidth-30;
 const chart=(series,unit,i)=>allChannelCurve(weekSlots,series,{unit,plotWidth,axisLabel:titles[i],legendLabel:'Page depth',empty:'No weekly heatmap observations for this page and period.'});
 const hasValues=w=>clarityDepths.some(d=>scrollValue(w,d)!==null||attentionValue(w,d)!==null);
 const spanKey=w=>w.from+'/'+w.to;
 const extraWindows=periods.filter(w=>!spans.some(s=>spanKey(s)===spanKey(w))&&hasValues(w));
 const depthCard=(w,label='')=>{
  const rows=clarityDepths.map(d=>{
   const reach=scrollValue(w,d),band=attentionValue(w,d);
   return '<tr><th scope="row">'+depthLabel(d)+'</th><td>'+(reach===null?'—':nf.format(reach)+'%')+'</td><td>'+(band?escapeHTML(formatAttention(band)):'—')+'</td></tr>';
  }).join('');
  return '<article class="bar-card clarity-depth-card"><h4>'+(label||fmtRange(w))+'</h4>'+(label?'<small>'+fmtRange(w)+'</small>':'')+
   '<table aria-label="'+escapeHTML(fmtRange(w))+'"><thead><tr><th scope="col">Page depth</th><th scope="col">Reach rate</th><th scope="col">Average time / share of session length</th></tr></thead><tbody>'+rows+'</tbody></table>'+
   (!hasValues(w)?'<p>No breakdown for this period.</p>':'')+'</article>';
 };
 const showSelected=period.previous||hasValues(spans[0])||(!extraWindows.length&&mode!=='custom');
 const customClarityNote=mode==='custom'&&!hasValues(spans[0])
  ?'<p class="range-note">'+(extraWindows.length?'Only available heatmaps fully within the selected dates are listed.':'No complete weekly heatmap or matching snapshot for this page within the selected dates. Data outside the range is excluded.')+'</p>':'';
 const selectedCards=showSelected?'<div class="breakdowns segments clarity-depth-grid">'+spans.map((w,i)=>depthCard(w,periodLabels()[i])).join('')+'</div>':'';
 const otherCards=extraWindows.length?'<details class="numbers"'+(!showSelected?' open':'')+'><summary>View heatmaps by date range</summary><div class="breakdowns segments clarity-depth-grid">'+extraWindows.map(w=>depthCard(w)).join('')+'</div></details>':'';
 node.innerHTML=pageCurvePicker('clarityPageCurve','Page')+
  '<div class="clarity-metrics"><section aria-label="'+titles[0]+'"><h3>'+titles[0]+'</h3><p>Share of views reaching 25%, 50%, 75%, and 100% of the page.</p>'+chart(scrollSeries,'%',0)+'</section>'+
  '<section aria-label="'+titles[1]+'"><h3>'+titles[1]+'</h3><p>Average time in the five-percentage-point band ending at each depth, e.g. 20–25% for 25%. Hover for time and share of session length. Values under one second are plotted at their upper bound.</p>'+chart(attentionSeries,' s',1)+'</section></div>'+
  '<section class="recent-wrap clarity-depth-details" aria-labelledby="clarity-depth-title"><h3 id="clarity-depth-title">Page depth details</h3><p>Desktop Clarity heatmaps only. A dash means no data, not zero. Heatmaps for different date ranges are not combined.</p>'+
  customClarityNote+selectedCards+otherCards+'</section>';
 const picker=el('clarityPageCurve');
 picker.replaceChildren(...[...primaryPages].map(([value,label])=>new Option(label,value,value===path,value===path)));
 picker.onchange=()=>{if(!primaryPages.has(picker.value))return;hidePointTip();clarityNavPage=picker.value;clarityHistory();el('clarityPageCurve').focus()};
 lastWidth=node.clientWidth;
}

function paths(arr,point){
 let run=false;return arr.map((v,i)=>{if(v===null){run=false;return ''}const d=(run?'L':'M')+point(i,v).join(' ');run=true;return d}).join(' ');
}
function gapPath(values,point,cls='',stroke=''){
 const gaps=missingDateLinks(values);
 if(!gaps.length)return '';
 const d=gaps.map(([a,b])=>'M'+point(a,values[a]).join(' ')+'L'+point(b,values[b]).join(' ')).join(' ');
 return '<path class="chart-gap '+cls+'" fill="none"'+(stroke?' stroke="'+stroke+'" stroke-width="2.1"':'')+' d="'+d+'" aria-hidden="true"/>';
}
const gapNote=series=>series.some(s=>missingDateLinks(s).length)?'<p class="range-note gap-note"><i aria-hidden="true"></i>Short dashes bridge missing observations; they do not estimate values.</p>':'';
const dailyCoverage=result=>'<p class="range-note">Sum of available daily data · '+result.observed+' / '+result.expected+' days have records. Dates without data are excluded.</p>';
function renderSelector(){
 el('topics').innerHTML=Object.entries(groups).filter(([k])=>['traffic','acquisition','pages'].includes(k)).map(([k,g])=>`<button type="button" data-group="${k}" aria-pressed="${!weeklyOpen&&group===k}">${g.label}</button>`).join('')+(isDemo?'':`<button type="button" data-group="weekly" aria-pressed="${weeklyOpen}">${weeklyLabel()}</button>`);
 if(weeklyOpen)return;
 el('metric').hidden=!isDemo&&['acquisition','pages','experience'].includes(group);
 const choices=groups[group].metrics.map(k=>[k,metrics[k][0]]);
 el('metric').replaceChildren(...choices.map(([k,label])=>new Option(label,k,k===metric,k===metric)));
 el('scope').textContent=isDemo?groups[group].caption:group==='traffic'?'GA4 · Chinese-language traffic excluded':group==='experience'?'Microsoft Clarity · Desktop heatmaps by page':groups[group].caption;
}
function scaleFor(k,a,b){
 const max=Math.max(0,...a,...b);
 if(k==='position'){
  const lo=Math.max(1,Math.floor(Math.min(...a.concat(b).filter(v=>v!==null))/5)*5);
  return [lo,Math.max(lo+5,Math.ceil(max/5)*5),true];
 }
 if(k==='engagement'||k==='scroll')return [0,100,false];
 const rough=max/4 || 1, base=Math.pow(10,Math.floor(Math.log10(rough)));
 let step=([1,2,2.5,5,10].find(x=>x*base>=rough)||10)*base;
 if(k!=='ctr')step=Math.max(1,Math.ceil(step));
 return [0,Math.max(step*4,Math.ceil(max/step)*step),false];
}
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let pointTip,hoveredPlot;
function hidePointTip(){
 if(pointTip)pointTip.hidden=true;
 hoveredPlot=null;
}
function pointAttrs(name,date,value,periodLabel=''){
 return ' data-point="'+escapeHTML([name,date,value].join(' · '))+'"'+(periodLabel?' data-period="'+escapeHTML(periodLabel)+'"':'');
}
function showPointTip(ev){
 const plot=ev.target.closest?.('.point-plot');
 if(!plot){hidePointTip();return}
 const graphic=plot.querySelector('svg');
 const matrix=graphic?.getScreenCTM();
 if(!matrix){hidePointTip();return}
 let best=Infinity;
 const hits=[];
 for(const dot of graphic.querySelectorAll('circle[data-point]')){
  const x=+dot.getAttribute('cx'),y=+dot.getAttribute('cy');
  const distance=Math.abs(matrix.a*x+matrix.c*y+matrix.e-ev.clientX);
  if(distance>best)continue;
  if(distance<best){best=distance;hits.length=0}
  hits.push({dot,dy:Math.abs(matrix.b*x+matrix.d*y+matrix.f-ev.clientY)});
 }
 if(!hits.length){hidePointTip();return}
 const lines=hits.sort((a,b)=>a.dy-b.dy).map(({dot})=>(dot.dataset.period?dot.dataset.period+' · ':'')+dot.dataset.point);
 if(!pointTip){
  pointTip=document.createElement('div');
  pointTip.className='point-hover-tip';
  pointTip.role='tooltip';
  document.body.append(pointTip);
 }
 hoveredPlot=plot;
 pointTip.textContent=[...new Set(lines)].join('\n');
 pointTip.hidden=false;
 const pad=10,w=pointTip.offsetWidth,h=pointTip.offsetHeight;
 pointTip.style.left=Math.max(pad,ev.clientX+w+13>window.innerWidth-pad?ev.clientX-w-13:ev.clientX+13)+'px';
 pointTip.style.top=Math.max(pad,ev.clientY+15+h>window.innerHeight-pad?ev.clientY-h-12:ev.clientY+15)+'px';
}
function mockSegment(spec,rows,kind){
 if(!rows.length)return null;
 const rates=spec.demo.map((_,i)=>Math.min(100,Math.max(0,value('engagement',rows)+(i-2)*7)));
 const v=kind==='pageTime'?rates.map((rate,i)=>rate*(1.3+i*.16))
  :kind==='pageEngagement'?rates:kind==='pageBounce'?rates.map(rate=>100-rate)
  :rows.reduce((sum,row)=>{
   const split=distribute(value(spec.metric,[row]),spec.demo.map(x=>x[1]));
   return sum.map((v,i)=>v+split[i]);
  },spec.demo.map(()=>0));
 return {rows:spec.demo.map(([name],i)=>({name,value:v[i]})),limited:false};
}
const selectedLines=new Map();
let acqChannel='',acqSource='',acqAll=false;
function compareTable(headers,rows,kind){
 const cells=(values,tag)=>'<tr>'+values.map((v,i)=>'<'+tag+'>'+(kind&&tag==='td'&&i===0?linkButton(kind,v):escapeHTML(v))+'</'+tag+'>').join('')+'</tr>';
 return '<div class="comparison-scroll"><table><thead>'+cells(headers,'th')+'</thead><tbody>'+rows.map(row=>cells(row,'td')).join('')+'</tbody></table></div>';
}
function comparisonValues(a,b,unit=''){
 const display=v=>v==null?'—':nf.format(v)+unit;
 const diff=a==null||b==null?null:a-b;
 return [display(a),display(b),diff==null?'—':(diff>0?'+':'')+nf.format(diff)+(unit==='%'?' pp':unit)];
}
function trendCurve(name,labelsA,labelsB,a,b,unit,{weekly=false,compare=false,invert=false,chronological=false}={}){
 const values=[...a,...b].filter(Number.isFinite);
 if(!values.length)return '<p class="range-note">No observations for this metric in this period. </p>';
 const n=Math.max(a.length,b.length),cap=weekly&&unit==='%'?100:Math.max(1,...values),w=Math.max(300,Math.min(1100,el('chart').clientWidth-12)),left=56,right=w-25;
 const point=(i,v)=>[left+(right-left)*(n===1?.5:i/(n-1)),invert?26+115*v/cap:141-115*v/cap];
 let lines='';
 for(const level of [0,.5,1]){
  const y=point(0,level*cap)[1];lines+='<path class="grid" d="M'+left+' '+y+'H'+right+'"/><text x="'+(left-5)+'" y="'+(y+4)+'" text-anchor="end">'+nf.format(level*cap)+unit+'</text>';
 }
 for(const [s,dates,cls] of [[b,labelsB,'ref'],[a,labelsA,'actual']]){
  if(cls==='ref'&&!compare&&!s.some(Number.isFinite))continue;
  lines+=gapPath(s,point,'line '+cls)+'<path class="line '+cls+'" d="'+paths(s,point)+'"/>';
  s.forEach((v,i)=>{if(v==null)return;const [x,y]=point(i,v);lines+='<circle class="dot '+cls+'" cx="'+x+'" cy="'+y+'" r="2.7"'+pointAttrs(name,weekly?dates[i]+' to '+datesBack(dates[i],-6):dates[i],nf.format(v)+unit,(compare||b.some(Number.isFinite))?(cls==='ref'?'Previous':'Current'):'')+'></circle>'});
 }
 for(const i of new Set([0,Math.floor((n-1)/2),n-1])){
  const date=labelsA[i]??labelsB[i]??'';
  lines+='<text text-anchor="middle" x="'+point(i,0)[0]+'" y="166">'+(weekly&&n>48?date:date.slice(5))+'</text>';
 }
 const legend=mode==='custom'?'<span><i></i>'+periodLabels()[0]+'</span>':chronological?'<span><i></i>One point per day</span>':weekly&&!compare?'<span><i></i>One point per week</span>':!period.previous?'<span><i></i>'+periodLabels()[0]+'</span>':'<span><i></i>Current</span><span><i class="is-ref"></i>Previous</span>';
 return '<div class="legend">'+legend+'</div><div class="plot point-plot" role="img" aria-label="'+escapeHTML(name)+(weekly?' · Weekly trend':'')+'">'+svg(w,178,lines)+'</div>'+gapNote([a,b]);
}
function segmentChart(){
 const spec=segmentTypes[metric],node=el('chart'),c=period.current,r=period.previous,landing=metric==='landing';
 lastWidth=node.clientWidth;
 let markup=`<div class="chart-meta"><div><h3>${spec.label}</h3><p>GA4 · ${spec.caption??'Session count'}${isDemo?' · Demo data':''}</p></div></div>`;
 const none=s=>{node.innerHTML=markup+`<div class="no-data">${s}</div>`};
 function show(body){
  if(body.state!=='ok'){none(body.state==='empty'?'No breakdown available for this period. ':states[body.state]??'Breakdown unavailable. ');return}
  const both=r?[body.current,body.previous]:[body.current];
  const names=[...new Set(both.flatMap(x=>(x?.rows??[]).map(r=>r.name)))].filter(n=>group!=='pages'||!pagePath||n===pagePath);
  if(group==='pages')pageOptions(names);
  if(!names.length){none('No breakdown available');return}
  const unit=spec.unit??'';
  const rows=names.map(name=>{const v=comparisonValues(both[0]?.rows?.find(x=>x.name===name)?.value,both[1]?.rows?.find(x=>x.name===name)?.value,unit);return [name,...(r?v:v.slice(0,1))]});
  const limits=both.map((s,i)=>s?.through&&s.through<[c,r][i].to?periodLabels()[i]+' · Through '+escapeHTML(s.through):'').filter(Boolean);
  if(both.some(s=>s?.limited))limits.push('Showing top 8 items. ');
  if(both.some(s=>s?.thresholded))limits.push('GA4 applied a reporting threshold: some low-volume results may be omitted. ');
  node.innerHTML=markup+'<label class="series-choice">Trend series <select id="lineItem"></select></label><div id="itemCurve"></div>'+compareTable(r?['Item','Current','Previous','Change']:['Item',periodLabels()[0]],rows,linkKind(metric))+'<p class="range-note">'+limits.join(' · ')+'</p>';
  const picker=el('lineItem');picker.replaceChildren(...names.map(n=>new Option(n,n)));
  if(names.includes(selectedLines.get(metric)))picker.value=selectedLines.get(metric);
  const slots=both.map((s,i)=>{
   const span=[c,r][i];
   return mode==='year'&&!landing?[period.a,period.b][i].filter(x=>x&&x.from<=span.to):customPeriod(span.from,span.to,{min:'2000-01-01',max:'2099-12-31',daily:true}).a;
  });
  function trace(){
   const name=picker.value;selectedLines.set(metric,name);
   const dates=slots.map(ss=>ss.map(x=>x.from.slice(0,mode==='year'&&!landing?7:10)));
   const series=slots.map((ss,i)=>{
    const points=new Map((both[i]?.points??[]).filter(x=>x.name===name).map(x=>[x.date,x.value]));
    return ss.map((bucket,j)=>isDemo?mockSegment(spec,bucket.rows,metric)?.rows.find(x=>x.name===name)?.value??null:points.get(dates[i][j].replaceAll('-',''))??null);
   });
   el('itemCurve').innerHTML=body.trendState&&body.trendState!=='ok'?'<p>'+escapeHTML(states[body.trendState]??states.empty)+'</p>':trendCurve(name,dates[0],dates[1]??[],series[0],series[1]??[],unit);
  }
  picker.onchange=trace;trace();
 }
 if(isDemo){show({state:'ok',current:mockSegment(spec,c.rows,metric),previous:r?mockSegment(spec,r.rows,metric):null});return}
 const status=statuses.ga4;
 const savedBreakdown=()=>{
  if(linked&&linkKind(metric)!==linked.kind&&!(pagePath&&['page','landing'].includes(linkKind(metric))))return false;
  const label=linked?.value;
  const matches=x=>!label||x.name===label;
  const scope=(s,cap=true)=>{
   const key=s.from+'/'+s.to;
   const rows=hosted.segments?.[key]?.[metric]??archive.segments?.[key]?.[metric];
   if(!rows)return null;
   const filtered=rows.filter(matches);
   return {rows:cap?filtered.slice(0,8):filtered,limited:cap&&filtered.length>8};
  };
  const customLanding=landing&&mode==='custom';
  const daily=customLanding?addDailyBreakdown(segmentDays(),s=>scope(s,false)?.rows):null;
  const exact=customLanding?scope(c,false):null;
  const current=customLanding?(exact??(daily.observed?daily:null)):scope(c),previous=r?scope(r):null;
  const weeks=archivedSegmentWeeks(c,r,metric,hosted.segments,archive.segments);
  const timeline=landing?segmentDays().map(w=>({...w,rows:scope(w,false)?.rows??[]})):weeks;
  const weeklyRows=[...weeks,...(landing?timeline:[])].flatMap(w=>w.rows);
  const all=[current,previous].flatMap(x=>x?.rows??[]);
  if(!all.length&&!weeklyRows.length)return false;
  const names=[...new Set([...all,...weeklyRows].filter(matches).map(x=>x.name))];
  if(group==='pages'&&!pagePath)pageOptions(names);
  if(!names.length)return false;
  const max=spec.unit==='%'?100:Math.max(1,...all.map(x=>x.value));
  const bars=(entry,span,label,ref)=>'<article class="bar-card '+(ref?'segment-ref':'')+'"><h3>'+label+'</h3><small>'+fmtRange(span)+'</small>'+(entry?.rows.length?'<ul>'+entry.rows.map(x=>'<li><div><span>'+linkButton(linkKind(metric),x.name)+'</span><b>'+nf.format(x.value)+(spec.unit??'')+'</b></div><span class="bar-track"><i style="--w:'+100*x.value/max+'%"></i></span></li>').join('')+'</ul>':'<p>No breakdown for this period.</p>')+(entry?.limited?'<small>Showing top 8 items. </small>':'')+'</article>';
  const chart='<label class="series-choice">Trend series <select id="savedLineItem"></select></label><div id="savedLineCurve"></div>'+(landing?'':'<p class="range-note">Each point is a complete week. Missing weeks stay blank; daily values are not estimated.</p>');
  const customTable=customLanding&&current?.rows.length
   ?'<h4 class="custom-data-title">Selected range totals</h4>'+compareTable(['Landing page','Session count'],current.rows.map(x=>[x.name,nf.format(x.value)]),'landing')+(exact?'':dailyCoverage(daily))
   :'';
  node.innerHTML=markup+(touchesLegacy()?'<p class="range-note">'+legacyScopeNote+'</p>':'')+chart+(customLanding?customTable:(current?.rows.length||previous?.rows.length?'<div class="breakdowns segments">'+bars(current,c,periodLabels()[0],false)+(r?bars(previous,r,'Previous',true):'')+'</div>':''));
  const picker=el('savedLineItem');
  picker.replaceChildren(...names.map(n=>new Option(n,n)));
  if(names.includes(selectedLines.get(metric)))picker.value=selectedLines.get(metric);
  function drawSavedLine(){
   const name=picker.value;selectedLines.set(metric,name);
   const positions=timeline.map(w=>w.rows.find(x=>x.name===name)?.value??null);
   el('savedLineCurve').innerHTML=trendCurve(name,timeline.map(w=>w.from),[],positions,[],spec.unit??'',{weekly:!landing,chronological:landing});
  }
  picker.onchange=drawSavedLine;drawSavedLine();
  return true;
 };
 if(((landing&&mode==='custom')||status!=='ok')&&savedBreakdown())return;
 if(status==='loading'){none('Checking GA4 connection…');return}
 if(status!=='ok'&&status!=='empty'){none(linked?'Archived snapshots do not contain this cross-section. A read-only GA4 connection is required.':'No breakdown for the selected dates. Choose a covered week or connect GA4 for other periods.');return}
 const k=selectionKey(c,r).toString(),epoch=segmentEpoch;
 const applies=()=>epoch===segmentEpoch&&selectionKey(period.current,period.previous).toString()===k;
 if(!segmentCache.has(k)){
  if(segmentCache.size>=32)segmentCache.delete(segmentCache.keys().next().value);
  segmentCache.set(k,readReport('/api/ga-breakdown?'+k,{credentials:'same-origin',cache:'no-store',redirect:'error'}).then(async res=>res.ok?res.json():{state:'invalid_selection'}).catch(()=>({state:'unavailable'})));
 }
 none('Loading selected GA4 breakdown…');
 segmentCache.get(k).then(data=>{if(applies()&&(data.state==='ok'&&data.trendState==='ok'||!savedBreakdown()))show(data)});
}
const channelColors=['#527ee8','#1c9b73','#db7c32','#9262ca','#d5446a','#2598aa','#9c8937','#a46438','#6b79a9','#8c6698','#329bbe','#6e963c','#b858ab','#e84e38','#4d897c','#9b7a54','#5b71df','#d57e9b','#438f4f','#ad754b'];
function allChannelCurve(weeks,series,{unit='',axisLabel='Weekly trends for all channels',legendLabel='Channel legend',daily=false,empty='No channel week data for the selected dates.',invert=false,previousDates=[],pointDate,previousPointDate,plotWidth}={}){
 const hasPoints=series.some(s=>[...s.values,...(s.previousValues??[])].some(Number.isFinite));
 if(!hasPoints)return '<p class="range-note">'+empty+'</p>';
 const w=Math.max(300,Math.min(1100,plotWidth??(el('chart').clientWidth-12))),left=53,right=w-23,n=weeks.length,y0=149;
 const cap=unit==='%'?100:Math.max(1,...series.flatMap(s=>[...s.values,...(s.previousValues??[])]).filter(Number.isFinite));
 const point=(i,v)=>[left+(right-left)*(n===1?.5:i/(n-1)),invert?29+120*v/cap:y0-120*v/cap];
 let mark='';
 for(const v of [0,cap/2,cap]){
  const y=point(0,v)[1];
  mark+='<path class="grid" d="M'+left+' '+y+'H'+right+'"/><text x="'+(left-7)+'" y="'+(y+4)+'" text-anchor="end">'+nf.format(v)+unit+'</text>';
 }
 for(const i of new Set([0,Math.floor((n-1)/2),n-1]))
  mark+='<text x="'+point(i,0)[0]+'" y="171" text-anchor="middle">'+weeks[i].from.slice(n>48?0:5)+'</text>';
 series.forEach(({name,values,previousValues=[],pointValues=[]},i)=>{
  const color=channelColors[i%channelColors.length],dash=['',' stroke-dasharray="6 3"',' stroke-dasharray="3 3"'][Math.floor(i/channelColors.length)%3];
  function layer(points,dates,ref){
   if(!points.length)return '';
   let line=gapPath(points,point,'',color)+'<path fill="none" stroke="'+color+'" stroke-width="2.25"'+(ref?' stroke-dasharray="3 5" opacity=".68"':dash)+' d="'+paths(points,point)+'"/>';
   return line+points.map((v,j)=>{
    if(v===null)return '';
    const [x,y]=point(j,v);
    return '<circle cx="'+x+'" cy="'+y+'" r="3.3" fill="'+color+'"'+(ref?' opacity=".68"':'')+pointAttrs(name,ref&&previousPointDate?previousPointDate(j):pointDate&&!ref?pointDate(j):(daily||previousDates.length)?dates[j]:dates[j]+' to '+datesBack(dates[j],-6),(!ref&&pointValues[j])||nf.format(v)+unit,previousDates.length?(ref?'Previous':'Current'):'')+'></circle>';
   }).join('');
  }
  mark+='<g aria-label="'+escapeHTML(name)+'" class="channel-series">'+layer(previousValues,previousDates,true)+layer(values,weeks.map(w=>w.currentDate??w.from),false)+'</g>';
 });
 const keys=series.map(({name},i)=>'<li><i style="background:'+channelColors[i%channelColors.length]+'"></i>'+escapeHTML(name)+'</li>').join('');
 return '<ul class="channel-legend" aria-label="'+legendLabel+'">'+keys+'</ul><div class="plot point-plot" role="img" aria-label="'+axisLabel+'">'+svg(w,181,mark)+'</div>'+gapNote(series.flatMap(s=>[s.values,s.previousValues??[]]));
}
const allSourcesOption='*';
function acquisitionChart(){
 if(metric==='landing'){segmentChart();return}
 const c=period.current,r=period.previous,node=el('chart');
 lastWidth=node.clientWidth;
 const breakdownCache=new Map();
 const rows=(span,k)=>{
  const key=span.from+'/'+span.to,cacheKey=k+'|'+key;
  if(!breakdownCache.has(cacheKey)){
   const raw=hosted.segments?.[key]?.[k]??archive.segments?.[key]?.[k]??[];
   breakdownCache.set(cacheKey,dashboardChannelRows(raw,k==='channelSource'));
  }
  return breakdownCache.get(cacheKey);
 };
 const days=segmentDays();
 const dailyTotals=new Map();
 function totals(kind){
  if(!dailyTotals.has(kind)){
   const exact=rows(c,kind);
   dailyTotals.set(kind,exact.length?{rows:exact,exact:true}:addDailyBreakdown(days,s=>rows(s,kind)));
  }
  return dailyTotals.get(kind);
 }
 function customSummary(kind,items,showLabel,kindLink){
  const result=totals(kind), map=new Map(result.rows.map(x=>[x.name,x.value]));
  const values=items.flatMap(name=>map.has(name)?[[showLabel(name),nf.format(map.get(name))]]:[]);
  return values.length?'<h4 class="custom-data-title">Selected range totals</h4>'+compareTable([kind==='channel'?'渠道':'Source / Medium','Session count'],values,kindLink)+(result.exact?'':dailyCoverage(result))
   :'<p class="range-note">No breakdown for this period.</p>';
 }
 const all=[...periodSpans(),...archivedSegmentWeeks(c,r,'channel',hosted.segments,archive.segments),...days];
 const names=[...new Set(all.flatMap(s=>rows(s,'channel').map(x=>x.name)))];
 const byExact=(s,kind,name)=>rows(s,kind).find(x=>x.name===name)?.value??null;
 const recent=rows(c,'channel')[0]?.name??(r?rows(r,'channel')[0]?.name:undefined);
 if(linked?.kind==='channel'&&names.includes(linked.value)&&!acqChannel)acqChannel=linked.value;
 if(!names.includes(acqChannel)){acqChannel=recent??names[0]??'';acqSource=''}
 node.innerHTML='<div class="chart-meta"><div><h3>Channel groups</h3><p>GA4 · Session count</p></div></div><div class="acq-filters"><label class="series-choice">渠道 <select id="savedLineItem"></select></label><label class="series-choice">Source / Medium <select id="acqSource" aria-describedby="acqHelp"></select></label></div><p id="acqHelp" class="range-note"></p><div id="savedLineCurve"></div><div id="acqSummary" class="breakdowns segments"></div>';
 const parent=el('savedLineItem'), child=el('acqSource'),help=el('acqHelp');
 parent.replaceChildren(new Option('All channels','',acqAll,acqAll),...names.map(n=>new Option(n,n,!acqAll&&n===acqChannel,!acqAll&&n===acqChannel)));
 parent.disabled=!names.length;
 parent.onchange=()=>{acqAll=!parent.value;if(!acqAll)acqChannel=parent.value;acqSource='';update()};
 function update(){
  const prefix=acqChannel+channelSourceSep;
  const sources=acqAll?[]:[...new Set(all.flatMap(span=>rows(span,'channelSource').filter(x=>x.name.startsWith(prefix)).map(x=>x.name.slice(prefix.length))))];
  if(!sources.length||(acqSource!==allSourcesOption&&!sources.includes(acqSource)))acqSource='';
  const blank=new Option('','',!acqSource,!acqSource);
  blank.setAttribute('aria-label','Blank: channel total');
  child.replaceChildren(blank,new Option('All sources / media',allSourcesOption,acqSource===allSourcesOption,acqSource===allSourcesOption),...sources.map(n=>new Option(n,n,n===acqSource,n===acqSource)));
  child.disabled=!sources.length;
  child.onchange=()=>{acqSource=child.value;plot()};
  plot();
  function plot(){
   help.textContent=(!names.length?'No channel snapshots for these dates.':acqAll?'Each line represents a channel. Select one channel to filter by source / medium.':!sources.length?'No source/medium snapshot for this channel and period.':acqSource===allSourcesOption?'Each line shows an observed source / medium within this channel.':!acqSource?'Leave blank for the channel total, or select All to show individual source / medium lines.':'Only the selected source / medium is shown.')+(names.includes('Email')&&(acqAll||acqChannel==='Email')?' Email includes the GA4 groups Email, Unassigned, and Organic Shopping.':'');
   if(acqAll){
    el('savedLineCurve').innerHTML=allChannelCurve(days,names.map(name=>({name,values:days.map(w=>byExact(w,'channel',name))})),{daily:true,axisLabel:'Daily trends for all channels',empty:'No daily channel data for the selected dates.'});
    el('acqSummary').innerHTML=mode==='custom'?customSummary('channel',names,n=>n,'channel'):periodSpans().map((s,i)=>{
     const list=rows(s,'channel').map(x=>'<li><div><span>'+linkButton('channel',x.name)+'</span><b>'+nf.format(x.value)+'</b></div></li>').join('');
     return '<article class="bar-card"><h3>'+periodLabels()[i]+'</h3><small>'+fmtRange(s)+'</small>'+(list?'<ul>'+list+'</ul>':'<p>No breakdown for this period.</p>')+'</article>';
    }).join('');
    return;
   }
   if(acqSource===allSourcesOption){
    const series=sources.map(name=>({name,values:days.map(w=>byExact(w,'channelSource',prefix+name))})).filter(s=>s.values.some(Number.isFinite));
    el('savedLineCurve').innerHTML=allChannelCurve(days,series,{daily:true,axisLabel:'Daily source / medium trends',legendLabel:'Source / medium legend',empty:'No daily source / medium data for the selected dates.'});
    el('acqSummary').innerHTML=mode==='custom'?customSummary('channelSource',sources.map(n=>prefix+n),n=>n.slice(prefix.length)):periodSpans().map((span,i)=>{
     const list=sources.map(name=>[name,byExact(span,'channelSource',prefix+name)]).filter(([,v])=>Number.isFinite(v)).map(([name,v])=>'<li><div><span>'+escapeHTML(name)+'</span><b>'+nf.format(v)+'</b></div></li>').join('');
     return '<article class="bar-card"><h3>'+periodLabels()[i]+'</h3><small>'+fmtRange(span)+'</small>'+(list?'<ul>'+list+'</ul>':'<p>No breakdown for this period.</p>')+'</article>';
    }).join('');
    return;
   }
   const kind=acqSource?'channelSource':'channel',selected=acqSource?prefix+acqSource:acqChannel;
   const name=acqSource?acqChannel+' · '+acqSource:acqChannel;
   el('savedLineCurve').innerHTML=trendCurve(name||'渠道',days.map(x=>x.from),[],days.map(w=>byExact(w,kind,selected)),[],'',{chronological:true});
   const pairs=periodSpans().map(s=>byExact(s,kind,selected));
   el('acqSummary').innerHTML=mode==='custom'?customSummary(kind,[selected],n=>acqSource?n.slice(prefix.length):n,acqSource?null:'channel'):periodSpans().map((s,i)=>'<article class="bar-card"><h3>'+periodLabels()[i]+'</h3><small>'+fmtRange(s)+'</small><ul><li><div><span>'+(acqSource?escapeHTML(acqSource):linkButton('channel',acqChannel))+'</span><b>'+(pairs[i]===null?'Unavailable':nf.format(pairs[i]))+'</b></div></li></ul></article>').join('');
  }
 }
 update();
}
const primaryPages=new Map([
 ['/', 'Home'], ['/service', 'Services'], ['/service/product-launch', 'Product Launch'],
 ['/service/manufacturing-sourcing', 'Manufacturing Sourcing'], ['/service/product-sourcing', 'Product Sourcing'],
 ['/service/launch-scale-support', 'Launch & Scale Support'], ['/service/pricing', 'Pricing & Engagement'],
 ['/academy', 'Resources'], ['/hardware-guide', 'Hardware Guide'], ['/project', 'Projects'],
 ['/about', 'About'], ['/partnership', 'Partnership'], ['/partnership/design-studio', 'Design Studios'],
 ['/partnership/preferred-manufacturing-network', 'Manufacturers']
]);
function pageCurvePicker(id,label='Trend series'){
 return '<label class="series-choice">'+label+' <select id="'+id+'"></select></label>';
}
function pageCurveChoices(path){
 return [new Option('All pages','',!path,!path),...[...primaryPages].map(([value,label])=>new Option(label,value,value===path,value===path))];
}
let selectedNavPage='/';
const expandedReleases=new Set();
let releaseLog=null,releasePending=null;
function requestPageReleases(){
 if(!releasePending)releasePending=readReport('/api/page-releases',{credentials:'same-origin',cache:'no-store',redirect:'error'})
  .then(r=>r.ok?r.json():null).catch(()=>null).then(data=>data?.state==='ok'?data.pages??{}:{});
 return releasePending;
}
const releaseClock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const releaseLabel=(date,row)=>date+(row.minute===null?' · Date only':' '+releaseClock(row.minute)+' PT');
const pagePerformanceMetrics={
 pageViews:{axis:'views',unit:'',axisTitle:'Views',color:'#3473cb',dash:''},
 pageTime:{axis:'time',unit:' s',axisTitle:'Time (s)',color:'#8b57b4',dash:'7 4'},
 pageEngagement:{axis:'rate',unit:'%',axisTitle:'Rate (%)',color:'#187b5b',dash:'3 3'},
 pageBounce:{axis:'rate',unit:'%',axisTitle:'Rate (%)',color:'#bc5431',dash:'9 3 2 3'},
};
const pageMetricChoices=Object.keys(pagePerformanceMetrics).slice(1);
const extraPageMetrics=new Set();
function pageMetricPlot(days,series,active,path,releases=[]){
 const observed=series.some(s=>s.values.some(Number.isFinite));
 if(!observed&&!releases.length)return '<p class="range-note">No daily main-page data for the selected dates.</p>';
 const ceiling=(axis,floor)=>Math.max(floor,...series.filter(s=>pagePerformanceMetrics[s.key].axis===axis).flatMap(s=>s.values).filter(Number.isFinite));
 const viewMax=ceiling('views',2),timeMax=ceiling('time',2);
 const limit={views:Math.ceil(viewMax/2)*2,time:Math.ceil(timeMax/2)*2,rate:100};
 const axisKeys=[...new Map(active.map(k=>[pagePerformanceMetrics[k].axis,k])).values()];
 const w=Math.max(320,Math.min(1100,el('chart').clientWidth-12)),left=49,right=w-(axisKeys.length===3?113:axisKeys.length===2?59:25);
 const xpos=i=>left+(right-left)*(days.length===1?.5:i/(days.length-1));
 const lanes=[],dayIndex=new Map(days.map(({from},i)=>[from,i]));
 const markers=releases.map(release=>{
  const x=xpos(dayIndex.get(release.date));
  const labelX=Math.max(left+17,Math.min(right-17,x));
  return {release,x,labelX};
 }).sort((a,b)=>a.labelX-b.labelX).map(mark=>{
  let lane=lanes.findIndex(end=>mark.labelX-end>=38);
  if(lane<0)lane=lanes.length;
  lanes[lane]=mark.labelX;
  return {...mark,lane};
 });
 const extra=lanes.length*18,top=31+extra,bottom=158+extra;
 const ypos=(v,key)=>bottom-(bottom-top)*v/limit[pagePerformanceMetrics[key].axis];
 const rect=(x,y,text,align='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+text+'</text>';
 let marks='';
 for(const fraction of [0,.5,1]){const y=bottom-(bottom-top)*fraction;marks+='<path class="grid" d="M'+left+' '+y+'H'+right+'"/>'}
 for(const [i,k] of axisKeys.entries()){
  const {axis,axisTitle,unit}=pagePerformanceMetrics[k],x=i===0?left-6:right+8+(i-1)*53;
  if(!observed)continue;
  marks+=rect(i===0?left:x,15,axisTitle,i===0?'middle':'start');
  for(const level of [0,.5,1])marks+=rect(x,ypos(limit[axis]*level,k)+4,nf.format(limit[axis]*level)+(unit==='%'?'%':''),i===0?'end':'start');
 }
 const axisWidth=(right-left)*Math.min(1,Math.max(0,el('chart').clientWidth-12)/w);
 for(const i of dateTickIndices(days.length,axisWidth)){
  const x=xpos(i);
  marks+='<line class="page-date-tick" x1="'+x+'" x2="'+x+'" y1="'+bottom+'" y2="'+(bottom+5)+'" aria-hidden="true"/>'+
   rect(x,180+extra,days[i].from.slice(5));
 }
 const paging=path?'': '<ul class="channel-legend" aria-label="Page legend">'+[...new Map(series.filter(s=>s.values.some(Number.isFinite)).map(s=>[s.name,s.pageColor]))].map(([name,color])=>'<li><i style="background:'+color+'"></i>'+escapeHTML(name)+'</li>').join('')+'</ul>';
 if(!observed)marks+=rect((left+right)/2,top+54,'No daily metrics for this range');
 for(const {release,x,labelX,lane} of markers){
  const v='V'+release.version, y=24+lane*18;
  const tip=escapeHTML(v+' · '+release.date+' · '+release.changes.map(change=>change.title).join(' / '));
  marks+='<g class="page-release-marker" data-version="'+v+'"><title>'+tip+'</title>'+
   '<line class="release-outline" x1="'+x+'" x2="'+x+'" y1="'+(y+7)+'" y2="'+bottom+'"/>'+
   '<line class="release-line" x1="'+x+'" x2="'+x+'" y1="'+(y+7)+'" y2="'+bottom+'"/>'+
   '<rect x="'+(labelX-16)+'" y="'+(y-7)+'" width="32" height="14" rx="4"/>'+
   '<text x="'+labelX+'" y="'+(y+4)+'" text-anchor="middle">'+v+'</text></g>';
 }
 for(const {name,key,values,pageColor} of series){
  if(!values.some(Number.isFinite))continue;
  const m=pagePerformanceMetrics[key],label=name+' · '+segmentTypes[key].label,stroke=path?m.color:pageColor;
  const dash=m.dash?' stroke-dasharray="'+m.dash+'"':'';
  marks+='<g class="page-metric-series" data-series-key="'+key+'" aria-label="'+escapeHTML(label)+'">'+gapPath(values,(i,v)=>[xpos(i),ypos(v,key)],'',stroke)+'<path fill="none" stroke="'+stroke+'" stroke-width="2.1"'+dash+' d="'+paths(values,(i,v)=>[xpos(i),ypos(v,key)])+'"/>'+
   values.map((v,i)=>v===null?'':'<circle cx="'+xpos(i)+'" cy="'+ypos(v,key)+'" r="3.45" fill="'+stroke+'"'+pointAttrs(label,days[i].from,nf.format(v)+m.unit)+'></circle>').join('')+'</g>';
 }
 return paging+'<div class="plot point-plot" role="img" aria-label="Page performance trends">'+svg(w,196+extra,marks)+'</div>'+gapNote(series.map(s=>s.values));
}
function mainPageChart(){
 const node=el('chart'),c=period.current,r=period.previous;
 const days=segmentDays();
 const cache=new Map();
 function valuesFor(s,k){
  const span=s.from+'/'+s.to,id=span+'|'+k;
  if(!cache.has(id)){
   const kind='nav'+k[0].toUpperCase()+k.slice(1);
   const set=hosted.segments?.[span]?.[kind]??archive.segments?.[span]?.[kind]??hosted.segments?.[span]?.[k]??archive.segments?.[span]?.[k]??[];
   cache.set(id,new Map(set.map(x=>[x.name,x.value])));
  }
  return cache.get(id);
 }
 const valueAt=(s,k,path)=>valuesFor(s,k).get(path)??null;
 lastWidth=node.clientWidth;
 const swatch=k=>'<svg class="page-metric-swatch" viewBox="0 0 27 8" focusable="false" aria-hidden="true"><path fill="none" d="M1 4H26" stroke="'+pagePerformanceMetrics[k].color+'" stroke-width="2"'+(pagePerformanceMetrics[k].dash?' stroke-dasharray="'+pagePerformanceMetrics[k].dash+'"':'')+'/></svg>';
 const toggle=(k)=>'<label class="page-metric-control"><input type="checkbox" id="pageMetric-'+k+'"'+(extraPageMetrics.has(k)?' checked':'')+'>'+swatch(k)+segmentTypes[k].label+'</label>';
 node.innerHTML='<div class="chart-meta"><div><h3>Page trends</h3><p>GA4 · Views and engagement time use page path; engagement and bounce rates use landing-page sessions.</p></div></div>'+pageCurvePicker('primaryPageCurve')+
  '<fieldset class="page-metric-controls"><legend>Show metrics</legend><span class="page-metric-control">'+swatch('pageViews')+'Page views <small>Always on</small></span>'+pageMetricChoices.map(toggle).join('')+'</fieldset>'+
  '<div id="primaryPagePlot"></div><div id="pageReleaseLegend"></div><div id="pagePerformanceNote" class="range-note" aria-live="polite"></div><div id="primaryPageSummary" class="breakdowns segments"></div>';
 const picker=el('primaryPageCurve');
 picker.replaceChildren(...pageCurveChoices(selectedNavPage));
 picker.onchange=()=>{hidePointTip();selectedNavPage=picker.value;drawPage()};
 for(const k of pageMetricChoices){
  const toggle=el('pageMetric-'+k);
  toggle.checked=extraPageMetrics.has(k);
  toggle.onchange=()=>{if(toggle.checked)extraPageMetrics.add(k);else extraPageMetrics.delete(k);hidePointTip();drawPage()};
 }
 drawPage();
 function drawPage(){
  const path=selectedNavPage,titles=path?[[path,primaryPages.get(path)]]:[...primaryPages];
  const active=['pageViews',...pageMetricChoices.filter(k=>extraPageMetrics.has(k))];
  const each=titles.flatMap(([p,name],i)=>active.map(k=>({name,key:k,pageColor:channelColors[i%channelColors.length],values:days.map(w=>valueAt(w,k,p))})));
  const pending=path&&releaseLog===null?requestPageReleases():null;
  const range=new Set(days.map(w=>w.from));
  const markers=path?(releaseLog?.[path]??[]).filter(row=>range.has(row.date)):[];
  el('primaryPagePlot').innerHTML=pageMetricPlot(days,each,active,path,markers);
  el('pageReleaseLegend').innerHTML=markers.length?'<details class="numbers page-release-details"><summary>Release notes</summary><ul>'+
   markers.map(row=>'<li class="page-release-day"><b>V'+row.version+'</b> <time datetime="'+escapeHTML(row.date)+'">'+escapeHTML(row.date)+'</time><ul>'+
    row.changes.map(change=>'<li><time>'+escapeHTML(releaseLabel(row.date,change))+'</time> · '+escapeHTML(change.title)+
     (change.note?'<p>'+escapeHTML(change.note)+'</p>':'')+'</li>').join('')+'</ul></li>').join('')+
   '</ul></details>':'';
  const details=el('pageReleaseLegend').querySelector('details');
  if(details){
   details.open=expandedReleases.has(path);
   details.querySelector('summary').onclick=event=>{
    event.preventDefault();
    const open=!details.open;
    if(open)expandedReleases.add(path);
    else expandedReleases.delete(path);
    details.open=open;
   };
  }
  if(pending)pending.then(pages=>{
   if(releasePending!==pending)return;
   releaseLog=pages;
   if(!weeklyOpen&&group==='pages'&&selectedNavPage===path&&el('primaryPageCurve')===picker)drawPage();
  });
  const missing=active.filter(k=>!each.some(s=>s.key===k&&s.values.some(Number.isFinite)));
  el('pagePerformanceNote').textContent=[!path&&active.length>1?'Color identifies the page; line style identifies the metric.':'',missing.length?'No daily data: '+missing.map(k=>segmentTypes[k].label).join(', '):''].filter(Boolean).join(' ');
  const archiveCards=()=>periodSpans().map((s,i)=>{
   const selected=titles.flatMap(([p,label])=>active.map(k=>[label,k,valueAt(s,k,p)])).filter(([,,n])=>n!==null);
   const rows=selected.map(([label,k,n])=>'<li><div><span>'+escapeHTML(label)+(active.length>1?' · '+segmentTypes[k].label:'')+'</span><b>'+nf.format(n)+pagePerformanceMetrics[k].unit+'</b></div></li>').join('');
   return '<article class="bar-card"><h3>'+periodLabels()[i]+'</h3><small>'+fmtRange(s)+'</small>'+(rows?'<ul>'+rows+'</ul>':'<p>No breakdown for this period.</p>')+'</article>';
  }).join('');
  if(mode==='custom'){
   const tableRows=[...days].reverse().flatMap(s=>titles.flatMap(([p,label])=>{
    const data=active.map(k=>valueAt(s,k,p));
    return data.some(Number.isFinite)?[[s.from,label,...data.map((n,i)=>n===null?'—':nf.format(n)+pagePerformanceMetrics[active[i]].unit)]]:[];
   }));
   const exactCard=titles.some(([p])=>active.some(k=>Number.isFinite(valueAt(c,k,p))))?'<div class="breakdowns segments">'+archiveCards()+'</div>':'';
   el('primaryPageSummary').innerHTML=exactCard+(tableRows.length?'<h4 class="custom-data-title">Selected range · daily data</h4><div class="custom-table-scroll" tabindex="0" role="region" aria-label="Daily data">'+
    compareTable(['期','Page',...active.map(k=>segmentTypes[k].label)],tableRows)+'</div><p class="range-note">Daily values as reported. Engagement time, engagement rate and bounce rate are not averaged across days.</p>':'<p class="range-note">No daily page data for this range.</p>');
   return;
  }
  el('primaryPageSummary').innerHTML=archiveCards();
 }
}
// Clip Monday–Sunday calendar weeks to the date filter; don't pull in rows outside it.
function seoTableWeeks({from,to}){
 const result=[];
 while(from<=to){
  const weekday=new Date(from+'T00:00:00Z').getUTCDay();
  const sunday=datesBack(from,-((7-weekday)%7));
  const end=sunday<to?sunday:to;
  result.push({from,to:end});
  from=datesBack(end,-1);
 }
 return result;
}
const seoPlotSelection={main:'',academy:''};
function seoPagesChart(){
 const node=el('chart'),k=metric,c=period.current,r=period.previous;
 const data=Object.fromEntries([...new Set([...Object.keys(archive.gscPages??{}),...Object.keys(hosted.gscPages??{})])].map(path=>[path,mergedRows(archive.gscPages?.[path],hosted.gscPages?.[path])]));
 const articles=rankSeoArticles(data,c);
 const humanTitle=path=>path.slice('/academy/'.length).split('-').filter(Boolean).map((word,i)=>i===0?word[0].toUpperCase()+word.slice(1):word).join(' ');
 const specs=[
  {key:'main',title:'Main website pages',choices:[...primaryPages].map(([path,label])=>({path,label})),all:'All pages'},
  {key:'academy',title:'Top 20 Academy articles',choices:articles.map((row,i)=>({...row,label:humanTitle(row.path),rank:i+1})),all:'All ranked articles'}
 ];
 const unit=k==='ctr'?'%':'',slots=[period.a,period.b],n=Math.max(...slots.map(a=>a.length));
 const dates=slots.map(a=>a.map(p=>p?(mode==='year'?p.from.slice(0,7):p.from):''));
 const pointDates=slots.map(a=>a.map(p=>p?(p.from===p.to?p.from:p.from+' to '+p.to):''));
 const weeks=periodSpans().map(seoTableWeeks),weekCount=Math.max(...weeks.map(w=>w.length));
 const weekLabel=w=>w?w.from+' to '+w.to:'—';
 const axis=Array.from({length:n},(_,i)=>({from:dates[0][i]||dates[1][i]||'',currentDate:dates[0][i]??''}));
 node.innerHTML=specs.map(({key,title})=>'<section class="seo-pane" aria-labelledby="seo-title-'+key+'"><div class="chart-meta"><div><h3 id="seo-title-'+key+'">'+title+'</h3><p>Search Console · '+metrics[k][0]+(key==='academy'?' · Ranked by current-period clicks, then impressions':'')+'</p></div></div>'+pageCurvePicker('seo-pick-'+key)+'<div id="seo-plot-'+key+'"></div><p class="range-note">'+(r?'Solid: current, dashed: previous. ':'')+'Only observed data are shown.</p><div class="seo-data" id="seo-table-'+key+'"></div></section>').join('');
 lastWidth=node.clientWidth;
 for(const {key,title,choices,all} of specs){
  const picker=el('seo-pick-'+key);
  if(!choices.some(x=>x.path===seoPlotSelection[key]))seoPlotSelection[key]='';
  const selected=seoPlotSelection[key];
  picker.replaceChildren(new Option(all,'',!selected,!selected),...choices.map(({path,label,rank})=>new Option((rank?rank+'. ':'')+label,path,path===selected,path===selected)));
  picker.disabled=!choices.length;
  picker.onchange=()=>{seoPlotSelection[key]=picker.value;plot()};
  function plot(){
   const active=picker.value?choices.filter(x=>x.path===picker.value):choices;
   const series=active.map(({path,label})=>{
    const [values,previousValues]=slots.map(ss=>ss.map(p=>dailyBucket(p,k,data[path],true).value));
    return {name:label,values,previousValues};
   }).filter(x=>[...x.values,...x.previousValues].some(Number.isFinite));
   el('seo-plot-'+key).innerHTML=allChannelCurve(axis,series,{unit,invert:k==='position',previousDates:dates[1],pointDate:i=>pointDates[0][i],previousPointDate:i=>pointDates[1][i],axisLabel:title,legendLabel:'Page legend',empty:'No page-level search data for the selected dates.'});
   const header=r?['Current week dates','Previous week dates','Page','Current','Previous','Change']:['Week dates','Page',metrics[k][0]];
   const rows=[];
   for(let i=weekCount-1;i>=0;i--){
    const current=weeks[0][i],previous=weeks[1]?.[i];
    for(const {path,label:name} of active){
     const a=dailyBucket(current,k,data[path],true),b=dailyBucket(previous,k,data[path],true);
     if(a.value==null&&b.value==null)continue;
     const cells=comparisonValues(a.value,b.value,unit);
     if(a.expected!==b.expected)cells[2]='—';
     rows.push(r?[weekLabel(current),weekLabel(previous),name,...cells]:[weekLabel(current),name,cells[0]]);
    }
   }
   const label='seo-data-title-'+key;
   const daily=mode==='custom'?segmentDays():[];
   const observedDays=daily.filter(d=>active.some(({path})=>Number.isFinite(dailyBucket(d,k,data[path]).value))).length;
   const coverage=daily.length?'<p class="range-note">Days with this metric for at least one selected page: '+observedDays+' / '+daily.length+' days. </p>':'';
   el('seo-table-'+key).innerHTML='<h4 id="'+label+'">Weekly data · '+escapeHTML(metrics[k][0])+'</h4>'+coverage+
    (rows.length?'<div class="seo-table-view'+(r?' has-comparison':'')+'" role="region" aria-labelledby="'+label+'" tabindex="0">'+compareTable(header,rows)+'</div><p class="range-note">Monday–Sunday totals use only returned data within the selected dates. A dash means unavailable, not zero.'+(r?' Changes are omitted when the compared ranges have different lengths.':'')+'</p>':'<p class="range-note">No page-level search data for the selected dates.</p>');

  }
  plot();
 }
}
function scopedChart(){
 const c=period.current,r=period.previous,k=metric,source=sourceKey(k),seo=source==='gsc';
 const scope=linked?.kind==='page'&&!seo?'Sessions entering through this landing page':'Query for selected dates';
 const node=el('chart'),key=selectionKey(c,r).toString(),epoch=segmentEpoch,tab=group;
 lastWidth=node.clientWidth;
 const title=metrics[k][0],unit=metrics[k][1]==='%'?'%':'';
 const heading='<div class="chart-meta"><div><h3>'+title+'</h3><p>'+sources[source]+' · '+scope+'</p></div></div>';
 const showNote=msg=>{node.innerHTML=heading+'<div class="no-data">'+msg+'</div>'};
 const applies=()=>group===tab&&epoch===segmentEpoch&&selectionKey(period.current,period.previous).toString()===key;
 const offline=()=>{
  if(!linked)return false;
  const type=linked.kind==='page'?'landing':linked.kind;
  if(k==='sessions'){
   const dates=periodSpans().map(completeWeekStarts);
   const found=(from,to)=>{
    const rows=hosted.segments?.[from+'/'+to]?.[type]??archive.segments?.[from+'/'+to]?.[type]??[];
    return (type==='channel'?dashboardChannelRows(rows):rows).find(x=>x.name===linked.value)?.value??null;
   };
   if(mode==='custom'){
    const days=segmentDays();
    const vals=days.map(({from})=>{
     const exact=found(from,from);
     if(exact!==null||type!=='sourceMedium')return exact;
     const daily=hosted.segments?.[from+'/'+from]?.channelSource??archive.segments?.[from+'/'+from]?.channelSource??[];
     const matches=daily.filter(row=>row.name.split(channelSourceSep)[1]===linked.value);
     return matches.length?matches.reduce((n,x)=>n+x.value,0):null;
    });
    const pointRows=days.flatMap((d,i)=>Number.isFinite(vals[i])?[[d.from,nf.format(vals[i])]]:[]);
    if(pointRows.length){
     const total=found(c.from,c.to);
     const summ=total===null?'<span>Sum of daily sessions · '+nf.format(vals.reduce((n,v)=>n+(v??0),0))+'</span>':fmtRange(c)+': '+nf.format(total);
     node.innerHTML=heading+trendCurve(title,days.map(d=>d.from),[],vals,[],unit,{chronological:true})+'<div class="chart-foot">'+summ+'</div>'+
      (total===null?dailyCoverage({observed:pointRows.length,expected:days.length}):'')+
      '<details class="numbers"><summary>View data points</summary>'+compareTable(['期',title],pointRows)+'</details>';
     return true;
    }
   }
   const weeks=dates.map(ds=>ds.map(d=>found(d,datesBack(d,-6))));
   const totals=periodSpans().map(span=>found(span.from,span.to));
   if([...weeks.flat(),...totals].some(Number.isFinite)){
    const results=totals.map((v,i)=>'<span>'+fmtRange([c,r][i])+': '+(v===null?'Unavailable':nf.format(v))+'</span>').join('');
    node.innerHTML=heading+trendCurve(title,dates[0],dates[1]??[],weeks[0],weeks[1]??[],'',{weekly:true,compare:!!r})+'<div class="chart-foot">'+results+'</div><p class="range-note">Verified complete weeks and period totals only. Missing dates are not estimated.</p>'+(touchesLegacy()?'<p class="range-note">'+legacyScopeNote+'</p>':'');
    return true;
   }
  }
  showNote('No filtered snapshots are available. Connect the source to query the selected dates.');return true;
 };
 const state=statuses[source];
 if(!['ok','empty'].includes(state))return offline();
 showNote('Loading data for the selected dates…');
 dateReport(key).then(body=>{
  if(!applies())return;
  if(body.state!=='ok'){
   if(!offline())renderUnscopedChart();
   return;
  }
  const entries=r?[body.current,body.previous]:[body.current];
  const buckets=[period.a,period.b];
  const labels=buckets.map((slots,i)=>slots.map((x,j)=>x?.from.slice(0,mode==='year'?7:10)??''));
  const values=entries.map((entry,i)=>{
   const data=Object.fromEntries((entry?.points??[]).map(({date,...point})=>[date,point]));
   return buckets[i].map((x,j)=>{
    if(!x)return null;
    if(seo)return dailyBucket(x,k,data,mode==='year').value;
    const label=labels[i][j];
    if(mode==='year'||x.from===x.to)return data[label]?.value??null;
    if(k==='activeUsers')return null;
    const counts=[];for(let d=x.from;d<=x.to;d=datesBack(d,-1))counts.push(data[d]?.value);
    return counts.every(Number.isFinite)?counts.reduce((a,b)=>a+b,0):null;
   });
  });
  const summaries=entries.map((v,i)=>'<span>'+fmtRange([c,r][i])+': '+(seo?(v?.through?'Through '+v.through:'Unavailable'):fmt(v?.total,k)+(v?.through?' · Through '+v.through:''))+'</span>').join('');
  const customRows=mode==='custom'?labels[0].flatMap((date,i)=>Number.isFinite(values[0][i])?[[date,fmt(values[0][i],k)]]:[]):[];
  node.innerHTML=heading+trendCurve(title,labels[0],labels[1]??[],values[0],values[1]??[],unit,{invert:k==='position'})+'<div class="chart-foot">'+summaries+'</div>'+(entries.some(v=>v?.thresholded)?'<p class="range-note">GA4 applied a reporting threshold: some low-volume results may be omitted. </p>':'')+
   (customRows.length?'<details class="numbers"><summary>View data points</summary>'+compareTable(['期',title],customRows)+'</details>':'');
 });
 return true;
}
function renderChart(){
 hidePointTip();
 if(group==='acquisition'&&!isDemo){acquisitionChart();return}
 if(group==='pages'&&!isDemo){mainPageChart();return}
 if(group==='seo'&&!isDemo){seoPagesChart();return}
 if(Object.hasOwn(segmentTypes,metric)){segmentChart();return}
 if(!isDemo&&group==='experience'){clarityHistory();return}
 if(!isDemo&&(group==='traffic'||group==='seo')&&(group!=='seo'||!linked||pagePath)&&scopedChart())return;
 renderUnscopedChart();
}
function renderUnscopedChart(){
 const usePartial=!isDemo&&mode==='year';
 const a=series(period.a,metric,usePartial), b=series(period.b,metric,usePartial);
 const details=metrics[metric],hasRef=b.some(x=>x!==null);
 const node=el('chart'), width=Math.max(258,Math.min(1300,Math.floor(node.clientWidth-2))), mobile=width<560;
 const height=mobile?236:326,left=mobile?36:55,right=17,top=17,bottom=height-32;
 lastWidth=node.clientWidth;
 if(a.every(v=>v===null)&&!hasRef){
  node.innerHTML=`<div class="chart-meta"><div><h3>${details[0]}</h3><p>${details[2]}</p></div></div><div class="no-data">No observations for this metric in this period. ${metric==='activeUsers'?'Requires GA4 daily or monthly unique-user counts.':'Import a snapshot, or choose another period. '}</div>`;
  return;
 }
 const [lo,hi,invert]=scaleFor(metric,a,b);
 const point=(i,v)=>[+(left+(width-left-right)*(a.length===1?.5:i/(a.length-1))).toFixed(2),+(top+(bottom-top)*(invert?(v-lo):(hi-v))/(hi-lo)).toFixed(2)];
 let gr='';
 for(let i=0;i<=4;i++){
  const y=top+(bottom-top)*i/4, val=invert?lo+(hi-lo)*i/4:hi-(hi-lo)*i/4;
  gr+=`<path d="M${left} ${y}H${width-right}" class="grid"/><text x="${left-7}" y="${y+4}" text-anchor="end">${new Intl.NumberFormat('en-US',{notation:val>=10000?'compact':'standard',maximumFractionDigits:2}).format(val)}${details[1]==='%'?'%':''}</text>`;
 }
 let labelIds=period.labels.map((_,i)=>i);
 if(mode==='month')labelIds=[0,4,9,14,19,24,period.labels.length-1];
 if(mode==='custom'&&labelIds.length>(mobile?5:9)){
  const step=Math.ceil((labelIds.length-1)/(mobile?4:8));
  const last=labelIds.at(-1);labelIds=labelIds.filter(i=>i%step===0&&i<=last-Math.ceil(step/2)).concat(last);
 }
 if(mobile&&mode==='year')labelIds=[0,2,4,6,8,11];
 const labels=labelIds.map(i=>`<text x="${point(i,lo)[0]}" y="${height-7}" text-anchor="middle">${period.labels[i]}</text>`).join('');
 const line=(s,cls)=>gapPath(s,point,"line "+cls)+`<path d="${paths(s,point)}" class="line ${cls}"/>`;
 const dots=(s,cls)=>s.map((v,i)=>v===null?'':`<circle cx="${point(i,v)[0]}" cy="${point(i,v)[1]}" r="${a.length>20?2.2:3.65}" class="dot ${cls}"/>`).join('');
 const gradients='<defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0%" stop-color="#2768e7" stop-opacity=".16"/><stop offset="100%" stop-color="#2768e7" stop-opacity=".015"/></linearGradient></defs>';
 const valid=a.map((v,i)=>v===null?null:i).filter(i=>i!==null);
 const area=(!invert&&valid.length&&valid.at(-1)-valid[0]+1===valid.length)?`<path class="area" d="${paths(a,point)} L${point(valid.at(-1),0).join(' ')} L${point(valid[0],0).join(' ')}Z"/>`:'';
 const hit=`<rect x="${left}" y="${top}" width="${width-left-right}" height="${bottom-top}" fill="transparent" class="hit"/>`;
 const focus='<path id="guide" class="guide" hidden="hidden"/>';
 node.innerHTML=`<div class="chart-meta"><div><h3>${details[0]}</h3><p>${details[2]}${invert?' · Lower values, indicate better rankings':''}</p></div><div class="legend"><span><i></i>${period.title}</span>${hasRef?`<span><i class="is-ref"></i>${period.reference}</span>`:''}</div></div><div class="plot" id="plot" tabindex="0" aria-label="${details[0]} line chart. Use the arrow keys to explore points. ">${svg(width,height,gradients+gr+labels+area+(hasRef?line(b,'ref'):'')+line(a,'actual')+(hasRef?dots(b,'ref'):'')+dots(a,'actual')+focus+hit)}<div id="tooltip" class="tooltip" hidden></div></div><p id="pointread" class="sr" role="status"></p><div class="chart-foot"><span>${mode==='year'?(isDemo?'Monthly resolution':'Monthly points use observed dates; hover for coverage'):mode==='month'?'Aligned by day of month':mode==='custom'?(period.daysPerPoint===1?'Aligned by day':'Up to '+period.daysPerPoint+' days'):'Aligned Monday to Sunday'}</span>${!period.previous?'':'<span>'+(hasRef?'Solid: current, dashed: previous':'Previous period unavailable')+'</span>'}</div>`;
 node.insertAdjacentHTML('beforeend',gapNote([a,b]));
 const datesForTable=p=>p?(mode==='custom'&&p.from!==p.to?p.from+' to '+p.to:p.from):'—';
 const numericRows=period.labels.map((label,i)=>[datesForTable(period.a[i]),datesForTable(period.b[i]),...comparisonValues(a[i],b[i],details[1]==='%'?'%':'')]).filter((_,i)=>a[i]!=null||b[i]!=null);
 const detailsRows=!period.previous?numericRows.map(([d,,v])=>[d,v]):numericRows;
 node.insertAdjacentHTML('beforeend','<details class="numbers"><summary>'+(!period.previous?'View data points':'Compare data points')+'</summary>'+compareTable(!period.previous?['期',details[0]]:['Current date','Previous date','Current','Previous','Change'],detailsRows)+'</details>');
 const plot=el('plot'), tip=el('tooltip'), guide=el('guide');let index=-1;
 function show(i){
  if(i===index&& !tip.hidden)return;
  index=i;const x=point(i,lo)[0];
  guide.setAttribute('d',`M${x} ${top}V${bottom}`);guide.removeAttribute('hidden');
  function row(bucket,v,cl){
   const sample=usePartial?measure(bucket,metric,true):null;
   const partial=sample&&sample.observed&&sample.observed<sample.expected?'('+sample.observed+'/'+sample.expected+' days)':'';
   const dates=bucket?(mode==='year'?bucket.from.slice(0,7):mode==='custom'&&bucket.from!==bucket.to?bucket.from+' to '+bucket.to:bucket.from):'No matching date';
   return `<div><i class="${cl}"></i><span>${dates}${partial}</span><strong>${fmt(v,metric)}</strong></div>`;
  }
  tip.innerHTML=`<b>${details[0]} · ${period.labels[i]}</b>${row(period.a[i],a[i],'')}${hasRef?row(period.b[i],b[i],'is-ref'):''}`;
  tip.hidden=false;tip.style.left=Math.min(Math.max(x+9,0),Math.max(0,width-tip.offsetWidth))+'px';
  el('pointread').textContent=tip.innerText;
 }
 function hide(){index=-1;guide.setAttribute('hidden','hidden');tip.hidden=true;}
 function pointer(e){const r=plot.getBoundingClientRect(), x=(e.clientX-r.left)/r.width*width;show(Math.max(0,Math.min(a.length-1,Math.round((x-left)/(width-left-right)*(a.length-1)))))}
 plot.addEventListener('pointermove',pointer);plot.addEventListener('click',pointer);
 plot.addEventListener('pointerleave',()=>{if(document.activeElement!==plot)hide()});
 plot.addEventListener('blur',hide);
 plot.addEventListener('keydown',e=>{
   if(e.key==='Escape'){hide();return}
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();show(e.key==='Home'?0:e.key==='End'?a.length-1:index<0?(e.key==='ArrowRight'?0:a.length-1):Math.max(0,Math.min(a.length-1,index+(e.key==='ArrowRight'?1:-1))));
 });
}
function renderBreakdowns(){
 el('detailScope').textContent=groups[group].label+' · '+period.title+' · Demo breakdown';
 el('breakdowns').innerHTML=breakdowns[group].map(([title,names,shares,k,unit])=>{
  const v=distribute(value(k,period.current.rows)||0,shares),hi=Math.max(1,...v);
  return `<article class="bar-card"><h3>${title}</h3><ul>${names.map((name,i)=>`<li><div><span>${name}</span><b>${nf.format(v[i])} ${unit}</b></div><span class="bar-track"><i style="--w:${(100*v[i]/hi).toFixed(2)}%"></i></span></li>`).join('')}</ul></article>`;
 }).join('');
}
function renderRange(){
 el('presetPicker').hidden=mode==='custom';el('customPicker').hidden=mode!=='custom';
 if(mode==='custom'){
  el('customStart').value=customDates.from;el('customEnd').value=customDates.to;
  el('customError').hidden=true;
 }else el('period').replaceChildren(...options[mode].map(k=>{
  const week=mode==='week'?periods('week',k):null;
  const name=mode==='year'?k+' ':mode==='month'?k.replace('-', '  ')+' ':k.slice(0,4)+' / '+week.title;
  return new Option(name,k,k===currentDates[mode],k===currentDates[mode]);
 }));
 for(const b of el('modes').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
}
function draw(){
 el('dashboard').hidden=weeklyOpen;
 el('weeklyReport').hidden=!weeklyOpen;
 el('data-mode').hidden=weeklyOpen;
 if(weeklyOpen){renderSources();renderSelector();weekly??=weeklyView();weekly.render();return}
 period=mode==='custom'?customPeriod(customDates.from,customDates.to,{...customLimits,daily:metric==='activeUsers'||(!isDemo&&group==='traffic')}):periods(mode,currentDates[mode],liveCalendar?.end);
 const compared=period.aligned?'vs '+fmtRange(period.previous):'Previous period unavailable';
 el('range').textContent=fmtRange(period.current)+(period.previous?' ｜ '+compared:'')+(period.partial?' ｜ Year to date, gaps indicate missing dates':'')+(mode==='month'&&period.current.rows.length!==period.previous.rows.length&&period.aligned?' ｜ month lengths differ':'');
 el('selectedPage').textContent=linked?linkTitles[linked.kind]+': '+linked.value:'No filter applied';
 el('pageFilter').hidden=(group==='acquisition'||group==='pages'||group==='experience'||(group==='seo'&&!isDemo))||(!['pages','experience','seo'].includes(group)&&!linked);
 el('clearPage').disabled=!linked;el('pagePath').value=pagePath;


 pageOptions([...Object.keys(archive.clarityPageWeeks??{}),...Object.keys(hosted.clarityPageWeeks??{}),...Object.values(hosted.clarityHeatmaps??{}).flatMap(Object.keys),...[archive,hosted].flatMap(x=>Object.values(x.segments??{}).flatMap(g=>[...g.pageViews??[],...g.landing??[]].map(y=>y.name)))]);
 renderSources();renderSelector();
 el('clarityOriginal').hidden=group!=='experience'||isDemo;
 el('acqNav').hidden=group!=='acquisition'||isDemo;
 el('acqToggle').textContent=metric==='landing'?'Back to channel trends':'View landing pages';
 if(group==='seo'&&isDemo&&linked&&!pagePath)el('scope').textContent+=' · This source does not support the current channel filter; showing site-wide values';
 renderChart();
 const summary=el('comparison');
 summary.replaceChildren();
 if(!linked&&!segmentTypes[metric]&&(group!=='seo'||isDemo)&&group!=='experience'&&metric!=='activeUsers'&&!(group==='traffic'||group==='seo' ? ['ok','empty'].includes(statuses[sourceKey(metric)]):false)){
  const customSessions=mode==='custom'&&!isDemo&&group==='traffic'&&metric==='sessions';
  const m=measure(period.current,metric,customSessions);
  const current=m.value, previous=period.previous?measure(period.previous,metric).value:null;
  const totalLabel=customSessions?'Sum of daily sessions · '+m.observed+'/'+m.expected+' days':periodLabels()[0];
  const change=current!==null&&previous!==null?current-previous:null;
  const difference=change===null?'—':(change>0?'+':'')+nf.format(change)+(metric==='ctr'?' pp':'');
  for(const [label,v] of (!period.previous?[[totalLabel,fmt(current,metric)]]:[['Current',fmt(current,metric)],['Previous',fmt(previous,metric)],['Change',difference]])){
   const item=document.createElement('div'),title=document.createElement('small'),number=document.createElement('strong');
   title.textContent=label;number.textContent=v;item.append(title,number);summary.append(item);
  }
 }
 const showDemoBreakdowns=isDemo&&!(group==='experience'&&pagePath)&&!Object.hasOwn(segmentTypes,metric)&&breakdowns[group]?.length>0;
 document.querySelector('.breakdown-section').hidden=!showDemoBreakdowns;
 if(showDemoBreakdowns)renderBreakdowns();
}
el('modes').onclick=e=>{const b=e.target.closest('[data-mode]');if(b&&b.dataset.mode!==mode){mode=b.dataset.mode;renderRange();draw()}};
for(const id of ['customStart','customEnd']){el(id).min=customLimits.min;el(id).max=customLimits.max;}
el('customPicker').onsubmit=e=>{
 e.preventDefault();
 const from=el('customStart').value,to=el('customEnd').value;
 try{customPeriod(from,to,customLimits);customDates={from,to};el('customError').hidden=true;draw()}
 catch{el('customError').textContent='Choose '+customLimits.min+' to '+customLimits.max+' within range, end must follow start. ';el('customError').hidden=false;}
};
el('period').onchange=e=>{currentDates[mode]=e.target.value;draw()};
el('topics').onclick=e=>{
 const next=e.target.closest('[data-group]')?.dataset.group;
 if(!next||next===(weeklyOpen?'weekly':group))return;
 const wasWeekly=weeklyOpen;
 weeklyOpen=next==='weekly';
 if(!weeklyOpen&&next!==group){group=next;metric=INITIAL[group]}
 if(weeklyOpen||wasWeekly){
  const url=new URL(location.href);
  if(weeklyOpen)url.searchParams.set('view','weekly');
  else{url.searchParams.delete('view');url.searchParams.delete('week')}
  history.replaceState(null,'',url);
 }
 draw();el('topics').querySelector(`[data-group="${next}"]`).focus();
};
el('metric').onchange=e=>{if(!isDemo&&group==='experience')return;metric=e.target.value;draw()};
el('acqToggle').onclick=()=>{metric=metric==='landing'?'channel':'landing';draw()};
document.querySelector('.breakdown-section').hidden=!isDemo;
if(isDemo){
 const a=document.createElement('a');a.href='./en.html';a.textContent='Back to live data';document.querySelector('footer').prepend(a,' · ');
}else{
 el('refresh').onclick=refresh;
 el('importFile').onchange=async e=>{
  const f=e.target.files?.[0];if(!f)return;
  try{
   if(f.size>1024*1024)throw Error();
   const incoming=readImport(await f.text());
   if(incoming.clarityClickNotes && Object.entries(incoming).every(([k,v])=>['schema','site','clarityClickNotes'].includes(k)||Object.keys(v).length===0)){
    const notes={...archive.clarityClickNotes};
    for(const [p,w] of Object.entries(incoming.clarityClickNotes))notes[p]={...notes[p],...w};
    archive={...archive,schema:incoming.schema,site:incoming.site,clarityClickNotes:notes};
   }else archive={...incoming,clarityClickNotes:incoming.clarityClickNotes??archive.clarityClickNotes};
   el('importStatus').textContent=document.documentElement.lang==='en'?'Imported for this session.':'已导入，仅本次查看有效。';
   draw();
  }catch{el('importStatus').textContent='Import failed: Use Geniotek dashboard JSON, existing data retained. '}
  finally{e.target.value=''}
 };
}
const params=new URLSearchParams(location.search);if(['seo','experience'].includes(params.get('group')))document.querySelector('.rail').hidden=true;
const routeFilter=params.get('filterKind')||'page',routeValue=params.get('filterValue')||params.get('page')||'';
if(validLink(routeFilter,routeValue)){
 linked={kind:routeFilter,value:!isDemo&&routeFilter==='channel'?dashboardChannel(routeValue):routeValue};
 if(['page','landing'].includes(routeFilter))pagePath=routeValue;
}
el('pageFilter').onsubmit=ev=>{ev.preventDefault();const input=el('pagePath'),next=input.value.trim();if(next&&!validLink('page',next)){input.setCustomValidity('Enter a page path starting with /');input.reportValidity();return}if(next)setLink('page',next);else clearLink()};
el('pagePath').oninput=e=>e.target.setCustomValidity('');
function clearLink(){linked=null;pagePath='';el('pagePath').setCustomValidity('');draw()}
el('clearPage').onclick=clearLink;
el('chart').onclick=e=>{const b=e.target.closest('button[data-link-kind]');if(!b)return;if(group==='acquisition'&&b.dataset.linkKind==='channel'){acqChannel=b.dataset.linkValue;acqSource='';acqAll=false}setLink(b.dataset.linkKind,b.dataset.linkValue);el('clearPage').focus()};

if(['year','month','week','custom'].includes(params.get('mode')))mode=params.get('mode');
if(options[mode]?.includes(params.get('period')))currentDates[mode]=params.get('period');
if(mode==='custom'){try{customPeriod(params.get('from'),params.get('to'),customLimits);customDates={from:params.get('from'),to:params.get('to')}}catch{}}
if(Object.hasOwn(groups,params.get('group'))){group=params.get('group');metric=group==='acquisition'&&params.get('metric')==='sourceMedium'?'channel':groups[group].metrics.includes(params.get('metric'))?params.get('metric'):INITIAL[group]}
if(group==='experience'&&!isDemo)metric='scroll';
const routePerformancePage=params.get('performancePage');
if(routePerformancePage===''||primaryPages.has(routePerformancePage))selectedNavPage=routePerformancePage;
for(const k of (params.get('pageMetrics')??(group==='pages'?params.get('metric')??'':'')).split(','))if(pageMetricChoices.includes(k))extraPageMetrics.add(k);
const routeClarityPage=params.get('clarityPage')??(group==='experience'?params.get('page'):null);
if(primaryPages.has(routeClarityPage))clarityNavPage=routeClarityPage;
el('language').onclick=()=>{
 const url=new URL(location.href);url.pathname=document.documentElement.lang==='en'?'/site-reports/':'/site-reports/en';
 for(const [k,v] of Object.entries({mode,group,metric,page:pagePath,clarityPage:clarityNavPage,performancePage:selectedNavPage,pageMetrics:[...extraPageMetrics].join(','),filterKind:linked?.kind??'',filterValue:linked?.value??'',period:currentDates[mode]||'',from:customDates.from,to:customDates.to}))url.searchParams.set(k,v);
 location.assign(url);
};
const hoverRoot=el('chart');
hoverRoot.addEventListener('pointermove',showPointTip);
hoverRoot.addEventListener('pointerdown',showPointTip);
hoverRoot.addEventListener('pointercancel',hidePointTip);
hoverRoot.addEventListener('pointerleave',hidePointTip);
hoverRoot.addEventListener('change',hidePointTip);
hoverRoot.addEventListener('toggle',()=>{if(hoveredPlot&&!hoveredPlot.getClientRects().length)hidePointTip()},true);
renderRange();draw();document.body.classList.remove("loading-report");if(!isDemo){refresh()}
new ResizeObserver(()=>{if(!weeklyOpen&&Math.abs(lastWidth-el('chart').clientWidth)>1)renderChart()}).observe(el('chart'));
