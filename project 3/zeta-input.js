/* ZETA SHOOTER — input — keyboard/mouse listeners + custom key binds (settings).
   Part of the split project3 game (see project3.html).
   Load order: core → actions → input → touch → render. */
"use strict";

/* ============================== KEY BINDS ============================== */
const DEFAULT_BINDS={
  forward:'KeyW', back:'KeyS', left:'KeyA', right:'KeyD',
  sprint:'ShiftLeft', reload:'KeyR', melee:'KeyF', grenade:'KeyG', swap:'KeyE',
  weapon1:'Digit1', weapon2:'Digit2', weapon3:'Digit3', pause:'KeyP'
};
let binds=Object.assign({},DEFAULT_BINDS);
try{ const s=JSON.parse(localStorage.getItem('zeta.binds')); if(s) Object.assign(binds,s); }catch(e){}
function saveBinds(){ try{ localStorage.setItem('zeta.binds', JSON.stringify(binds)); }catch(e){} }

function keyName(code){
  if(!code) return '—';
  const M2={ ShiftLeft:'L‑SHIFT', ShiftRight:'R‑SHIFT', ControlLeft:'L‑CTRL', ControlRight:'R‑CTRL',
    AltLeft:'L‑ALT', AltRight:'R‑ALT', ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→',
    Space:'SPACE', Enter:'ENTER', Escape:'ESC', Backspace:'BKSP', Delete:'DEL', Tab:'TAB', CapsLock:'CAPS' };
  if(M2[code]) return M2[code];
  if(/^Digit([1-9])$/.test(code)) return code.slice(5);
  if(/^Numpad([0-9])$/.test(code)) return 'NUM '+code.slice(6);
  if(/^Key([A-Z])$/.test(code)) return code.slice(3);
  if(/^F([1-9]|1[0-2])$/.test(code)) return code;
  return code.toUpperCase();
}

const BIND_ROWS=[
  ['forward','Move forward'],['back','Move back'],['left','Strafe left'],['right','Strafe right'],
  ['sprint','Sprint'],['reload','Reload'],['melee','Melee'],['grenade','Throw grenade'],
  ['weapon1','Weapon 1 · Slot 1'],['weapon2','Weapon 2 · Slot 2'],['weapon3','Weapon 3 · Slot 3'],['swap','Grab / swap floor weapon (stand over a crate)'],['pause','Pause']
];
let bindsListener=null, settingsReturn='menu';
function settingsOpen(){ return !$('settings').classList.contains('hidden'); }
function renderBindRows(){
  const c=$('bindRows'); c.innerHTML='';
  for(const [act,label] of BIND_ROWS){
    const l=document.createElement('span'); l.className='bl2'; l.textContent=label;
    const b=document.createElement('button'); b.className='bk'; b.dataset.act=act;
    b.textContent = bindsListener===act ? 'PRESS A KEY' : keyName(binds[act]);
    b.onclick=()=>{ bindsListener=act; renderBindRows(); };
    c.appendChild(l); c.appendChild(b);
  }
}
function openSettings(){
  settingsReturn = (state==='playing') ? 'paused' : state;
  if(state==='playing') setState('paused');
  bindsListener=null; renderBindRows();
  $('settings').classList.remove('hidden');
}
function closeSettings(){
  $('settings').classList.add('hidden'); bindsListener=null;
  setState(settingsReturn==='menu' ? 'menu' : 'paused');
}
function captureBind(e){
  const code=e.code; if(code==='Escape'){ bindsListener=null; renderBindRows(); return; }
  binds[bindsListener]=code; saveBinds(); bindsListener=null; renderBindRows();
}

/* ============================== INPUT ============================== */
const keys={};
function gameKey(code){ return binds[code]!==undefined; }
addEventListener('keydown',e=>{
  // Typing a scoreboard name (or any text field) must not trigger game binds.
  const tag=e.target&&e.target.tagName;
  if(tag==='INPUT'||tag==='TEXTAREA') return;
  if(bindsListener){ captureBind(e); e.preventDefault(); return; }
  if(settingsOpen()){ if(e.code==='Escape'){ closeSettings(); } e.preventDefault(); return; }
  keys[e.code]=true;
  if(e.code==='Space') e.preventDefault();
  if(e.code===binds.reload) startReload();
  if(e.code===binds.melee) melee();
  if(e.code===binds.grenade) throwGrenade();
  if(e.code===binds.weapon1 && P.ownedOrder[0]) selectWeapon(P.ownedOrder[0]);
  if(e.code===binds.weapon2 && P.ownedOrder[1]) selectWeapon(P.ownedOrder[1]);
  if(e.code===binds.weapon3 && P.ownedOrder[2]) selectWeapon(P.ownedOrder[2]);
  if(e.code===binds.swap) tradeWeapon();
  if(e.code===binds.pause) togglePause();
  if(e.code==='Escape' && state==='playing') togglePause();
  if(state==='menu' && (e.code==='Enter'||e.code==='Space')) startGame();
  if(state==='over' && (e.code==='Enter'||e.code==='Space')) startGame();
});
addEventListener('keyup',e=>{ keys[e.code]=false; });

function tryLock(){ try{ const r=(cvs.requestPointerLock && cvs.requestPointerLock()); if(r && r.catch) r.catch(()=>{}); }catch(e){} }
addEventListener('mousemove',e=>{
  if(state!=='playing') return;
  if(document.pointerLockElement===cvs){
    P.a+=e.movementX*0.0022;
    P.pitch-=e.movementY*0.6;
    const cH=H*0.35; P.pitch=Math.max(-cH,Math.min(cH,P.pitch));
  }
});
addEventListener('mousedown',e=>{
  if(e.button!==0) return;
  if(settingsOpen()) return;
  if(state==='playing'){ tryLock(); shoot(); }
});
cvs.addEventListener('click',()=>{ if(state==='playing' && !settingsOpen()) tryLock(); });
addEventListener('mouseup',e=>{ if(e.button===0) mouseDown=false; });
addEventListener('mousedown',e=>{ if(e.button===0) mouseDown=true; });
addEventListener('wheel',e=>{ if(state!=='playing'||settingsOpen()) return; if(!e.deltaY) return; e.preventDefault(); cycleWeapon(e.deltaY>0?1:-1); },{passive:false});
