import {readReport} from './read.mjs';
import {changelogEntries,dailyBucket,dashboardChannelRows,validDate} from './import-data.mjs';
import {createContentImpact,releaseKey,releasePage} from './content-impact.mjs';

const repo='https://github.com/Geniotek-Software/geniotek-website-changelog';
const changelog=repo+'/blob/main/CHANGELOG.md';
const english=()=>document.documentElement?.lang==='en';
const tr=(zh,en)=>english()?en:zh;
export const weeklyLabel=()=>tr('每周分析','Weekly analysis');
const changeDate=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
const isMonday=date=>validDate(date)&&new Date(date).getUTCDay()===1;
export const FIRST_REPORT_WEEK='2026-11-30';
export const isReportWeek=date=>isMonday(date)&&date>=FIRST_REPORT_WEEK;
const weekOf=date=>changeDate(date,-((new Date(date).getUTCDay()+6)%7));
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const releasePath=/^releases\/20\d\d-[\da-z-]+(?:_to_20\d\d-[\da-z-]+)?\.md$/;
const releaseUrl=file=>releasePath.test(file)?repo+'/blob/main/'+file:changelog;

const editorial={
 '2026-12-07':{
  zh:[
   ['修首页 Product Sourcing 入口','首页第 03 张服务卡点回首页。把它指向 /service/product-sourcing，桌面和 390px 各走一遍到询盘表单。修好前不扩大推广。'],
   ['统一 Product Development 报价说明','Home、Contact、Academy 的共用 FAQ 只写 $9,800 起。补上两种起价：从零开发 $9,800；已有 CAD 或原型、需要改进设计 $5,000。同步核对页面与付款说明。'],
   ['保留 12 月 13 日新上线正文','本周不重写 Product Development、Manufacturer Sourcing 或 Factory Visits & Audits 的正文。先解决入口和报价信息，不把全站流量下滑当成回滚依据。']
  ],
  en:[
   ['Fix the Product Sourcing link on Home','Service card 03 points back to Home. Link it to /service/product-sourcing, then trace the route to the inquiry form on desktop and at 390px. Hold wider promotion until it works.'],
   ['Align Product Development pricing','The shared Home, Contact and Academy FAQ shows only the $9,800 starting price. Show both paths: $9,800 for new development and $5,000 to improve existing CAD or a prototype. Check the service page and payment wording for consistency.'],
   ['Keep the December 13 service copy','Do not rewrite the Product Development, Manufacturer Sourcing or Factory Visits & Audits body copy this week. Fix the route and clarify pricing; do not roll back based on site-wide traffic.']
  ],
  checkpoint:{
   zh:'12 月 20 日集中做 12 月 13 日改动的 D+7：看改动页浏览量与可核实的询盘、预约完成；点击或打开表单不算完成。',
   en:'Review the December 13 releases together on December 20 (D+7): check affected page views and verified inquiries or completed bookings. Clicks and form opens are not completions.'
  }
 }
};

export function weeklyDecisions(week,findings=[],en=false){
 const fallback=editorial[week];
 const lines=findings.filter(x=>typeof x==='string'&&x.startsWith('DECISION｜'));
 const rows=lines.flatMap(line=>{
  const [,title,detail]=line.split('｜');
  return title?.trim()&&detail?.trim()?[{title:title.trim(),detail:detail.trim()}]:[];
 });
 return {
  decisions:rows.length?rows.slice(0,3):(fallback?.[en?'en':'zh']??[]).map(([title,detail])=>({title,detail})),
  checkpointNote:fallback?.checkpoint?.[en?'en':'zh']??''
 };
}

export function parseChangelog(markdown){
 return changelogEntries(markdown).map(({body,...row})=>{
  const path=releasePage(body);
  return {...row,file:body.match(/releases\/[\da-z_-]+\.md/)?.[0],...(path?{path}:{})};
 });
}

export function applyReleaseDates(releases,events,reviews){
 const corrected=new Map(releases.filter(row=>row.listedDate).map(row=>[releaseKey({...row,date:row.listedDate}),row.date]));
 return {
  contentEvents:events.map(row=>{
   const date=corrected.get(releaseKey(row));
   return date?{...row,date,dateStatus:undefined}:row;
  }),
  // A review under the former date measures a different window. The stored review stays intact.
  reviews:reviews.filter(row=>!corrected.has(releaseKey(row)))
 };
}

function comparison(rows,week,required,through){
 const previous=changeDate(week,-7);
 let days=0;
 while(days<7){
  const a=changeDate(week,days),b=changeDate(previous,days);
  if(a>through||!required.every(k=>Number.isFinite(rows[a]?.[k])&&Number.isFinite(rows[b]?.[k])))break;
  days++;
 }
 return days?{days,current:{from:week,to:changeDate(week,days-1)},prior:{from:previous,to:changeDate(previous,days-1)}}:null;
}

export function weeklyEvidence(week,{ga4={},gsc={},clarity={},segments={},through='9999-12-31'}){
 const traffic=comparison(ga4,week,['sessions'],through);
 const search=comparison(gsc,week,['clicks','impressions'],through);
 const metric=(period,rows,k)=>period?[dailyBucket(period.current,k,rows).value,dailyBucket(period.prior,k,rows).value]:[null,null];
 const channel=span=>segments[span.from+'/'+span.to]?.channel;
 const currentChannels=traffic&&channel(traffic.current),priorChannels=traffic&&channel(traffic.prior);
 const pairs=currentChannels&&priorChannels?[currentChannels,priorChannels].map(list=>new Map(dashboardChannelRows(list).map(({name,value})=>[name,value]))):null;
 const channels=pairs?[...new Set([...pairs[0].keys(),...pairs[1].keys()])].map(name=>[name,pairs[0].get(name)??null,pairs[1].get(name)??null]).sort((a,b)=>(b[1]??-1)-(a[1]??-1)):[];
 return {traffic,search,channels,sessions:metric(traffic,ga4,'sessions'),engagement:metric(traffic,ga4,'engagement'),
  clicks:metric(search,gsc,'clicks'),impressions:metric(search,gsc,'impressions'),ctr:metric(search,gsc,'ctr'),
  scroll:[clarity[week]?.scroll??null,clarity[changeDate(week,-7)]?.scroll??null]};
}

const fmt=(n,d=0)=>n==null?'—':new Intl.NumberFormat(english()?'en':'zh-CN',{maximumFractionDigits:d}).format(n);
const signed=(n,d=0)=>(n>0?'+':'')+fmt(n,d);
const range=({from,to})=>from+' – '+to;
const languageValue=item=>typeof item==='string'?item:(english()?item?.en??item?.zh:item?.zh??item?.en);
const statusKey='geniotek.weekly.changelog.v1';

const comparable=(pair=[])=>pair.length===2&&pair.every(Number.isFinite);
const attribution=()=>tr('全站数字用作背景，内容调整按目标页数据判断。',
 'Site-wide numbers provide context. Editorial decisions use the affected page’s data.');
const summaryBlock=(sentences)=>'<div class="weekly-table-summary"><p><strong>'+tr('总结','Summary')+'</strong> '+sentences.map(safe).join(' ')+'</p></div>';
const sampleNote=p=>p?.days<7?tr('（同星期仅对齐 '+p.days+' 天）',' ('+p.days+' matched weekdays only)'):'';
const metricChange=(zh,en,pair,rate=false)=>{
 if(!comparable(pair))return '';
 const delta=pair[0]-pair[1],value=fmt(Math.abs(delta),rate?2:0);
 return delta===0?tr(zh+'持平',en+' stayed flat'):tr(zh+(delta>0?'增加 ':'减少 ')+value+(rate?' 个百分点':' 次'),
  en+(delta>0?' increased by ':' decreased by ')+value+(rate?' pp':''));
};
export function renderMetrics(data){

 const metrics=[
  [tr('会话','Sessions'),data.sessions,'count'],
  [tr('互动率','Engagement rate'),data.engagement,'rate'],
  [tr('搜索曝光','Search impressions'),data.impressions,'count'],
  [tr('搜索点击','Search clicks'),data.clicks,'count'],
  [tr('搜索点击率','Search CTR'),data.ctr,'rate']
 ];
 if(data.scroll.some(Number.isFinite))metrics.push([tr('平均滚动深度','Average scroll depth'),data.scroll,'rate']);
 return '<div class="comparison-scroll"><table><thead><tr>'+[tr('指标','Metric'),tr('本期','Current'),tr('上期','Previous'),tr('变化','Change')].map(x=>'<th scope="col">'+x+'</th>').join('')+
  '</tr></thead><tbody>'+metrics.map(([label,[a,b],kind])=>{
   const value=n=>fmt(n,kind==='rate'?2:0)+(n!=null&&kind==='rate'?'%':'');
   const delta=a==null||b==null?'—':kind==='rate'?signed(a-b,2)+' pp':signed(a-b)+(b?' ('+signed((a-b)/b*100,1)+'%)':'');
   return '<tr><th scope="row">'+label+'</th><td>'+value(a)+'</td><td>'+value(b)+'</td><td>'+delta+'</td></tr>';
  }).join('')+'</tbody></table></div>'+renderMetricSummary(data);
}

function renderMetricSummary(data){
 const notes=[];
 const describe=(label,changes,period)=>label+': '+changes.filter(Boolean).join(tr('，',', '))+sampleNote(period)+tr('。','.');
 if(comparable(data.sessions))notes.push(describe('GA4',[
  metricChange('全站会话','site-wide sessions',data.sessions),metricChange('互动率','engagement rate',data.engagement,true)
 ],data.traffic));
 if(comparable(data.impressions)&&comparable(data.clicks))notes.push(describe('Search Console',[
  metricChange('搜索曝光','search impressions',data.impressions),metricChange('搜索点击','search clicks',data.clicks),
  metricChange('点击率','CTR',data.ctr,true)
 ],data.search));
 if(comparable(data.scroll))notes.push(describe('Clarity',[metricChange('平均滚动深度','average scroll depth',data.scroll,true)]));
 else if(notes.length||data.scroll.some(Number.isFinite))notes.push(tr('Clarity 缺少可比完整周，暂不判断变化。','Clarity lacks comparable full weeks; no change is assessed.'));
 if(!notes.length)notes.push(tr('没有可比数据，无法判断指标变化或内容改动的影响。','No comparable data are available to assess changes or the effect of content updates.'));
 else notes.push(attribution());
 return summaryBlock(notes);
}

function renderCoverage(label,period){
 if(!period)return '<li>'+label+' · '+tr('缺少可比较日期','Comparable dates unavailable')+'</li>';
 return '<li>'+label+' · '+range(period.current)+' / '+range(period.prior)+' · '+(period.days===7?tr('完整周','Full week'):tr('同星期对齐 '+period.days+' 天','Matching weekdays, '+period.days+' days'))+'</li>';
}

export function renderChannels({channels,sessions,traffic}){
 if(!channels.length)return '';
 const matched=channels.filter(([,a,b])=>comparable([a,b]))
  .sort((a,b)=>Math.abs(b[1]-b[2])-Math.abs(a[1]-a[2]));
 const top=matched.filter(([,a,b])=>a!==b).slice(0,2);
 const reconciliation=comparable(sessions)&&sessions.some((total,i)=>channels.reduce((sum,row)=>sum+(row[i+1]??0),0)!==total);
 const caveat=reconciliation?tr(' 渠道分项之和与全站会话总量存在差异。',' Channel breakdown sums differ from site-wide session totals.') : '';
 const channelNote=top.length?tr('在两期都有数据的渠道中，变化最大的是 ','Largest changes among channels with data in both periods: ')+
  top.map(([name,a,b])=>name+' '+signed(a-b)+tr(' 次',' sessions')).join(tr('、',', '))+sampleNote(traffic)+tr('。','.'):
  matched.length?tr('两期都有数据的渠道会话数持平。','Channels with observations in both periods held steady.'):
  tr('没有两期都覆盖的渠道，无法判断渠道变化。','No channel is covered in both periods, so channel changes cannot be assessed.');
 const direct=matched.find(([name])=>name==='Direct');
 const residual=direct&&comparable(sessions)&&sessions[0]>=direct[1]&&sessions[1]>=direct[2]?
  tr('扣除 Direct 后，全站会话变化 '+signed((sessions[0]-direct[1])-(sessions[1]-direct[2]))+' 次。',
   'Site-wide sessions excluding Direct changed by '+signed((sessions[0]-direct[1])-(sessions[1]-direct[2]))+'.'):'';
 const missing=matched.length<channels.length?tr('有些渠道缺少一期数据，未按 0 计算。','Some channels lack data in one period; missing counts are not treated as zero.'):'';
 return '<details class="weekly-channels" data-weekly-detail="channels"><summary>'+tr('查看渠道变化','View channel changes')+'</summary>'+
  '<div class="comparison-scroll"><table><thead><tr><th scope="col">'+tr('渠道','Channel')+'</th><th scope="col">'+tr('本期','Current')+'</th><th scope="col">'+tr('上期','Previous')+'</th></tr></thead><tbody>'+
  channels.map(([name,current,prior])=>'<tr><th scope="row">'+safe(name)+'</th><td>'+fmt(current)+'</td><td>'+fmt(prior)+'</td></tr>').join('')+
  '</tbody></table></div>'+summaryBlock([channelNote,residual,missing].filter(Boolean))+
  '<p>'+tr('Email 汇总了 GA4 的 Email、Unassigned 和 Organic Shopping。','Email combines GA4 Email, Unassigned and Organic Shopping.')+caveat+'</p></details>';
}

function observedFindings({sessions,engagement,clicks,impressions,channels}){
 const [a,b]=sessions,[ea,eb]=engagement,[c,d]=clicks,[i,j]=impressions;
 const direct=channels.find(([name])=>name==='Direct');
 const notes=[];
 if(a!=null&&b!=null){
  const contribution=direct?.slice(1).every(Number.isFinite)?direct[1]-direct[2]:null;
  const channelNote=contribution==null?'':tr('，其中 Direct 变化 '+signed(contribution)+' 次',', with a change of '+signed(contribution)+' in Direct');
  const engagementNote=ea==null||eb==null?'':tr('。互动率变化 '+signed(ea-eb,1)+' 个百分点','. Engagement rate changed by '+signed(ea-eb,1)+' percentage points');
  notes.push(tr('全站会话变化 '+signed(a-b)+' 次'+channelNote+engagementNote+'。','Site-wide sessions changed by '+signed(a-b)+channelNote+engagementNote+'.'));
 }
 if(c!=null&&d!=null&&i!=null&&j!=null)notes.push(tr('Google 搜索曝光变化 '+signed(i-j)+' 次，点击变化 '+signed(c-d)+' 次。','Google Search impressions changed by '+signed(i-j)+' and clicks by '+signed(c-d)+'.'));
 return notes;
}

export function createWeeklyView(root,getData){
 const route=new URLSearchParams(location.search);
 const requested=route.get('week'),archive=route.get('report')==='archive';
 const archivePage=Math.min(100000,Math.max(1,Number.parseInt(route.get('p'),10)||1));
 let selected=isReportWeek(requested)?requested:null;
 let data={},state='loading',localReleases=[],importMessage='';
 const impact=createContentImpact(render,{tr,safe,languageValue,releaseUrl:file=>data.readOnly?'#weeklyReport':releaseUrl(file),fmt});
 try{localReleases=parseChangelog(localStorage.getItem(statusKey)??'')}catch{}
 readReport('/api/weekly-report',{credentials:'same-origin',cache:'no-store',redirect:'error'})
  .then(r=>r.ok?r.json():{state:'unavailable'})
  .then(result=>{state=result.state;data=result.data??{};render()})
  .catch(()=>{state='unavailable';render()});

 root.innerHTML='<div class="intro weekly-header"><div><h1 id="weeklyTitle">'+weeklyLabel()+'</h1><p id="weeklyPeriod"></p></div>'+
  '<label for="weeklyWeek">'+tr('报告周','Report week')+'</label><select id="weeklyWeek"></select></div><div id="weeklyBody" aria-busy="true"></div>';
 const picker=root.querySelector('#weeklyWeek'),body=root.querySelector('#weeklyBody');
 picker.onchange=()=>{
  selected=picker.value;
  const url=new URL(location.href);url.searchParams.set('week',selected);url.searchParams.delete('p');
  if(archive){location.assign(url.href);return}history.replaceState(null,'',url);render();
 };
 body.onchange=async event=>{
  const file=event.target.id==='changelogFile'&&event.target.files?.[0];
  if(!file)return;
  try{
   if(file.size>1024*1024)throw Error();
   const text=await file.text(),rows=parseChangelog(text);
   if(!rows.length)throw Error();
   localReleases=rows;
   try{localStorage.setItem(statusKey,text);importMessage=tr('更新日志已导入此浏览器。','Changelog saved in this browser.')}
   catch{importMessage=tr('更新日志已导入本次会话。','Changelog loaded for this session.')}
  }catch{importMessage=tr('请导入含日期条目的 GitHub CHANGELOG.md。','Choose a GitHub CHANGELOG.md with dated release headings.')}
  render();body.querySelector('.weekly-import')?.focus();
 };

 function render(){
  const source=getData();
  const synced=data.readOnly?data.syncedLog?.releaseTitles??[]:parseChangelog(data.syncedLog?.markdown??'');
  const allReleases=[...synced,...(data.readOnly?[]:localReleases).filter(row=>!synced.some(s=>s.title===row.title&&(s.date===row.date||s.listedDate===row.date)))];
  const {contentEvents,reviews}=applyReleaseDates(allReleases,data.contentEvents??[],data.syncedLog?.reviews??[]);
  const weeklyReports=data.syncedLog?.weeklyReports??{};
  const ga4={...data.ga4,...source.ga4},gsc={...data.gsc,...source.gsc};
  const observedWeeks=[...Object.keys(ga4),...Object.keys(gsc)].filter(validDate).map(weekOf);
  const available=new Set([...observedWeeks,...Object.keys(source.clarity),...Object.keys(data.briefs??{}),...localReleases.map(row=>weekOf(row.date)),source.weeks[0],selected,FIRST_REPORT_WEEK,...Object.keys(weeklyReports)]);
  for(const event of [...contentEvents,...allReleases,...reviews]){
   available.add(weekOf(event.date));
   for(const offset of [7,15,30]){
    const reviewWeek=weekOf(changeDate(event.date,offset));
    if(reviewWeek<=weekOf(source.through))available.add(reviewWeek);
   }
  }
  const weeks=[...available].filter(isReportWeek).sort().reverse();
  const latestReport=[source.weeks[0],...Object.keys(data.briefs??{}),...Object.keys(weeklyReports)].filter(isReportWeek).sort().at(-1);
  const week=weeks.includes(selected)?selected:latestReport??weeks[0];
  if(!week)return;
  const end=changeDate(week,6),brief=data.briefs?.[week],published=weeklyReports[week];
  const focus=body.contains(document.activeElement)?document.activeElement.id:null;
  const opened=new Set([...body.querySelectorAll('details[open][data-weekly-detail]')].map(x=>x.dataset.weeklyDetail));
  picker.replaceChildren(...weeks.map(w=>new Option(range({from:w,to:changeDate(w,6)}),w,false,w===week)));
  root.querySelector('#weeklyPeriod').textContent=archive?tr('按周查阅完整记录。','Browse the full records by week.'):tr('以 GitHub 更新日志记录的上线日期（北京时间）为准，跟踪第 7、15、30 天。','Day 7, 15 and 30 reviews use the launch date in the GitHub changelog, in China Standard Time.');
  const evidence=weeklyEvidence(week,{...source,ga4,gsc,segments:{...data.segments,...source.segments}});
  const releases=allReleases.filter(row=>row.date>=week&&row.date<=end);
  const changes=releases.length?releases:brief?.changes??[];
  const list=items=>'<ul>'+items.map(item=>'<li>'+safe(languageValue(item))+'</li>').join('')+'</ul>';
  const findings=[...observedFindings(evidence),...brief?.findings??[]];
  const notes=findings.length?'<h3>'+tr('全站观察记录','Site-wide observations')+'</h3>'+list(findings):'';
  const actions=brief?.actions?.length?'<h3>'+tr('历史周报的后续事项','Follow-ups from the original brief')+'</h3>'+list(brief.actions):'';
  const archiveHref='?view=weekly&week='+week+'&report=archive';
  const overviewHref='?view=weekly&week='+week;
  const evaluation=impact.view({week,end,...weeklyDecisions(week,published?.findings,english()),archive,page:archivePage,archiveHref,curated:contentEvents,imported:allReleases,reviews,
   source:{gscPages:source.gscPages,through:source.through,...data.contentEvidence}});
  const changeList=changes.map(row=>'<li><time>'+safe(row.date)+'</time><div>'+(data.readOnly?'<strong>'+safe(languageValue(row.title))+'</strong>':'<a href="'+releaseUrl(row.file)+'" target="_blank" rel="noopener noreferrer">'+safe(languageValue(row.title))+'</a>')+
   (row.detail?'<p>'+safe(languageValue(row.detail))+'</p>':'')+'</div></li>').join('');
  const clarity=evidence.scroll.every(Number.isFinite)?tr('Clarity · 两个完整周快照','Clarity · Two complete weekly snapshots'):
   tr('Clarity · 缺少完整周对比，近 72 小时数据单独统计','Clarity · Complete weekly comparison unavailable. The rolling 72-hour feed is separate.');
  body.setAttribute('aria-busy',String(state==='loading'));
  root.querySelector('#weeklyTitle').textContent=archive?tr('周报归档','Weekly archive'):weeklyLabel();
  const digest=state==='loading'?'<section class="weekly-card" role="status"><p>'+tr('正在读取本周发布和复盘记录…','Loading releases and reviews…')+'</p></section>':
   state!=='ok'&&!allReleases.length?'<section class="weekly-card" role="status"><p>'+tr('暂未读取到发布和复盘记录。','Release and review records are unavailable.')+'</p><a href="'+archiveHref+'">'+tr('打开归档','Open archive')+'</a></section>':evaluation.html;
  const archiveBack=archive?'<p class="weekly-archive-nav"><a href="'+overviewHref+'">'+tr('返回本周重点','Back to this week’s takeaways')+'</a></p>':'';
  const dateInfo=published?.updatedAt?tr('周报更新：','Report updated: ')+safe(published.updatedAt.slice(0,10)):
   tr('按上一完整周统计，每周一 22:00（北京时间）更新。尚未补齐的数据会保留为空。','Updated Mondays at 22:00 Beijing time for the prior complete week. Missing data stays blank.');
  const priorSummary=(published?.findings??[]).filter(x=>!String(x).startsWith('DECISION｜'));
  const trend=(pair,zh,en)=>comparable(pair)?tr(zh,en)+' '+fmt(pair[1])+' → '+fmt(pair[0]):'';
  const headline=[
   trend(evidence.sessions,'GA4 会话','GA4 sessions'),
   trend(evidence.impressions,'搜索曝光','Search impressions'),
   trend(evidence.clicks,'搜索点击','Search clicks')
  ].filter(Boolean);
  const analysis='<section class="weekly-card weekly-data"><div class="weekly-card-heading"><h2>'+tr('全站数据背景','Site-wide context')+'</h2><span>'+dateInfo+'</span></div>'+
   (headline.length?'<p>'+safe(headline.join(' · '))+'</p>':'')+
   '<p>'+tr('可比天数：GA4 '+(evidence.traffic?.days??0)+'/7 天，Search Console '+(evidence.search?.days??0)+'/7 天。','Matched days: GA4 '+(evidence.traffic?.days??0)+'/7, Search Console '+(evidence.search?.days??0)+'/7.')+'</p>'+
   '<details class="weekly-data-detail" data-weekly-detail="background"><summary>'+tr('查看指标对比与覆盖日期','View metrics and coverage dates')+'</summary>'+
   renderMetrics(evidence)+'<ul class="weekly-coverage">'+renderCoverage('GA4',evidence.traffic)+renderCoverage('Search Console',evidence.search)+'<li>'+clarity+'</li></ul>'+
   renderChannels(evidence)+(published?.coverage?'<p class="range-note">'+safe(published.coverage)+'</p>':'')+
   (archive?(priorSummary.length?list(priorSummary):'')+notes+actions:'')+'</details></section>';
  body.innerHTML=archiveBack+(archive?evaluation.html:digest)+analysis+(archive?
   '<details class="weekly-card weekly-fold" data-weekly-detail="releases"><summary>'+(data.readOnly?tr('上线记录','Release records'):tr('上线日志与导入','Release log and import'))+' · '+changes.length+'</summary>'+(data.readOnly?'':'<div class="weekly-card-heading"><a id="weeklyChangelog" href="'+changelog+'" target="_blank" rel="noopener noreferrer">'+tr('GitHub 更新日志','GitHub changelog')+'</a></div>')+
   (changeList?'<ul class="weekly-releases">'+changeList+'</ul>':'<p>'+ (state==='loading'?tr('正在读取报告…','Loading report…'):tr('本周暂无可用的发布记录。','No release records are available for this week.'))+'</p>')+
   (data.readOnly?'':'<label class="import-button weekly-import" tabindex="0" for="changelogFile" id="weeklyImport">'+tr('导入 GitHub 更新日志','Import GitHub changelog')+'</label><input id="changelogFile" type="file" accept=".md,text/markdown,text/plain" class="sr">'+
   '<p class="range-note" role="status">'+safe(importMessage||tr('导入的 CHANGELOG.md 仅保存在当前浏览器。发布日期按北京时间。','Imported CHANGELOG.md stays in this browser. Releases use China Standard Time.'))+'</p>')+'</details>':'');
  body.onclick=event=>{const key=event.target.closest('[data-impact-key]')?.dataset.impactKey;if(key)evaluation.click(key)};
  for(const detail of body.querySelectorAll('details[data-weekly-detail]')) if(opened.has(detail.dataset.weeklyDetail))detail.open=true;
  const importLabel=body.querySelector('#weeklyImport');
  if(importLabel)importLabel.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();body.querySelector('#changelogFile').click()}};
  if(focus)body.querySelector('#'+focus)?.focus();
 }
 return {render};
}
