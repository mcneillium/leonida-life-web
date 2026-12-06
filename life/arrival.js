// Cinematic opening. Self-contained: the hosted edition also inlines this file (with
// arrival-scenes.js) into its fast-start shell, before the rest of the app exists.

// Device-level shell preferences. They belong to the device, not to a playthrough.
const SHELL_KEY='leonida.shell.v1';
const shellDefaults={music:true,musicVolume:.7,intro:true,haptics:true,wake:false,wallpaper:'vice-city',dock:['map','vehicles','cheats','search'],phone:'auto',platform:'ps5',appNames:false,iconShape:'circle'};
// Choices made this visit. When storage refuses a write (private browsing, a full disk) they still apply
// until the page is closed.
const shellVisit={};
function shellPrefs(){
  try{const saved=JSON.parse(localStorage.getItem(SHELL_KEY)||'{}');return {...shellDefaults,...(saved && typeof saved==='object' && !Array.isArray(saved)?saved:{}),...shellVisit};}
  catch{return {...shellDefaults,...shellVisit};}
}
function setShellPref(key,value){
  shellVisit[key]=value;
  const next={...shellPrefs(),[key]:value};
  try{localStorage.setItem(SHELL_KEY,JSON.stringify(next));}catch{/* Private browsing keeps the choice for this visit only. */}
  window.dispatchEvent(new CustomEvent('leonida:prefs',{detail:{key,value}}));
  return next;
}

// Android's WebView applies the system font size as a text zoom: every font size on the page is multiplied (2x at the
// largest setting) while boxes, px and rem lengths stay as they are. The launcher's chrome, the map panel's tabs and
// this opening are fixed layouts, so their rows ran into each other or off the screen. The zoom is measured from a
// 100px line of text, and where it is over 1 its inverse goes on <html> as --sh-unzoom; phone.css, map-workspace.css
// and arrival.css multiply those font sizes by it, so they are drawn at their designed size. Reading text is not
// touched and keeps following the phone. A smaller system size (zoom under 1) is left alone: smaller text cannot
// collide. Measured before the opening is shown and again when the launcher is mounted (life/phone.js); a change of
// the system font size restarts the Android activity. It lives in this file because the opening can be the first
// thing drawn, and in the hosted instant shell this file is all there is.
function applyPhoneTextZoom(){
  const probe=document.createElement('div');
  probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;font:100px/1 sans-serif;white-space:nowrap';
  probe.textContent='0';
  document.documentElement.append(probe);
  const zoom=probe.offsetHeight/100;
  probe.remove();
  if(zoom>1.01 && zoom<=4)document.documentElement.style.setProperty('--sh-unzoom',(1/zoom).toFixed(4));
  else document.documentElement.style.removeProperty('--sh-unzoom');
}

// "Leonida Nights": an original score generated in the browser with Web Audio.
// No recording is shipped or streamed, so there is nothing to license.
// One engine per page: the instant shell and the full app each include this file and must share the same score.
const leonidaScore=window.leonidaScoreEngine||(window.leonidaScoreEngine=(()=>{
  const tempo=92,beat=60/tempo,barLength=beat*4;
  const chords=[[57,60,64,67,71],[53,57,60,64,67],[48,52,55,59,62],[55,59,62,66,69]];
  const hz=note=>440*2**((note-69)/12);
  let ctx,master,pump,reverb,delay,noise,timer=0,bar=0,nextBar=0,wanted=false,armed=null,listeners=new Set();
  const status=()=>!wanted?'off':ctx?.state==='running'?'playing':'waiting';
  const announce=()=>{for(const listener of listeners)listener(status());};
  function build(){
    const Engine=window.AudioContext||window.webkitAudioContext;
    if(!Engine)return false;
    ctx=new Engine({latencyHint:'playback'});
    master=ctx.createGain();master.gain.value=0;
    const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-14;limiter.ratio.value=5;
    master.connect(limiter);limiter.connect(ctx.destination);
    const length=Math.floor(ctx.sampleRate*2.8),impulse=ctx.createBuffer(2,length,ctx.sampleRate);
    for(let channel=0;channel<2;channel++){
      const data=impulse.getChannelData(channel);
      for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length)**2.7;
    }
    reverb=ctx.createConvolver();reverb.buffer=impulse;
    const wet=ctx.createGain();wet.gain.value=.34;reverb.connect(wet);wet.connect(master);
    delay=ctx.createDelay(1.5);delay.delayTime.value=beat*.75;
    const feedback=ctx.createGain();feedback.gain.value=.38;delay.connect(feedback);feedback.connect(delay);
    const echo=ctx.createGain();echo.gain.value=.3;delay.connect(echo);echo.connect(master);echo.connect(reverb);
    pump=ctx.createGain();pump.connect(master);pump.connect(reverb);
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const grain=noise.getChannelData(0);for(let i=0;i<grain.length;i++)grain[i]=Math.random()*2-1;
    ctx.onstatechange=announce;
    return true;
  }
  function voice(type,frequency,start,end,detune=0){
    const osc=ctx.createOscillator();osc.type=type;osc.frequency.value=frequency;osc.detune.value=detune;
    osc.start(start);osc.stop(end);return osc;
  }
  function pad(notes,t){
    const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.7;
    filter.frequency.setValueAtTime(520,t);filter.frequency.linearRampToValueAtTime(1500,t+barLength*.55);filter.frequency.linearRampToValueAtTime(640,t+barLength);
    const level=ctx.createGain();level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(.085,t+.7);
    level.gain.setValueAtTime(.085,t+barLength-.25);level.gain.linearRampToValueAtTime(0,t+barLength+.9);
    filter.connect(level);level.connect(pump);
    for(const note of notes)for(const cents of [-8,7])voice('sawtooth',hz(note),t,t+barLength+1,cents).connect(filter);
  }
  function bass(root,t){
    for(const [offset,length] of [[0,.9],[1.5,.4],[2.5,.9],[3.5,.35]]){
      const at=t+offset*beat,level=ctx.createGain();
      level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(.3,at+.02);level.gain.exponentialRampToValueAtTime(.001,at+length*beat+.12);
      const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
      voice('sawtooth',hz(root-24),at,at+length*beat+.2).connect(filter);voice('sine',hz(root-24),at,at+length*beat+.2).connect(level);
      filter.connect(level);level.connect(pump);
    }
  }
  function arp(notes,t,variation){
    const order=variation%2?[0,2,4,3,2,4,3,1]:[0,1,2,4,3,2,1,2];
    order.forEach((index,step)=>{
      const at=t+step*beat/2,level=ctx.createGain(),filter=ctx.createBiquadFilter();
      filter.type='lowpass';filter.frequency.setValueAtTime(3400,at);filter.frequency.exponentialRampToValueAtTime(700,at+.22);
      level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(.06,at+.008);level.gain.exponentialRampToValueAtTime(.001,at+.26);
      voice('square',hz(notes[index]+12),at,at+.3).connect(filter);filter.connect(level);level.connect(master);level.connect(delay);
    });
  }
  function burst(t,type,frequency,gain,decay,target=master){
    const source=ctx.createBufferSource();source.buffer=noise;
    const filter=ctx.createBiquadFilter();filter.type=type;filter.frequency.value=frequency;
    const level=ctx.createGain();level.gain.setValueAtTime(gain,t);level.gain.exponentialRampToValueAtTime(.001,t+decay);
    source.connect(filter);filter.connect(level);level.connect(target);source.start(t);source.stop(t+decay+.05);
    return level;
  }
  function drums(t,fill){
    for(let step=0;step<4;step++){
      const at=t+step*beat,osc=ctx.createOscillator(),level=ctx.createGain();
      osc.frequency.setValueAtTime(128,at);osc.frequency.exponentialRampToValueAtTime(44,at+.13);
      level.gain.setValueAtTime(.62,at);level.gain.exponentialRampToValueAtTime(.001,at+.26);
      osc.connect(level);level.connect(master);osc.start(at);osc.stop(at+.3);
      pump.gain.setValueAtTime(.5,at);pump.gain.linearRampToValueAtTime(1,at+beat*.82);
      if(step%2)burst(at,'bandpass',1900,.2,.2).connect(reverb);
    }
    for(let step=0;step<8;step++)burst(t+step*beat/2,'highpass',7400,step%2?.05:.028,.045);
    if(fill)for(let step=0;step<4;step++)burst(t+(3+step/4)*beat,'bandpass',1500+step*260,.13,.11);
  }
  function scheduleBar(index,t){
    const notes=chords[index%4],phrase=Math.floor(index/4);
    pad(notes,t);
    if(index>=2)arp(notes,t,phrase);
    if(index>=4)bass(notes[0],t);
    if(index>=8 && phrase%8!==7)drums(t,index%4===3);
    else pump.gain.setValueAtTime(1,t);
  }
  function pulse(){
    if(!ctx || ctx.state!=='running')return;
    if(nextBar<ctx.currentTime)nextBar=ctx.currentTime+.08;
    while(nextBar<ctx.currentTime+.45){scheduleBar(bar++,nextBar);nextBar+=barLength;}
  }
  function level(volume,seconds){
    const now=ctx.currentTime;master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value,now);master.gain.linearRampToValueAtTime(volume,now+seconds);
  }
  function begin(){
    disarm();
    if(!wanted || !ctx || ctx.state!=='running')return;
    if(!timer){bar=0;nextBar=ctx.currentTime+.1;timer=setInterval(pulse,110);pulse();}
    level(shellPrefs().musicVolume*.62,1.8);
    announce();
  }
  function disarm(){
    if(!armed)return;
    for(const type of ['pointerdown','keydown','touchend'])document.removeEventListener(type,armed,true);
    armed=null;
  }
  // Browsers that block audible autoplay release audio on the first real gesture.
  function arm(){
    if(armed)return;
    armed=()=>{if(wanted && ctx)ctx.resume().then(begin,()=>{});};
    for(const type of ['pointerdown','keydown','touchend'])document.addEventListener(type,armed,true);
  }
  async function start(){
    wanted=true;
    if(!ctx && !build()){wanted=false;announce();return 'off';}
    try{await Promise.race([ctx.resume(),new Promise(resolve=>setTimeout(resolve,250))]);}catch{/* Rejected without a gesture. */}
    if(!wanted)return status();
    if(ctx.state==='running')begin();else{arm();announce();}
    return status();
  }
  function stop(seconds=1.2){
    wanted=false;disarm();
    if(!ctx){announce();return;}
    const engine=ctx;
    if(engine.state==='running'){
      level(0,seconds);
      setTimeout(()=>{if(!wanted && ctx===engine){clearInterval(timer);timer=0;engine.suspend().catch(()=>{});}},seconds*1000+80);
    }else{clearInterval(timer);timer=0;}
    announce();
  }
  document.addEventListener('visibilitychange',()=>{
    if(!ctx || !wanted)return;
    if(document.hidden)ctx.suspend().catch(()=>{});else ctx.resume().then(begin,()=>{});
  });
  return {start,stop,status,setVolume(volume){if(ctx && wanted && ctx.state==='running')level(volume*.62,.2);},
    watch(listener){listeners.add(listener);return()=>listeners.delete(listener);}};
})());

function rooftopPicture(className,small=false) {
  const root='https://mcneillium.github.io/leonida-life-media/life/assets/hd/jason-and-lucia-rooftop-';
  const variants=shape=>root+shape+'-screen.webp '+(shape==='portrait'?607:1080)+'w'+(small?'':', '+root+shape+'-detail.webp '+(shape==='portrait'?1440:2560)+'w');
  return '<picture class="'+className+'"><source media="(max-aspect-ratio: 4/5)" srcset="'+variants('portrait')+'" sizes="100vw">'+
    '<img src="'+root+'landscape-screen.webp" srcset="'+variants('landscape')+'" sizes="100vw" fetchpriority="high" alt="Jason and Lucia overlooking Vice City at sunset"></picture>';
}

let endStudioIntro;
function showLeonidaArrival(replay=false) {
  const prefs=shellPrefs();
  if(!replay){
    if(!prefs.intro)return;
    try {
      if(sessionStorage.getItem('leonida.cast.seen'))return;
      sessionStorage.setItem('leonida.cast.seen','1');
    }catch { /* The opening can also run without device storage. */ }
  }
  document.querySelector('.cast-arrival [data-enter]')?.click();
  // The opening can be the first thing drawn, before the launcher is mounted: the text zoom factor its stylesheet
  // uses (--sh-unzoom) is measured here first.
  applyPhoneTextZoom();
  const scenes=arrivalScenes,motion=matchMedia('(prefers-reduced-motion: reduce)');
  const glyph=path=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
  const speaker='<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>';
  const dialog=document.createElement('dialog');
  dialog.className='cast-arrival';
  dialog.setAttribute('aria-label','Leonida Life opening');
  dialog.innerHTML='<div class="cast-frames" aria-hidden="true"></div><div class="cast-grade" aria-hidden="true"></div><div class="cast-light" aria-hidden="true"></div><div class="cast-grain" aria-hidden="true"></div><div class="cast-shade" aria-hidden="true"></div>'+
    '<header><img alt="ELPABLO Studios" src="Studio-Kit/assets/studio/studio-lockup.svg">'+
    '<button type="button" class="cast-sound" data-sound aria-pressed="false">'+glyph(speaker+'<path class="cast-sound-on" d="M15.5 9a4.2 4.2 0 0 1 0 6m2.6-8.6a8 8 0 0 1 0 11.2"/><path class="cast-sound-off" d="m16 9.5 5 5m0-5-5 5"/>')+'<span>Music</span></button></header>'+
    '<section class="cast-copy"><img class="cast-wordmark" src="life/assets/leonida-life.svg" alt="Leonida Life">'+
    '<p class="cast-kicker"></p><h2></h2>'+
    '<div class="cast-transport"><button type="button" data-prev aria-label="Previous scene">'+glyph('<path d="m14.5 6-6 6 6 6"/>')+'</button>'+
    '<button type="button" data-pause aria-pressed="false" aria-label="Pause the slideshow">'+glyph('<path class="cast-pause-icon" d="M9 6v12m6-12v12"/><path class="cast-play-icon" d="m9 6 9 6-9 6z"/>')+'</button>'+
    '<button type="button" data-next aria-label="Next scene">'+glyph('<path d="m9.5 6 6 6-6 6"/>')+'</button>'+
    '<span class="cast-count" aria-live="off"></span></div>'+
    '<div class="cast-pips" aria-hidden="true">'+scenes.map(()=>'<i></i>').join('')+'</div></section>'+
    '<footer><button type="button" class="cast-enter" data-enter autofocus>Enter Leonida'+glyph('<path d="M5 12h14m-6-6 6 6-6 6"/>')+'</button>'+
    '<label class="cast-skip"><input type="checkbox" data-skip-intro'+(prefs.intro?'':' checked')+'> Skip this opening next time</label>'+
    '<small>Unofficial fan companion. Not affiliated with Rockstar Games or Take-Two Interactive.</small></footer>';
  const frames=dialog.querySelector('.cast-frames'),title=dialog.querySelector('h2'),kicker=dialog.querySelector('.cast-kicker');
  const count=dialog.querySelector('.cast-count'),pips=[...dialog.querySelectorAll('.cast-pips i')];
  const sound=dialog.querySelector('[data-sound]'),pause=dialog.querySelector('[data-pause]');
  const events=new AbortController(),on=(el,type,fn,options={})=>el.addEventListener(type,fn,{signal:events.signal,...options});
  const hold=7200;
  // Start on Lucia or Jason. With reduced motion the slides wait for Next instead of advancing on their own.
  let index=Math.floor(Math.random()*2)*2%scenes.length,timer=0,paused=motion.matches,queued=null,swipe=null;
  if(paused){pause.setAttribute('aria-pressed','true');pause.setAttribute('aria-label','Resume the slideshow');}
  const file=(scene,wide)=>'life/assets/arrival-cast/scene-'+scene.id+(wide?'-wide':'')+'.webp';
  const wide=()=>innerWidth>=innerHeight;
  function preload(at){
    const scene=scenes[(at+scenes.length)%scenes.length],image=new Image();
    image.decoding='async';image.src=file(scene,wide());
    return image;
  }
  function paint(){
    const scene=scenes[index],frame=document.createElement('picture');
    frame.className='cast-frame move-'+scene.move;
    frame.style.setProperty('--focal',Math.round(scene.focal*100)+'%');
    const source=document.createElement('source');source.media='(min-aspect-ratio: 1/1)';source.srcset=file(scene,true);
    const image=new Image();image.alt='';image.decoding='async';image.src=file(scene,false);
    frame.append(source,image);frames.append(frame);
    // Keep the outgoing frame under the incoming one for the length of the crossfade.
    while(frames.children.length>2)frames.firstElementChild.remove();
    dialog.style.setProperty('--accent',scene.accent);
    dialog.dataset.kind=scene.kind;
    kicker.textContent=scene.kicker;
    title.innerHTML='<span></span><strong></strong>';
    title.firstChild.textContent=scene.first;title.lastChild.textContent=scene.last;
    title.setAttribute('aria-label',scene.first+' '+scene.last.replace(/^& /,'and '));
    count.textContent=String(index+1).padStart(2,'0')+' / '+String(scenes.length).padStart(2,'0');
    pips.forEach((pip,i)=>{pip.className=i<index?'is-done':i===index?'is-now':'';});
    dialog.querySelector('.cast-copy').classList.remove('is-in');
    void dialog.offsetWidth;
    dialog.querySelector('.cast-copy').classList.add('is-in');
    queued=preload(index+1);
  }
  function schedule(){
    clearTimeout(timer);
    dialog.classList.toggle('is-paused',paused);
    if(paused)return;
    timer=setTimeout(async()=>{
      // Wait for the next frame so the crossfade never reveals a blank layer.
      try{await Promise.race([queued?.decode?.(),new Promise(resolve=>setTimeout(resolve,2500))]);}catch{/* A missing frame falls back to the shade. */}
      if(!dialog.isConnected || paused)return;
      go(1,false);
    },hold);
  }
  function go(step,manual=true){
    index=(index+step+scenes.length)%scenes.length;
    paint();schedule();
    if(manual)tap();
  }
  // In the Android app the wrapper's LeonidaFiles.haptic() stands in for navigator.vibrate (see phoneTap in phone.js).
  function tap(){if(shellPrefs().haptics && navigator.userActivation?.hasBeenActive!==false)try{if(typeof window.LeonidaFiles?.haptic==='function')window.LeonidaFiles.haptic();else navigator.vibrate?.(8);}catch{/* Optional. */}}
  function reflect(){
    const state=leonidaScore.status();
    sound.setAttribute('aria-pressed',String(state!=='off'));
    sound.dataset.state=state;
    sound.querySelector('span').textContent=state==='off'?'Music off':state==='waiting'?'Tap for music':'Music on';
    sound.setAttribute('aria-label',state==='off'?'Turn opening music on':'Turn opening music off');
  }
  function dismiss(){
    if(!dialog.isConnected)return;
    events.abort();clearTimeout(timer);unwatch();
    leonidaScore.stop(1.4);
    dialog.classList.add('is-leaving');
    const finish=()=>{if(dialog.open)dialog.close();dialog.remove();};
    if(motion.matches)finish();else setTimeout(finish,420);
    if(endStudioIntro===dismiss)endStudioIntro=undefined;
  }
  const unwatch=leonidaScore.watch(reflect);
  on(sound,'click',()=>{
    tap();
    if(leonidaScore.status()==='off'){setShellPref('music',true);leonidaScore.start();}
    else{setShellPref('music',false);leonidaScore.stop(.5);}
  });
  on(dialog.querySelector('[data-enter]'),'click',()=>{tap();dismiss();});
  on(dialog.querySelector('[data-skip-intro]'),'change',event=>setShellPref('intro',!event.target.checked));
  on(dialog.querySelector('[data-next]'),'click',()=>go(1));
  on(dialog.querySelector('[data-prev]'),'click',()=>go(-1));
  on(pause,'click',()=>{
    paused=!paused;pause.setAttribute('aria-pressed',String(paused));
    pause.setAttribute('aria-label',paused?'Resume the slideshow':'Pause the slideshow');schedule();
  });
  on(dialog,'cancel',event=>{event.preventDefault();dismiss();});
  on(dialog,'keydown',event=>{
    if(event.target.matches('input'))return;
    if(event.key==='ArrowRight')go(1);else if(event.key==='ArrowLeft')go(-1);
    else if(event.key===' ' && !event.target.matches('button')){event.preventDefault();pause.click();}
  });
  // A sideways swipe changes scene; anything else is left to the controls.
  on(dialog,'pointerdown',event=>{if(event.pointerType!=='mouse' && !event.target.closest('button,label,a'))swipe=[event.clientX,event.clientY];});
  on(dialog,'pointerup',event=>{
    if(!swipe)return;
    const dx=event.clientX-swipe[0],dy=event.clientY-swipe[1];swipe=null;
    if(Math.abs(dx)>56 && Math.abs(dx)>Math.abs(dy)*1.6)go(dx<0?1:-1);
  });
  on(dialog,'pointercancel',()=>{swipe=null;});
  // Depth: the artwork and the title drift in opposite directions with the pointer.
  on(dialog,'pointermove',event=>{
    if(motion.matches || event.pointerType!=='mouse')return;
    dialog.style.setProperty('--drift-x',((event.clientX/innerWidth-.5)*-18).toFixed(1)+'px');
    dialog.style.setProperty('--drift-y',((event.clientY/innerHeight-.5)*-12).toFixed(1)+'px');
  });
  on(document,'visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else schedule();});
  on(window,'pagehide',dismiss);
  on(window,'hashchange',dismiss);
  endStudioIntro=dismiss;
  document.body.append(dialog);paint();dialog.showModal();schedule();reflect();
  if(prefs.music)leonidaScore.start();
}

function revealSection(node){
  if(!node || reduced.matches || !node.animate || document.documentElement.classList.contains('entering-atlas'))return;
  node.animate([{opacity:.4,transformOrigin:'50% 18vh',transform:'translateY(5px) scale(1.027)'},{opacity:1,transformOrigin:'50% 18vh',transform:'none'}],
    {duration:275,easing:'cubic-bezier(.18,.76,.25,1)'});
}
