import {readReport} from './read.mjs';
import {validDate} from './import-data.mjs';

const shift=(date,offset)=>new Date(Date.parse(date)+86400000*offset).toISOString().slice(0,10);
const safePath=path=>typeof path==='string'&&/^\/(?:[a-z0-9][a-z0-9/-]{0,199})?$/.test(path);

export function releasePage(body){
 const paths=[...body.matchAll(/https:\/\/www\.geniotekdev\.com(\/[a-z0-9/-]*)|\x60(\/[a-z0-9/-]+)\x60/gi)]
  .map(match=>(match[1]||match[2]).replace(/\/$/,'')||'/').filter(safePath);
 const unique=[...new Set(paths)];
 return unique.length===1?unique[0]:undefined;
}

export function releaseEvidence(launch,end,before={},after={},metric='value',window=7){
 if(!validDate(launch)||!validDate(end)||launch>=end)return {days:0,post:0};
 let days=0,post=0,priorTotal=0,currentTotal=0;
 for(let offset=1;offset<=window&&shift(launch,offset)<=end;offset++){
  const current=after[shift(launch,offset)]?.[metric];
  if(!Number.isFinite(current))continue;
  post++;
  const prior=before[shift(launch,offset-Math.ceil(window/7)*7-(window%7===0&&offset%7===0?7:0))]?.[metric];
  if(!Number.isFinite(prior))continue;
  days++;priorTotal+=prior;currentTotal+=current;
 }
 return days?{days,post,priorTotal,currentTotal}:{days,post};
}

const titlesKey=title=>String(title??'').trim().replace(/\s+/g,' ');
export const releaseKey=row=>row.date+'|'+titlesKey(row.title?.zh??row.title?.en??row.title);

export function reviewSnapshot(reviews,row,cutoff){
 const key=releaseKey(row);
 return reviews.filter(r=>[7,15,30].includes(r.day)&&validDate(r.date)&&releaseKey(r)===key&&shift(r.date,r.day)<=cutoff)
  .sort((a,b)=>b.day-a.day)[0];
}

export function reportedSignal(review){
 if(![15,30].includes(review?.day))return null;
 const first=String(review.result??'').split(/\r?\n/,1)[0].trim();
 return ({'初步正向':'positive','初步负向':'negative','未见明确变化':'flat'})[first]??null;
}

export function weeklyReviewQueue({week,end,cutoff,entries,reviews}){
 const inWeek=date=>date>=week&&date<=end;
 const stageDue=row=>[7,15,30].some(day=>inWeek(shift(row.date,day)));
 const records=entries.filter(row=>validDate(row.date)&&(inWeek(row.date)||stageDue(row)));
 const due=records.filter(stageDue);
 const evaluated=due.map(row=>({row,review:reviewSnapshot(reviews,row,cutoff)}));
 const fresh=evaluated.filter(({review})=>review&&inWeek(shift(review.date,review.day)));
 const signals=fresh.filter(({review})=>['positive','negative'].includes(reportedSignal(review)))
  .sort((a,b)=>Number(reportedSignal(b.review)==='negative')-Number(reportedSignal(a.review)==='negative')||
    b.review.date.localeCompare(a.review.date));
 return {records,dueRows:due,signals,added:records.filter(row=>inWeek(row.date)).length,due:due.length,
  settled:fresh.filter(({review})=>reportedSignal(review)).length,
  pending:due.length-fresh.filter(({review})=>reportedSignal(review)).length};
}

export function createContentImpact(render,{tr,safe,languageValue,releaseUrl,fmt}){
 const pending=new Map(),results=new Map();
 const retryable=new Set(['unavailable','not_configured','not_authorized','quota','upstream_error','loading']);
 const compareKey=(row,end)=>[row.date,end,row.metric,row.path,row.previousPath,languageValue(row.title)].join('|');
 const loadKey=(row,end)=>[row.date,end,row.metric,row.path,row.previousPath].join('|');

 function load(row,end){
  const key=loadKey(row,end);
  if(end<=row.date||results.has(key)||pending.has(key))return;
  const beforeFrom=shift(row.date,-35),afterTo=[end,shift(row.date,30)].sort()[0];
  const read=(path,from,to)=>{
   const query=new URLSearchParams({kind:row.metric,from,to,single:'1',filterKind:'page',filterValue:path});
   return readReport('/api/date-report?'+query,{credentials:'same-origin',cache:'no-store',redirect:'error'})
    .then(r=>r.ok?r.json():{state:'unavailable'}).catch(()=>({state:'unavailable'}));
  };
  const requests=row.previousPath?
   [read(row.previousPath,beforeFrom,shift(row.date,-1)),read(row.path,shift(row.date,1),afterTo)]:
   [read(row.path,beforeFrom,afterTo)];
  pending.set(key,Promise.all(requests).then(([previous,current])=>{
   const rows=result=>result.current?.thresholded?[]:result.current?.points??[];
   const byDate=points=>Object.fromEntries(points.map(row=>[row.date,row]));
   results.set(key,{before:byDate(rows(previous)),after:byDate(rows(current??previous)),unavailable:[previous,current].some(r=>retryable.has(r?.state))});
   pending.delete(key);render();
  }));
 }

 function renderEvent(event,end,source,reviews){
  const key=loadKey(event,end);
  const valid=safePath(event.path)&&['pageViews','impressions'].includes(event.metric);
  const lookup=path=>event.metric==='impressions'?{...source.search?.[path],...source.gscPages?.[path]}:source.views?.[path]??{};
  const saved=results.get(key);
  const metric=event.metric==='impressions'?'impressions':'value';
  const cutoff=[end,source.through].filter(Boolean).sort()[0];
  const review=window=>valid?releaseEvidence(event.date,cutoff,
   {...lookup(event.previousPath??event.path),...saved?.before},{...lookup(event.path),...saved?.after},metric,window):{days:0,post:0};
  const first=review(7),mid=review(15),final=review(30);
  const nextDay=[7,15,30].find(n=>shift(event.date,n)>cutoff);
  const evidence=!nextDay?final:nextDay===30?mid:first;
  const synced=reviewSnapshot(reviews,event,cutoff);
  const signal=reportedSignal(synced);
  const state=signal==='positive'?tr('初步正向','Early positive signal'):
   signal==='negative'?tr('初步负向','Early negative signal'):
   signal==='flat'?tr('未见明确变化','No clear change yet'):tr('继续观察｜待核实','Keep watching · Unverified');
  const indicator=event.indicator??(event.path?
   tr('先核实本次改动的目标；浏览量仅供参考。','Confirm the release goal; page views are context only.'):
   tr('先确认受影响的页面和改动目标。','Identify the affected page and release goal.'));
  const measurement=event.metric==='impressions'?tr('自然搜索曝光','Organic search impressions'):tr('页面浏览量','Page views');
  const comparison=evidence=>evidence.days?
   tr(measurement+' '+fmt(evidence.priorTotal)+' → '+fmt(evidence.currentTotal)+'（'+evidence.days+' 个同星期对比日）',
      measurement+' '+fmt(evidence.priorTotal)+' → '+fmt(evidence.currentTotal)+' ('+evidence.days+' matched weekdays)'):
   !evidence.post?tr('发布后数据未齐。','Post-release data unavailable or incomplete.'):
   tr('已有 '+evidence.post+' 天发布后数据，暂无可比基线。',evidence.post+' post-release day(s) available; no comparable baseline.');
  const checkpoint=(days,values)=>{
   const date=shift(event.date,days);
   const title=tr('第 '+days+' 天','Day '+days);
   const detail=date>cutoff?tr('待复盘','Scheduled'):valid?comparison(values):tr('需核对目标指标。','Target metric needs verification.');
   return '<dt>'+title+' · '+date+'</dt><dd>'+safe(detail)+'</dd>';
  };
  const historical=reviews.filter(r=>[7,14,15,30].includes(r.day)&&releaseKey(r)===releaseKey(event)&&shift(r.date,r.day)<=cutoff).sort((a,b)=>a.day-b.day);
  const plain=String(synced?.result??'').trim();
  const normalized=/^(继续观察[｜|]待核实|初步正向|初步负向|未见明确变化)(?:\r?\n|$)/.test(plain);
  const lines=normalized?plain.split(/\r?\n/).slice(1).map(x=>x.trim()).filter(Boolean):[];
  const basis=lines.length?lines.join(' · '):valid?comparison(evidence):
   tr('暂无可直接对照本次改动的页面数据。','No comparable page-level evidence for this change yet.');
  const fallback=signal?tr('下一期复核目标指标是否持续同方向。','Recheck whether the target metric sustains the same direction.'):
   !event.path?tr('在发布日志核对受影响页面与改动目标。','Confirm the affected page and goal in the release log.'):
   nextDay?tr('第 '+nextDay+' 天 '+shift(event.date,nextDay)+' 复核目标指标。','Review the target metric on day '+nextDay+' ('+shift(event.date,nextDay)+').'):
   tr('30 天观察结束，依据目标页数据安排下一步。','The 30-day window is complete. Plan the next action using page evidence.');
  const action=normalized&&synced?.action?synced.action:fallback;
  const path=safePath(event.path)?'<p class="impact-path"><a href="https://www.geniotekdev.com'+event.path+'" target="_blank" rel="noopener noreferrer">'+safe(event.path)+'</a>'+
   (safePath(event.previousPath)?' <span> · '+tr('原地址','Previous URL')+' '+safe(event.previousPath)+'</span>':'')+'</p>':'';
  return '<article class="impact-event"><div class="impact-header"><div><time>'+safe(event.date)+'</time><h3>'+safe(languageValue(event.title))+'</h3></div><span class="impact-status" data-signal="'+(signal??'pending')+'">'+safe(state)+'</span></div>'+path+
   '<dl class="impact-summary"><dt>'+tr('目标','Goal')+'</dt><dd>'+safe(languageValue(indicator))+'</dd>'+
   '<dt>'+tr('观察到的数据','Evidence')+'</dt><dd>'+safe(basis)+'</dd>'+
   '<dt>'+tr('下一次核实','Next check')+'</dt><dd>'+safe(action)+'</dd></dl>'+
   '<details class="impact-details" data-weekly-detail="'+safe(compareKey(event,end))+'"><summary>'+tr('查看复盘细节与发布证据','Review details and release evidence')+'</summary><dl>'+
   (event.evidence?'<dt>'+tr('已核查事项','Checked items')+'</dt><dd>'+safe(languageValue(event.evidence))+'</dd>':'')+
   checkpoint(7,first)+checkpoint(15,mid)+checkpoint(30,final)+
   historical.map(r=>'<dt>'+tr('复盘原文','Saved review')+' · D+'+r.day+'</dt><dd>'+safe(r.result).replace(/\r?\n/g,'<br>')+(r.action?'<br>'+safe(r.action):'')+'</dd>').join('')+
   (event.next?'<dt>'+tr('原记录的后续事项','Original follow-up')+'</dt><dd>'+safe(languageValue(event.next))+'</dd>':'')+'</dl>'+
   '<div class="impact-links"><a href="'+releaseUrl(event.file)+'" target="_blank" rel="noopener noreferrer">'+tr('发布证据','Release evidence')+'</a>'+
   (valid&&end>event.date?'<button type="button" class="linked-item" data-impact-key="'+safe(compareKey(event,end))+'"'+
    (pending.has(key)||results.has(key)&&!saved.unavailable?' disabled':'')+'>'+
    (pending.has(key)?tr('读取中…','Loading…'):results.has(key)?saved.unavailable?tr('重新读取','Retry'):tr('已查询页面数据','Page data checked'):tr('查询页面数据','Check page data'))+'</button>':'')+
   (valid&&saved?.unavailable?'<span role="status">'+tr('暂时无法连接数据源。','The data source is unavailable.')+'</span>':'')+'</div></details></article>';
 }

 function view({week,end,curated,imported,source,reviews=[],decisions=[],checkpointNote='',archive=false,archiveHref='',page=1}){
  const cutoff=[end,source.through].filter(Boolean).sort()[0];
  const reviewed=curated.filter(row=>validDate(row.date));
  const releases=imported.filter(row=>validDate(row.date)&&!reviewed.some(item=>releaseKey(item)===releaseKey(row)));
  const base=[...reviewed,...releases.map(row=>({...row,metric:'pageViews'}))];
  const byRelease=new Map(base.map(row=>[releaseKey(row),row]));
  for(const row of reviews.filter(row=>[7,15,30].includes(row.day))){
   const key=releaseKey(row),original=byRelease.get(key)??{};
   byRelease.set(key,{...original,date:row.date,title:original.title??row.title,...(row.path?{path:row.path}:{}),
    ...(row.indicator?{indicator:row.indicator}:{}),...(row.metric?{metric:row.metric}:{}),
    ...(row.dateStatus==='unverified'?{dateStatus:row.dateStatus}:{})});
  }
  const entries=[...byRelease.values()].sort((a,b)=>b.date.localeCompare(a.date)||String(languageValue(a.title)).localeCompare(String(languageValue(b.title))));
  const queue=weeklyReviewQueue({week,end,cutoff,entries,reviews});
  const size=12,pages=Math.max(1,Math.ceil(queue.records.length/size)),current=Math.min(Math.max(1,page),pages);
  const records=archive?queue.records.slice((current-1)*size,current*size):[];
  const events=new Map(records.map(row=>[compareKey(row,end),row]));
  const rangeHref=n=>safe(archiveHref+'&p='+n);
  const pager=pages>1?'<nav class="impact-pager" aria-label="'+tr('归档分页','Archive pages')+'">'+
   (current>1?'<a href="'+rangeHref(current-1)+'">'+tr('上一页','Previous')+'</a>':'')+
   '<span>'+current+' / '+pages+'</span>'+
   (current<pages?'<a href="'+rangeHref(current+1)+'">'+tr('下一页','Next')+'</a>':'')+'</nav>':'';
  const actionList=decisions.filter(d=>d.title&&d.detail).slice(0,3).map(d=>
   '<li><h3>'+safe(d.title)+'</h3><p>'+safe(d.detail)+'</p></li>').join('');
  const html=archive?'<section class="weekly-card impact-card"><h2>'+tr('本周归档','Weekly archive')+'</h2>'+
   '<p>'+tr('只列所选周上线或到第 7/15/30 天的改动。其他周请切换上方日期。','Shows launches and day 7/15/30 checkpoints in the selected week only. Change the week above to see other records.')+'</p>'+
   (records.length?'<div class="impact-events">'+records.map(row=>renderEvent(row,end,source,reviews)).join('')+'</div>'+pager:
    '<p>'+tr('本周无可用的上线或到期复盘记录。','No releases or review checkpoints for this week.')+'</p>')+'</section>':
   '<section class="weekly-card weekly-digest"><h2>'+tr('本周要做什么','This week’s actions')+'</h2>'+
   (actionList?'<ol class="weekly-signal-list">'+actionList+'</ol>':
    '<p>'+tr('本周未发布内容调整决定。','No editorial decision was published for this week.')+'</p>')+
   '</section><section class="weekly-card"><h2>'+tr('复盘安排','Review schedule')+'</h2>'+
   '<p>'+safe(checkpointNote||tr('本周到期 '+queue.due+' 项。上线记录、覆盖范围与逐项结论集中在归档。',
    queue.due+' checkpoints this week. Release history, coverage and review notes are in the archive.'))+'</p>'+
   '<a href="'+safe(archiveHref)+'">'+tr('查看逐项复盘与上线记录','View review and release records')+'</a></section>';
  return {html,click:key=>{
   const row=events.get(key);
   if(!row||!safePath(row.path)||row.previousPath&&!safePath(row.previousPath))return;
   if(results.get(loadKey(row,end))?.unavailable)results.delete(loadKey(row,end));
   load(row,end);render();
  }};
 }
 return {view};
}
