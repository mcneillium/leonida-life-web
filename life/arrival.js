// Cinematic opening. Self-contained: the hosted edition also inlines this file (with
// arrival-scenes.js) into its fast-start shell, before the rest of the app exists.

// Device-level shell preferences. They belong to the device, not to a playthrough.
const SHELL_KEY='leonida.shell.v1';
const shellDefaults={music:true,musicVolume:.7,intro:true,haptics:true,wake:false,wallpaper:'vice-city',dock:['map','vehicles','cheats','dispatch'],phone:'auto',platform:'ps5',appNames:false,iconShape:'circle'};
// Choices made this visit. When storage refuses a write (private browsing, a full disk) they still apply
// until the page is closed.
const shellVisit={};
function shellPrefs(){
  try{const saved=JSON.parse(localStorage.getItem(SHELL_KEY)||'{}');return {...shellDefaults,...(saved && typeof saved==='object' && !Array.isArray(saved)?saved:{}),...shellVisit};}
  catch{return {...shellDefaults,...shellVisit};}
}
// Source screenshot suffix, display name and horizontal centre of its portrait crop.
const hdPhoneWallpapers = [
  ["vice-city-27", "City lights", 0.53],
  ["leonida-keys-06", "Keys iguana", 0.74],
  ["leonida-keys-04", "Underwater", 0.53],
  ["ambrosia-04", "Industrial sunset", 0.40],
  ["grassrivers-03", "Airboat overhead", 0.48],
  ["mount-kalaga-national-park-05", "Woodland creek", 0.58]
];
const illustratedPhoneWallpapers = [
  ['palm-sunset','Palm sunset'],['beach-dusk','Beach dusk'],['motel-glow','Motel glow']
];
const phoneWallpapers = [
  ['vice-city','Vice City'],['leonida-keys','Leonida Keys'],['grassrivers','Grassrivers'],['port-gellhorn','Port Gellhorn'],
  ['ambrosia','Ambrosia'],['mount-kalaga','Mount Kalaga'],['night','Night drive'], ...hdPhoneWallpapers, ...illustratedPhoneWallpapers,
];
function phoneWallpaper() {
  const choice = shellPrefs().wallpaper;
  return phoneWallpapers.some(([id]) => id === choice) ? choice : 'vice-city';
}
function phoneWallpaperImage(id, thumbnail = false) {
  if (id === 'night') return 'radial-gradient(120% 80% at 80% 0%,#ff5fa255,transparent 60%),radial-gradient(90% 70% at 0% 100%,#2fd3c455,transparent 60%),linear-gradient(160deg,#2a1450,#0f1030 55%,#0a0a18)';
  if (hdPhoneWallpapers.some(([key]) => key === id) || illustratedPhoneWallpapers.some(([key]) => key === id)) {
    return 'url(life/assets/phone-wallpapers/'+id+(thumbnail ? '-thumb' : '')+'.webp)';
  }
  return 'url(life/assets/arrival-cast/scene-'+id+'.webp)';
}
function setShellPref(key,value){
  return setShellPrefs({[key]:value},key);
}
function setShellPrefs(changes,key){
  Object.assign(shellVisit,changes);
  const next=shellPrefs();
  try{localStorage.setItem(SHELL_KEY,JSON.stringify(next));}catch{/* Private browsing keeps the choice for this visit only. */}
  window.dispatchEvent(new CustomEvent('leonida:prefs',{detail:{key,value:next[key]}}));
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
  document.documentElement.toggleAttribute('data-large-launcher-text',zoom>=1.5);
  if(zoom>1.01 && zoom<=4)document.documentElement.style.setProperty('--sh-unzoom',(1/zoom).toFixed(4));
  else document.documentElement.style.removeProperty('--sh-unzoom');
}

// "Leonida Nights": an original score generated in the browser with Web Audio, written in the manner of a 1980s Miami
// synth record, the sound Vice City is known for: a drum machine with a big gated-reverb snare, an octave-bouncing
// synth bass, bright detuned pads, a sixteenth-note arpeggio, brass stabs, tom fills and a gliding lead, over a sunset
// progression in F minor (Dbmaj9, Eb6/9, Cm7, Fm9). It opens on waves breaking on a beach. Melody, chords and
// arrangement are our own. No recording, sample or third-party composition is shipped or streamed, so there is
// nothing to license.
// One engine per page: the instant shell and the full app each include this file and must share the same score.
const leonidaScore=window.leonidaScoreEngine||(window.leonidaScoreEngine=(()=>{
  const tempo=108,beat=60/tempo,barLength=beat*4,sixteenth=beat/4,openingFade=.24;
  // [bass root, pad voicing] as MIDI notes.
  const chords=[[37,[53,56,60,63,65]],[39,[55,58,63,65,70]],[36,[51,55,58,60,67]],[41,[56,60,63,67,68]]];
  // The theme: four bars of [note, start beat, length in beats]. The second time round its last bar climbs instead of resolving.
  const theme=[
    [[77,0,1],[75,1,.5],[72,1.5,1],[70,2.5,.5],[72,3,1]],
    [[70,0,1.5],[67,1.5,.5],[70,2,1],[75,3,1]],
    [[72,0,1],[70,1,.5],[67,1.5,1.5],[63,3,1]],
    [[65,0,2],[67,2,.5],[68,2.5,.5],[72,3,1]]];
  const answer=[[68,0,1],[72,1,1],[75,2,.5],[77,2.5,1.5]];
  const hz=note=>440*2**((note-69)/12);

  // Builds the instruments on an audio context and returns the bar scheduler. The live engine below uses it; so does
  // review/render-score.py, which plays it into an offline context to write a listening copy.
  function arrange(ctx,out){
    const panner=value=>{
      if(!ctx.createStereoPanner)return ctx.createGain();
      const node=ctx.createStereoPanner();node.pan.value=value;return node;
    };
    // A low-pass over the whole mix: open while the band plays, closed for the breakdown.
    const tone=ctx.createBiquadFilter();tone.type='lowpass';tone.frequency.value=18000;tone.Q.value=.6;
    const mix=ctx.createGain();mix.gain.value=1.7;tone.connect(mix);mix.connect(out);
    const space=(seconds,shape)=>{
      const length=Math.floor(ctx.sampleRate*seconds),impulse=ctx.createBuffer(2,length,ctx.sampleRate);
      for(let channel=0;channel<2;channel++){
        const data=impulse.getChannelData(channel);
        for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*shape(i/length);
      }
      const node=ctx.createConvolver();node.buffer=impulse;return node;
    };
    // A long hall for the pads and the lead, and the gated reverb of the decade: a dense burst cut off short.
    const reverb=space(3.4,x=>(1-x)**3);
    const wet=ctx.createGain();wet.gain.value=.3;reverb.connect(wet);wet.connect(tone);
    const gate=space(.3,x=>x<.86?1-x*.35:0);
    const gated=ctx.createGain();gated.gain.value=.34;gate.connect(gated);
    // Ping-pong echo on a dotted eighth, darkened on every repeat.
    const echo=ctx.createGain(),left=ctx.createDelay(2),right=ctx.createDelay(2),feedback=ctx.createGain(),damp=ctx.createBiquadFilter();
    left.delayTime.value=right.delayTime.value=beat*.75;feedback.gain.value=.38;damp.type='lowpass';damp.frequency.value=3000;
    const echoLeft=panner(-.7),echoRight=panner(.7),echoOut=ctx.createGain();echoOut.gain.value=.28;
    echo.connect(left);left.connect(right);right.connect(damp);damp.connect(feedback);feedback.connect(left);
    left.connect(echoLeft);right.connect(echoRight);echoLeft.connect(echoOut);echoRight.connect(echoOut);
    echoOut.connect(tone);echoOut.connect(reverb);
    // The band ducks a little under the kick.
    const pump=ctx.createGain();pump.connect(tone);
    // The bass is driven through a soft clipper so its overtones carry on small phone speakers.
    const drive=ctx.createWaveShaper(),curve=new Float32Array(1024);
    for(let i=0;i<curve.length;i++){const x=i/(curve.length-1)*2-1;curve[i]=Math.tanh(x*2.2)/Math.tanh(2.2);}
    drive.curve=curve;const bassTone=ctx.createBiquadFilter();bassTone.type='lowpass';bassTone.frequency.value=2400;
    const bassLevel=ctx.createGain();bassLevel.gain.value=.26;
    drive.connect(bassTone);bassTone.connect(bassLevel);bassLevel.connect(pump);
    const drums=ctx.createGain();drums.gain.value=.85;drums.connect(tone);gated.connect(drums);
    const noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),grain=noise.getChannelData(0);
    for(let i=0;i<grain.length;i++)grain[i]=Math.random()*2-1;

    function voice(type,frequency,start,end,detune=0){
      const osc=ctx.createOscillator();osc.type=type;osc.frequency.value=frequency;osc.detune.value=detune;
      osc.start(start);osc.stop(end);return osc;
    }
    function burst(t,type,frequency,gain,decay,target,q=1){
      const source=ctx.createBufferSource();source.buffer=noise;
      const filter=ctx.createBiquadFilter();filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;
      const level=ctx.createGain();level.gain.setValueAtTime(gain,t);level.gain.exponentialRampToValueAtTime(.001,t+decay);
      source.connect(filter);filter.connect(level);level.connect(target);source.start(t,Math.random()*.5);source.stop(t+decay+.05);
      return level;
    }
    function pad(notes,t,brightness,gain=.07){
      const level=ctx.createGain();
      level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(gain,t+.6);
      level.gain.setValueAtTime(gain,t+barLength-.3);level.gain.linearRampToValueAtTime(0,t+barLength+1);
      level.connect(pump);
      const send=ctx.createGain();send.gain.value=.55;level.connect(send);send.connect(reverb);
      for(const [cents,side] of [[-13,-.6],[0,0],[13,.6]]){
        const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.8;
        filter.frequency.setValueAtTime(700,t);filter.frequency.linearRampToValueAtTime(700+2600*brightness,t+barLength*.4);
        filter.frequency.linearRampToValueAtTime(900,t+barLength+.8);
        const pan=panner(side);filter.connect(pan);pan.connect(level);
        for(const note of notes)voice('sawtooth',hz(note),t,t+barLength+1.1,cents).connect(filter);
      }
    }
    // Sixteenth-note arpeggios over the chord, an octave up, into the echo.
    const arps=[[0,2,4,2,1,3,4,3,0,2,4,2,1,3,4,3],[4,3,2,1,3,2,1,0,4,3,2,1,2,3,4,null]];
    function arp(notes,t,variation,gain=.045){
      arps[variation].forEach((index,step)=>{
        if(index===null)return;
        const at=t+step*sixteenth,level=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=panner(step%2?.35:-.35);
        filter.type='lowpass';filter.frequency.setValueAtTime(5200,at);filter.frequency.exponentialRampToValueAtTime(1300,at+.16);
        level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(gain,at+.003);level.gain.exponentialRampToValueAtTime(.001,at+.24);
        voice('square',hz(notes[index]+12),at,at+.26).connect(filter);
        voice('triangle',hz(notes[index]+24),at,at+.26,5).connect(filter);
        filter.connect(level);level.connect(pan);pan.connect(pump);level.connect(echo);
      });
    }
    // The bass: eighth notes bouncing between the root and its octave, the last pair walking to the next chord.
    function bass(root,t,variation){
      for(let step=0;step<16;step+=2){
        const lift=step%4?12:0,walk=variation && step===14?10:0,note=root+(walk||lift);
        const at=t+step*sixteenth,end=at+sixteenth*1.7,level=ctx.createGain(),filter=ctx.createBiquadFilter();
        filter.type='lowpass';filter.Q.value=4;filter.frequency.setValueAtTime(1900,at);filter.frequency.exponentialRampToValueAtTime(320,at+.16);
        level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(.55,at+.005);
        level.gain.setValueAtTime(.42,end-.03);level.gain.exponentialRampToValueAtTime(.001,end+.05);
        for(const cents of [-7,7])voice('sawtooth',hz(note),at,end+.08,cents).connect(filter);
        filter.connect(level);level.connect(drive);
        if(!lift){const sub=ctx.createGain();sub.gain.setValueAtTime(.32,at);sub.gain.exponentialRampToValueAtTime(.001,end+.05);
          voice('sine',hz(note),at,end+.08).connect(sub);sub.connect(pump);}
      }
    }
    // Short brass-like chord stabs: on the one and on the and of two.
    function stabs(notes,t){
      for(const step of [0,6]){
        const at=t+step*sixteenth,end=at+sixteenth*1.4,level=ctx.createGain(),filter=ctx.createBiquadFilter();
        filter.type='lowpass';filter.frequency.setValueAtTime(900,at);filter.frequency.linearRampToValueAtTime(4200,at+.04);
        filter.frequency.exponentialRampToValueAtTime(1100,end);
        level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(.05,at+.02);level.gain.exponentialRampToValueAtTime(.001,end+.12);
        for(const cents of [-9,9])for(const note of notes.slice(1))voice('sawtooth',hz(note+12),at,end+.15,cents).connect(filter);
        filter.connect(level);level.connect(pump);const send=ctx.createGain();send.gain.value=.4;level.connect(send);send.connect(reverb);
      }
    }
    // The duck recovers before the bar line, so no bar ever has to cancel the previous bar's automation.
    function kick(at,barEnd){
      const osc=ctx.createOscillator(),level=ctx.createGain();
      osc.frequency.setValueAtTime(130,at);osc.frequency.exponentialRampToValueAtTime(48,at+.09);
      level.gain.setValueAtTime(.6,at);level.gain.exponentialRampToValueAtTime(.001,at+.34);
      osc.connect(level);level.connect(drums);osc.start(at);osc.stop(at+.4);
      burst(at,'highpass',2600,.14,.01,drums);
      pump.gain.setValueAtTime(.62,at);pump.gain.linearRampToValueAtTime(1,Math.min(at+beat*.5,barEnd-.005));
    }
    // The snare and a hand clap, both through the gated reverb.
    function snare(at,gain=1){
      const body=ctx.createOscillator(),level=ctx.createGain();
      body.type='triangle';body.frequency.setValueAtTime(190,at);body.frequency.exponentialRampToValueAtTime(160,at+.08);
      level.gain.setValueAtTime(.24*gain,at);level.gain.exponentialRampToValueAtTime(.001,at+.12);
      body.connect(level);level.connect(drums);level.connect(gate);body.start(at);body.stop(at+.14);
      const crack=burst(at,'bandpass',1900,.36*gain,.16,drums,.8);crack.connect(gate);
      for(const offset of [0,.009,.019])burst(at+offset,'bandpass',1150,.16*gain,.07,drums,1.5).connect(gate);
    }
    function tom(at,note){
      const osc=ctx.createOscillator(),level=ctx.createGain();
      osc.frequency.setValueAtTime(hz(note)*1.5,at);osc.frequency.exponentialRampToValueAtTime(hz(note),at+.12);
      level.gain.setValueAtTime(.42,at);level.gain.exponentialRampToValueAtTime(.001,at+.42);
      osc.connect(level);level.connect(drums);level.connect(gate);osc.start(at);osc.stop(at+.45);
    }
    function hat(at,open,gain){
      const pan=panner(.25);pan.connect(drums);
      burst(at,'highpass',open?7000:8600,gain,open?.22:.035,pan);
    }
    function crash(at){
      const pan=panner(-.3);pan.connect(drums);
      burst(at,'highpass',4800,.16,1.8,pan,.5);
    }
    function beatBar(t,index,fill,first){
      if(first)crash(t);
      for(const step of index%2?[0,8,10]:[0,8])kick(t+step*sixteenth,t+barLength);
      snare(t+4*sixteenth);
      if(fill){[50,47,43,40].forEach((note,i)=>tom(t+(12+i)*sixteenth,note));}
      else snare(t+12*sixteenth);
      for(let step=0;step<16;step++){
        if(fill && step>=12)break;
        const open=index%2===1 && step===14;
        hat(t+step*sixteenth,open,open?.12:step%2?.06:.13);
      }
    }
    function lead(bar,t,second){
      const notes=second && bar===3?answer:theme[bar];
      const level=ctx.createGain(),filter=ctx.createBiquadFilter(),wobble=ctx.createOscillator(),depth=ctx.createGain();
      filter.type='lowpass';filter.frequency.value=3000;filter.Q.value=1.6;
      // The vibrato comes in late on each held note, as a player would add it.
      wobble.frequency.value=5.6;depth.gain.setValueAtTime(0,t);wobble.connect(depth);
      level.gain.setValueAtTime(0,t);
      const oscs=[voice('sawtooth',hz(notes[0][0]),t,t+barLength+.6,-7),voice('sawtooth',hz(notes[0][0]),t,t+barLength+.6,7),
        voice('square',hz(notes[0][0]-12),t,t+barLength+.6)];
      wobble.start(t);wobble.stop(t+barLength+.6);
      for(const osc of oscs){depth.connect(osc.detune);osc.connect(filter);}
      for(const [note,start,length] of notes){
        const at=t+start*beat,end=at+length*beat;
        for(const [i,osc] of oscs.entries())osc.frequency.setTargetAtTime(hz(i===2?note-12:note),at,.03);
        level.gain.setTargetAtTime(.075,at,.015);level.gain.setTargetAtTime(0,end-.05,.06);
        filter.frequency.setTargetAtTime(4800,at,.015);filter.frequency.setTargetAtTime(2200,at+.1,.3);
        depth.gain.setTargetAtTime(0,at,.01);if(length>=1)depth.gain.setTargetAtTime(16,at+beat*.45,.12);
      }
      filter.connect(level);level.connect(tone);
      const send=ctx.createGain();send.gain.value=.5;level.connect(send);send.connect(echo);send.connect(reverb);
    }
    // Waves on a beach: filtered noise that swells and falls back twice a bar.
    function surf(t,peak){
      const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;
      const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=900;filter.Q.value=.3;
      const level=ctx.createGain(),pan=panner(-.2);level.gain.setValueAtTime(0,t);
      for(let wave=0;wave<2;wave++){
        const at=t+wave*barLength/2;
        level.gain.linearRampToValueAtTime(peak,at+barLength*.22);level.gain.linearRampToValueAtTime(peak*.18,at+barLength*.5);
      }
      level.gain.linearRampToValueAtTime(0,t+barLength+.3);
      source.connect(filter);filter.connect(level);level.connect(pan);pan.connect(tone);level.connect(reverb);
      source.start(t);source.stop(t+barLength+.35);
    }
    function wash(t,seconds,peak){
      const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;
      const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=.6;
      filter.frequency.setValueAtTime(320,t);filter.frequency.exponentialRampToValueAtTime(5200,t+seconds);
      const level=ctx.createGain();level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(peak,t+seconds*.92);
      level.gain.linearRampToValueAtTime(0,t+seconds);
      source.connect(filter);filter.connect(level);level.connect(tone);level.connect(reverb);source.start(t);source.stop(t+seconds+.05);
    }
    // A short electric piano call above the surf, with space for the dotted-eighth echoes.
    // Each note has its own decaying FM tine so the attack glints and the sustain mellows.
    const openingKeys=[
      [[65,0,1.4],[72,.75,.6],[75,1.5,1.5],[72,3.25,.6]],
      [[70,0,1.8],[67,1.5,.8],[65,2.25,1.4]],
      [[63,0,1.4],[67,.75,.6],[72,1.5,1.4],[70,3,.65]],
      [[68,0,.95],[67,.75,.65],[65,1.5,2.4]]];
    function keys(index,t,volume){
      for(const [note,start,length] of openingKeys[index]){
        const at=t+start*beat,release=at+length*beat,end=release+.53,f=hz(note);
        const key=voice('sine',f,at,end),tine=voice('sine',f*2.005,at,end);
        const depth=ctx.createGain(),level=ctx.createGain(),pan=panner((note-69)*.037);
        depth.gain.setValueAtTime(f*.92,at);depth.gain.exponentialRampToValueAtTime(f*.035,at+.32);
        tine.connect(depth);depth.connect(key.frequency);
        const peak=volume*(length<1?.7:1);
        level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(peak,at+.012);
        level.gain.exponentialRampToValueAtTime(peak*.32,release);
        level.gain.exponentialRampToValueAtTime(.0001,end-.01);
        key.connect(level);level.connect(pan);pan.connect(pump);pan.connect(reverb);pan.connect(echo);
      }
    }
    // Bars 0-3 are the opening (piano, sea and pads, then the arpeggio, a rise and a tom fill). After that a
    // 32-bar cycle: the band, the band with the theme, stabs with the second arpeggio, the theme again with its
    // climbing ending, and a filtered breakdown back on the beach.
    function bar(index,t){
      const [root,notes]=chords[index%4];
      if(index<4){
        tone.frequency.setTargetAtTime(18000,t,.1);
        pad(notes,t,.6,.077);
        keys(index,t,.16);
        surf(t,.055);
        if(index>=2)arp(notes,t,0,.029);
        if(index===3){wash(t+beat*2,beat*2,.08);[50,47,43,40].forEach((note,i)=>tom(t+(12+i)*sixteenth,note));}
        return;
      }
      const cycle=(index-4)%32,breakdown=cycle>=28;
      tone.frequency.setTargetAtTime(breakdown?1000:18000,t,breakdown?.5:.08);
      pad(notes,t,breakdown?.4:.8);
      arp(notes,t,cycle>=16 && cycle<24?1:0);
      if(!breakdown || cycle===31)bass(root,t,index%2);
      if(cycle>=16 && cycle<20)stabs(notes,t);
      if(cycle>=8 && cycle<16 || cycle>=20 && cycle<28)lead(index%4,t,cycle>=24);
      if(!breakdown)beatBar(t,index,cycle%8===7,cycle%8===0);
      else{
        pump.gain.setValueAtTime(1,t);
        keys(cycle-28,t,.115);
        surf(t,.05);
        if(cycle===31)wash(t,barLength,.12);
      }
    }
    return {barLength,bar};
  }

  let ctx,master,score,timer=0,index=0,nextBar=0,wanted=false,armed=null,listeners=new Set();
  const status=()=>!wanted?'off':ctx?.state==='running'?'playing':'waiting';
  const announce=()=>{for(const listener of listeners)listener(status());};
  function build(){
    const Engine=window.AudioContext||window.webkitAudioContext;
    if(!Engine)return false;
    ctx=new Engine({latencyHint:'playback'});
    master=ctx.createGain();master.gain.value=0;
    const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-14;limiter.ratio.value=5;
    master.connect(limiter);limiter.connect(ctx.destination);
    score=arrange(ctx,master);
    ctx.onstatechange=announce;
    return true;
  }
  function pulse(){
    if(!ctx || ctx.state!=='running')return;
    if(nextBar<ctx.currentTime)nextBar=ctx.currentTime+.08;
    while(nextBar<ctx.currentTime+.45){score.bar(index++,nextBar);nextBar+=score.barLength;}
  }
  function level(volume,seconds){
    const now=ctx.currentTime;master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value,now);master.gain.linearRampToValueAtTime(volume,now+seconds);
  }
  function begin(){
    disarm();
    if(!wanted || !ctx || ctx.state!=='running')return;
    // After a stop the suspended context still holds the bars queued during the fade: start the new run after them.
    if(!timer){index=0;nextBar=Math.max(ctx.currentTime+.1,nextBar);timer=setInterval(pulse,110);pulse();}
    // The pickup starts after 100 ms. Let its first note through while the pads swell underneath.
    level(shellPrefs().musicVolume*.62,openingFade);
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
  return {start,stop,status,arrange,openingFade,setVolume(volume){if(ctx && wanted && ctx.state==='running')level(volume*.62,.2);},
    watch(listener){listeners.add(listener);return()=>listeners.delete(listener);}};
})());

function rooftopPicture(className,small=false) {
  const root='https://mcneillium.github.io/leonida-life-media/life/assets/hd/jason-and-lucia-rooftop-';
  const variants=shape=>root+shape+'-screen.webp '+(shape==='portrait'?607:1080)+'w'+(small?'':', '+root+shape+'-detail.webp '+(shape==='portrait'?1440:2560)+'w');
  return '<picture class="'+className+'"><source media="(max-aspect-ratio: 4/5)" srcset="'+variants('portrait')+'" sizes="100vw">'+
    '<img src="'+root+'landscape-screen.webp" srcset="'+variants('landscape')+'" sizes="100vw" fetchpriority="high" alt="Jason and Lucia overlooking Vice City at sunset"></picture>';
}

let endStudioIntro;
function firstRadioOpening() {
  try {
    // Older installations already have a playthrough or device preferences. Keep their sound choices.
    return ![SHELL_KEY,'leonida-life-v2','leonida-handbook-v1','leonida-active-save','leonida-sound'].some(key=>localStorage.getItem(key)!==null);
  } catch { return false; }
}
function showLeonidaArrival(replay=false) {
  const prefs=shellPrefs();
  if(!replay){
    if(!prefs.intro)return;
    try {
      if(sessionStorage.getItem('leonida.cast.seen'))return;
      sessionStorage.setItem('leonida.cast.seen','1');
    }catch { /* The opening can also run without device storage. */ }
  }
  const welcomeRadio=!replay && firstRadioOpening() && !navigator.connection?.saveData;
  if(replay){
    delete window.leonidaWelcomeRadioPending;
    window.dispatchEvent(new Event('leonida:opening-replay'));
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
    '<footer><button type="button" class="cast-enter" data-enter autofocus><span>Enter Leonida</span>'+glyph('<path d="M5 12h14m-6-6 6 6-6 6"/>')+'</button>'+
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
    dialog.querySelector('[data-enter] span').textContent=welcomeRadio && shellPrefs().music?'Enter with radio':'Enter Leonida';
  }
  function dismiss(){
    if(!dialog.isConnected)return;
    events.abort();clearTimeout(timer);unwatch();
    leonidaScore.stop(window.leonidaWelcomeRadioPending ? 0 : 1.4);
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
  on(dialog.querySelector('[data-enter]'),'click',event=>{
    const tune=event.isTrusted && welcomeRadio && shellPrefs().music && !navigator.connection?.saveData;
    if(tune){
      setShellPref('radioWelcomeSeen',true);
      window.leonidaWelcomeRadioPending=true;
      window.addEventListener('pagehide',()=>{delete window.leonidaWelcomeRadioPending;},{once:true});
    }
    tap();dismiss();
    // The instant web opening can run before the station player has loaded.
    if(tune)window.dispatchEvent(new Event('leonida:welcome-radio'));
  });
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
