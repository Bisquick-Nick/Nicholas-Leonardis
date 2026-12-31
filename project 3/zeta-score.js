/* ZETA SHOOTER — score — top-10 local scoreboard (name entry on the death screen).
   Part of the split project3 game (see project3.html).
   Load order: core → actions → input → touch → score → render.
   Mobile and desktop keep SEPARATE boards (localStorage keys zeta.board.touch / zeta.board.mouse). */
"use strict";

const BOARD_MAX=10;

/* Which board does this device use? Touch/coarse-pointer devices get the mobile
   board; everything else gets the desktop board. */
function boardKey(){
  const touch = ('ontouchstart' in window) || (navigator.maxTouchPoints>0)
                || (window.matchMedia && matchMedia('(pointer:coarse)').matches);
  return touch ? 'zeta.board.touch' : 'zeta.board.mouse';
}

function loadBoard(){
  try{
    const raw=JSON.parse(localStorage.getItem(boardKey())||'[]');
    if(!Array.isArray(raw)) return [];
    return raw
      .filter(e=>e && typeof e.name==='string' && Number.isFinite(e.score))
      .map(e=>({ name:e.name.slice(0,12), score:e.score|0, wave:e.wave|0 }))
      .sort((a,b)=>b.score-a.score)
      .slice(0,BOARD_MAX);
  }catch(e){ return []; }
}

function saveBoard(list){
  try{ localStorage.setItem(boardKey(), JSON.stringify(list.slice(0,BOARD_MAX))); }catch(e){}
}

/* Insert a run into the board. Returns { rank, board } where rank is the 1-based
   position (or -1 if it didn't make the top 10). Same name keeps its BEST score. */
function submitScore(name, score, waveNum){
  name=(name||'').trim().slice(0,12) || 'ANON';
  let board=loadBoard();
  const prev=board.find(e=>e.name.toLowerCase()===name.toLowerCase());
  if(prev){
    if(score>prev.score){ prev.score=score|0; prev.wave=waveNum|0; }
  }else{
    board.push({ name, score:score|0, wave:waveNum|0 });
  }
  board.sort((a,b)=>b.score-a.score);
  board=board.slice(0,BOARD_MAX);
  saveBoard(board);
  const rank=board.findIndex(e=>e.name.toLowerCase()===name.toLowerCase())+1;
  return { rank: (rank>0?rank:-1), board };
}

/* ---------- death-screen UI ---------- */
let boardSubmitted=false;   // one submit per death screen; prevents double-entry

function renderBoardList(el, board, highlightName){
  el.innerHTML='';
  if(!board.length){
    const d=document.createElement('div');
    d.className='brow empty'; d.textContent='NO SCORES YET — BE FIRST';
    el.appendChild(d); return;
  }
  board.forEach((e,i)=>{
    const row=document.createElement('div');
    row.className='brow'+(highlightName && e.name.toLowerCase()===highlightName.toLowerCase()?' mine':'');
    const rk=document.createElement('span'); rk.className='brk'; rk.textContent=(i+1);
    const nm=document.createElement('span'); nm.className='bnm'; nm.textContent=e.name;
    const sc=document.createElement('span'); sc.className='bsc'; sc.textContent=''+e.score;
    const wv=document.createElement('span'); wv.className='bwv'; wv.textContent='W'+e.wave;
    row.appendChild(rk); row.appendChild(nm); row.appendChild(sc); row.appendChild(wv);
    el.appendChild(row);
  });
}

function onGameOver(){
  boardSubmitted=false;
  const kindEl=$('boardKind'), listEl=$('boardList'),
        nameEl=$('boardName'), saveEl=$('boardSave'), noteEl=$('boardNote');
  if(!listEl) return;

  // Label the board so players know which list they're looking at.
  if(kindEl) kindEl.textContent = boardKey()==='zeta.board.touch' ? 'MOBILE BOARD' : 'DESKTOP BOARD';
  renderBoardList(listEl, loadBoard(), null);
  if(noteEl) noteEl.textContent='';
  if(saveEl){ saveEl.disabled=false; saveEl.textContent='SAVE SCORE'; }
  if(nameEl){
    nameEl.value='';
    try{ nameEl.placeholder = boardKey()==='zeta.board.touch' ? 'YOUR NAME' : 'YOUR NAME (ENTER TO SAVE)'; }catch(e){}
  }
}

function doSaveScore(){
  if(boardSubmitted) return;
  const nameEl=$('boardName'), listEl=$('boardList'),
        saveEl=$('boardSave'), noteEl=$('boardNote');
  if(!nameEl) return;
  const res=submitScore(nameEl.value, P.score, wave);
  boardSubmitted=true;
  renderBoardList(listEl, res.board, nameEl.value.trim().slice(0,12)||'ANON');
  if(noteEl){
    noteEl.textContent = res.rank>0
      ? 'SAVED — RANK #'+res.rank
      : 'NOT TOP '+BOARD_MAX+' THIS TIME';
  }
  if(saveEl){ saveEl.disabled=true; saveEl.textContent='SAVED'; }
  SFX.pickup();
}

/* Wire up once the DOM is ready (script loads at the end of <body>). */
(function(){
  const saveEl=$('boardSave'), nameEl=$('boardName');
  if(saveEl) saveEl.addEventListener('click', doSaveScore);
  if(nameEl) nameEl.addEventListener('keydown', e=>{
    e.stopPropagation();               // don't let game key binds fire while typing
    if(e.key==='Enter'){ e.preventDefault(); doSaveScore(); }
  });
})();