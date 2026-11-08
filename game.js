const FILES='abcdefgh';
const ICONS={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const NAMES={q:'REINA',r:'TORRE',b:'ALFIL',n:'CABALLO'};
const $=id=>document.getElementById(id);
const boardEl=$('board'), toastEl=$('toast');
let game, selected=null, selectionMoves=[], phaseArmed=false, pendingPromotion=null, aiThinking=false, soundOn=false, toastTimer;
let audioContext=null;
function initialGame(){return {board:[['r','n','b','q','k','b','n','r'],['p','p','p','p','p','p','p','p'],[null,null,null,null,null,null,null,null],[null,null,null,null,null,null,null,null],[null,null,null,null,null,null,null,null],[null,null,null,null,null,null,null,null],['P','P','P','P','P','P','P','P'],['R','N','B','Q','K','B','N','R']],turn:'w',rights:{wK:true,wQ:true,bK:true,bQ:true},ep:null,halfmove:0,fullmove:1,energy:{w:2,b:2},phaseUsed:{w:false,b:false},logs:[],lastMove:null,over:false,result:null};}
const inside=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const colorOf=p=>!p?null:(p===p.toUpperCase()?'w':'b');
const typeOf=p=>p?.toLowerCase();
const enemy=c=>c==='w'?'b':'w';
const cloneBoard=b=>b.map(row=>row.slice());
function cloneModel(m){return {...m,board:cloneBoard(m.board),rights:{...m.rights},ep:m.ep?m.ep.slice():null,energy:{...m.energy},phaseUsed:{...m.phaseUsed},logs:m.logs.slice(),lastMove:m.lastMove?{...m.lastMove,from:m.lastMove.from.slice(),to:m.lastMove.to.slice()}:null};}
function isAttacked(board,r,c,by){
  const pawnRow=r+(by==='w'?1:-1), pawn=by==='w'?'P':'p';
  for(const dc of [-1,1])if(inside(pawnRow,c+dc)&&board[pawnRow][c+dc]===pawn)return true;
  const knight=by==='w'?'N':'n';
  for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]])if(inside(r+dr,c+dc)&&board[r+dr][c+dc]===knight)return true;
  const king=by==='w'?'K':'k';
  for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if((dr||dc)&&inside(r+dr,c+dc)&&board[r+dr][c+dc]===king)return true;
  for(const [dr,dc,types] of [[-1,0,'rq'],[1,0,'rq'],[0,-1,'rq'],[0,1,'rq'],[-1,-1,'bq'],[-1,1,'bq'],[1,-1,'bq'],[1,1,'bq']]){
    let rr=r+dr,cc=c+dc;while(inside(rr,cc)){const p=board[rr][cc];if(p){if(colorOf(p)===by&&types.includes(typeOf(p)))return true;break;}rr+=dr;cc+=dc;}
  }return false;
}
function kingPosition(board,color){const king=color==='w'?'K':'k';for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]===king)return [r,c];return null;}
function inCheck(model,color){const k=kingPosition(model.board,color);return k?isAttacked(model.board,k[0],k[1],enemy(color)):false;}
function pseudoMoves(model,color){
  const b=model.board,out=[],pawnDir=color==='w'?-1:1,start=color==='w'?6:1,last=color==='w'?0:7;
  const add=(from,to,extra={})=>out.push({from:from.slice(),to:to.slice(),...extra});
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const p=b[r][c];if(!p||colorOf(p)!==color)continue;const t=typeOf(p),from=[r,c];
    if(t==='p'){
      const nr=r+pawnDir;
      if(inside(nr,c)&&!b[nr][c]){if(nr===last)for(const promotion of ['q','r','b','n'])add(from,[nr,c],{promotion});else add(from,[nr,c]);if(r===start&&!b[nr+pawnDir][c])add(from,[nr+pawnDir,c]);}
      for(const dc of [-1,1]){const rr=r+pawnDir,cc=c+dc;if(!inside(rr,cc))continue;if((b[rr][cc]&&colorOf(b[rr][cc])!==color&&typeOf(b[rr][cc])!=='k')||(model.ep&&model.ep[0]===rr&&model.ep[1]===cc)){const ep=!b[rr][cc];if(rr===last)for(const promotion of ['q','r','b','n'])add(from,[rr,cc],{promotion,ep});else add(from,[rr,cc],ep?{ep:true}:{});}}
    }else if(t==='n'){
      for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){const rr=r+dr,cc=c+dc;if(inside(rr,cc)&&colorOf(b[rr][cc])!==color&&typeOf(b[rr][cc])!=='k')add(from,[rr,cc]);}
    }else if(t==='k'){
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!(dr||dc))continue;const rr=r+dr,cc=c+dc;if(inside(rr,cc)&&colorOf(b[rr][cc])!==color&&typeOf(b[rr][cc])!=='k')add(from,[rr,cc]);}
      const home=color==='w'?7:0,rook=color==='w'?'R':'r',right=color==='w'?'w':'b';
      if(r===home&&c===4&&!isAttacked(b,home,4,enemy(color))){
        if(model.rights[right+'K']&&b[home][7]===rook&&!b[home][5]&&!b[home][6]&&!isAttacked(b,home,5,enemy(color))&&!isAttacked(b,home,6,enemy(color)))add(from,[home,6],{castle:'K'});
        if(model.rights[right+'Q']&&b[home][0]===rook&&!b[home][1]&&!b[home][2]&&!b[home][3]&&!isAttacked(b,home,3,enemy(color))&&!isAttacked(b,home,2,enemy(color)))add(from,[home,2],{castle:'Q'});
      }
    }else{
      const dirs=t==='b'?[[-1,-1],[-1,1],[1,-1],[1,1]]:t==='r'?[[-1,0],[1,0],[0,-1],[0,1]]:[[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
      for(const [dr,dc] of dirs){let rr=r+dr,cc=c+dc;while(inside(rr,cc)){if(!b[rr][cc])add(from,[rr,cc]);else{if(colorOf(b[rr][cc])!==color&&typeOf(b[rr][cc])!=='k')add(from,[rr,cc]);break;}rr+=dr;cc+=dc;}}
    }
  }return out;
}
function rawApply(model,move,color){
  const n=cloneModel(model),b=n.board,[fr,fc]=move.from,[tr,tc]=move.to,p=b[fr][fc];
  const captured=move.ep?b[tr+(color==='w'?1:-1)][tc]:b[tr][tc];
  b[fr][fc]=null;if(move.ep)b[tr+(color==='w'?1:-1)][tc]=null;
  b[tr][tc]=move.promotion?(color==='w'?move.promotion.toUpperCase():move.promotion):p;
  if(move.castle){const row=color==='w'?7:0;if(move.castle==='K'){b[row][5]=b[row][7];b[row][7]=null;}else{b[row][3]=b[row][0];b[row][0]=null;}}
  const tag=color==='w'?'w':'b';
  if(typeOf(p)==='k'){n.rights[tag+'K']=false;n.rights[tag+'Q']=false;}
  if(typeOf(p)==='r'){if(fr===7&&fc===0)n.rights.wQ=false;if(fr===7&&fc===7)n.rights.wK=false;if(fr===0&&fc===0)n.rights.bQ=false;if(fr===0&&fc===7)n.rights.bK=false;}
  if(captured&&typeOf(captured)==='r'){if(tr===7&&tc===0)n.rights.wQ=false;if(tr===7&&tc===7)n.rights.wK=false;if(tr===0&&tc===0)n.rights.bQ=false;if(tr===0&&tc===7)n.rights.bK=false;}
  n.ep=null;if(typeOf(p)==='p'&&Math.abs(tr-fr)===2)n.ep=[(tr+fr)/2,fc];
  n.halfmove=typeOf(p)==='p'||captured?0:n.halfmove+1;if(color==='b')n.fullmove++;
  n.turn=enemy(color);n.energy[n.turn]=Math.min(5,n.energy[n.turn]+1);if(captured)n.energy[color]=Math.min(5,n.energy[color]+1);
  return {model:n,captured,piece:p};
}
function legalMoves(model,color=model.turn){
  const out=[];for(const m of pseudoMoves(model,color)){const {model:n}=rawApply(model,m,color);if(!inCheck(n,color))out.push(m);}return out;
}
function phaseMoves(model,color=model.turn,from=null){
  if(model.phaseUsed[color]||model.energy[color]<3)return[];const out=[],b=model.board;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=b[r][c];if(!p||colorOf(p)!==color||(from&&(from[0]!==r||from[1]!==c)))continue;
    for(let rr=Math.max(0,r-2);rr<=Math.min(7,r+2);rr++)for(let cc=Math.max(0,c-2);cc<=Math.min(7,c+2);cc++){
      if((r===rr&&c===cc)||b[rr][cc])continue;const m={from:[r,c],to:[rr,cc],phase:true};
      if(typeOf(p)==='p'&&(rr===0||rr===7)){m.promotion='q';}
      const n=cloneModel(model);n.board[r][c]=null;n.board[rr][cc]=m.promotion?(color==='w'?'Q':'q'):p;
      const tag=color==='w'?'w':'b';if(typeOf(p)==='k'){n.rights[tag+'K']=false;n.rights[tag+'Q']=false;}if(typeOf(p)==='r'){if(r===7&&c===0)n.rights.wQ=false;if(r===7&&c===7)n.rights.wK=false;if(r===0&&c===0)n.rights.bQ=false;if(r===0&&c===7)n.rights.bK=false;}
      n.ep=null;n.halfmove=typeOf(p)==='p'?0:n.halfmove+1;n.turn=enemy(color);n.phaseUsed[color]=true;n.energy[color]-=3;n.energy[n.turn]=Math.min(5,n.energy[n.turn]+1);
      if(!inCheck(n,color))out.push(m);
    }
  }return out;
}
function transition(model,move,color=model.turn){
  if(move.phase){const n=cloneModel(model),[fr,fc]=move.from,[tr,tc]=move.to,p=n.board[fr][fc];n.board[fr][fc]=null;n.board[tr][tc]=move.promotion?(color==='w'?'Q':'q'):p;
    const tag=color==='w'?'w':'b';if(typeOf(p)==='k'){n.rights[tag+'K']=false;n.rights[tag+'Q']=false;}if(typeOf(p)==='r'){if(fr===7&&fc===0)n.rights.wQ=false;if(fr===7&&fc===7)n.rights.wK=false;if(fr===0&&fc===0)n.rights.bQ=false;if(fr===0&&fc===7)n.rights.bK=false;}
    n.ep=null;n.halfmove=typeOf(p)==='p'?0:n.halfmove+1;if(color==='b')n.fullmove++;n.turn=enemy(color);n.phaseUsed[color]=true;n.energy[color]-=3;n.energy[n.turn]=Math.min(5,n.energy[n.turn]+1);return {model:n,captured:null,piece:p};
  }return rawApply(model,move,color);
}

const coord=([r,c])=>FILES[c]+(8-r);
function render(){
  const moves=selectionMoves;
  boardEl.innerHTML='';const checked=inCheck(game,game.turn)?kingPosition(game.board,game.turn):null;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const square=document.createElement('button');square.type='button';square.className='square '+((r+c)%2?'dark':'light');square.setAttribute('role','gridcell');square.dataset.r=r;square.dataset.c=c;
    const pos=[r,c],piece=game.board[r][c],target=moves.filter(m=>m.to[0]===r&&m.to[1]===c);
    if(game.lastMove&&([game.lastMove.from,game.lastMove.to].some(p=>p[0]===r&&p[1]===c)))square.classList.add('last-move');
    if(selected&&selected[0]===r&&selected[1]===c)square.classList.add('selected');
    if(checked&&checked[0]===r&&checked[1]===c)square.classList.add('in-check');
    if(target.length){if(target[0].phase)square.classList.add('phase-target');else if(piece)square.classList.add('capture-target');else{const dot=document.createElement('span');dot.className='move-dot';square.append(dot);}}
    if(piece){const span=document.createElement('span');span.className='piece '+(colorOf(piece)==='w'?'white':'black');span.textContent=ICONS[piece];square.append(span);square.setAttribute('aria-label',`${colorOf(piece)==='w'?'Blanca':'Negra'} ${NAMES[typeOf(piece)]||'PEÓN'} ${coord(pos)}`);}else square.setAttribute('aria-label',coord(pos));
    if(c===0||r===7){const label=document.createElement('span');label.className='coord';label.textContent=r===7?FILES[c]:8-r;square.append(label);}
    square.addEventListener('click',()=>onSquareClick(r,c));boardEl.append(square);
  }
  $('white-charge').innerHTML='';$('black-charge').innerHTML='';for(const color of ['w','b'])for(let i=0;i<5;i++){const pip=document.createElement('i');pip.className='charge-pip'+(i<game.energy[color]?' on':'');$(color==='w'?'white-charge':'black-charge').append(pip);}
  $('white-captured').textContent=game.logs.flatMap(l=>l.captured&&l.color==='b'?[ICONS[l.captured]]:[]).join('');$('black-captured').textContent=game.logs.flatMap(l=>l.captured&&l.color==='w'?[ICONS[l.captured]]:[]).join('');
  const num=game.logs.length;$('move-count').textContent=String(num).padStart(2,'0');$('turn-badge').textContent=String(game.fullmove).padStart(2,'0');
  $('turn-title').textContent=game.over?(game.result==='1/2-1/2'?'TABLAS':game.result==='1-0'?'VICTORIA':'DERROTA'):(game.turn==='w'?'TU TURNO':'TURNO DE KIRA');
  $('opponent-card').classList.toggle('active-player',game.turn==='b'&&!game.over);$('player-card').classList.toggle('active-player',game.turn==='w'&&!game.over);
  const msg=$('status-message');msg.classList.toggle('check',!game.over&&inCheck(game,game.turn));let text='Despliega tus piezas. El tablero es tuyo.';
  if(game.over)text=game.result==='1/2-1/2'?'Tablas por ahogado. Ambas redes siguen en pie.':game.result==='1-0'?'Jaque mate. Has tomado el sector.':'Jaque mate. Kira controla el sector.';
  else if(inCheck(game,game.turn))text=game.turn==='w'?'¡Jaque! Protege a tu rey.':'¡Jaque a Kira! La red está comprometida.';
  else if(game.turn==='b')text='Kira está calculando su siguiente movimiento…';
  else if(phaseArmed)text='DESFASE activo. Elige una unidad y luego un espacio vacío.';
  else if(game.logs.length)text='Tu red está estable. Elige tu siguiente movimiento.';
  msg.querySelector('span:last-child').textContent=text;msg.querySelector('.status-icon').textContent=inCheck(game,game.turn)&&!game.over?'⚠':'◈';
  const ability=$('phase-button');ability.classList.toggle('armed',phaseArmed);ability.disabled=game.over||game.turn!=='w'||game.phaseUsed.w||game.energy.w<3||aiThinking;
  $('ability-hint').textContent=game.phaseUsed.w?'Desfase consumido en esta partida.':game.energy.w<3?`Carga insuficiente: ${game.energy.w}/3. Gana carga en tu turno.`:'La carga aumenta al inicio de cada turno.';
  $('undo-button').disabled=historyStack.length===0||aiThinking;$('undo-mobile').disabled=historyStack.length===0||aiThinking;
  $('phase-mobile').disabled=ability.disabled;$('phase-mobile').classList.toggle('armed',phaseArmed);
  renderMoves();
}
function renderMoves(){const list=$('move-list');list.innerHTML='';if(!game.logs.length){list.innerHTML='<div class="empty-log"><span>⌘</span><br>Esperando primera jugada...</div>';return;}
  for(let i=0;i<game.logs.length;i+=2){const row=document.createElement('div');row.className='move-row';const no=document.createElement('span');no.className='move-no';no.textContent=String(game.logs[i].number).padStart(2,'0');row.append(no);
    for(let j=0;j<2;j++){const entry=document.createElement('span');entry.className='move-entry';const log=game.logs[i+j];if(log){if(i+j===game.logs.length-1)entry.classList.add('latest');entry.innerHTML=`<span class="move-piece">${log.phase?'⌁':log.symbol}</span>${log.notation}`;}row.append(entry);}list.append(row);
  }list.scrollTop=list.scrollHeight;
}
let historyStack=[];
function onSquareClick(r,c){if(game.over||aiThinking||game.turn!=='w'||pendingPromotion)return;const p=game.board[r][c];
  if(selected){const matches=selectionMoves.filter(m=>m.to[0]===r&&m.to[1]===c);if(matches.length){if(matches.some(m=>m.promotion)){openPromotion(matches);return;}commitMove(matches[0]);return;}
    if(!phaseArmed&&p&&colorOf(p)==='w'){selectPiece(r,c);return;}
    if(phaseArmed&&p&&colorOf(p)==='w'){selectPiece(r,c);return;}selected=null;selectionMoves=[];render();return;
  }
  if(p&&colorOf(p)==='w')selectPiece(r,c);else if(phaseArmed){showToast('Selecciona una unidad propia.');}
}
function selectPiece(r,c){selected=[r,c];const legal=phaseArmed?phaseMoves(game,'w',selected):legalMoves(game,'w').filter(m=>m.from[0]===r&&m.from[1]===c);selectionMoves=legal;render();if(!legal.length)showToast(phaseArmed?'Sin destinos de desfase para esta unidad.':'Esa unidad no tiene movimientos legales.');}
function openPromotion(matches){pendingPromotion=matches;$('promotion-options').innerHTML='';for(const type of ['q','r','b','n']){const m=matches.find(x=>x.promotion===type);if(!m)continue;const button=document.createElement('button');button.className='promotion-choice';button.innerHTML=`${ICONS[type.toUpperCase()]}<small>${NAMES[type]}</small>`;button.addEventListener('click',()=>{const move={...m,promotion:type};$('promotion-dialog').hidden=true;pendingPromotion=null;commitMove(move);});$('promotion-options').append(button);}$('promotion-dialog').hidden=false;}
function notationFor(move,piece,captured){if(move.castle)return move.castle==='K'?'O-O':'O-O-O';const t=typeOf(piece),prefix=t==='p'?'':t.toUpperCase();let s=move.phase?`⌁${prefix||'P'}@${coord(move.to)}`:`${prefix}${captured?(t==='p'?FILES[move.from[1]]:'')+'x':''}${coord(move.to)}`;if(move.promotion)s+='='+move.promotion.toUpperCase();return s;}
function checkOutcome(){const normal=legalMoves(game,game.turn),phase=phaseMoves(game,game.turn);if(normal.length||phase.length)return;game.over=true;if(inCheck(game,game.turn))game.result=game.turn==='w'?'0-1':'1-0';else game.result='1/2-1/2';}
function commitMove(move){const color=game.turn,snapshot=cloneModel(game),piece=game.board[move.from[0]][move.from[1]],captured=move.ep?game.board[move.to[0]+(color==='w'?1:-1)][move.to[1]]:game.board[move.to[0]][move.to[1]],notation=notationFor(move,piece,captured),number=game.fullmove;
  historyStack.push(snapshot);const {model}=transition(game,move,color);game=model;game.lastMove={from:move.from.slice(),to:move.to.slice()};game.logs.push({number,color,notation,symbol:move.phase?'⌁':ICONS[piece],piece,captured,phase:!!move.phase});
  selected=null;selectionMoves=[];phaseArmed=false;checkOutcome();
  const last=game.logs[game.logs.length-1];if(!game.over&&inCheck(game,game.turn))last.notation+='+';if(game.over&&game.result!=='1/2-1/2')last.notation+='#';
  render();playTone(move.phase?520:captured?660:420);if(move.phase)showToast('DESFASE ejecutado · unidad reubicada');
  if(game.over){showToast(game.result==='1/2-1/2'?'PARTIDA EN TABLAS':game.result==='1-0'?'VICTORIA · SECTOR TOMADO':'DERROTA · KIRA DOMINA');return;}
  if(game.turn==='b')scheduleAI();
}
function togglePhase(){if(game.over||game.turn!=='w'||game.phaseUsed.w||game.energy.w<3||aiThinking){if(game.energy.w<3)showToast('Carga insuficiente. Necesitas 3 puntos.');return;}phaseArmed=!phaseArmed;selected=null;selectionMoves=[];render();if(phaseArmed)showToast('DESFASE activo · selecciona una unidad.');}
function showToast(message){toastEl.textContent=message;toastEl.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('visible'),1900);}
function playTone(freq){if(!soundOn)return;try{audioContext=audioContext||new(window.AudioContext||window.webkitAudioContext)();const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(.035,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.12);osc.connect(gain);gain.connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+.12);}catch(e){}}
const VALUES={p:100,n:310,b:325,r:500,q:900,k:20000};
function evaluate(m){let score=0;for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=m.board[r][c];if(!p)continue;const color=colorOf(p),type=typeOf(p),sign=color==='w'?1:-1;let value=VALUES[type];const center=(3.5-Math.abs(3.5-r))+(3.5-Math.abs(3.5-c));if(type==='n'||type==='b')value+=center*5;if(type==='p')value+=(color==='w'?6-r:r-1)*4;if(type==='k'&&m.fullmove<15)value-=center*3;score+=sign*value;}
  score+=(m.energy.w-m.energy.b)*18;if(!m.phaseUsed.w)score+=18;if(!m.phaseUsed.b)score-=18;return score;
}
function search(m,depth,alpha,beta){if(depth===0)return evaluate(m);let moves=legalMoves(m,m.turn);if(!m.phaseUsed[m.turn]&&m.energy[m.turn]>=3)moves=moves.concat(phaseMoves(m,m.turn));
  if(!moves.length)return inCheck(m,m.turn)?(m.turn==='w'?-100000-depth:100000+depth):0;
  const maximizing=m.turn==='w';let best=maximizing?-Infinity:Infinity;
  for(const move of moves){const next=transition(m,move,m.turn).model;const value=search(next,depth-1,alpha,beta);if(maximizing){best=Math.max(best,value);alpha=Math.max(alpha,best);}else{best=Math.min(best,value);beta=Math.min(beta,best);}if(beta<=alpha)break;}return best;
}
function chooseAIMove(){let moves=legalMoves(game,'b');if(!game.phaseUsed.b&&game.energy.b>=3)moves=moves.concat(phaseMoves(game,'b'));
  if(!moves.length)return null;let best=null,bestScore=Infinity,alpha=-Infinity,beta=Infinity;
  for(const move of moves){const next=transition(game,move,'b').model;let score=search(next,1,alpha,beta)+Math.random()*.08;if(score<bestScore){bestScore=score;best=move;}beta=Math.min(beta,bestScore);}return best;
}
function scheduleAI(){aiThinking=true;render();setTimeout(()=>{if(game.over||game.turn!=='b'){aiThinking=false;render();return;}const move=chooseAIMove();aiThinking=false;if(move)commitMove(move);else{checkOutcome();render();}},320);}
function undoMove(){if(aiThinking||!historyStack.length)return;phaseArmed=false;selected=null;selectionMoves=[];pendingPromotion=null;$('promotion-dialog').hidden=true;
  if(game.turn==='w'&&historyStack.length>=2){historyStack.pop();game=historyStack.pop();}else game=historyStack.pop();game=cloneModel(game);render();showToast('Última ronda revertida.');}
function resetGame(){clearTimeout(toastTimer);aiThinking=false;selected=null;selectionMoves=[];phaseArmed=false;pendingPromotion=null;historyStack=[];game=initialGame();$('promotion-dialog').hidden=true;$('confirm-dialog').hidden=true;render();showToast('Nueva partida iniciada.');}
$('phase-button').addEventListener('click',togglePhase);$('phase-mobile').addEventListener('click',togglePhase);$('undo-button').addEventListener('click',undoMove);$('undo-mobile').addEventListener('click',undoMove);
$('new-game').addEventListener('click',()=>{$('confirm-dialog').hidden=false;});$('cancel-new').addEventListener('click',()=>{$('confirm-dialog').hidden=true;});$('confirm-new').addEventListener('click',resetGame);
$('sound-toggle').addEventListener('click',e=>{soundOn=!soundOn;e.currentTarget.classList.toggle('active',soundOn);e.currentTarget.setAttribute('aria-label',soundOn?'Desactivar sonido':'Activar sonido');if(soundOn)playTone(540);});
$('confirm-dialog').addEventListener('click',e=>{if(e.target===$('confirm-dialog'))$('confirm-dialog').hidden=true;});$('promotion-dialog').addEventListener('click',e=>{if(e.target===$('promotion-dialog'))showToast('Elige una pieza para completar la promoción.');});
game=initialGame();render();
