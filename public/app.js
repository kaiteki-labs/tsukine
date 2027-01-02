const $=s=>document.querySelector(s),body=document.body,main=$('main'),seek=$('#seek');
const tracks=[];
let cur=-1,playing=false,off=0,t0=0,ctx,gain,an,src,token=0,shuffle=false,repeat=false,view='home';
const S={liked:[],plays:{},secs:0};
try{const d=JSON.parse(localStorage.getItem('player'));if(d)Object.assign(S,clean(d))}catch{}
const save=()=>{try{localStorage.setItem('player',JSON.stringify(S))}catch{}};
const esc=s=>s.replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const fmt=s=>`${s/60|0}:${String(s%60|0).padStart(2,'0')}`;
const icon=d=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="${d}"/></svg>`;
$('#prev').innerHTML=icon('M6 5h3v14H6zM20 5v14L10 12z');
$('#next').innerHTML=icon('M15 5h3v14h-3zM4 5l10 7-10 7z');

function audio(){
  if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();gain=ctx.createGain();gain.gain.value=$('#vol').value/100;an=ctx.createAnalyser();an.fftSize=128;gain.connect(an);an.connect(ctx.destination)}
  ctx.resume();
}
const pos=()=>!playing?off:tracks[cur].id?yt.time():off+ctx.currentTime-t0;
function halt(keepVideo){if(!keepVideo)yt.stop();try{src?.stop()}catch{}src=null}
function begin(){
  const s=tracks[cur];if(s.file&&!s.buf)return play(cur);
  halt(s.id);
  if(s.id)yt.load(s.id,off);
  else{t0=ctx.currentTime;src=ctx.createBufferSource();src.buffer=s.buf;src.connect(gain);src.start(0,off)}
  playing=true;ui();
}
function pause(){off=pos();playing=false;token++;halt();ui()}
async function play(i){
  audio();const k=++token;halt(tracks[i].id);playing=false;cur=i;off=0;
  const s=tracks[i];showNow();
  if(s.file&&!s.buf){
    $('#artist').textContent='Loading…';
    try{s.buf=await ctx.decodeAudioData(await s.file.arrayBuffer());s.dur=s.buf.duration}
    catch{if(k==token){$('#artist').textContent='This file can’t be played. Try an MP3 or WAV.';ui()}return}
  }
  if(k!=token)return;
  $('#artist').textContent=s.a;
  S.plays[s.t]=(S.plays[s.t]||0)+1;save();begin();
}
const toggle=()=>{if(cur<0)return tracks.length?play(0):undefined;if(playing)pause();else{audio();begin()}};
const hist=[];
function skip(d){
  const n=tracks.length;if(!n)return;let i=cur<0?0:(cur+d+n)%n;
  if(shuffle&&n>1){if(d<0&&hist.length)i=hist.pop();else{if(cur>=0&&d>0)hist.push(cur);do i=Math.random()*n|0;while(i==cur)}}
  play(i);
}
function ui(){
  body.classList.toggle('playing',playing);
  $('#play').innerHTML=icon(playing?'M6 5h4v14H6zM14 5h4v14h-4z':'M7 4l13 8-13 8z');
  document.querySelectorAll('[data-i]').forEach(e=>e.classList.toggle('on',+e.dataset.i==cur));
}
function heart(){
  const on=cur>=0&&S.liked.includes(tracks[cur].t);
  $('#like').textContent=on?'♥':'♡';$('#like').classList.toggle('act',on);
}
function showNow(){
  const s=tracks[cur],m=$('#meta');
  document.documentElement.style.setProperty('--h',s.c);$('#mini').style.setProperty('--c',s.c);
  $('#title').textContent=s.t;$('#artist').textContent=s.a;
  m.classList.remove('in');m.offsetWidth;m.classList.add('in');heart();ui();
}
const item=(s,i,cls,extra)=>`<button class="${cls}" data-i="${i}" style="--c:${s.c};--i:${i%12}"><span class="art"></span>${cls=='card'?'<span class="eq"><i></i><i></i><i></i></span>':''}<b>${esc(s.t)}</b><small>${extra||esc(s.a)}</small></button>`;
function render(){
  let h;
  if(view=='home')h=tracks.map((s,i)=>item(s,i,'card')).join('')||'<p class="wide">Your library is empty. Search for a song, or choose Add music.</p>';
  else if(view=='playlist')h='';
  else if(view=='recap'){
    const top=tracks.map((s,i)=>[S.plays[s.t]||0,s,i]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,5);
    h=`<h2 class="wide">${S.secs/60|0} minutes listened</h2>`+(top.map(([n,s,i])=>item(s,i,'row wide',`<span class="bar" style="width:${n/top[0][0]*65}%"></span>${n} ×`)).join('')||'<p class="wide">Your top songs show up after you play some.</p>');
  }
  else if(view=='settings')h='<h2 class="wide">Settings</h2>'+[['still','Reduce animations'],['noglow','Hide background glow']].map(([k,l],i)=>`<label class="row wide" style="--i:${i}"><input type="checkbox" data-s="${k}"${S[k]?' checked':''}>${l}</label>`).join('');
  else h=`<p class="wide">${view} is empty for now.</p>`;
  $('#view').innerHTML=h;ui();
}
function pill(){const b=$('#nav .on');Object.assign($('#pill').style,{left:b.offsetLeft+'px',top:b.offsetTop+'px',width:b.offsetWidth+'px',height:b.offsetHeight+'px'})}
function go(v){view=v;document.querySelectorAll('[data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v==v));pill();$('#scroll').scrollTop=0;render()}

$('#nav').onclick=e=>{const v=e.target.dataset.v;if(v)go(v)};
$('#view').onclick=e=>{const b=e.target.closest('[data-i]');if(b){+b.dataset.i==cur?toggle():play(+b.dataset.i)}};
$('#view').onchange=e=>{const k=e.target.dataset.s;if(k){S[k]=e.target.checked;body.classList.toggle(k,S[k]);save()}};
$('#view').onpointermove=e=>{const c=e.target.closest('.card');if(!c||S.still)return;const r=c.getBoundingClientRect();c.style.setProperty('--ry',((e.clientX-r.left)/r.width-.5)*16+'deg');c.style.setProperty('--rx',(.5-(e.clientY-r.top)/r.height)*16+'deg')};
$('#view').onpointerout=e=>{const c=e.target.closest('.card');if(c&&!c.contains(e.relatedTarget)){c.style.removeProperty('--rx');c.style.removeProperty('--ry')}};
$('#now').onpointermove=e=>{const n=e.currentTarget,r=n.getBoundingClientRect();n.style.setProperty('--mx',e.clientX-r.left+'px');n.style.setProperty('--my',e.clientY-r.top+'px')};
$('#play').onclick=toggle;$('#prev').onclick=()=>skip(-1);$('#next').onclick=()=>skip(1);
$('#shuf').onclick=e=>{shuffle=!shuffle;e.currentTarget.classList.toggle('act',shuffle)};
$('#rep').onclick=e=>{repeat=!repeat;e.currentTarget.classList.toggle('act',repeat)};
$('#like').onclick=()=>{if(cur<0)return;const t=tracks[cur].t;S.liked=S.liked.includes(t)?S.liked.filter(x=>x!=t):[...S.liked,t];save();heart();if(view=='playlist')render()};
seek.oninput=()=>{const s=tracks[cur];if(!s||!s.dur||(s.file&&!s.buf))return;off=Math.min(seek.value/1000*s.dur,Math.max(0,s.dur-.25));if(playing){playing=false;begin()}};
$('#vol').value=S.vol??60;$('#mute').onclick=()=>{const v=+$('#vol').value;volume(v?0:muted||60);muted=v};
$('#vol').oninput=e=>{S.vol=+e.target.value;save();$('#mute').textContent=S.vol?'Mute':'Unmute';if(gain)gain.gain.value=e.target.value/100;yt.volume(S.vol)};
const uniq=n=>{let t=n,k=2;while(tracks.some(s=>s.t==t))t=`${n} (${k++})`;return t};
$('#add').onclick=()=>$('#file').click();
$('#file').onchange=e=>{for(const f of e.target.files)tracks.push({t:uniq(f.name.replace(/\.[^.]+$/,'')),a:'Your file',c:Math.random()*360|0,file:f,dur:0});e.target.value='';go('home')};
onkeydown=e=>{if(e.target.closest('button,input'))return;if(e.code=='Space'){e.preventDefault();toggle()}if(e.code=='ArrowRight')skip(1);if(e.code=='ArrowLeft')skip(-1)};
onresize=pill;

let last=Date.now(),ticks=0;
setInterval(()=>{
  const now=Date.now(),dt=Math.min((now-last)/1000,2);last=now;
  if(!playing)return;
  S.secs+=dt;if(++ticks%25==0)save();
  if(!tracks[cur].id&&pos()>=tracks[cur].dur){if(repeat){off=0;playing=false;begin()}else skip(1)}
},200);
const cv=$('#viz'),g=cv.getContext('2d'),data=new Uint8Array(64);
let idle=0;
(function draw(){
  setTimeout(draw,playing&&!tracks[cur].id&&!document.hidden?50:250);
  if(document.hidden)return;
  const w=cv.clientWidth,h=cv.clientHeight;if(cv.width!=w||cv.height!=h){cv.width=w;cv.height=h}else g.clearRect(0,0,w,h);
  if(an)an.getByteFrequencyData(data);
  g.fillStyle='#fff';
  for(let i=0;i<48;i++){const v=playing&&!tracks[cur].id?data[i]/255:S.still?0:.14+.1*Math.sin(Date.now()/260+i/3),b=Math.max(2,v*h);g.fillRect(i*w/48,(h-b)/2,w/48-3,b)}
  main.style.setProperty('--lvl',playing&&!S.still?1+data[1]/900:1);
  const s=tracks[cur],d=s?.dur||0,p=s?Math.min(pos(),d):0;
  $('#cur').textContent=fmt(p);$('#end').textContent=fmt(d);seek.value=d?p/d*1000:0;
})();
body.classList.toggle('still',!!S.still);body.classList.toggle('noglow',!!S.noglow);
go('home');document.fonts.ready.then(pill);

const calm=()=>S.still||matchMedia('(prefers-reduced-motion:reduce)').matches;
const el=(tag,props,parent=body)=>parent.appendChild(Object.assign(document.createElement(tag),props));
document.querySelectorAll('nav button').forEach((b,i)=>b.style.animationDelay=i*80+'ms');
const st=el('canvas',{id:'stars'},main),full=el('div',{id:'full',innerHTML:'<canvas></canvas><div class="disc"><span class="art"></span></div><h2></h2><p></p><button>Close</button>'},$('#stage'));
const q=s=>full.querySelector(s),meta=$('#meta');
meta.tabIndex=0;meta.title='Open full player';
const openFull=()=>{if(cur>=0)full.classList.add('open')},shut=()=>full.classList.remove('open');
$('#mini').onclick=meta.onclick=openFull;
meta.onkeydown=e=>{if(e.key=='Enter')openFull()};
q('button').onclick=shut;
addEventListener('keydown',e=>{if(e.key=='Escape')shut()});
const show0=showNow;
showNow=()=>{show0();const s=tracks[cur];
  $('#title').innerHTML=[...s.t].map((c,i)=>`<span style="--k:${i}">${c==' '?'&nbsp;':esc(c)}</span>`).join('');
  q('h2').textContent=s.t;q('p').textContent=s.a;q('.art').style.setProperty('--c',s.c)};
const go0=go;
go=v=>{shut();if(calm()||v==view)return go0(v);
  $('#view').animate({opacity:0,filter:'blur(10px)',scale:.96},{duration:170,fill:'forwards'}).onfinish=e=>{go0(v);e.target.cancel()}};
$('#view').addEventListener('click',e=>{
  const b=e.target.closest('[data-i]'),a=b?.querySelector('.art');if(!a||calm())return;
  const box=r=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  const from=box(a.getBoundingClientRect()),to=box($('#mini').getBoundingClientRect());
  const c=el('span',{className:'art fly'});c.style.setProperty('--c',tracks[b.dataset.i].c);
  c.animate([{...from,borderRadius:'19px'},{...to,borderRadius:'50%',rotate:'360deg'}],{duration:700,easing:'cubic-bezier(.65,0,.2,1)',fill:'forwards'}).onfinish=()=>c.remove();
},true);
$('#view').addEventListener('pointermove',e=>{const c=e.target.closest('.card');if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--px',e.clientX-r.left+'px');c.style.setProperty('--py',e.clientY-r.top+'px')});
addEventListener('pointerdown',e=>{if(calm()||!e.target.closest('button,.row'))return;const r=el('i',{className:'rip'});r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';setTimeout(()=>r.remove(),600)});
$('#like').addEventListener('click',()=>{if(calm()||!$('#like').classList.contains('act'))return;const r=$('#like').getBoundingClientRect();
  for(let i=0;i<14;i++){const d=el('i',{className:'dot'});d.style.left=r.left+r.width/2+'px';d.style.top=r.top+r.height/2+'px';
    d.animate({translate:`${Math.cos(i*.45)*60}px ${Math.sin(i*.45)*60}px`,scale:0},{duration:700,easing:'ease-out',fill:'forwards'}).onfinish=()=>d.remove()}});
const P=Array.from({length:80},()=>({x:Math.random(),y:Math.random(),r:Math.random()*1.5+.3}));
const sx=st.getContext('2d'),fc=q('canvas'),fx=fc.getContext('2d');
(function motion(t){
  setTimeout(()=>requestAnimationFrame(motion),full.classList.contains('open')&&!calm()?33:1000);
  const w=st.clientWidth,h=st.clientHeight,bass=playing?(data[1]+data[2])/510:0;
  if(st.width!=w||st.height!=h){st.width=w;st.height=h}else sx.clearRect(0,0,w,h);
  if(calm())return;
  sx.fillStyle='#fff';
  for(const p of P){p.y=(p.y+1-(.0003+bass*.003)*p.r)%1;sx.globalAlpha=.1+p.r/5+bass*.25;sx.beginPath();sx.arc(p.x*w,p.y*h,p.r*(1+bass),0,7);sx.fill()}
  if(!full.classList.contains('open'))return;
  const d=q('.disc'),cx=d.offsetLeft+d.offsetWidth/2,cy=d.offsetTop+d.offsetHeight/2,R=d.offsetWidth/2+10;
  fc.width=fc.clientWidth;fc.height=fc.clientHeight;fx.strokeStyle='#fff';fx.lineWidth=2;
  for(let i=0;i<96;i++){const a=i*Math.PI/48+t/6000,v=playing?data[i<48?i:95-i]/255:.1+.08*Math.sin(t/300+i/3),R2=R+3+v*42,c=Math.cos(a),s=Math.sin(a);
    fx.globalAlpha=.25+v*.75;fx.beginPath();fx.moveTo(cx+c*R,cy+s*R);fx.lineTo(cx+c*R2,cy+s*R2);fx.stroke()}
})(0);

const I={'Menu 2':'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z','Menu 3':'M4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z',home:'M3 11l9-8 9 8v10h-6v-6H9v6H3z',search:'M10 3a7 7 0 105 12l5 6 2-2-6-5a7 7 0 00-6-11zm0 3a4 4 0 110 8 4 4 0 010-8z',playlist:'M3 5h13v3H3zm0 6h13v3H3zm0 6h9v3H3zm15-6l5 4-5 4z',recap:'M4 12h4v9H4zm6-9h4v18h-4zm6 5h4v13h-4z',settings:'M3 6h10V3h4v3h4v3h-4v3h-4V9H3zm0 9h4v-3h4v3h10v3H11v3H7v-3H3z'};
const nav=$('#nav'),app=$('.app');
nav.querySelector('[data-v=home]').insertAdjacentHTML('afterend','<button data-v="search">Search</button>');
nav.querySelectorAll('[data-v]').forEach(b=>{const n=b.textContent;b.innerHTML=icon(I[b.dataset.v])+`<span>${n}</span>`;b.title=n;b.setAttribute('aria-label',n)});
const fold=el('button',{id:'fold'},nav);
function setFold(){app.classList.toggle('navtop',!!S.navTop);app.classList.toggle('fold',!!S.fold&&!S.navTop);fold.innerHTML=icon(S.fold?'M8 4l9 8-9 8z':'M16 4v16l-9-8z')+'<span>Collapse</span>';fold.setAttribute('aria-label',S.fold?'Expand sidebar':'Collapse sidebar');fold.setAttribute('aria-expanded',!S.fold);setTimeout(pill,320)}
nav.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b==fold){S.fold=!S.fold;save();setFold()}else go(b.dataset.v)};

const theme=()=>{body.classList.remove('purple','silver');if(S.theme)body.classList.add(S.theme)};
let query='',hits=[];
function results(){
  const k=query.trim().toLowerCase();
  $('#res').innerHTML=[...new Set([...hits,...tracks.keys()])].map(i=>{const s=tracks[i];return hits.includes(i)||(s.t+' '+s.a).toLowerCase().includes(k)?item(s,i,'row'):''}).join('')||'<p>No songs match. Try a title or artist.</p>';
  ui();
}
const r0=render;
render=()=>{
  nav.querySelectorAll('[data-v]').forEach(b=>b.toggleAttribute('aria-current',b.dataset.v==view));
  if(view=='search'){
    $('#view').innerHTML='<input id="q" class="wide" type="search" placeholder="Search songs or artists" aria-label="Search" list="sug"><datalist id="sug"></datalist><p id="qs" class="wide" role="status"></p><div id="res" class="wide"></div>';
    const q=$('#q');q.value=query;$('#sug').innerHTML=[...new Set([...(S.searches||[]),...tracks.flatMap(s=>[s.t,s.a])])].map(x=>`<option value="${esc(x)}">`).join('');
    q.onchange=()=>{const x=q.value.trim();if(x){S.searches=[x,...(S.searches||[]).filter(y=>y!=x)].slice(0,5);save()}};q.oninput=()=>{query=q.value;hits=[];results();searchOnline()};results();q.focus();searchOnline();return;
  }
  r0();
  if(view=='settings'){
    $('#view').insertAdjacentHTML('beforeend','<label class="row wide">Theme <select id="theme"><option value="">Monochrome</option><option value="purple">Legacy purple</option><option value="silver">Soft silver</option></select></label><label class="row wide">Menu position <select id="navpos"><option value="">Side</option><option value="top">Top</option></select></label><p class="wide">Keys: Space play or pause · ← → seek 5 seconds · Shift + ← → change song · ↑ ↓ volume · M mute · S shuffle · R repeat · L like · Q queue · / search</p>');
    const t=$('#theme');t.value=S.theme||'';t.onchange=()=>{S.theme=t.value;save();theme()};
    const p=$('#navpos');p.value=S.navTop?'top':'';p.onchange=()=>{S.navTop=p.value=='top';save();setFold();pill()};
  }
};

let queue=[];
const panel=el('aside',{id:'queue',hidden:true},main),qbtn=el('button',{id:'qbtn',textContent:'Queue'},$('.side'));
panel.setAttribute('aria-label','Queue');
function drawQueue(){
  const line=(i,attr,sign,word)=>`<div><span>${esc(tracks[i].t)}</span><button ${attr} aria-label="${word} ${esc(tracks[i].t)}">${sign}</button></div>`;
  const next=shuffle||!tracks.length?[]:[1,2,3].map(d=>(Math.max(cur,-1)+d)%tracks.length);
  panel.innerHTML='<div><b>Your queue</b><button data-close aria-label="Close queue">✕</button></div>'+(queue.map((i,n)=>line(i,`data-rm="${n}"`,'−','Remove')).join('')||'<p>Nothing queued. Add a song below.</p>')+
  (next.length?'<p><b>Then</b><br>'+next.map(i=>esc(tracks[i].t)).join('<br>')+'</p>':'')+'<b>Add songs</b>'+tracks.map((s,i)=>line(i,`data-add="${i}"`,'+','Add')).join('');
}
const toggleQueue=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)drawQueue()};
qbtn.onclick=toggleQueue;
panel.onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset,top=panel.scrollTop;if('close'in d)return toggleQueue();if(d.add)queue.push(+d.add);else queue.splice(+d.rm,1);drawQueue();panel.scrollTop=top};
const skip0=skip;
skip=d=>{if(d>0&&queue.length)play(queue.shift());else skip0(d);if(!panel.hidden)drawQueue()};

function seekBy(n){const s=tracks[cur];if(!s?.dur)return;seek.value=Math.max(0,Math.min(pos()+n,s.dur-.5))/s.dur*1000;seek.oninput()}
function volume(v){const i=$('#vol');i.value=v;i.oninput({target:i})}
let muted=0;
onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea'))return;
  const k=e.code;
  if(k=='Space'){if(e.target.closest('button'))return;toggle()}
  else if(k=='ArrowRight')e.shiftKey?skip(1):seekBy(5);
  else if(k=='ArrowLeft')e.shiftKey?skip(-1):seekBy(-5);
  else if(k=='ArrowUp')volume(+$('#vol').value+5);
  else if(k=='ArrowDown')volume($('#vol').value-5);
  else if(k=='KeyM'){$('#mute').click()}
  else if(k=='KeyS')$('#shuf').click();
  else if(k=='KeyR')$('#rep').click();
  else if(k=='KeyL')$('#like').click();
  else if(k=='KeyQ')toggleQueue();
  else if(e.key=='/')go('search');
  else if(k=='Escape'){panel.hidden=true;return}
  else return;
  e.preventDefault();
};
theme();setFold();render();

S.lists||=[];S.recent||=[];
let openList=-1,arm=-1,sort='',adding=false;
// Opening the Playlist page from the menu always starts at the cards.
nav.addEventListener('click',e=>{if(e.target.closest('[data-v=playlist]')){openList=arm=-1;adding=false}},true);
const accent=()=>S.accent?body.style.setProperty('--accent',S.accent):body.style.removeProperty('--accent');
const play0=play;
play=async i=>{S.recent=[tracks[i].t,...S.recent.filter(t=>t!=tracks[i].t)].slice(0,5);await play0(i)};
const find=t=>tracks.findIndex(s=>s.t==t),head=t=>`<h2 class="sec">${t}</h2>`;
const rows=a=>a.map(i=>item(tracks[i],i,'row wide')).join('');
const res0=results;
results=()=>{res0();if(!sort)return;const box=$('#res');[...box.querySelectorAll('[data-i]')].sort((a,b)=>{const k=sort=='a'?'a':'t';return tracks[a.dataset.i][k].localeCompare(tracks[b.dataset.i][k])}).forEach(e=>box.append(e))};
const r1=render;
render=()=>{
  r1();const v=$('#view');
  if(view=='home'){
    const recent=S.recent.map(find).filter(i=>i>=0),fresh=tracks.map((s,i)=>i).filter(i=>!S.plays[tracks[i].t]).slice(0,3);
    v.insertAdjacentHTML('afterbegin',(recent.length?head('Recently played')+rows(recent.slice(0,3)):'')+(recent.length&&fresh.length?head('Not played yet')+rows(fresh):'')+head('All songs'));
  }
  if(view=='search'){
    $('#q').insertAdjacentHTML('afterend','<label class="wide">Sort by <select id="sort"><option value="">Best match</option><option value="t">Title</option><option value="a">Artist</option></select></label>');
    const s=$('#sort');s.value=sort;s.onchange=()=>{sort=s.value;results()};results();
  }
  if(view=='playlist'){
    const liked=openList==-2,l=liked?{n:'Liked songs',t:S.liked}:S.lists[openList];
    const name='<input id="pname" maxlength="40" placeholder="Playlist name" aria-label="Playlist name">';
    const cover=ids=>{const img=tracks[ids[0]]?.img;return img?` style="background-image:url('${esc(img)}')"`:''};
    const known=t=>t.map(find).filter(i=>i>=0);
    let h;
    if(!l){
      const card=(n,title,count,art)=>`<button class="plcard" data-open="${n}">${art}<b>${esc(title)}</b><small>${count} songs</small></button>`;
      h=head('Your playlists')+`<div class="wide line">${name}<button class="bt" data-act="new">Create playlist</button></div>`;
      h+='<div class="wide plgrid">'+card(-2,'Liked songs',known(S.liked).length,'<i class="liked">♥</i>')+S.lists.map((x,n)=>card(n,x.n,x.t.length,`<i${cover(known(x.t))}></i>`)).join('')+'</div>';
    }else{
      const ids=known(l.t),mins=Math.round(ids.reduce((n,i)=>n+(tracks[i].dur||0),0)/60);
      h='<div class="wide line"><button class="bt" data-act="back">‹ All playlists</button></div><div class="wide ytm"><div class="ytm-side">';
      h+=liked?'<i class="ytm-cover liked">♥</i>':`<i class="ytm-cover"${cover(ids)}></i>`;
      h+=`<h2>${esc(l.n)}</h2><p>Playlist · ${ids.length} songs · ${mins} min</p><div class="ytm-actions"><button class="bt main" data-act="playall">▶ Play</button><button class="bt" data-act="shuffleall">⇄ Shuffle</button></div>`;
      if(!liked)h+=`<div class="ytm-actions"><button class="bt" data-act="adding">${adding?'Done adding':'Add songs'}</button><button class="bt" data-act="del">${arm==openList?'Tap again to delete':'Delete'}</button></div><div class="ytm-actions">${name}<button class="bt" data-act="rename">Rename</button></div>`;
      h+='</div><div class="ytm-list">';
      if(adding&&!liked)h+='<div class="line">'+tracks.map((s,i)=>l.t.includes(s.t)?'':`<button class="bt" data-add="${i}">+ ${esc(s.t)}</button>`).join('')+'</div>';
      h+=ids.map(i=>`<div class="prow">${item(tracks[i],i,'row')}<span class="dur">${tracks[i].dur?fmt(tracks[i].dur):''}</span><button class="x sw" data-swap="${i}" title="Replace this song" aria-label="Replace this song">⇄</button><button class="x" data-rm="${i}" title="Remove" aria-label="Remove ${esc(tracks[i].t)}">×</button></div>`).join('')||`<p>${liked?'Tap ♡ on a song to add it here.':'This playlist is empty.'}</p>`;
      h+='</div></div>';
    }
    v.insertAdjacentHTML('beforeend',h);
  }
  if(view=='settings'){
    v.insertAdjacentHTML('beforeend',`<label class="row wide">Accent color <input type="color" id="acc" value="${S.accent||'#ffffff'}"></label><div class="wide"><button class="bt" data-act="plain">Reset accent color</button></div>`);
    $('#acc').oninput=e=>{S.accent=e.target.value;save();accent()};
  }
  ui();
};
$('#view').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.dataset.i)return;
  const d=b.dataset,l=openList==-2?{n:'Liked songs',t:S.liked}:S.lists[openList],name=$('#pname')?.value.trim();
  if(d.act!='del')arm=-1;
  if(d.open){openList=+d.open;adding=false}
  else if(d.act=='back'){openList=-1;adding=false}
  else if(d.act=='adding')adding=!adding;
  else if(d.add)l.t.push(tracks[d.add].t);
  else if(d.rm){const keep=l.t.filter(t=>t!=tracks[d.rm].t);if(openList==-2)S.liked=keep;else l.t=keep}
  else if(d.act=='new'){if(!name)return $('#pname').focus();openList=S.lists.push({n:name,t:[]})-1;adding=true}
  else if(d.act=='rename'){if(!name)return $('#pname').focus();l.n=name}
  else if(d.act=='del'){if(arm!=openList)arm=openList;else{S.lists.splice(openList,1);openList=arm=-1}}
  else if(d.act=='playall'||d.act=='shuffleall'){const a=l.t.map(find).filter(i=>i>=0);if(d.act=='shuffleall')a.sort(()=>Math.random()-.5);if(a.length){queue=a.slice(1);play(a[0]);if(!panel.hidden)drawQueue()}return}
  else if(d.act=='plain'){delete S.accent;accent()}
  else return;
  const sc=$('#scroll'),top=sc.scrollTop;save();render();sc.scrollTop=d.open||d.act=='back'?0:top;
});
const artist=q('p');artist.tabIndex=0;artist.setAttribute('role','button');artist.title='Show songs by this artist';artist.style.cssText='cursor:pointer;text-decoration:underline;position:relative;z-index:1';
artist.onclick=()=>{query=tracks[cur].a;shut();go('search')};
artist.onkeydown=e=>{if(e.key=='Enter')artist.onclick()};
accent();render();

const LEG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAADAFBMVEUzBEkZAS8kAjpICVf8x+f95+f3uONtFW4AAAD91+ZVCmX+9vHupty1R7fol9fyrOFoC3CUJovFVsKKGo2pKYuIGnZZEmWvOq94FIOOInroOJi6U7jKFX3mitO0E3hWEVv2WKzySKOTCnH3ZbOpKqXRGoHWJonuttqqDHPRZseuNZCSNpJvJXfJVrTMCXfYh8vVeMzSl8jwd83Xps2PRpGwaKu+UsDJSrJjEV3PZbOxd63jKY7ON5XtQp0LADMAAFV4J4PwxtzJSsLracoWACzNeLcWACyuRpcVACtvNXeRVpTDOrPMh7tZJWlnCVu2hbPvdrkVACycOaLLRJrbs9H60d69TMCsWJwVACwYAC56SISSZJfJlbz4meTkWsruhL76iOJ4OoRvRXo0A0yeJKCINXycRKGqInwtBEedZqIsADAvAEc0A001A06cXKG4lLgiATkjAjdVAFWnHYQ6EFD9feELAB4AAH8jATY6B1KKDYGvYJzCU5/hHIj1PKAgADkgATksA0Q6IE9BBVpGJVpLMFtaPWltUnt2V4CCFV6pcp8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACcyTZDAAABAHRSTlP+/v7+/////wD//v///////////////////////////////////////////////////////////////////w0D/////0z/z/9y////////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';
const LOGO='data:image/png;base64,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';
el('link',{rel:'icon',href:LOGO},document.head);el('link',{rel:'apple-touch-icon',href:LOGO},document.head);
nav.querySelector('[data-v]').insertAdjacentHTML('beforebegin',`<div id="brand"><img src="${LOGO}" alt=""><span>Tsukine</span></div>`);

async function cover(s){
  let url=LOGO;
  try{
    const h=new Uint8Array(await s.file.slice(0,10).arrayBuffer());
    const num=(a,i,bits)=>a.slice(i,i+4).reduce((n,x)=>n*2**bits+x,0);
    if(String.fromCharCode(...h.slice(0,3))=='ID3'&&(h[3]==3||h[3]==4)){
      const d=new Uint8Array(await s.file.slice(10,10+num(h,6,7)).arrayBuffer());
      for(let i=0;i+10<d.length&&d[i];){
        const id=String.fromCharCode(...d.slice(i,i+4)),n=num(d,i+4,h[3]==4?7:8);
        if(id=='APIC'){
          const a=d.slice(i+10,i+10+n),m=a.indexOf(0,1),type=String.fromCharCode(...a.slice(1,m));
          let j=m+2;
          if(a[0]==1||a[0]==2){while(j+1<a.length&&(a[j]||a[j+1]))j+=2;j+=2}else j=a.indexOf(0,j)+1;
          url=URL.createObjectURL(new Blob([a.slice(j)],{type}));break;
        }
        i+=10+n;
      }
    }
  }catch{}
  s.img=url;ui();
}
function paint(){
  const set=(e,s)=>{if(e)e.style.backgroundImage=s?.img?`url("${s.img==LOGO&&S.legacy?LEG:s.img}")`:''};
  document.querySelectorAll('[data-i] .art').forEach(e=>set(e,tracks[e.closest('[data-i]').dataset.i]));
  set($('#mini'),tracks[cur]);set(q('.art'),tracks[cur]);
  if('mediaSession'in navigator&&tracks[cur]){const s=tracks[cur];navigator.mediaSession.metadata=new MediaMetadata({title:s.t,artist:s.a,artwork:[{src:s.img&&s.img!=LOGO?s.img:S.legacy?LEG:LOGO}]})}
}
const ui0=ui;ui=()=>{ui0();paint()};
const add0=$('#file').onchange;
$('#file').onchange=e=>{const files=[...e.target.files],n=tracks.length;add0(e);files.forEach((_,k)=>cover(tracks[n+k]))};
ui();pill();

function logo(){
  const u=S.legacy?LEG:LOGO;$('#brand img').src=u;
  document.querySelectorAll('link[rel$=icon]').forEach(l=>l.href=u);
}
function clean(d){
  const strs=a=>Array.isArray(a)?a.filter(x=>typeof x=='string'):[];
  return{liked:strs(d.liked),recent:strs(d.recent),secs:+d.secs||0,
    plays:Object.fromEntries(Object.entries(d.plays||{}).map(([k,v])=>[k,+v||0])),
    searches:strs(d.searches),lists:(Array.isArray(d.lists)?d.lists:[]).map(l=>({n:String(l?.n||'Playlist'),t:strs(l?.t)})),
    theme:['purple','silver'].includes(d.theme)?d.theme:'',
    accent:/^#[0-9a-f]{6}$/i.test(d.accent)?d.accent:'',
    vol:Math.min(100,Math.max(0,+(d.vol??60)||0)),still:!!d.still,noglow:!!d.noglow,fold:!!d.fold,navTop:!!d.navTop,legacy:!!d.legacy};
}
const r2=render;
render=()=>{
  r2();if(view!='settings')return;
  $('#view').insertAdjacentHTML('beforeend',`<label class="row wide"><input type="checkbox" id="legacy"${S.legacy?' checked':''}>Legacy logo</label>`+head('Backup')+'<div class="wide line"><button class="bt" id="exp">Export settings</button><button class="bt" id="imp">Import settings</button><input type="file" id="impf" accept=".json,application/json" hidden></div><p class="wide" id="msg" role="status">A backup holds your settings, likes, playlists and listening history, not your music files. Importing replaces what’s here.</p>');
  $('#legacy').onchange=e=>{e.stopPropagation();S.legacy=e.target.checked;save();logo();ui()};
  $('#exp').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));el('a',{href:u,download:'tsukine-backup.json'}).click();body.lastChild.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)};
  $('#imp').onclick=()=>$('#impf').click();
  $('#impf').onchange=async e=>{e.stopPropagation();
    try{const d=JSON.parse(await e.target.files[0].text());if(!Array.isArray(d.liked))throw 0;
      Object.assign(S,clean(d));openList=arm=-1;$('#vol').oninput({target:Object.assign($('#vol'),{value:S.vol})});save();theme();accent();logo();setFold();body.classList.toggle('still',S.still);body.classList.toggle('noglow',S.noglow);render();$('#msg').textContent='Backup imported.'}
    catch{$('#msg').textContent='That file isn’t a Tsukine backup. Choose a tsukine-backup.json file.'}
  };
};
logo();render();
if('mediaSession'in navigator)for(const[a,f]of[['play',()=>{if(!playing)toggle()}],['pause',()=>{if(playing)pause()}],['previoustrack',()=>skip(-1)],['nexttrack',()=>skip(1)]])navigator.mediaSession.setActionHandler(a,f);