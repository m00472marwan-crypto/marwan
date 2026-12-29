const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
let tasks=read('marwan-tasks',[]), subjects=read('marwan-subjects',['Mathematics','Science','English','History']);
let previousNumbers=[];
let page='home',filter='All',subjectFilter='',month=new Date(),selected='',editing=null;
let focusMinutes=read('marwan-focus-minutes',25),seconds=focusMinutes*60,running=false,deadline=0,interval=null;
document.documentElement.dataset.theme=read('marwan-theme','light');
const palette=['#719bd2','#a38ac5','#cf9cb8','#82b2a1','#c39c62'];
const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>dateKey(new Date());
const dayDate=s=>new Date(s+'T12:00:00');
const pretty=s=>s===today()?'Today':dayDate(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
function save(){localStorage.setItem('marwan-tasks',JSON.stringify(tasks));localStorage.setItem('marwan-subjects',JSON.stringify(subjects))}
let toastHandle;
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastHandle);toastHandle=setTimeout(()=>$('#toast').classList.remove('show'),2400)}
function modal(title,body){$('#modal-content').innerHTML='<div class="dialog-head"><h2>'+esc(title)+'</h2><button type="button" data-close aria-label="Close">×</button></div>'+body;if(!$('#modal').open)$('#modal').showModal()}
let lastSubjects='';
function subjectList(){const key=JSON.stringify(subjects);if(key===lastSubjects)return;lastSubjects=key;$('#subjects').innerHTML=subjects.map((s,i)=>'<button class="subject" data-subject="'+i+'"><i class="dot" style="background:'+palette[i%palette.length]+'"></i>'+esc(s)+'</button>').join('')}
function go(p){page=p;subjectFilter='';selected='';filter='All';render();window.scrollTo({top:0,behavior:'auto'})}
function addTask(id=null,date=today()){editing=id;const t=tasks.find(x=>x.id===id);modal(t?'Edit task':'Add a task','<form id="task-form"><label>Task name<input name="title" required maxlength="90" value="'+esc(t?.title||'')+'" placeholder="e.g. Review biology notes"></label><label>Subject<select name="subject">'+[...new Set([...subjects,'General',...(t?[t.subject]:[])])].map(s=>'<option '+((t?.subject||subjects[0])===s?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label><label>Due date<input type="date" name="due" required value="'+esc(t?.due||date)+'"></label><button class="primary" type="submit">'+(t?'Save changes':'Add task')+'</button>'+(t?'<button type="button" class="secondary" id="delete-task">Delete task</button>':'')+'</form>')}
function taskRow(t){return '<div class="task '+(t.done?'finished':'')+'"><button class="check '+(t.done?'done':'')+'" data-toggle="'+esc(t.id)+'" aria-label="'+(t.done?'Mark incomplete':'Complete task')+'">'+(t.done?'✓':'')+'</button><div class="task-info"><strong>'+esc(t.title)+'</strong><small>'+esc(t.subject)+(t.possibleTest?' · Possible test':'')+' · '+pretty(t.due)+'</small></div><button class="edit" data-edit="'+esc(t.id)+'" aria-label="Edit '+esc(t.title)+'">Edit</button></div>'}
function taskRows(list){return list.length?list.map(taskRow).join(''):'<div class="empty">No tasks here yet. Add one to get started.</div>'}
function heading(title,desc,action=true){return '<div class="heading"><div><div class="p18-line"><h1>'+esc(title)+'</h1></div>'+(desc?'<p class="p18-line">'+esc(desc)+'</p>':'')+'</div>'+(action?'<div class="actions"><button class="secondary" data-screenshot>Screenshot assistant</button><button class="primary" data-add>＋ Add task</button></div>':'')+'</div>'}
function sorted(){return [...tasks].sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due))}
function weekStart(){let d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}
function weekDays(){let start=weekStart();return Array.from({length:7},(_,i)=>{let d=new Date(start);d.setDate(d.getDate()+i);return '<button class="day '+(dateKey(d)===today()?'active':'')+'" data-day="'+dateKey(d)+'"><span>'+d.toLocaleDateString(undefined,{weekday:'short'})+'</span><b>'+d.getDate()+'</b></button>'}).join('')}
function home(){let start=dateKey(weekStart()),end=new Date(weekStart());end.setDate(end.getDate()+7);let weekly=tasks.filter(t=>t.due>=start&&t.due<dateKey(end));let done=weekly.filter(t=>t.done).length;let percent=weekly.length?Math.round(done/weekly.length*100):0;return heading('Home','')+'<div class="dashboard"><article class="card hero"><div class="hero-copy"><h2 class="p15-shimmer" data-text="Focus session">Focus session</h2><p>'+focusMinutes+' minutes</p><button class="secondary" data-page="focus">Open focus timer ↗</button></div><div class="tilt-stage" aria-hidden="true"><div class="tilt-card"><div class="tilt-content"><span>FOCUS TIMER</span><strong>'+focusMinutes+' <small>min</small></strong><i></i></div></div></div></article><article class="card stat"><div class="eyebrow">OPEN TASKS</div><div class="number p9-number">'+tasks.filter(t=>!t.done).length+'</div><small>Still to complete</small></article><article class="card stat"><div class="eyebrow">COMPLETED</div><div class="number p9-number">'+tasks.filter(t=>t.done).length+'</div><small>Across all tasks</small></article><article class="card stat"><div class="eyebrow">WEEKLY PROGRESS</div><div class="number p9-number">'+percent+'%</div><div class="progress"><i style="width:'+percent+'%"></i></div><small>'+done+' of '+weekly.length+' tasks</small></article><article class="card wide"><div class="card-head"><h3>Upcoming tasks</h3><button class="link" data-page="tasks">View all →</button></div>'+taskRows(sorted().filter(t=>!t.done).slice(0,5))+'</article><article class="card week"><div class="card-head"><h3>This week</h3><button class="link" data-page="calendar">Calendar →</button></div><div class="days">'+weekDays()+'</div>'+weekSummary()+'</article></div>'}
function taskPage(){let list=sorted().filter(t=>(filter==='All'||(filter==='Completed'?t.done:!t.done))&&(!subjectFilter||t.subject===subjectFilter)&&(!selected||t.due===selected));return heading(subjectFilter||'My tasks',selected?'Tasks for '+pretty(selected):'Manage your homework and deadlines.')+'<article class="card"><div class="filters">'+['All','Open','Completed'].map(f=>'<button class="secondary '+(filter===f?'active':'')+'" data-filter="'+f+'">'+f+'</button>').join('')+(selected||subjectFilter?'<button class="link" data-clear>Clear selection ×</button>':'')+'</div>'+taskRows(list)+'</article>'}
function calendar(){let first=new Date(month.getFullYear(),month.getMonth(),1),offset=(first.getDay()+6)%7,count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();let cells=Array.from({length:offset},()=>'<div></div>');for(let i=1;i<=count;i++){let key=dateKey(new Date(month.getFullYear(),month.getMonth(),i));let n=tasks.filter(t=>t.due===key&&!t.done).length;cells.push('<button class="cell '+(key===today()?'active':'')+'" data-day="'+key+'"><b>'+i+'</b>'+(n?'<small>'+n+' open</small>':'')+'</button>')}return heading('Calendar','Browse deadlines by day.')+'<article class="card"><div class="card-head"><h3>'+first.toLocaleDateString(undefined,{month:'long',year:'numeric'})+'</h3><div class="actions"><button class="secondary" data-month="-1" aria-label="Previous month">‹</button><button class="secondary" data-month="0">Today</button><button class="secondary" data-month="1" aria-label="Next month">›</button></div></div><div class="month-grid">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="muted">'+d+'</span>').join('')+cells.join('')+'</div></article>'}
function timerText(){return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')}
function focusPage(){return heading('Focus timer','',false)+'<article class="card focus-card"><div class="timer" id="timer" aria-live="off">'+timerText()+'</div><div class="actions"><button class="primary" data-timer="toggle">'+(running?'Pause':'Start')+'</button><button class="secondary" data-timer="reset">Reset</button></div><div class="picker-area"><strong>Session length</strong><div class="wheels" id="duration-wheels"></div><small class="muted">Minutes</small></div></article>'}
function weekSummary(){
 const start=dateKey(weekStart()),end=new Date(weekStart());end.setDate(end.getDate()+7);
 const list=sorted().filter(t=>!t.done&&t.due>=start&&t.due<dateKey(end));
 return '<div class="week-summary">'+(list.length?list.slice(0,3).map(t=>'<button class="agenda-item" data-edit="'+esc(t.id)+'"><span>'+esc(t.title)+'</span><small>'+pretty(t.due)+'</small></button>').join(''):'<p class="muted">No tasks this week.</p><button class="link" data-add>＋ Add task</button>')+'</div>'
}

function render(){subjectList();document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('selected',b.dataset.page===page));$('#crumb').textContent=({home:'Home',tasks:'My tasks',calendar:'Calendar',focus:'Focus timer'})[page];$('#screen').innerHTML=({home,tasks:taskPage,calendar,focus:focusPage})[page]();animateNumbers();if(page==='focus')mountWheels();syncNav()}
function tick(){if(!running)return;seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));if($('#timer'))rollTimer($('#timer'),timerText());if(!seconds){running=false;clearInterval(interval);toast('Focus session complete');render()}}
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
if('month'in d){month=d.month==='0'?new Date():new Date(month.getFullYear(),month.getMonth()+Number(d.month),1);render();return}
if('timer'in d){if(d.timer==='reset'){running=false;clearInterval(interval);seconds=focusMinutes*60}else if(running){tick();running=false;clearInterval(interval)}else{if(!seconds)seconds=focusMinutes*60;running=true;deadline=Date.now()+seconds*1000;interval=setInterval(tick,1000)}render();return}
if('backSettings' in d){openSettings();return}
if(b.id==='add-subject'||'newSubject' in d){const fromSettings='newSubject' in d;modal('Add subject',(fromSettings?'<button class="link" data-back-settings>← Settings</button>':'')+'<form id="subject-form"><label>Subject name<input name="name" required maxlength="40" placeholder="e.g. Physics"></label><button class="primary">Add subject</button></form>');return}
if(b.id==='settings'){openSettings();return}
if(b.id==='sidebar-toggle'){toggleSidebar();return}
if('themeChoice' in d){setTheme(d.themeChoice);const active=b,pill=$('.theme-indicator');document.querySelectorAll('[data-theme-choice]').forEach(x=>x.setAttribute('aria-pressed',String(x===active)));if(pill){pill.style.width=active.offsetWidth+'px';pill.style.transform='translateX('+active.offsetLeft+'px)'}return}

if(b.id==='delete-task'&&editing){tasks=tasks.filter(t=>t.id!==editing);save();$('#modal').close();render();toast('Task deleted')}
});
document.addEventListener('submit',e=>{if(e.target.id==='task-form'){e.preventDefault();let f=new FormData(e.target),title=String(f.get('title')).trim();if(!title)return;let values={title,subject:f.get('subject'),due:f.get('due')};if(editing){Object.assign(tasks.find(t=>t.id===editing),values)}else{tasks.push({id:crypto.randomUUID(),...values,done:false})}save();$('#modal').close();render();toast(editing?'Task updated':'Task added')}else if(e.target.id==='subject-form'){e.preventDefault();let name=String(new FormData(e.target).get('name')).trim();if(!name)return;if(subjects.some(s=>s.toLowerCase()===name.toLowerCase())){toast('Subject already exists');return}subjects.push(name);save();const fromSettings=!!$('[data-back-settings]');$('#modal').close();render();if(fromSettings)openSettings();toast('Subject added')}});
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
 if(e.target.id==='theme-select'){document.documentElement.dataset.theme=e.target.value;localStorage.setItem('marwan-theme',JSON.stringify(e.target.value))}
 if(e.target.id==='focus-length'){
  const n=Number(e.target.value);
  if(!Number.isInteger(n)||n<1||n>180){e.target.value=focusMinutes;return}
  focusMinutes=n;running=false;clearInterval(interval);seconds=n*60;
  localStorage.setItem('marwan-focus-minutes',JSON.stringify(n));render();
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
   const possibleTest=/\b(test|exam|quiz|assessment|midterm|final)\b/i.test(item.title+' '+(item.description||''));
   tasks.push({id:crypto.randomUUID(),title:String(item.title),subject:String(item.courseName||'Classroom'),due,done:false,source,possibleTest});count++;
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
function suggestedDate(text){
 const iso=text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
 if(iso){const d=new Date(+iso[1],+iso[2]-1,+iso[3]);if(d.getFullYear()===+iso[1]&&d.getMonth()===+iso[2]-1&&d.getDate()===+iso[3])return dateKey(d)}
 const named=text.match(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?\b/i);
 if(named){let raw=named[0];if(!/20\d{2}/.test(raw))raw+=' '+new Date().getFullYear();let d=new Date(raw);if(!isNaN(d))return dateKey(d)}
 if(/\btomorrow\b/i.test(text)){let d=new Date();d.setDate(d.getDate()+1);return dateKey(d)}
 if(/\btoday\b/i.test(text))return today();
 return '';
}
function showSuggestion(raw){
 const lines=raw.split(/\n/).map(x=>x.trim()).filter(Boolean);
 const title=lines.find(x=>x.length>3&&!/^(classroom|google|stream|classwork|due|assigned|points|instructions|turn in|your work)/i.test(x))||'';
 const dueLine=lines.find(x=>/\bdue\b/i.test(x))||'';
 const due=suggestedDate(dueLine)||suggestedDate(raw);
 const test=/\b(test|exam|quiz|assessment|midterm|final)\b/i.test(raw);
 $('#scan-result').innerHTML='<form id="scan-form"><label>Task name<input name="title" required maxlength="90" value="'+esc(title.slice(0,90))+'"></label><label>Type<select name="type"><option '+(!test?'selected':'')+'>Assignment</option><option '+(test?'selected':'')+'>Test</option></select></label><label>Subject<select name="subject">'+[...new Set([...subjects,'General'])].map(s=>'<option>'+esc(s)+'</option>').join('')+'</select></label><label>Due date<input name="due" type="date" required value="'+esc(due)+'"></label><details><summary>Read extracted text</summary><textarea readonly>'+esc(raw)+'</textarea></details><div class="dialog-actions"><button class="primary" type="submit">Add to planner</button></div></form>';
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
  const result=await worker.recognize(file);
  if(version!==scanVersion||!status.isConnected)return;
  const raw=result.data.text.trim();
  status.textContent=raw?'Review the suggested details below.':'No text found. Try a clearer screenshot.';
  if(raw)showSuggestion(raw);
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
 tasks.push({id:crypto.randomUUID(),title,subject:f.get('subject'),due:f.get('due'),done:false,possibleTest:f.get('type')==='Test'});
 save();$('#modal').close();render();toast('Added to your planner');
});
$('#modal').addEventListener('close',()=>{scanVersion++;clearScanPreview()});

function syncNav(){
 const nav=$('nav'),active=nav.querySelector('.selected'),indicator=nav.querySelector('.nav-indicator');
 if(!active||!indicator)return;
 indicator.style.transform='translate('+active.offsetLeft+'px,'+active.offsetTop+'px)';
 indicator.style.width=active.offsetWidth+'px';indicator.style.height=active.offsetHeight+'px';
}
function toggleSidebar(){
 const collapsed=document.body.classList.toggle('sidebar-collapsed');
 $('#sidebar-toggle').setAttribute('aria-expanded',String(!collapsed));
 localStorage.setItem('marwan-sidebar',JSON.stringify(collapsed));
 requestAnimationFrame(syncNav);
}
function setTheme(theme){
 if(!['light','dark'].includes(theme))return;
 document.documentElement.dataset.theme=theme;localStorage.setItem('marwan-theme',JSON.stringify(theme));
}
function openSettings(){
 modal('Settings','<div class="settings-group"><strong>Appearance</strong><div class="theme-tabs" role="group" aria-label="Theme"><span class="theme-indicator"></span>'+['light','dark'].map(t=>'<button data-theme-choice="'+t+'" aria-pressed="'+(document.documentElement.dataset.theme===t)+'">'+(t==='light'?'Light':'Dark')+'</button>').join('')+'</div></div><div class="settings-group"><strong>Planner</strong><button class="settings-row" data-new-subject>Add subject <span>＋</span></button><button class="settings-row" data-import>Import coursework <span>→</span></button></div><div class="dialog-actions"><button class="primary" data-close>Done</button></div>');
 const active=$('.theme-tabs [aria-pressed="true"]'),pill=$('.theme-indicator');
 if(active&&pill){pill.style.width=active.offsetWidth+'px';pill.style.transform='translateX('+active.offsetLeft+'px)'}
}
if(read('marwan-sidebar',false)){document.body.classList.add('sidebar-collapsed');$('#sidebar-toggle').setAttribute('aria-expanded','false')}
window.addEventListener('resize',syncNav);
requestAnimationFrame(syncNav);
document.addEventListener('transitionend',e=>{if(e.target.classList.contains('sidebar'))syncNav()});

let wheelCommitTimer;
function mountWheels(){
 const root=$('#duration-wheels');if(!root)return;
 root.innerHTML='<span class="wheel-band" aria-hidden="true"></span>';
 const digits=String(focusMinutes).padStart(3,'0');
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
 const bounded=Math.max(1,Math.min(180,value));
 if(value!==bounded){String(bounded).padStart(3,'0').split('').forEach((d,i)=>{wheels[i].scrollTop=Number(d)*40;paintWheel(wheels[i])})}
 if(bounded===focusMinutes)return;
 focusMinutes=bounded;localStorage.setItem('marwan-focus-minutes',JSON.stringify(bounded));
 running=false;clearInterval(interval);seconds=bounded*60;
 const timer=$('#timer');if(timer)rollTimer(timer,timerText());
 const toggle=$('[data-timer="toggle"]');if(toggle)toggle.textContent='Start';
}
function rollTimer(el,next){
 const prev=el.dataset.value||el.textContent;el.dataset.value=next;
 if(prev===next)return;
 el.setAttribute('aria-label',next);el.replaceChildren();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 [...next].forEach((ch,i)=>{
  const slot=document.createElement('span');slot.className='reel-slot';
  if(ch===':'||reduced||prev[i]===ch){slot.textContent=ch;el.append(slot);return}
  const from=Number(prev[i])||0,to=Number(ch),steps=(to-from+10)%10;
  slot.textContent=ch;el.append(slot);
  if(steps)slot.animate([{transform:'translateY(0.35em) scale(.94)',opacity:.25,filter:'none'},{transform:'translateY(-.125em) scale(1.03)',opacity:1,filter:'none',offset:.6},{transform:'none',opacity:1,filter:'none'}],{duration:Math.min(steps*130,650)+740,delay:i*90,easing:'cubic-bezier(.35,-.02,.43,1)'});
 });
}
