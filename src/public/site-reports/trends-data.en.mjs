const DAY=86400000;
const date=(y,m,d=1)=>new Date(Date.UTC(y,m,d));
const shift=(d,n)=>new Date(+d+n*DAY);
const key=d=>d.toISOString().slice(0,10);
const md=d=>key(d).slice(5).replace('-','/');
const months=(y,m)=>[date(y,m),shift(date(y,m+1),-1)];
const START=date(2025,0), END=date(2026,10,30), FIRST_ANNUAL_YEAR=2026;
const annualYears=year=>Array.from({length:Math.max(0,year-FIRST_ANNUAL_YEAR+1)},(_,i)=>String(year-i));
const weekStart=d=>shift(d,-((d.getUTCDay()+6)%7));
const weeks=Array.from({length:Math.floor((+weekStart(END)-+weekStart(START))/(DAY*7))+1},(_,i)=>key(shift(weekStart(START),7*i))).filter(s=>s>=key(START)&&+shift(new Date(s),6)<=+END).reverse();
export const options={
 year:annualYears(END.getUTCFullYear()),
 month:Array.from({length:23},(_,i)=>key(date(2026,10-i)).slice(0,7)),
 week:weeks,
};
export const groups={
 traffic:{label:'Traffic',metrics:['sessions','activeUsers'],caption:'GA4 · Chinese-language traffic excluded'},
 acquisition:{label:'Acquisition',metrics:['channel','sourceMedium','landing'],caption:'GA4 · Traffic sources, landing pages'},

 pages:{label:'Pages',metrics:['pageViews','pageTime','pageEngagement','pageBounce'],caption:'GA4 · Page views and engagement time by page, engagement and bounce rates by landing page'},
 experience:{label:'Clarity behavior',metrics:['scroll','dead','rage','quick'],caption:'Microsoft Clarity · Demo heatmap and behavior signals, all languages'},
 seo:{label:'SEOOrganic search',metrics:['impressions','clicks','ctr','position'],caption:'Search Console · Google Web Search, all languages'},
};
const demoPages=[['/',.36],['/academy',.27],['/service',.16],['/project',.13],['/contact',.08]];
export const segmentTypes={
 channel:{label:'Channel group',metric:'sessions',demo:[['Organic search',.48],['Direct',.28],['Referral',.13],['Organic social',.07],['Email',.04]]},
 sourceMedium:{label:'Source / Medium',metric:'sessions',demo:[['google / organic',.48],['(direct) / (none)',.28],['linkedin.com / referral',.13],['linkedin / organic_social',.07],['newsletter / email',.04]]},
 landing:{label:'Landing page',metric:'sessions',demo:[['/',.37],['/academy',.24],['/service',.19],['/project',.13],['/contact',.07]]},
 pageViews:{label:'Page views',metric:'views',demo:demoPages,caption:'Page path · includes internal visits'},
 pageTime:{label:'Engagement time',unit:' s',demo:demoPages,caption:'Page path · average engagement time per active user, most viewed, top 8 items'},
 pageEngagement:{label:'Engagement rate',unit:'%',demo:demoPages,caption:'By landing page · share of engaged sessions, top by landing sessions, limit 8 items'},
 pageBounce:{label:'Bounce rate',unit:'%',demo:demoPages,caption:'By landing page · share of unengaged sessions, top by landing sessions, limit 8 items'},
};
export const metrics={
 channel:['Channel group',' events','GA4'],sourceMedium:['Source / Medium',' events','GA4'],landing:['Landing page',' events','GA4'],pageViews:['Page views',' events','GA4'],pageTime:['Engagement time',' s','GA4'],pageEngagement:['Engagement rate','%','GA4'],pageBounce:['Bounce rate','%','GA4'],sessions:['Sessions',' events','GA4 · Session count'],activeUsers:['Visitors',' users','GA4 · active users, unique within each point'],views:['Views',' events','GA4'],engagement:['Engagement rate','%','GA4'],qualified:['Qualified enquiries',' records','Business records'],bookings:['Calendly completed bookings',' events','Calendly'],whatsapp:['WhatsApp clicks',' events','GA4'],appointments:['Booking clicks',' events','GA4'],conversations:['WhatsApp conversations',' records','Business records'],forms:['Form submissions',' events','Form records'],nda:['NDA submissions',' events','Form records'],questionnaires:['Survey submissions',' events','Form records'],impressions:['Impressions',' events','Search Console'],clicks:['Search clicks',' events','Search Console'],ctr:['Search CTR','%','Search Console'],position:['Average position',' rank','Search Console'],scroll:['Reached 50% of page','%','Clarity'],dead:['Dead clicks',' events','Clarity'],rage:['Rage clicks',' events','Clarity'],quick:['Quick backs',' events','Clarity']
};
const pseudo=(n,k)=>{const v=Math.sin((n+1)*12.9898+k*78.233)*43758.5453;return v-Math.floor(v)};
const count=(n,x,k)=>Math.floor(x+pseudo(n,k));
const records=new Map();
for(let d=START;d<=END;d=shift(d,1)){
 const n=Math.round((+d-+START)/DAY), weekend=[0,6].includes(d.getUTCDay());
 const m=d.getUTCMonth(), s=Math.max(2,Math.round((18+n*.04+5*Math.sin(m*.92)+4*Math.sin(n*.19)+pseudo(n,1)*12)*(weekend?.64:1)));
 const impressions=Math.round((s*13+n*.62+80+pseudo(n,2)*155)*(1+0.08*Math.sin(n/12))), clicks=count(n,impressions*(.022+.008*pseudo(n,3)),4);
 const sample=count(n,s*.63,5), engaged=count(n,s*(.48+.17*pseudo(n,6)),7);
 const firstVisitor=Math.floor(n*(8+n*.005))+Math.floor(pseudo(n,23)*7);
 const demoVisitors=Array.from({length:Math.round(s*(.72+.16*pseudo(n,24)))},(_,i)=>firstVisitor+i);
 records.set(key(d),{sessions:s,demoVisitors,views:Math.round(s*(1.45+pseudo(n,8)*.38)),engaged,qualified:count(n,.09+n*.00025,9),bookings:count(n,.06+n*.00022,10),whatsapp:count(n,s*.027,11),appointments:count(n,s*.035,12),conversations:count(n,s*.012,13),forms:count(n,s*.007,14),nda:count(n,s*.002,15),questionnaires:count(n,s*.004,21),impressions,clicks,positionWeight:impressions*(19-n*.014+pseudo(n,16)*6),sample,scrolled:count(n,sample*(.44+pseudo(n,17)*.24),18),dead:count(n,sample*.075,19),rage:count(n,sample*.035,20),quick:count(n,sample*.055,22)});
}
function bucket(a,b){const rows=[];for(let d=a;d<=b;d=shift(d,1)){const row=records.get(key(d));if(row)rows.push(row)}return {from:key(a),to:key(b),rows}}
export function value(m,rows){
 if(!rows.length)return null;
 const sum=k=>rows.reduce((a,r)=>a+r[k],0);
 const ratio=(num,den,scale=100)=>sum(den)?sum(num)/sum(den)*scale:null;
 switch(m){case 'activeUsers':return new Set(rows.flatMap(r=>r.demoVisitors)).size;case 'engagement':return ratio('engaged','sessions');case 'ctr':return ratio('clicks','impressions');case 'position':return ratio('positionWeight','impressions',1);case 'scroll':return ratio('scrolled','sample');default:return sum(m);}
}
export function currentCalendar(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
 const n=t=>+parts.find(p=>p.type===t).value,year=n('year'),month=n('month')-1;
 const today=date(year,month,n('day'));
 const first=date(year-1,0), end=shift(today,-1);
 const newestWeek=shift(weekStart(today),-7);
 return {start:first,end,options:{
  year:annualYears(year),
  month:Array.from({length:month+12},(_,i)=>key(date(year,month-1-i)).slice(0,7)),
  week:Array.from({length:Math.max(0,Math.floor((+newestWeek-+weekStart(first))/(DAY*7))+1)},(_,i)=>key(shift(newestWeek,-7*i))).filter(s=>s>=key(first))
 }};
}
export function customPeriod(from,to,{min=key(START),max=key(END),daily=false}={}){
 const parse=s=>{if(typeof s!=='string'||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(s))return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&key(d)===s?d:null};
 const start=parse(from),end=parse(to);
 if(!start||!end||from<min||to>max||start>end)throw new RangeError('Invalid custom date range');
 const length=(+end-+start)/DAY+1;
 const daysPerPoint=daily||length<=31?1:length<=180?7:Math.ceil(length/16);
 const make=(d)=>Array.from({length:Math.ceil(length/daysPerPoint)},(_,i)=>bucket(shift(d,i*daysPerPoint),shift(d,Math.min(length,(i+1)*daysPerPoint)-1)));
 const a=make(start);
 const labels=a.map(x=>x.from.slice(5).replace('-','/'));
 const current=bucket(start,end);
 return {a,b:[],labels,current,previous:null,aligned:false,title:'Selected dates',reference:'',partial:false,mode:'custom',daysPerPoint};
}
export function periods(mode,tag,through=END){
 let bounds, prev, a,b,labels, title, reference;
 if(mode==='year'){
   const y=Number(tag);
   if(!Number.isInteger(y)||y<FIRST_ANNUAL_YEAR||y>9999)throw new RangeError('Invalid annual period');
   const start=date(y,0),last=date(y,11,31),end=through<start?start:through<last?through:last;
   a=Array.from({length:12},(_,i)=>bucket(...months(y,i)));
   labels=a.map((_,i)=>(i+1)+'');
   return {a,b:[],labels,current:bucket(start,end),previous:null,aligned:false,title:y+' ',reference:'',partial:end<last,mode};
 }else if(mode==='month'){
   const [y,m]=tag.split('-').map(Number);bounds=months(y,m-1);prev=months(y,m-2);
   const len=Math.max(bounds[1].getUTCDate(),prev[1].getUTCDate());
   const make=([u,v])=>Array.from({length:len},(_,i)=>i<v.getUTCDate()?bucket(shift(u,i),shift(u,i)):null);
   a=make(bounds);b=make(prev);labels=a.map((_,i)=>(i+1)+'');
   title=tag.replace('-', '  ')+' ';reference=key(prev[0]).slice(0,7).replace('-', '  ')+' ';
 }else{
   const x=new Date(tag);bounds=[x,shift(x,6)];prev=[shift(x,-7),shift(x,-1)];
   const make=([u])=>Array.from({length:7},(_,i)=>bucket(shift(u,i),shift(u,i)));
   a=make(bounds);b=make(prev);labels=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
   title=bounds.map(md).join(' – ');reference=prev.map(md).join(' – ');
 }
 const end=bounds[1]>through?through:bounds[1];
 const current=bucket(bounds[0],end), previous=bucket(...prev);
 const aligned=!!previous.rows.length&&key(prev[0])>=key(START)&&key(bounds[0])>=key(START);
 return {a,b,labels,current,previous,aligned,title,reference,partial:end<bounds[1],mode};
}
export const breakdowns={
 traffic:[],
 acquisition:[],
 pages:[],
 leads:[
 ['Booking button · Origin page',['/','/pricing','/service','/academy','/project'],[.34,.29,.16,.13,.08],'appointments','clicks'],
 ['WhatsApp · Origin page',['/','/contact','/service','/project','/academy'],[.31,.27,.18,.14,.10],'whatsapp','clicks']],
 seo:[
 ['Impressions · Page',['/','/service','/academy','/project','/pricing'],[.33,.25,.20,.13,.09],'impressions','Impressions'],
 ['Impressions · Queries',['hardware product development','hardware prototyping','product design engineering','manufacturing partner','geniotek'],[.31,.26,.19,.14,.10],'impressions','Impressions']],
 experience:[
 ['Dead clicks · Page',['/','/service','/project','/academy','/contact'],[.32,.28,.19,.15,.06],'dead',' events'],
 ['Rage clicks · Page',['/','/service','/project','/contact','/academy'],[.37,.25,.18,.11,.09],'rage',' events']],
};
export function distribute(total,shares){
 const raw=shares.map(s=>s*total), out=raw.map(Math.floor);
 const rank=raw.map((x,i)=>[i,x-out[i]]).sort((a,b)=>b[1]-a[1]);
 const rest=total-out.reduce((a,b)=>a+b,0);
 for(let i=0;i<rest;i++)out[rank[i][0]]++;
 return out;
}


// Sample actual days evenly, preserving both endpoints without crowding labels.
export function dateTickIndices(length,width){
 if(length<2)return length===1?[0]:[];
 const days=length-1, stride=Math.max(1,Math.ceil(52*days/Math.max(1,width)));
 const intervals=Math.max(1,Math.min(13,Math.floor(days/stride)));
 return Array.from({length:intervals+1},(_,i)=>Math.round(i*days/intervals));
}

// Only connect observed endpoints. No metric is fabricated for intervening slots.
export function missingDateLinks(values){
 const gaps=[];let prev=-1;
 values.forEach((value,i)=>{
  if(!Number.isFinite(value))return;
  if(prev>=0&&i>prev+1)gaps.push([prev,i]);
  prev=i;
 });
 return gaps;
}

// Only for additive counts, never for unique users, averages or rates.
export function addDailyBreakdown(days,lookup){
 const totals=new Map();let observed=0;
 for(const span of days){
  const rows=lookup(span);
  if(!rows?.length)continue;
  observed++;
  for(const {name,value} of rows)if(Number.isFinite(value))totals.set(name,(totals.get(name)??0)+value);
 }
 return {rows:[...totals].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)),observed,expected:days.length};
}
