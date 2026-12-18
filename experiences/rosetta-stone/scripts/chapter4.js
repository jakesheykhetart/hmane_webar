/* Chapter 4 — sound matching and progressive cartouche reveals. */
window.Chapter4 = (() => {
  'use strict';
  const K = window.HMANEClock, base = './assets/chapter4/';
  // Round 2: six single-sign buttons. P/T and L/M share a cartouche column (stacked),
  // so their slots are the top and bottom of that column. Frames for P, T, L, M are
  // generated from the PT / LM animations by tools/split_glyph_frames.py.
  const groups = {
    P:{count:28,holds:[11,19],slot:4,audio:'P',label:'P'},
    T:{count:28,holds:[11,19],slot:5,audio:'T',label:'T'},
    II:{count:23,holds:[11,17],slot:1,audio:'Y',label:'II'},
    S:{count:29,holds:[13,21],slot:0,audio:'S',label:'S'},
    L:{count:25,holds:[9,16],slot:2,audio:'L',label:'L'},
    M:{count:25,holds:[9,16],slot:3,audio:'M',label:'M'}
  };
  // Cartouche columns, read right to left: col 3 = P over T, col 2 = L over M.
  // half: 0 = top, 1 = bottom, null = whole column. SPLIT_Y is where the two signs
  // divide, as a fraction of the slot height.
  const SLOTS=[{col:0,half:null},{col:1,half:null},{col:2,half:0},{col:2,half:1},{col:3,half:0},{col:3,half:1}],SPLIT_Y=.513;
  const BANK_ORDER=['T','II','L','S','P','M'];
  // Re-centring applied to the single-sign frames (from split-glyphs.json).
  const SPLIT={"P": {"cx": 257.37, "cy": 84.43, "scale": 1.2454}, "T": {"cx": 246.59, "cy": 425.13, "scale": 1.5913}, "L": {"cx": 256.18, "cy": 144.76, "scale": 1.0777}, "M": {"cx": 263.72, "cy": 381.74, "scale": 1.0937}};
  const reveals = [
    {id:'eternal',title:'LIVING FOREVER',audio:'Djet',x:.397,w:.141,body:'These signs add “living forever” to the king’s name. They are a wish for him to live and rule for a long time.'},
    {id:'ptah',title:'PTAH',audio:'Ptah',x:.270,w:.127,body:'These signs spell Ptah, an Egyptian god who made the world and watched over craftspeople. The last group shows how Ptah and the king are linked.'},
    {id:'beloved',title:'BELOVED',audio:'Mehr',x:.058,w:.212,body:'These signs mean “beloved,” or dearly loved. Together with Ptah’s name, they call the king “beloved of Ptah.”'}
  ];
  const root = document.createElement('main'); root.id='c4';root.hidden=true;
  root.innerHTML=`<div id="c4-intro-art" hidden><img alt="Hieroglyphic inscription"></div>
    <section id="c4-stage"><button id="c4-name" class="c4-audio" hidden><span class="spk" aria-hidden="true"></span> &nbsp;HEAR PTOLEMAIS</button>
    <div id="c4-cartouche" hidden><img id="c4-background" alt="Cartouche surrounding the royal name"><div id="c4-signs"></div><div id="c4-slots"></div><button id="c4-reveal-target" hidden aria-label="Uncover the highlighted glyphs"></button><div id="c4-shimmer" hidden></div></div>
    <p id="c4-direction" hidden>HIEROGLYPHS READ RIGHT TO LEFT<span aria-hidden="true">←</span></p><div id="c4-direction-demo" hidden><p>START HERE. READ RIGHT TO LEFT.</p><span aria-hidden="true">←</span></div>
    <section id="c4-copy" aria-live="polite"><h1></h1><p></p></section>
    <button id="c4-pronounce" hidden><span class="spk" aria-hidden="true"></span> &nbsp;PTOLEMY</button><div id="c4-bank" hidden></div></section>
    <button id="c4-next" hidden>NEXT</button><button id="c4-replay" class="c4-audio" hidden aria-label="Replay this phrase"><span class="spk" aria-hidden="true"></span> &nbsp;HEAR AGAIN</button>
    <div id="c4-white" hidden></div><img id="c4-fly" alt="Transforming glyph" hidden><span id="c4-script" hidden></span>
    <div id="c4-verdict" role="status" hidden><img alt=""><p></p></div><p id="c4-notice" role="status" hidden></p>`;
  document.body.append(root);
  new ResizeObserver(()=>{const r=document.getElementById('c4-cartouche').getBoundingClientRect();if(r.height)root.style.setProperty('--cart-bottom',r.bottom+'px');}).observe(document.getElementById('c4-cartouche'));
  const E=id=>document.getElementById('c4-'+id), title=E('copy').querySelector('h1'),body=E('copy').querySelector('p');
  let active=false,beat=0,epoch=0,busy=false,selected=null,placed=new Set(),revealed=-1,first=true,loading=null;
  const pending=new Map(),images=new Map(),sounds=new Set();
  const inkBottom={"II/11": 0.82, "II/17": 0.716, "S/13": 0.838, "S/21": 0.838, "P/11": 0.622, "P/19": 0.762, "T/11": 0.632, "T/19": 0.824, "L/9": 0.626, "L/16": 0.604, "M/9": 0.594, "M/16": 0.618};
  let flights=0;   // the first flight plays at full length; later ones run faster
  const CANCEL=Symbol('cancel');
  const url=p=>base+p+(p.endsWith('-glyphs.jpg')?'?v=20261209':''); // glyph cleanup 2026-12-09
  const frameURL=(g,n)=>url(`GUESSING GAME/ANIMATION/${g} GLYPH/${n}.png`);
  const placedURL=g=>SPLIT[g]?url(`GUESSING GAME/ANIMATION/${g} GLYPH/placed.png`):frameURL(g,groups[g].count);
  function delay(ms){const e=epoch;return new Promise((resolve,reject)=>{const key=K.timeout(()=>{pending.delete(key);e===epoch?resolve():reject(CANCEL);},ms);pending.set(key,reject);});}
  async function tween(ms,fn){const e=epoch,start=K.now();while(e===epoch){const t=Math.min(1,(K.now()-start)/ms);fn(t);if(t===1)return;await delay(16);}throw CANCEL;}
  function cancel(){epoch++;for(const [key,reject] of pending){K.clear(key);reject(CANCEL);}pending.clear();}
  function run(fn){Promise.resolve().then(fn).catch(e=>{if(e===CANCEL)return;console.error(e);busy=false;notice('This step could not load. Check your connection and retry.');next('RETRY',()=>go(beat===8?7:beat));});}
  function notice(text){E('notice').textContent=text;E('notice').hidden=false;}
  function preload(src){if(images.has(src))return images.get(src);const promise=new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>{images.delete(src);reject(Error('Missing image: '+src));};im.src=src;});images.set(src,promise);return promise;}
  async function ready(){if(!loading){const paths=['cartouche-blank-outline.jpg','hieroglyphic-line-blurred-cartouche.jpg',...reveals.flatMap(r=>[`cartouche-${r.id}-glyphs.jpg`,`UNCOVERING GAME/cartouche-reveal-${r.id}.jpg`])].map(url);paths.push('./assets/images/sacred-hieroglyph-clean.jpg?v=20261209');for(const [g,d] of Object.entries(groups)){for(let n=1;n<=d.count;n++)paths.push(frameURL(g,n));if(SPLIT[g])paths.push(placedURL(g));}loading=Promise.all(paths.map(preload)).catch(e=>{loading=null;throw e;});}await loading;}
  function play(path){const a=document.createElement('audio');a.src=url('AUDIO/'+path+'.m4a')+'?v=20261117'; /* Round 3: version tag so phones fetch the re-recorded clips */a.preload='auto';root.append(a);sounds.add(a);const done=()=>{sounds.delete(a);a.remove();};a.onended=done;a.onerror=()=>{notice('Audio could not load. Tap again to retry.');done();};a.play().catch(()=>{notice('Sound could not play. Check volume and tap again.');done();});}
  function next(label,fn){E('next').disabled=false;E('next').textContent=label;E('next').hidden=false;E('next').onclick=()=>{E('next').hidden=true;E('next').onclick=null;run(fn);};}
  function copy(h='',p=''){title.textContent=h;body.textContent=p;E('copy').hidden=false;}
  function setBusy(value){busy=value;E('name').disabled=value;document.querySelector('#contents-open').disabled=value;if(value)HMANENav.setBack(null);}
  function stable(back){setBusy(false);HMANENav.setBack(back?()=>go(back):'?ch3=16',!E('replay').hidden);}
  function clean(){root.querySelectorAll('.c4-closing,.c4-crossfade').forEach(e=>e.remove());for(const id of ['intro-art','name','direction','direction-demo','pronounce','bank','next','replay','white','fly','script','verdict','notice','reveal-target','shimmer'])E(id).hidden=true;E('copy').style.opacity=1;title.style.opacity=1;body.style.opacity=1;copy();E('cartouche').classList.remove('c4-bordered');E('slots').replaceChildren();E('bank').replaceChildren();root.dataset.mode='text';}
  function imageSign(src,x,w,cls=''){const im=new Image();im.src=src;im.alt='';im.className='c4-sign '+cls;Object.assign(im.style,{left:x*100+'%',width:w*100+'%'});E('signs').append(im);return im;}
  function drawCartouche(){E('cartouche').hidden=false;E('background').src=url(revealed<0?'cartouche-blank-outline.jpg':`UNCOVERING GAME/cartouche-reveal-${reveals[revealed].id}.jpg`);E('signs').replaceChildren();for(const g of placed)imageSign(placedURL(g),.538+SLOTS[groups[g].slot].col*.109,.109,'c4-name-sign');for(let i=0;i<=revealed;i++){const r=reveals[i];imageSign(url(`cartouche-${r.id}-glyphs.jpg`),r.x,r.w);}}
  function lineCrop(box){const el=E('intro-art'),im=el.firstElementChild;el.hidden=false;im.src=url('hieroglyphic-line-blurred-cartouche.jpg');const scale=Math.min(innerWidth/(box[2]-box[0]),innerHeight*.65/(box[3]-box[1]));Object.assign(el.style,{left:'0px',top:(innerHeight-(box[3]-box[1])*scale)/2+'px',width:innerWidth+'px',height:(box[3]-box[1])*scale+'px',opacity:1});Object.assign(im.style,{width:4000*scale+'px',height:189*scale+'px',left:-box[0]*scale+'px',top:-box[1]*scale+'px'});}
  const mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);
  async function intro(){
    E('cartouche').hidden=true;copy();let el=E('intro-art'),im=el.firstElementChild;el.hidden=false;im.src='./assets/images/sacred-hieroglyph-clean.jpg?v=20261209'; /* the cleaned plate (writing kit cleaned too) */const w=Math.min(innerWidth,innerHeight*.72*1708/1317),h=w*1317/1708;
    el.style.cssText=`left:${(innerWidth-w)/2}px;top:${(innerHeight-h)/2}px;width:${w}px;height:${h}px`;im.style.cssText='width:100%;height:100%;left:0;top:0';await delay(500);
    beat=2;root.dataset.beat=2;const old=im.cloneNode();old.className='c4-crossfade';root.append(old);old.style.cssText=`position:absolute;z-index:2;left:${(innerWidth-w)/2}px;top:${(innerHeight-h)/2}px;width:${w}px;height:${h}px;pointer-events:none`;
    const initial=[2959.5,20,3522.5,168];lineCrop(initial);await tween(700,t=>{old.style.opacity=1-t;el.style.opacity=t;});old.remove();
    beat=3;root.dataset.beat=3;const target=[230,0,740,189];await tween(2500,t=>lineCrop(initial.map((v,i)=>mix(v,target[i],ease(t)))));
    copy('A NAME IS HIDDEN HERE. CAN YOU UNCOVER IT?');root.dataset.mode='conceal';el.append(E('shimmer'));E('shimmer').hidden=false;await delay(1000);E('shimmer').hidden=true;await delay(1000);copy();
    beat=4;root.dataset.beat=4;const top=parseFloat(el.style.top);await tween(800,t=>{el.style.top=mix(top,innerHeight*.17,ease(t))+'px';});await delay(200);await go(5);
  }
  function showHiddenCartouche(){E('cartouche').hidden=false;E('background').src=url('hieroglyphic-line-blurred-cartouche.jpg');E('cartouche').classList.add('c4-line-crop');E('signs').replaceChildren();}
  async function introduction(second=false){showHiddenCartouche();root.dataset.mode='intro';copy('CARTOUCHE',second?'We’ve hidden the signs inside this cartouche. First, listen to the king’s name. Then use the sounds of the signs to put it back together.':'A cartouche is an oval loop drawn around a royal name. Scholars matched these names to the same names written in Greek. That gave them clues to how hieroglyphs sounded.');
    if(!second){body.style.opacity=0;await tween(500,t=>title.style.opacity=t);await delay(500);await tween(500,t=>body.style.opacity=t);}else await delay(1000);
    stable(second?5:1);next('NEXT',()=>second?go(6):introduction(true));
  }
  function game(){root.dataset.mode='game';E('cartouche').classList.remove('c4-line-crop');E('cartouche').classList.add('c4-bordered');drawCartouche();E('name').hidden=false;E('name').onclick=()=>{if(!busy)play('Ptolemis');};selected=null;copy('','TAP A SIGN TO HEAR ITS SOUND. THEN TAP WHERE IT BELONGS IN THE NAME.');E('direction').hidden=false;
    E('slots').replaceChildren();for(let i=0;i<SLOTS.length;i++){const sl=SLOTS[i],b=document.createElement('button');b.className='c4-slot';b.dataset.slot=i;b.setAttribute('aria-label',`Name slot: column ${sl.col+1} from the left`+(sl.half===null?'':sl.half?', bottom':', top'));b.style.left=(.538+sl.col*.109)*100+'%';if(sl.half!==null){b.style.top=(22+(sl.half?54*SPLIT_Y:0))+'%';b.style.height=54*(sl.half?1-SPLIT_Y:SPLIT_Y)+'%';}b.disabled=true;b.onclick=()=>{if(selected&&!busy)run(()=>attempt(i));};E('slots').append(b);}
    
    E('bank').hidden=false;E('bank').replaceChildren();for(const g of BANK_ORDER){const b=document.createElement('button');b.dataset.glyph=g;b.className='c4-glyph';b.setAttribute('aria-label',`Hear ${groups[g].label} glyph sound`);b.disabled=placed.has(g);const im=new Image();im.src=frameURL(g,1);im.alt=g+' glyphs';im.hidden=placed.has(g);b.append(im);b.onclick=()=>select(g);E('bank').append(b);}stable(6);if(first){first=false;run(directionDemo);}
  }
  async function directionDemo(){
    setBusy(true);E('bank').querySelectorAll('button').forEach(b=>b.disabled=true);
    const demo=E('direction-demo'),arrow=demo.querySelector('span'),last=E('slots').children[groups.P.slot];
    demo.hidden=false;E('direction').hidden=true;last.classList.add('c4-start-here');
    const cart=E('cartouche').getBoundingClientRect(),stage=E('stage').getBoundingClientRect();
    demo.style.top=(cart.bottom-stage.top+6)+'px';
    arrow.style.left=(cart.left-stage.left+cart.width*.9195)+'px';
    await delay(800);
    await tween(1600,t=>{arrow.style.left=(cart.left-stage.left+cart.width*mix(.9195,.5925,t))+'px';});
    await delay(500);last.classList.remove('c4-start-here');demo.hidden=true;E('direction').hidden=false;
    E('bank').querySelectorAll('button').forEach(b=>b.disabled=placed.has(b.dataset.glyph));stable(6);
  }
  function select(g){if(busy||placed.has(g))return;selected=g;play('glyph sounds/'+groups[g].audio);E('bank').querySelectorAll('button').forEach(b=>{b.disabled=placed.has(b.dataset.glyph);b.classList.toggle('selected',b.dataset.glyph===g);});E('slots').querySelectorAll('button').forEach((b,i)=>{b.classList.remove('c4-pulse');b.disabled=[...placed].some(k=>groups[k].slot===i);b.classList.toggle('available',!b.disabled);});copy('','TAP A SIGN TO HEAR ITS SOUND. THEN TAP WHERE IT BELONGS IN THE NAME.');HMANENav.setBack(null);}
  // Where the flying frame ends: the column's square (where the placed image draws),
  // shifted and scaled for re-centred single-sign frames so the last frame lines up
  // exactly with placed.png.
  function landing(g,slot){const host=rect(E('slots')),col=SLOTS[slot].col,cw=host.w*.109,ch=host.h*.54,side=Math.min(cw,ch),Q={x:host.x+host.w*(.538+col*.109)+(cw-side)/2,y:host.y+host.h*.22+(ch-side)/2,w:side,h:side};const sp=SPLIT[g];if(!sp)return Q;const r=side/sp.scale;return{x:Q.x+side/500*(sp.cx-250/sp.scale),y:Q.y+side/500*(sp.cy-250/sp.scale),w:r,h:r};}
  function rect(el){const r=el.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};}
  function flightRect(a,b,t){const f=E('fly');const r={};for(const k of ['x','y','w','h'])r[k]=mix(a[k],b[k],t);Object.assign(f.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});return r;}
  async function flight(g,a,b,reverse=false){const fast=!reverse&&flights++>0||reverse&&flights>1,frameMs=fast?1000/30:1000/12,holdMs=fast?250:700;const d=groups[g],fly=E('fly');fly.hidden=false;E('white').hidden=false;const count=d.count;for(let j=0;j<count;j++){const index=reverse?count-1-j:j;fly.src=frameURL(g,index+1);const t=index/(count-1);flightRect(a,b,t);if(!reverse&&d.holds.includes(index+1)){const im=await preload(fly.src),r=flightRect(a,b,t);E('script').textContent=index+1===d.holds[0]?'DEMOTIC':'GREEK';E('script').hidden=false;Object.assign(E('script').style,{left:r.x+r.w/2+'px',top:r.y+r.h*inkBottom[g+'/'+(index+1)]+innerHeight*.035+'px'});await delay(holdMs);E('script').hidden=true;}
      if(j<count-1){const to=(reverse?index-1:index+1)/(count-1);await tween(frameMs,q=>flightRect(a,b,mix(t,to,q)));}else await delay(frameMs);
    }}
  async function verdict(correct){const v=E('verdict');v.className=correct?'correct':'incorrect';v.querySelector('img').src='./assets/images/answer-'+(correct?'correct':'incorrect')+'.png';v.querySelector('img').alt=correct?'Correct':'Try again';v.querySelector('img').hidden=false;v.querySelector('p').textContent='';v.hidden=false;await delay(800);v.hidden=true;}
  // 2026-12-18: a wrong guess goes straight to the red X. The flight (sign morphing
  // through Demotic and Greek into the slot) only plays for a correct guess.
  async function attempt(slot){if(busy||!selected)return;setBusy(true);E('bank').querySelectorAll('button').forEach(b=>b.disabled=true);beat=8;root.dataset.beat=8;const g=selected,correct=groups[g].slot===slot;E('slots').querySelectorAll('button').forEach(b=>{b.disabled=true;b.classList.remove('available');});
    if(!correct){await verdict(false);selected=null;setBusy(false);beat=7;root.dataset.beat=7;game();return;}
    const source=E('bank').querySelector(`[data-glyph="${g}"] img`),a=rect(source),b=landing(g,slot);source.style.visibility='hidden';await flight(g,a,b);E('white').hidden=true;await delay(flights>1?250:500);await verdict(true);
    placed.add(g);E('fly').hidden=true;drawCartouche();
    source.style.visibility='';selected=null;setBusy(false);if(placed.size===Object.keys(groups).length)await go(9);else{beat=7;root.dataset.beat=7;game();}
  }
  async function revealStep(index){root.dataset.mode='reveal';E('cartouche').classList.add('c4-bordered');drawCartouche();copy(index===0?'TAP TO UNCOVER MORE GLYPHS!':index===2?'TAP TO REVEAL THE FINAL GROUP OF GLYPHS!':'TAP TO REVEAL ANOTHER GROUP OF GLYPHS!');const r=reveals[index],target=E('reveal-target');Object.assign(target.style,{left:r.x*100+'%',width:r.w*100+'%'});target.hidden=false;stable(index===0?7:index+8);target.onclick=()=>{target.onclick=null;run(async()=>{setBusy(true);target.hidden=true;revealed=index;drawCartouche();play(r.audio);copy(r.title);await delay(500);body.textContent=r.body;await tween(500,t=>body.style.opacity=t);E('replay').hidden=false;E('replay').onclick=()=>play(r.audio);await delay(1500);E('next').disabled=true;await tween(500,t=>{E('next').hidden=false;E('next').style.opacity=t;});E('next').disabled=false;stable(index===0?7:index+8);next('NEXT',()=>go(index+10));});};}
  async function go(n){cancel();clean();beat=n;root.dataset.beat=n;setBusy(true);E('cartouche').classList.remove('c4-line-crop');copy('LOADING CHAPTER…');await ready();copy();
    if(n===1){placed.clear();revealed=-1;first=true;flights=0;await intro();}
    else if(n===5)await introduction();
    else if(n===6){showHiddenCartouche();root.dataset.mode='listen';copy('CARTOUCHE','Ptolemy is the king’s name. Tap the button to hear it.');E('pronounce').hidden=false;E('pronounce').onclick=()=>{play('Ptolemis');next('PLAY!',()=>go(7));};stable(5);}
    else if(n===7){placed.clear();revealed=-1;first=true;flights=0;game();}
    else if(n>=9&&n<=11){placed=new Set(Object.keys(groups));revealed=n-10;drawCartouche();if(n===9){E('verdict').className='celebrate';E('verdict').querySelector('img').hidden=true;E('verdict').querySelector('p').textContent='YOU’VE SPELLED PTOLEMY’S NAME!';E('verdict').hidden=false;await delay(1500);E('verdict').hidden=true;}await revealStep(n-9);}
    else if(n===12){placed=new Set(Object.keys(groups));revealed=2;drawCartouche();E('cartouche').classList.add('c4-bordered');root.dataset.mode='ending';copy('THE COMPLETE CARTOUCHE','Ptolemy, living forever, beloved of Ptah.');const p=document.createElement('p');p.className='c4-closing';p.textContent='The cartouche holds more than a name. It also wishes the king a long life and shows his close tie to a god.';E('copy').append(p);stable(11);document.dispatchEvent(new CustomEvent('hmane:chapter-complete',{detail:{chapter:4}}));if(window.Chapter5?.start)next('NEXT',()=>{stop();window.Chapter5.start();});}
  }
  function stop(){cancel();active=false;root.hidden=true;setBusy(false);for(const a of sounds){a.pause();a.remove();}sounds.clear();root.querySelectorAll('.c4-crossfade').forEach(e=>e.remove());}
  function start(n=1){window.Chapter3?.stop?.();window.HMANELegacy?.retire();document.querySelector('#gate').style.display='none';active=true;root.hidden=false;root.querySelectorAll('.c4-closing').forEach(e=>e.remove());run(()=>go([1,5,6,7,9,10,11,12].includes(n)?n:1));}
  window.addEventListener('resize',()=>{if(active&&beat===8){cancel();clean();selected=null;beat=7;root.dataset.beat=7;game();}});
  // Full-document routes make cross-chapter navigation and retries deterministic.
  window.addEventListener('load',()=>{const q=new URLSearchParams(location.search);if(q.get('chapter')==='4'||q.has('ch4'))start(+q.get('ch4')||1);});
  return {start,stop,get active(){return active;},get busy(){return busy;},get beat(){return beat;}};
})();
