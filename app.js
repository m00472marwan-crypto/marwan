const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
let tasks=read('marwan-tasks',[]), subjects=read('marwan-subjects',['Mathematics','Science','English','History']);
let previousNumbers=[];
let page='home',filter='All',subjectFilter='',month=new Date(),selected='',editing=null;
let focusMinutes=read('marwan-focus-minutes',25),restMinutes=read('studyboard-rest-minutes',5),timerMode='focus',seconds=focusMinutes*60,running=false,deadline=0,interval=null;
document.documentElement.dataset.theme=read('marwan-theme','light');
// One saved snapshot keeps the planner and its preferences together.
const plannerKey='studyboard-planner-v1';
let plannerRevision=0,plannerEdited=false,plannerDBPromise=null;
function validPlannerState(s){
 return !!s&&s.version===1&&Number.isFinite(s.updatedAt)&&Array.isArray(s.tasks)&&Array.isArray(s.subjects)
  &&s.subjects.every(x=>typeof x==='string'&&x.trim().length>0&&x.length<=100)
  &&s.tasks.every(t=>t&&typeof t.id==='string'&&typeof t.title==='string'&&typeof t.subject==='string'
   &&typeof t.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(t.due)&&!isNaN(new Date(t.due+'T12:00:00')));
}
function writeLocal(key,value){
 try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
function makePlannerState(){
 return {version:1,updatedAt:Math.max(Date.now(),plannerRevision+1),tasks,subjects,
  theme:document.documentElement.dataset.theme,focusMinutes,restMinutes,sidebar:false};
}
function writeLegacyState(s){
 writeLocal('marwan-tasks',s.tasks);writeLocal('marwan-subjects',s.subjects);
 if(['light','dark'].includes(s.theme))writeLocal('marwan-theme',s.theme);
 if(Number.isInteger(s.focusMinutes)&&s.focusMinutes>=1&&s.focusMinutes<=180)writeLocal('marwan-focus-minutes',s.focusMinutes);
 writeLocal('studyboard-rest-minutes',restMinutes);
}
function applyPlannerState(s){
 if(!validPlannerState(s))return false;
 tasks=s.tasks;subjects=s.subjects;plannerRevision=s.updatedAt;
 if(['light','dark'].includes(s.theme))document.documentElement.dataset.theme=s.theme;
 if(Number.isInteger(s.focusMinutes)&&s.focusMinutes>=1&&s.focusMinutes<=180){
  focusMinutes=s.focusMinutes;
 }
 if(Number.isInteger(s.restMinutes)&&s.restMinutes>=1&&s.restMinutes<=60)restMinutes=s.restMinutes;
 if(!running)seconds=(timerMode==='focus'?focusMinutes:restMinutes)*60;
 const toggle=$('#sidebar-toggle');if(toggle)toggle.setAttribute('aria-expanded',String(!s.sidebar));
 writeLegacyState(s);return true;
}
function plannerDB(){
 if(!plannerDBPromise)plannerDBPromise=new Promise(resolve=>{
  try{
   if(!window.indexedDB){resolve(null);return}
   const req=indexedDB.open('studyboard-saved-planner',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('planner');
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);req.onblocked=()=>resolve(null);
  }catch{resolve(null)}
 });
 return plannerDBPromise;
}
async function mirrorPlanner(s){
 const db=await plannerDB();if(!db)return false;
 return new Promise(resolve=>{
  try{
   const tx=db.transaction('planner','readwrite'),store=tx.objectStore('planner'),get=store.get('current');
   get.onsuccess=()=>{if(!validPlannerState(get.result)||get.result.updatedAt<=s.updatedAt)store.put(s,'current')};
   tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(false);tx.onabort=()=>resolve(false);
  }catch{resolve(false)}
 });
}
function persistPlanner(){
 plannerEdited=true;
 const s=makePlannerState();plannerRevision=s.updatedAt;
 const localOK=writeLocal(plannerKey,s);writeLegacyState(s);
 mirrorPlanner(s).then(ok=>{if(!ok&&!localOK)toast('Could not save on this device. Export a backup in Settings.')});
}
const savedPlanner=read(plannerKey,null);
if(validPlannerState(savedPlanner))applyPlannerState(savedPlanner);
async function recoverPlanner(){
 const db=await plannerDB();if(!db)return;
 try{
  const tx=db.transaction('planner','readonly'),req=tx.objectStore('planner').get('current');
  req.onsuccess=()=>{
   const s=req.result;
   if(!plannerEdited&&validPlannerState(s)&&s.updatedAt>plannerRevision){
    applyPlannerState(s);writeLocal(plannerKey,s);render();
   }else if(!validPlannerState(s)){mirrorPlanner(makePlannerState())}
  };
 }catch{/* The browser may have disabled local storage. */}
}
window.addEventListener('storage',e=>{
 if(e.key!==plannerKey||!e.newValue)return;
 try{
  const s=JSON.parse(e.newValue);
  if(validPlannerState(s)&&s.updatedAt>plannerRevision){applyPlannerState(s);render();mirrorPlanner(s)}
 }catch{/* Ignore incomplete data from another tab. */}
});
const palette=['#719bd2','#a38ac5','#cf9cb8','#82b2a1','#c39c62'];
const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>dateKey(new Date());
const dayDate=s=>new Date(s+'T12:00:00');
const pretty=s=>s===today()?'Today':dayDate(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
function save(){persistPlanner()}
let toastHandle;
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastHandle);toastHandle=setTimeout(()=>$('#toast').classList.remove('show'),2400)}
function modal(title,body){$('#modal-content').innerHTML='<div class="dialog-head"><h2>'+esc(title)+'</h2><button type="button" data-close aria-label="Close">×</button></div>'+body;if(!$('#modal').open)$('#modal').showModal()}
function subjectList(){}
function subjectsPage(){
 return heading('Subjects','',false)+'<div class="subject-grid">'+subjects.map((s,i)=>'<button class="card subject-tile" data-subject="'+i+'"><i class="dot" style="background:'+palette[i%palette.length]+'"></i><strong>'+esc(s)+'</strong><small>'+tasks.filter(t=>t.subject===s&&!t.done).length+' open tasks</small></button>').join('')+'<button class="card subject-tile add-subject-tile" data-add-subject>＋ Add subject</button></div>';
}
function go(p){page=p;subjectFilter='';selected='';filter='All';render();window.scrollTo({top:0,behavior:'auto'})}
const taskTypes=['Assignment','Test','Project'];
function taskType(t){return taskTypes.includes(t?.type)?t.type:(t?.possibleTest?'Test':'Assignment')}
function typeOptions(type){return taskTypes.map(v=>'<option '+(v===type?'selected':'')+'>'+v+'</option>').join('')}
function addTask(id=null,date=today()){
 editing=id;const t=tasks.find(x=>x.id===id);
 modal(t?'Edit task':'Add a task','<form id="task-form"><label>Task name<input name="title" required maxlength="90" value="'+esc(t?.title||'')+'" placeholder="e.g. Biology project"></label><label>Type<select name="type">'+typeOptions(taskType(t))+'</select></label><label>Subject<select name="subject">'+[...new Set([...subjects,'General',...(t?[t.subject]:[])])].map(s=>'<option '+((t?.subject||subjects[0])===s?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label><label>Due date<input type="date" name="due" required value="'+esc(t?.due||date)+'"></label><button class="primary" type="submit">'+(t?'Save changes':'Add task')+'</button>'+(t?'<button type="button" class="secondary" id="delete-task">Delete task</button>':'')+'</form>');
}
function taskRow(t){const type=taskType(t);return '<div class="task '+(t.done?'finished':'')+'"><button class="check '+(t.done?'done':'')+'" data-toggle="'+esc(t.id)+'" aria-label="'+(t.done?'Mark incomplete':'Complete task')+'">'+(t.done?'✓':'')+'</button><div class="task-info"><strong>'+esc(t.title)+'</strong><small>'+esc(t.subject)+(type==='Assignment'?'':' · '+(type==='Test'&&!t.type?'Possible test':type))+' · '+pretty(t.due)+'</small></div><button class="edit" data-edit="'+esc(t.id)+'" aria-label="Edit '+esc(t.title)+'">Edit</button></div>'}
function taskRows(list){return list.length?list.map(taskRow).join(''):'<div class="empty">No tasks here yet. Add one to get started.</div>'}
function heading(title,desc,action=true){return '<div class="heading"><div><div class="p18-line"><h1>'+esc(title)+'</h1></div>'+(desc?'<p class="p18-line">'+esc(desc)+'</p>':'')+'</div>'+(action?'<div class="actions"><button class="secondary" data-screenshot>Screenshot assistant</button><button class="primary" data-add>＋ Add task</button></div>':'')+'</div>'}
function sorted(){return [...tasks].sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due))}
function weekStart(){let d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}
function weekDays(){let start=weekStart();return Array.from({length:7},(_,i)=>{let d=new Date(start);d.setDate(d.getDate()+i);return '<button class="day '+(dateKey(d)===today()?'active':'')+'" data-day="'+dateKey(d)+'"><span>'+d.toLocaleDateString(undefined,{weekday:'short'})+'</span><b>'+d.getDate()+'</b></button>'}).join('')}
function home(){let start=dateKey(weekStart()),end=new Date(weekStart());end.setDate(end.getDate()+7);let weekly=tasks.filter(t=>t.due>=start&&t.due<dateKey(end));let done=weekly.filter(t=>t.done).length;let percent=weekly.length?Math.round(done/weekly.length*100):0;return heading('Home','')+'<div class="dashboard"><article class="card hero"><div class="hero-copy"><h2 class="p15-shimmer" data-text="Focus session">Focus session</h2><p>'+focusMinutes+' minutes</p><button class="secondary" data-page="focus">Open focus timer ↗</button></div><div class="tilt-stage" aria-hidden="true"><div class="tilt-card"><div class="tilt-content"><span>FOCUS TIMER</span><strong>'+focusMinutes+' <small>min</small></strong><i></i></div></div></div></article><article class="card stat"><div class="eyebrow">OPEN TASKS</div><div class="number p9-number">'+tasks.filter(t=>!t.done).length+'</div><small>Still to complete</small></article><article class="card stat"><div class="eyebrow">COMPLETED</div><div class="number p9-number">'+tasks.filter(t=>t.done).length+'</div><small>Across all tasks</small></article><article class="card stat"><div class="eyebrow">WEEKLY PROGRESS</div><div class="number p9-number">'+percent+'%</div><div class="progress"><i style="width:'+percent+'%"></i></div><small>'+done+' of '+weekly.length+' tasks</small></article><article class="card wide"><div class="card-head"><h3>Upcoming tasks</h3><button class="link" data-page="tasks">View all →</button></div>'+taskRows(sorted().filter(t=>!t.done).slice(0,5))+'</article><article class="card week"><div class="card-head"><h3>This week</h3><button class="link" data-page="calendar">Calendar →</button></div><div class="days">'+weekDays()+'</div>'+weekSummary()+'</article></div>'}
function taskPage(){let list=sorted().filter(t=>(filter==='All'||(filter==='Completed'?t.done:!t.done))&&(!subjectFilter||t.subject===subjectFilter)&&(!selected||t.due===selected));return heading(subjectFilter||'My tasks',selected?'Tasks for '+pretty(selected):'Manage your homework and deadlines.')+'<article class="card"><div class="filters">'+['All','Open','Completed'].map(f=>'<button class="secondary '+(filter===f?'active':'')+'" data-filter="'+f+'">'+f+'</button>').join('')+(selected||subjectFilter?'<button class="link" data-clear>Clear selection ×</button>':'')+'</div>'+taskRows(list)+'</article>'}
function calendar(){let first=new Date(month.getFullYear(),month.getMonth(),1),offset=(first.getDay()+6)%7,count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();let cells=Array.from({length:offset},()=>'<div></div>');for(let i=1;i<=count;i++){let key=dateKey(new Date(month.getFullYear(),month.getMonth(),i));let n=tasks.filter(t=>t.due===key&&!t.done).length;cells.push('<button class="cell '+(key===today()?'active':'')+'" data-day="'+key+'"><b>'+i+'</b>'+(n?'<small>'+n+' open</small>':'')+'</button>')}return heading('Calendar','Browse deadlines by day.')+'<article class="card"><div class="card-head"><h3>'+first.toLocaleDateString(undefined,{month:'long',year:'numeric'})+'</h3><div class="actions"><button class="secondary" data-month="-1" aria-label="Previous month">‹</button><button class="secondary" data-month="0">Today</button><button class="secondary" data-month="1" aria-label="Next month">›</button></div></div><div class="month-grid">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="muted">'+d+'</span>').join('')+cells.join('')+'</div></article>'}
function timerText(){return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')}
function sessionMinutes(){return timerMode==='focus'?focusMinutes:restMinutes}
function focusPage(){
 return heading('Focus timer','',false)+'<article class="card focus-card"><div class="session-tabs glass-tabs" role="group" aria-label="Session type"><span class="session-indicator" aria-hidden="true"></span>'+['focus','rest'].map(m=>'<button data-session="'+m+'" aria-pressed="'+(timerMode===m)+'" '+(running?'disabled':'')+'>'+(m==='focus'?'Focus':'Rest')+'</button>').join('')+'</div><div class="timer" id="timer" aria-live="off">'+timerText()+'</div><div class="actions"><button class="primary glass-button" data-timer="toggle">'+(running?'Pause':'Start')+'</button><button class="secondary glass-button" data-timer="reset">Reset</button></div><div class="picker-area"><strong>'+(timerMode==='focus'?'Focus':'Rest')+' length</strong><div class="wheels" id="duration-wheels"></div><small class="muted">Minutes</small></div><div class="notification-settings"><button class="secondary glass-button" data-enable-notifications>'+notificationLabel()+'</button><small class="muted">Alerts work while StudyBoard is open.</small></div></article>';
}
function notificationLabel(){
 if(!('Notification' in window))return 'Notifications unavailable';
 return Notification.permission==='granted'?'Notifications enabled':Notification.permission==='denied'?'Notifications blocked':'Enable notifications';
}
async function enableNotifications(){
 if(!('Notification' in window)){toast('Notifications are unavailable in this browser');return}
 if(Notification.permission==='granted'){toast('Notifications are enabled');return}
 if(Notification.permission==='denied'){toast('Allow notifications in your browser settings');return}
 try{const permission=await Notification.requestPermission();toast(permission==='granted'?'Notifications enabled':'Notifications were not enabled');if(page==='focus')render()}catch{toast('Notifications are unavailable in this browser')}
}
async function notifySession(message){
 toast(message);
 if(!('Notification' in window)||Notification.permission!=='granted')return;
 try{
  const registration='serviceWorker' in navigator?await navigator.serviceWorker.getRegistration():null;
  if(registration?.showNotification){await registration.showNotification('StudyBoard',{body:message,icon:'/icon-512.png',tag:'studyboard-timer'});return}
  new Notification('StudyBoard',{body:message,icon:'/icon-512.png'});
 }catch{/* The in-app notice remains available. */}
}
function changeSession(mode){
 if(running||!['focus','rest'].includes(mode)||mode===timerMode)return;
 clearTimeout(wheelCommitTimer);timerMode=mode;seconds=sessionMinutes()*60;render();
}
function weekSummary(){
 const start=dateKey(weekStart()),end=new Date(weekStart());end.setDate(end.getDate()+7);
 const list=sorted().filter(t=>!t.done&&t.due>=start&&t.due<dateKey(end));
 return '<div class="week-summary">'+(list.length?list.slice(0,3).map(t=>'<button class="agenda-item" data-edit="'+esc(t.id)+'"><span>'+esc(t.title)+'</span><small>'+pretty(t.due)+'</small></button>').join(''):'<p class="muted">No tasks this week.</p><button class="link" data-add>＋ Add task</button>')+'</div>'
}

function render(){
 document.querySelectorAll('.nav').forEach(b=>{const active=b.dataset.page===page;b.classList.toggle('selected',active);b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1});
 $('#crumb').textContent=({home:'Home',tasks:'My tasks',calendar:'Calendar',focus:'Timer',subjects:'Subjects'})[page];
 $('#screen').innerHTML=({home,tasks:taskPage,calendar,focus:focusPage,subjects:subjectsPage})[page]();
 animateNumbers();if(page==='focus')mountWheels();syncNav();
}
function tick(){
 if(!running)return;
 seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
 const timer=$('#timer');if(timer)timer.textContent=timerText();
 if(!seconds){
  running=false;clearInterval(interval);
  const finished=timerMode;timerMode=finished==='focus'?'rest':'focus';seconds=sessionMinutes()*60;
  notifySession(finished==='focus'?'Focus complete. Time for a rest.':'Rest complete. Ready to focus.');
  render();
 }
}
function handleTimer(action){
 if(action==='reset'){running=false;clearInterval(interval);seconds=sessionMinutes()*60}
 else if(running){tick();running=false;clearInterval(interval)}
 else{if(!seconds)seconds=sessionMinutes()*60;running=true;deadline=Date.now()+seconds*1000;interval=setInterval(tick,250)}
 render();
}
document.addEventListener('click',e=>{let b=e.target.closest('button,a');if(!b)return;let d=b.dataset;
if('page'in d){go(d.page);return}
if('add'in d){addTask(null,selected||today());return}
if('screenshot' in d){openScreenshot();return}
if('import' in d){openImport();return}
if('close'in d){$('#modal').close();return}
if('toggle'in d){let t=tasks.find(x=>x.id===d.toggle);if(t){t.done=!t.done;save();render();toast(t.done?'Task completed':'Task reopened')}return}
if('edit'in d){addTask(d.edit);return}
if('subject'in d){subjectFilter=subjects[Number(d.subject)];selected='';filter='All';page='tasks';render();return}
if('day'in d){selected=d.day;subjectFilter='';filter='All';page='tasks';render();return}
if('filter'in d){filter=d.filter;render();return}
if('clear'in d){selected='';subjectFilter='';render();return}
if('month'in d){month=d.month==='0'?new Date():new Date(month.getFullYear(),month.getMonth()+Number(d.month),1);render();if(d.month!=='0')$('.month-grid')?.classList.add(Number(d.month)>0?'step-next':'step-prev');return}
if('timer'in d){handleTimer(d.timer);return}
if('session'in d){changeSession(d.session);return}
if('enableNotifications'in d){enableNotifications();return}
if('backSettings' in d){openSettings();return}
if('addSubject' in d||'newSubject' in d){const fromSettings='newSubject' in d;modal('Add subject',(fromSettings?'<button class="link" data-back-settings>← Settings</button>':'')+'<form id="subject-form"><label>Subject name<input name="name" required maxlength="40" placeholder="e.g. Physics"></label><button class="primary">Add subject</button></form>');return}
if(b.id==='settings'){openSettings();return}
if('themeChoice' in d){setTheme(d.themeChoice);const active=b,pill=$('.theme-indicator');document.querySelectorAll('[data-theme-choice]').forEach(x=>x.setAttribute('aria-pressed',String(x===active)));if(pill){pill.style.width=active.offsetWidth+'px';pill.style.transform='translateX('+active.offsetLeft+'px)'}return}

if(b.id==='delete-task'&&editing){tasks=tasks.filter(t=>t.id!==editing);save();$('#modal').close();render();toast('Task deleted')}
});
document.addEventListener('submit',e=>{if(e.target.id==='task-form'){e.preventDefault();let f=new FormData(e.target),title=String(f.get('title')).trim();if(!title)return;let type=taskTypes.includes(f.get('type'))?f.get('type'):'Assignment';let values={title,subject:f.get('subject'),due:f.get('due'),type,possibleTest:type==='Test'};if(editing){Object.assign(tasks.find(t=>t.id===editing),values)}else{tasks.push({id:crypto.randomUUID(),...values,done:false})}save();$('#modal').close();render();toast(editing?'Task updated':'Task added')}else if(e.target.id==='subject-form'){e.preventDefault();let name=String(new FormData(e.target).get('name')).trim();if(!name)return;if(subjects.some(s=>s.toLowerCase()===name.toLowerCase())){toast('Subject already exists');return}subjects.push(name);save();const fromSettings=!!$('[data-back-settings]');$('#modal').close();render();if(fromSettings)openSettings();toast('Subject added')}});
render();


function animateNumbers(){
 const nodes=[...document.querySelectorAll('.p9-number')];
 nodes.forEach((el,index)=>{
  const next=el.textContent,prev=previousNumbers[index]||'';
  let same=0;while(same<prev.length&&same<next.length&&prev[same]===next[same])same++;
  if(next===prev){el.textContent=next;return}
  el.textContent='';
  [...next].forEach((ch,i)=>{
   const fresh=document.createElement('span');fresh.className='p9-char';fresh.textContent=ch;
   if(i<same||!/\d/.test(ch)){fresh.dataset.same='';el.append(fresh);return}
   const slot=document.createElement('span');slot.className='p9-slot';
   const fromEnd=next.length-1-i;slot.style.setProperty('--digit-i',fromEnd===0?2:fromEnd===1?1:0);
   const oldCh=prev[prev.length-(next.length-i)];
   if(oldCh&&/\d/.test(oldCh)){const old=document.createElement('span');old.className='p9-old';old.textContent=oldCh;old.setAttribute('aria-hidden','true');slot.append(old)}
   slot.append(fresh);el.append(slot)
  });
  el.classList.add('is-animating');previousNumbers[index]=next;
 });
}
document.addEventListener('change',e=>{
 if(e.target.id==='theme-select'){document.documentElement.dataset.theme=e.target.value;persistPlanner()}
 if(e.target.id==='focus-length'){
  const n=Number(e.target.value);
  if(!Number.isInteger(n)||n<1||n>180){e.target.value=focusMinutes;return}
  focusMinutes=n;running=false;clearInterval(interval);seconds=n*60;
  persistPlanner();render();
 }
});
// Update the decorative tilt at most once per frame and only for a mouse.
let tiltFrame=0,tiltPending=null;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const finePointer=matchMedia('(pointer: fine)');
document.addEventListener('pointermove',e=>{
 const stage=e.target.closest('.tilt-stage');
 if(!stage||e.pointerType!=='mouse'||!finePointer.matches||reducedMotion.matches)return;
 tiltPending={stage,x:e.clientX,y:e.clientY};
 if(tiltFrame)return;
 tiltFrame=requestAnimationFrame(()=>{
  tiltFrame=0;const pending=tiltPending;tiltPending=null;
  if(!pending||!pending.stage.isConnected)return;
  const {stage,x:cx,y:cy}=pending,r=stage.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const x=Math.max(0,Math.min(1,(cx-r.left)/r.width)),y=Math.max(0,Math.min(1,(cy-r.top)/r.height));
  const card=stage.querySelector('.tilt-card');stage.classList.add('is-tilting');
  card.style.setProperty('--rx',((.5-y)*16)+'deg');card.style.setProperty('--ry',((x-.5)*16)+'deg');
 });
});
function resetTilt(stage){
 if(!stage)return;
 if(tiltPending?.stage===stage)tiltPending=null;
 stage.classList.remove('is-tilting');const card=stage.querySelector('.tilt-card');
 if(card){card.style.setProperty('--rx','0deg');card.style.setProperty('--ry','0deg')}
}
document.addEventListener('pointerout',e=>{const stage=e.target.closest('.tilt-stage');if(stage&&!stage.contains(e.relatedTarget))resetTilt(stage)});
document.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')resetTilt(e.target.closest('.tilt-stage'))});
document.addEventListener('pointercancel',e=>resetTilt(e.target.closest('.tilt-stage')));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&running)tick()});

function openImport(){
 modal('Import Classroom assignments','<p class="muted">Paste a Classroom coursework JSON export or an array of assignments. Dates and titles are imported into this browser.</p><form id="import-form"><label>Assignment JSON<textarea name="json" required placeholder=\'{"courseWork":[{"title":"Chapter test","dueDate":{"year":2027,"month":1,"day":12}}]}\'></textarea></label><p class="muted">Titles containing exam, test, quiz or assessment are marked as possible tests.</p><button class="primary">Import assignments</button></form>');
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='import-form')return;e.preventDefault();
 try{
  const data=JSON.parse(new FormData(e.target).get('json')),items=Array.isArray(data)?data:data.courseWork;
  if(!Array.isArray(items))throw Error('Expected an array or courseWork list');
  let count=0;
  for(const item of items){
   const d=item.dueDate;
   if(!item.title||!d||!d.year||!d.month||!d.day)continue;
   const date=new Date(Number(d.year),Number(d.month)-1,Number(d.day));
   if(date.getFullYear()!==Number(d.year)||date.getMonth()+1!==Number(d.month)||date.getDate()!==Number(d.day))continue;
   const due=dateKey(date);if(due<today())continue;
   const source='classroom:'+String(item.courseId||'')+':'+String(item.id||item.title+'|'+due);
   if(tasks.some(t=>t.source===source))continue;
   const type=suggestedType(String(item.title),String(item.description||'')),possibleTest=type==='Test';
   tasks.push({id:crypto.randomUUID(),title:String(item.title),subject:String(item.courseName||'Classroom'),due,done:false,source,type,possibleTest});count++;
  }
  save();$('#modal').close();render();toast(count+' assignments imported');
 }catch(err){toast('Invalid assignment JSON. Check the format.')}
});

let scanVersion=0,scanPreviewUrl='';
function clearScanPreview(){
 if(scanPreviewUrl){URL.revokeObjectURL(scanPreviewUrl);scanPreviewUrl=''}
}
function openScreenshot(){
 scanVersion++;clearScanPreview();
 modal('Screenshot assistant','<p class="muted">Paste a Classroom screenshot, then review the suggested task.</p><div id="scan-paste" class="scan-paste" tabindex="0" role="region" aria-label="Paste screenshot area"><strong>Paste screenshot here</strong><span>Press ⌘V on Mac or Ctrl+V on Windows</span><small>You can also drop an image here.</small></div><label class="scan-file-label">Or choose an image<input id="scan-file" type="file" accept="image/*"></label><img id="scan-preview" class="scan-preview" alt="Screenshot preview" hidden><p id="scan-status" class="muted" role="status">The image is read in your browser.</p><div id="scan-result"></div>');
 $('#scan-paste').focus();
}
function loadOCR(){
 if(window.Tesseract)return Promise.resolve(window.Tesseract);
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  script.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(Error('OCR unavailable'));
  script.onerror=()=>reject(Error('Could not load image reader'));
  document.head.append(script);
 });
}
// Read structured OCR lines so browser bars and Classroom navigation do not become titles.
function ocrLines(tsv){
 const groups=new Map();
 for(const row of (tsv||'').split('\n').slice(1)){
  const c=row.split('\t');if(c.length<12||c[0]!=='5')continue;
  const word=c.slice(11).join('\t').trim(),conf=Number(c[10]);
  if(!word||conf<0)continue;
  const [x,y,w,h]=c.slice(6,10).map(Number),key=c.slice(1,5).join(':');
  if(![x,y,w,h,conf].every(Number.isFinite))continue;
  let line=groups.get(key);
  if(!line){line={words:[],x,y,right:x+w,bottom:y+h,confidence:0};groups.set(key,line)}
  line.words.push(word);line.x=Math.min(line.x,x);line.y=Math.min(line.y,y);
  line.right=Math.max(line.right,x+w);line.bottom=Math.max(line.bottom,y+h);line.confidence+=conf;
 }
 const sorted=[...groups.values()].map(l=>({...l,text:l.words.join(' '),confidence:l.confidence/l.words.length,height:l.bottom-l.y})).sort((a,b)=>a.y-b.y||a.x-b.x);
 // Sparse OCR can split a single heading into multiple blocks.
 const merged=[];
 for(const l of sorted){
  const prev=merged.findLast(p=>Math.abs(p.y-l.y)<Math.min(p.height,l.height)*.45&&l.x>=p.right&&l.x-p.right<Math.max(p.height,l.height)*2);
  if(!prev){merged.push({...l});continue}
  prev.text+=' '+l.text;prev.right=l.right;prev.bottom=Math.max(prev.bottom,l.bottom);
  prev.y=Math.min(prev.y,l.y);prev.height=prev.bottom-prev.y;prev.confidence=Math.min(prev.confidence,l.confidence);
 }
 return merged;
}
function cleanOCRTitle(text){
 return String(text||'').replace(/^[^\p{L}\p{N}]+|[\s|]+$/gu,'').replace(/\s+/g,' ').trim();
}
function titleCandidate(lines,width,height){
 const ui=/^(?:google(?: classroom)?|classroom|stream|classwork|people|grades|home|calendar|gemini|enrolled|to.?do|your work|private comments|class comments|add comment|add or create|mark as done|turn in|assigned|missing|instructions|points|due|https?|www\.)\b/i;
 const meta=/\b(?:points?|quarter|edited|formal test|due|posted|created)\b|[|•]/i;
 const browser=/\b(?:prayer\s+times?|bookmarks?|youtube|canva|chatgpt|gmail|translate|inbox|new tab|search|webapp)\b|(?:\.com|\.app|\.org|\.net)(?:\b|\/)/i;
 const landscape=width>height*1.1;
 // The Classroom breadcrumb sits below the browser toolbar and above the task.
 const crumb=lines.filter(l=>/\bclassroom\b/i.test(l.text)&&!/google\.com|https?:|\/|[|]/i.test(l.text)
  &&l.x<width*.45&&l.y<height*.42).sort((a,b)=>b.y-a.y)[0];
 const top=crumb?Math.max(crumb.bottom+2,height*.07):height*(landscape?.18:.10);
 const bottom=crumb?Math.min(height*.68,crumb.y+height*.30):height*.58;
 const candidates=lines.filter(l=>{
  const t=cleanOCRTitle(l.text);
  if(l.confidence<48||t.length<3||!/\p{L}/u.test(t)||ui.test(t)||meta.test(t)||browser.test(t)||/[<>]/.test(t))return false;
  if(l.y<top||l.y>bottom)return false;
  if(landscape&&(l.x<width*.24||l.x>width*.70||l.right>width*.87))return false;
  return true;
 });
 if(!candidates.length)return null;
 const ranked=candidates.map(l=>{
  const distance=crumb?Math.max(0,l.y-crumb.bottom)/height:0;
  const details=lines.some(m=>m.y>=l.bottom&&m.y-l.bottom<l.height*5&&Math.abs(m.x-l.x)<l.height*2&&meta.test(m.text));
  return {line:l,score:l.height/height*950+Math.min(l.confidence,95)*.10-distance*80+(details?12:0)};
 }).sort((a,b)=>b.score-a.score);
 const best=ranked[0].line;
 // Avoid guessing from small navigation or bookmark text when no heading is clear.
 if(landscape&&best.height<height*.012)return null;
 const similar=l=>Math.abs(l.x-best.x)<best.height*1.2&&l.height>best.height*.75&&l.height<best.height*1.35;
 const after=candidates.filter(l=>l!==best&&l.y>=best.bottom-best.height*.2&&l.y-best.bottom<best.height*.85&&similar(l)).sort((a,b)=>a.y-b.y)[0];
 const before=candidates.filter(l=>l!==best&&l.bottom<=best.y+best.height*.2&&best.y-l.bottom<best.height*.85&&similar(l)).sort((a,b)=>b.bottom-a.bottom)[0];
 const heading=[before,best,after].filter(Boolean);
 return {lines:heading,text:cleanOCRTitle(heading.map(l=>l.text).join(' ')),confidence:Math.min(...heading.map(l=>l.confidence))};
}
function suggestedType(title,metadata){
 const text=title+' '+metadata;
 if(/\b(?:formal\s+test|test|exam(?:ination)?|quiz|assessment|midterm)\b/i.test(text))return 'Test';
 if(/\b(?:project|portfolio|research\s+project|group\s+project)\b/i.test(text))return 'Project';
 return 'Assignment';
}
function suggestedSubject(course){
 const normalize=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const name=normalize(course);
 const stripped=name.replace(/^(?:grade\s+|year\s+|class\s+)?\d{1,2}[a-z]?\s+/i,'')
  .replace(/\s+20\d{2}(?:\s+20\d{2})?$/,'').trim();
 return subjects.find(s=>normalize(s)&&[name,stripped].includes(normalize(s)))||'General';
}
function courseFromHeader(text){
 // Only use the Classroom breadcrumb, never the list of courses in the sidebar.
 const match=text.match(/\bClassroom\s*(?:[>›»/|·:]\s*|\s+)([^\n\r]{1,55})/i);
 return match?match[1].replace(/\s*[>›»|].*$/,'').trim():'';
}
function suggestedDate(text){
 // Only call this on a line explicitly labelled Due. Never scan URLs or unrelated dates.
 const iso=text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
 if(iso){const d=new Date(+iso[1],+iso[2]-1,+iso[3]);if(d.getFullYear()===+iso[1]&&d.getMonth()===+iso[2]-1&&d.getDate()===+iso[3])return dateKey(d)}
 const month='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
 const named=text.match(new RegExp('\\b('+month+')\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?\\b','i'))||text.match(new RegExp('\\b(\\d{1,2})\\s+('+month+')(?:,?\\s+(20\\d{2}))?\\b','i'));
 if(named){
  const monthFirst=/^[a-z]/i.test(named[1]),m=monthFirst?named[1]:named[2],day=Number(monthFirst?named[2]:named[1]);
  const now=new Date();
  let year=Number(named[3]||now.getFullYear()),d=new Date(m+' '+day+' '+year);
  if(!named[3]&&!isNaN(d)&&dateKey(d)<today()){year++;d=new Date(m+' '+day+' '+year)}
  if(!isNaN(d)&&d.getDate()===day&&d.getFullYear()===year)return dateKey(d);
 }
 if(/\btomorrow\b/i.test(text)){const d=new Date();d.setDate(d.getDate()+1);return dateKey(d)}
 if(/\btoday\b/i.test(text))return today();
 return '';
}
function dueSuggestion(lines){
 const idx=lines.findIndex(l=>/\bdue(?:\s+(?:date|by|on))?\b/i.test(l.text)&&l.confidence>=35);
 if(idx<0)return '';
 const line=lines[idx],same=suggestedDate(line.text.slice(line.text.search(/\bdue\b/i)));
 if(same)return same;
 const next=lines[idx+1];
 if(next&&next.y-line.bottom<line.height*2&&Math.abs(next.x-line.x)<line.height*5)return suggestedDate(next.text);
 return '';
}
function prepareScanImage(image){
 const w=image.naturalWidth,h=image.naturalHeight;
 if(!w||!h)throw Error('Image could not be opened');
 const scale=Math.min(3,Math.max(1,2200/Math.max(w,h)),3200/Math.max(w,h),Math.sqrt(9000000/(w*h)));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),data=pixels.data;
 let sum=0;for(let i=0;i<data.length;i+=64)sum+=.299*data[i]+.587*data[i+1]+.114*data[i+2];
 const invert=sum/(data.length/64)<105;
 for(let i=0;i<data.length;i+=4){
  let gray=.299*data[i]+.587*data[i+1]+.114*data[i+2];if(invert)gray=255-gray;
  gray=Math.max(0,Math.min(255,(gray-128)*1.3+128));data[i]=data[i+1]=data[i+2]=gray;
 }
 ctx.putImageData(pixels,0,0);return canvas;
}
function cropTitle(canvas,selection){
 const ls=selection.lines,pad=Math.max(12,ls[0].height*.5);
 const x=Math.max(0,Math.min(...ls.map(l=>l.x))-pad),y=Math.max(0,Math.min(...ls.map(l=>l.y))-pad);
 const right=Math.min(canvas.width,Math.max(...ls.map(l=>l.right))+pad),bottom=Math.min(canvas.height,Math.max(...ls.map(l=>l.bottom))+pad);
 const crop=document.createElement('canvas'),scale=Math.min(3,1800/(right-x));
 crop.width=Math.round((right-x)*scale);crop.height=Math.round((bottom-y)*scale);
 crop.getContext('2d').drawImage(canvas,x,y,right-x,bottom-y,0,0,crop.width,crop.height);return crop;
}
function cropMetadata(canvas,selection){
 const ls=selection.lines,first=ls[0],last=ls[ls.length-1];
 const x=Math.max(0,first.x-first.height*.4),y=Math.min(canvas.height,last.bottom+2);
 const right=Math.min(canvas.width,Math.max(first.right,x+canvas.width*.46));
 const bottom=Math.min(canvas.height,y+first.height*4);
 if(right<=x||bottom<=y)return null;
 const crop=document.createElement('canvas'),scale=Math.min(3,2000/(right-x));
 crop.width=Math.round((right-x)*scale);crop.height=Math.round((bottom-y)*scale);
 crop.getContext('2d').drawImage(canvas,x,y,right-x,bottom-y,0,0,crop.width,crop.height);
 return crop;
}
function metadataDue(text){
 const lines=text.split('\n').map(x=>x.trim()).filter(Boolean);
 for(let i=0;i<lines.length;i++){
  const match=lines[i].match(/\bdue(?:\s+(?:date|by|on))?\b(.*)/i);
  if(!match)continue;
  const date=suggestedDate(match[1])||suggestedDate(lines[i+1]||'');
  if(date)return date;
 }
 return '';
}
function contrastCrop(canvas){
 const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
 const ctx=copy.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0);
 const pixels=ctx.getImageData(0,0,copy.width,copy.height),data=pixels.data;
 for(let i=0;i<data.length;i+=4){
  const value=data[i]<185?0:255;data[i]=data[i+1]=data[i+2]=value;
 }
 ctx.putImageData(pixels,0,0);return copy;
}
function showSuggestion(raw,lines,title='',details={}){
 const due=details.due||'',type=details.type??'',subject=suggestedSubject(details.course);
 const note=subject==='General'?'Choose the subject if the course could not be matched. ':'';
 $('#scan-result').innerHTML='<form id="scan-form"><label>Task name<input name="title" required maxlength="90" value="'+esc(title.slice(0,90))+'" placeholder="Enter the assignment title"></label><label>Type<select name="type" required>'+(!type?'<option value="" selected>Choose a type</option>':'')+typeOptions(type)+'</select></label><label>Subject<select name="subject">'+[...new Set(['General',...subjects])].map(s=>'<option '+(s===subject?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label><label>Due date<input name="due" type="date" required value="'+esc(due)+'"></label><p class="muted scan-review">'+note+'Check all four fields against the screenshot before saving. Dates without a readable year use the next occurrence. Check the year before saving.</p><details><summary>Read extracted text</summary><textarea readonly>'+esc(raw)+'</textarea></details><div class="dialog-actions"><button class="primary" type="submit">Add to planner</button></div></form>';
}
function cropHeader(canvas,selection){
 const first=selection.lines[0],crop=document.createElement('canvas');
 const x=Math.round(canvas.width*.045),right=Math.min(canvas.width,Math.round(canvas.width*.60));
 const y=Math.max(0,Math.round(first.y-first.height*4.2));
 const bottom=Math.max(y+1,Math.round(first.y-first.height*1.9));
 const w=right-x,h=bottom-y,scale=Math.min(4,1800/w);
 crop.width=Math.round(w*scale);crop.height=Math.round(h*scale);
 crop.getContext('2d').drawImage(canvas,x,y,w,h,0,0,crop.width,crop.height);
 return crop;
}
async function readScreenshot(file){
 if(!file||!$('#scan-status')||!$('#modal').open)return;
 if(!file.type.startsWith('image/')){toast('Choose an image');return}
 const version=++scanVersion,status=$('#scan-status'),preview=$('#scan-preview');
 clearScanPreview();scanPreviewUrl=URL.createObjectURL(file);
 preview.src=scanPreviewUrl;preview.hidden=false;
 $('#scan-result').innerHTML='';status.textContent='Loading image reader…';
 let worker;
 try{
  const engine=await loadOCR();
  if(version!==scanVersion||!status.isConnected)return;
  worker=await engine.createWorker('eng+ara',1,{logger:m=>{if(version===scanVersion&&status.isConnected&&m.status==='recognizing text')status.textContent='Reading screenshot · '+Math.round(m.progress*100)+'%'}});
  if(version!==scanVersion||!status.isConnected)return;
  await preview.decode();
  const canvas=prepareScanImage(preview);
  await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'});
  const result=await worker.recognize(canvas,{}, {text:true,tsv:true});
  if(version!==scanVersion||!status.isConnected)return;
  const raw=result.data.text.trim(),lines=ocrLines(result.data.tsv);
  const selection=titleCandidate(lines,canvas.width,canvas.height);
  let title=selection&&selection.confidence>=48?selection.text:'';
  if(title){
   status.textContent='Checking the assignment title…';
   try{
    await worker.setParameters({tessedit_pageseg_mode:selection.lines.length>1?'6':'7'});
    const refined=await worker.recognize(cropTitle(canvas,selection));
    const candidate=cleanOCRTitle(refined.data.text);
    if(refined.data.confidence>=55&&candidate.length>=7&&candidate.length<=120&&candidate.length>=title.length*.8&&!/https?:|classroom\.google/i.test(candidate))title=candidate;
   }catch(err){/* Keep the first readable title if the second pass fails. */}
  }
  let metadata='',course='',due='';
  if(selection){
   status.textContent='Checking the task details…';
   try{
    // English-only recognition is more reliable for small English Classroom labels.
    if(!/[\u0600-\u06ff]/.test(title))await worker.reinitialize('eng',1);
    const crop=cropMetadata(canvas,selection);
    if(crop){
     await worker.setParameters({tessedit_pageseg_mode:'6'});
     const meta=await worker.recognize(crop);
     metadata=meta.data.text;
     await worker.setParameters({tessedit_pageseg_mode:'11'});
     const second=await worker.recognize(contrastCrop(crop));
     let firstDate=metadataDue(metadata),secondDate=metadataDue(second.data.text);
     if(!firstDate&&/\bpoints?\b/i.test(metadata)){
      const label=metadata.match(/\b(?:dee|dce|duc)\s+([^\n]+)/i);
      if(label)firstDate=suggestedDate(label[1]);
     }
     // Conflicting readings are left for the student to enter.
     if(firstDate&&secondDate&&firstDate===secondDate)due=firstDate;
     else if(firstDate&&!secondDate&&/\b(?:due|dee|dce|duc)\b/i.test(metadata))due=firstDate;
     metadata+='\n'+second.data.text;
    }
    await worker.setParameters({tessedit_pageseg_mode:'6'});
    const header=await worker.recognize(cropHeader(canvas,selection));
    course=courseFromHeader(header.data.text);
   }catch(err){/* Keep uncertain fields empty for review. */}
  }
  if(version!==scanVersion||!status.isConnected)return;
  if(!selection)due='';
  const evidence=title+' '+metadata;
  const type=/\b(?:test|exam(?:ination)?|quiz|assessment|midterm|project|portfolio|assignment|homework)\b/i.test(evidence)?suggestedType(title,metadata):'';
  status.textContent=!title?'The assignment heading was unclear. Enter it manually.':!due?'Title found. Enter the due date from the screenshot.':'Review the suggested details below.';
  showSuggestion(raw,lines,title,{due,type,course});
 }catch(err){if(status.isConnected&&version===scanVersion)status.textContent='Could not read the image. Check your connection and try again.'}
 finally{if(worker){try{await worker.terminate()}catch(err){}}}
}
document.addEventListener('change',e=>{
 if(e.target.id!=='scan-file')return;
 const file=e.target.files[0];e.target.value='';if(file)readScreenshot(file);
});
document.addEventListener('paste',e=>{
 if(!$('#modal').open||!$('#scan-paste'))return;
 const item=[...(e.clipboardData?.items||[])].find(i=>i.kind==='file'&&i.type.startsWith('image/'));
 const file=item?.getAsFile();
 if(file){e.preventDefault();readScreenshot(file)}
});
document.addEventListener('dragover',e=>{
 const zone=e.target.closest?.('#scan-paste');if(!zone)return;
 if([...(e.dataTransfer?.types||[])].includes('Files')){e.preventDefault();zone.classList.add('dragging')}
});
document.addEventListener('dragleave',e=>{
 const zone=e.target.closest?.('#scan-paste');if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove('dragging');
});
document.addEventListener('drop',e=>{
 const zone=e.target.closest?.('#scan-paste');if(!zone)return;
 e.preventDefault();zone.classList.remove('dragging');
 const file=[...(e.dataTransfer?.files||[])].find(f=>f.type.startsWith('image/'));
 if(file)readScreenshot(file);else toast('Drop an image file');
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='scan-form')return;e.preventDefault();
 const f=new FormData(e.target),title=String(f.get('title')).trim();
 if(!title)return;
 tasks.push({id:crypto.randomUUID(),title,subject:f.get('subject'),due:f.get('due'),done:false,type:taskTypes.includes(f.get('type'))?f.get('type'):'Assignment',possibleTest:f.get('type')==='Test'});
 save();$('#modal').close();render();toast('Added to your planner');
});
$('#modal').addEventListener('close',()=>{scanVersion++;clearScanPreview()});

function syncNav(){
 const nav=$('.top-nav'),active=nav?.querySelector('.selected'),indicator=nav?.querySelector('.nav-indicator');
 if(!active||!indicator)return;
 indicator.style.transform='translate('+active.offsetLeft+'px,'+active.offsetTop+'px)';
 indicator.style.width=active.offsetWidth+'px';indicator.style.height=active.offsetHeight+'px';
}
function setTheme(theme){
 if(!['light','dark'].includes(theme))return;
 document.documentElement.classList.add('theme-switching');document.documentElement.dataset.theme=theme;persistPlanner();requestAnimationFrame(()=>requestAnimationFrame(()=>document.documentElement.classList.remove('theme-switching')));
}
function openSettings(){
 modal('Settings','<div class="settings-group"><strong>Appearance</strong><div class="theme-tabs" role="group" aria-label="Theme"><span class="theme-indicator"></span>'+['light','dark'].map(t=>'<button data-theme-choice="'+t+'" aria-pressed="'+(document.documentElement.dataset.theme===t)+'">'+(t==='light'?'Light':'Dark')+'</button>').join('')+'</div></div><div class="settings-group"><strong>Planner</strong><button class="settings-row" data-new-subject>Add subject <span>＋</span></button><button class="settings-row" data-import>Import coursework <span>→</span></button></div><div class="settings-group"><strong>Saved data</strong><p class="muted">Changes are saved on this browser or Dock app. Use a backup to move them to another one.</p><button class="settings-row" data-export-planner>Export backup <span>↓</span></button><button class="settings-row" data-restore-planner>Restore backup <span>↑</span></button></div><div class="dialog-actions"><button class="primary" data-close>Done</button></div>');
 const active=$('.theme-tabs [aria-pressed="true"]'),pill=$('.theme-indicator');
 if(active&&pill){pill.style.width=active.offsetWidth+'px';pill.style.transform='translateX('+active.offsetLeft+'px)'}
}
function exportPlanner(){
 const state=makePlannerState(),blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='studyboard-backup-'+today()+'.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup exported');
}
function openPlannerRestore(){
 modal('Restore backup','<p class="muted">Choose a StudyBoard backup. Restoring replaces the tasks and subjects on this device.</p><form id="restore-planner-form"><label>Backup file<input name="backup" type="file" accept=".json,application/json" required></label><button class="primary" type="submit">Review backup</button></form><div class="dialog-actions"><button class="secondary" data-back-settings>← Settings</button></div>');
}
let pendingPlannerBackup=null;
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if('exportPlanner' in b.dataset)exportPlanner();
 if('restorePlanner' in b.dataset)openPlannerRestore();
 if('confirmPlannerRestore' in b.dataset&&pendingPlannerBackup){
  const s=pendingPlannerBackup;pendingPlannerBackup=null;
  applyPlannerState(s);persistPlanner();$('#modal').close();render();toast('Backup restored');
 }
});
document.addEventListener('submit',async e=>{
 if(e.target.id!=='restore-planner-form')return;e.preventDefault();
 const file=new FormData(e.target).get('backup');
 try{
  if(!file||file.size>10000000)throw Error('Invalid file');
  const s=JSON.parse(await file.text());if(!validPlannerState(s))throw Error('Invalid backup');
  pendingPlannerBackup=s;
  modal('Review backup','<p>This backup contains '+s.tasks.length+' tasks and '+s.subjects.length+' subjects. Restoring will replace the current planner.</p><div class="dialog-actions"><button class="secondary" data-back-settings>Cancel</button><button class="primary" data-confirm-planner-restore>Restore backup</button></div>');
 }catch{toast('This is not a valid StudyBoard backup.')}
});
window.addEventListener('resize',syncNav);
requestAnimationFrame(syncNav);
let wheelCommitTimer;
function mountWheels(){
 const root=$('#duration-wheels');if(!root)return;
 root.innerHTML='<span class="wheel-band" aria-hidden="true"></span>';
 const digits=String(sessionMinutes()).padStart(3,'0');
 ['Hundreds','Tens','Ones'].forEach((name,i)=>{
  const w=document.createElement('div');w.className='wheel';w.tabIndex=0;w.setAttribute('role','listbox');w.setAttribute('aria-label',name);
  for(let n=0;n<10;n++){
   const item=document.createElement('div');item.className='wheel-item';item.textContent=n;item.setAttribute('role','option');
   item.addEventListener('click',()=>w.scrollTo({top:n*40,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));w.append(item);
  }
  root.append(w);w.scrollTop=Number(digits[i])*40;paintWheel(w);
  w.addEventListener('keydown',e=>{
   if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();
   const n=e.key==='Home'?0:e.key==='End'?9:Math.max(0,Math.min(9,Math.round(w.scrollTop/40)+(e.key==='ArrowDown'?1:-1)));
   w.scrollTo({top:n*40,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  w.addEventListener('scroll',()=>{
   paintWheel(w);clearTimeout(wheelCommitTimer);wheelCommitTimer=setTimeout(commitWheels,140);
  },{passive:true});
 });
}
function paintWheel(w){
 const pos=w.scrollTop/40;
 [...w.children].forEach((el,i)=>{
  const d=Math.min(2,Math.abs(i-pos));el.style.opacity=String(Math.max(.15,1-d*.38));el.style.transform='scale('+(1-d*.1)+')';
  el.setAttribute('aria-selected',String(i===Math.round(pos)));
 });
}
function commitWheels(){
 const wheels=[...document.querySelectorAll('#duration-wheels .wheel')];if(wheels.length!==3)return;
 const value=wheels.reduce((n,w)=>n*10+Math.max(0,Math.min(9,Math.round(w.scrollTop/40))),0);
 const bounded=Math.max(1,Math.min(timerMode==='focus'?180:60,value));
 if(value!==bounded){String(bounded).padStart(3,'0').split('').forEach((d,i)=>{wheels[i].scrollTop=Number(d)*40;paintWheel(wheels[i])})}
 if(bounded===sessionMinutes())return;
 if(timerMode==='focus')focusMinutes=bounded;else restMinutes=bounded;persistPlanner();
 running=false;clearInterval(interval);seconds=bounded*60;
 const timer=$('#timer');if(timer)timer.textContent=timerText();
 const toggle=$('[data-timer="toggle"]');if(toggle)toggle.textContent='Start';
}

recoverPlanner();

if('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('/sw.js').catch(()=>{})}

// Keyboard and pointer navigation for the sliding glass tabs.
const topNav=$('.top-nav');
let navDrag=null,skipNavClick=false;
topNav.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 const tabs=[...topNav.querySelectorAll('.nav')],i=tabs.indexOf(document.activeElement);
 if(i<0)return;e.preventDefault();
 const n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
 tabs[n].focus();go(tabs[n].dataset.page);
});
topNav.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 const tab=e.target.closest('.nav');if(!tab)return;
 navDrag={id:e.pointerId,x:e.clientX,lastX:e.clientX,time:e.timeStamp,velocity:0,active:false};
});
topNav.addEventListener('pointermove',e=>{
 const d=navDrag;if(!d||d.id!==e.pointerId)return;
 const dx=e.clientX-d.x;if(!d.active&&Math.abs(dx)<7)return;
 if(!d.active){d.active=true;topNav.setPointerCapture(e.pointerId);topNav.classList.add('is-dragging')}
 d.velocity=(e.clientX-d.lastX)/Math.max(1,e.timeStamp-d.time);d.lastX=e.clientX;d.time=e.timeStamp;
 const rect=topNav.getBoundingClientRect(),active=topNav.querySelector('.selected'),pill=topNav.querySelector('.nav-indicator');
 const raw=active.offsetLeft+dx,min=4,max=topNav.clientWidth-active.offsetWidth-4;
 const clamped=Math.max(min,Math.min(max,raw)),extra=raw-clamped;
 const x=clamped+extra/(1+Math.abs(extra)/45);
 pill.style.transform='translate('+x+'px,'+active.offsetTop+'px)';
});
function finishNavDrag(e){
 const d=navDrag;if(!d||d.id!==e.pointerId)return;navDrag=null;
 if(!d.active)return;
 skipNavClick=true;setTimeout(()=>skipNavClick=false,0);
 const pill=topNav.querySelector('.nav-indicator'),before=getComputedStyle(pill).transform;
 const tabs=[...topNav.querySelectorAll('.nav')],rect=topNav.getBoundingClientRect();
 const x=e.clientX-rect.left;
 const nearest=tabs.reduce((a,b)=>Math.abs(b.offsetLeft+b.offsetWidth/2-x)<Math.abs(a.offsetLeft+a.offsetWidth/2-x)?b:a);
 topNav.classList.remove('is-dragging');
 if(e.type!=='pointercancel')go(nearest.dataset.page);else syncNav();
 if(!reducedMotion.matches){
  const active=topNav.querySelector('.selected');
  const end='translate('+active.offsetLeft+'px,'+active.offsetTop+'px)';
  const overshoot=Math.max(-12,Math.min(12,d.velocity*8));
  pill.animate([{transform:before},{transform:end,offset:.72},{transform:end+' translateX('+overshoot+'px)',offset:.85},{transform:end}],{duration:500,easing:'cubic-bezier(.2,.7,.2,1)'});
 }
}
topNav.addEventListener('pointerup',finishNavDrag);
topNav.addEventListener('pointercancel',finishNavDrag);
topNav.addEventListener('click',e=>{if(skipNavClick){e.preventDefault();e.stopPropagation()}},true);
