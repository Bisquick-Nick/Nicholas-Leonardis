/* ZETA SHOOTER — touch — joystick, look zone, action buttons, screen button wiring.
   Part of the split project3 game (see project3.html).
   Load order: core → actions → input → touch → render. */
"use strict";

/* ============================== TOUCH CONTROLS ============================== */
const isTouchDevice=('ontouchstart' in window)||navigator.maxTouchPoints>0;
let touchMode='auto';
try{ const tm=localStorage.getItem('zeta.touchmode'); if(tm==='on'||tm==='off'||tm==='auto') touchMode=tm; }catch(e){}
function saveTouchMode(){ try{ localStorage.setItem('zeta.touchmode',touchMode); }catch(e){} }
function touchEnabled(){ return touchMode==='on'||(touchMode==='auto'&&isTouchDevice); }
const joyVec={f:0,s:0,mag:0};
let fireHold=false;

function setupTouch(){
  const joy=$('joy'), knob=joy.querySelector('.jknob');
  let jid=null;
  const joyRect=()=>joy.getBoundingClientRect();
  const joySet=(t)=>{
    const r=joyRect();
    let vx=t.clientX-(r.left+r.width/2), vy=t.clientY-(r.top+r.height/2);
    const rad=r.width/2, mag=Math.hypot(vx,vy);
    const m=Math.min(mag,rad);
    const nx=mag>0?vx/mag:0, ny=mag>0?vy/mag:0;
    knob.style.transform='translate('+(nx*m)+'px,'+(ny*m)+'px)';
    joyVec.f=-ny; joyVec.s=nx; joyVec.mag=m/rad;   // full push = sprint
  };
  const joyReset=()=>{
    knob.style.transform='translate(0,0)';
    joyVec.f=0; joyVec.s=0; joyVec.mag=0; jid=null;
  };
  joy.addEventListener('touchstart',e=>{ e.preventDefault();
    const t=e.changedTouches[0]; jid=t.identifier; joySet(t); },{passive:false});
  joy.addEventListener('touchmove',e=>{ e.preventDefault();
    for(const t of e.changedTouches) if(t.identifier===jid) joySet(t); },{passive:false});
  const joyEnd=(e)=>{ for(const t of e.changedTouches) if(t.identifier===jid) joyReset(); };
  joy.addEventListener('touchend',joyEnd);
  joy.addEventListener('touchcancel',joyEnd);

  // Look zone: drag anywhere on the right side to turn.
  const look=$('look');
  let lid=null, llastX=0, llastY=0;
  look.addEventListener('touchstart',e=>{ e.preventDefault();
    const t=e.changedTouches[0]; lid=t.identifier; llastX=t.clientX; llastY=t.clientY; },{passive:false});
  look.addEventListener('touchmove',e=>{ e.preventDefault();
    for(const t of e.changedTouches) if(t.identifier===lid && state==='playing'){
      P.a+=(t.clientX-llastX)*0.006; llastX=t.clientX;
      P.pitch-=(t.clientY-llastY)*0.6; llastY=t.clientY;
      const cH=H*0.35; P.pitch=Math.max(-cH,Math.min(cH,P.pitch));
    } },{passive:false});
  const lookEnd=(e)=>{ for(const t of e.changedTouches) if(t.identifier===lid) lid=null; };
  look.addEventListener('touchend',lookEnd);
  look.addEventListener('touchcancel',lookEnd);

  // Action buttons (FIRE is hold-to-fire; also works with mouse for testing).
  const bindBtn=(id,down,up)=>{
    const el=$(id); if(!el) return;
    el.addEventListener('touchstart',e=>{ e.preventDefault(); if(down) down(); },{passive:false});
    el.addEventListener('mousedown',e=>{ e.preventDefault(); if(down) down(); });
    if(up) el.addEventListener('touchend',()=>up());
    if(up) el.addEventListener('touchcancel',()=>up());
    if(up) el.addEventListener('mouseup',()=>up());
    if(up) el.addEventListener('mouseleave',()=>up());
  };
  bindBtn('tFire', ()=>{ fireHold=true; }, ()=>{ fireHold=false; });
  bindBtn('tReload', ()=>startReload());
  bindBtn('tMelee', ()=>melee());
  bindBtn('tGren', ()=>throwGrenade());
  bindBtn('tWeap', ()=>cycleWeapon());
  bindBtn('tPause', ()=>togglePause());

  // Stop the canvas from generating scroll/zoom/click side effects on touch.
  cvs.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  document.addEventListener('contextmenu',e=>{ if(state==='playing') e.preventDefault(); });
}

function applyTouch(){
  const on=touchEnabled();
  $('touch').classList.toggle('hidden', !on);
  document.body.classList.toggle('touchon', on);
  $('tAuto').classList.toggle('tsel-on', touchMode==='auto');
  $('tOn').classList.toggle('tsel-on', touchMode==='on');
  $('tOff').classList.toggle('tsel-on', touchMode==='off');
}

$('startBtn').onclick=()=>startGame();
$('restartBtn').onclick=()=>startGame();
$('overMenuBtn').onclick=()=>toMenu();
$('resumeBtn').onclick=()=>togglePause();
$('pauseMenuBtn').onclick=()=>exitToMenu();
$('menuSettingsBtn').onclick=()=>openSettings();
$('pauseSettingsBtn').onclick=()=>openSettings();
$('bindReset').onclick=()=>{ binds=Object.assign({},DEFAULT_BINDS); saveBinds(); renderBindRows(); };
$('bindClose').onclick=()=>closeSettings();
