let voiceCancel=null;
let voiceAudio=null;
let voiceGeneration=0;
function stopReading(){
  voiceGeneration++;
  voiceCancel?.abort();voiceCancel=null;
  window.speechSynthesis?.cancel();
  window.LeonidaFiles?.stopReading?.();
  if(voiceAudio){voiceAudio.pause();if(voiceAudio.src.startsWith('blob:'))URL.revokeObjectURL(voiceAudio.src);voiceAudio=null;}
}
function currentScript(){
  const stop=currentFieldStop();
  if(stop?.pin)return fieldStopScript(stop);
  const selected=styleById.get(location.hash.split('/').at(-1));
  if(selected){
    const sellers=[...new Set(selected.shops.map(([name,area])=>[name,area].filter(Boolean).join(', ')))];
    return [styleTitle(selected),selected.who,styleQuote(selected),sellers.length?'Reported sellers include '+sellers.slice(0,4).join(', '):''].filter(Boolean).join('. ')+'.';
  }
  const guide=route?.detail;
  if(guide && allowed(guide,state)){
    const next=guide.steps?.find(step=>!recordFor(guide).steps.includes(step.id));
    return [guide.title,guide.summary||guide.description,next && 'Next step',next?.body].filter(Boolean).join('. ').slice(0,2000);
  }
  return 'Welcome to Leonida Life. Open the field catalog, choose an item, then tap its shop to find it on the map.';
}
// Original companion dialogue. The player chooses a reader separately from the script.
const fieldScenes=[
  ['Meet in the Keys', "Take the turn before the bridge. I'll wait where the road meets the water.", "I see you. Leave the map open. I want to remember this way back."],
  ['Street food run', "That grill smells good. Which stand are we stopping at?", "Open Food & Drink and pick Street Food. Find one on our side of the bridge."],
  ['Shopping in Vice City', "We passed that shop twice. You sure this is the one?", "Check Style, then Hair & Beauty. Tap the salon name and I'll call the turn."],
  ['Wyman’s list', "Wyman gave us a list. I'll take the wheel if you keep track.", "Open Exploration and find Cars for Wyman. Pick one location. We can tick it off when we get there."],
  ['Parked cars', "I'm leaving the car here. Give me a second to mark the spot.", "Put the crosshair over it and save the map centre. I'll mark mine separately."],
  ['Current map stop', null, null]
];
function sceneLine(index,role){
  const preset=fieldScenes[index]?.[role==='jason'?1:2];if(preset)return preset;
  const place=discoveryView?.active,filter=legendRows.get(discoveryView?.legend)?.[0];
  if(place)return role==='jason'?'Head for '+place.name+'. I’ll meet you there.':'I’ve got '+place.name+' on the map.'+(discoveryArea(place)?' Look around '+discoveryArea(place)+'.':'');
  if(filter)return role==='jason'?'The map’s set to “'+filter+'”. Pick a stop and I’ll drive.':'I’ve opened “'+filter+'”. Which stop do you want first?';
  return role==='jason'?'Pick a spot on the atlas. I’ll drive.':'Open the map and choose our next stop.';
}
function voicePanel(){
  return '<label class="voice-field">Script collection<select id="voice-scene"><option value="">Current page</option><option value="custom">My script</option>'+
    fieldScenes.map(([name],i)=>'<option value="'+i+'">'+esc(name)+'</option>').join('')+'</select></label>'+
    '<label class="voice-field" id="voice-character-field" hidden>Character line<select id="voice-character"><option value="jason">Jason</option><option value="lucia">Lucia</option></select></label>'+
    '<p id="voice-script-note" hidden></p><label class="voice-field">Script<textarea id="voice-script" rows="4" maxlength="2000">'+esc(currentScript())+
    '</textarea></label><label class="voice-field">Narrator<select id="voice-select"></select></label>'+
    '<div id="voice-provider-note" hidden><p id="voice-send-note"></p><label id="voice-access-label">Studio access code<input type="password" autocomplete="off" id="voice-access"></label></div>'+
    '<div class="voice-actions"><button class="button primary" id="voice-play" type="button">Read script</button><button class="button" id="voice-save" type="button">Save script</button><button class="button" id="voice-stop" type="button">Stop</button></div>'+
    '<p id="voice-status" role="status"></p><details class="voice-trailers"><summary>Hear the original performances</summary>'+
    '<p>Lucia and Jason are heard in Rockstar Games’ trailers. For your own script, choose a narrator above.</p>'+outLink(VIDEO_SOURCE,'Open Rockstar Games videos')+'</details>';
}
function mountVoicePanel(){
  stopReading();
  const select=utilityDialog.querySelector('#voice-select'),status=utilityDialog.querySelector('#voice-status');
  const script=utilityDialog.querySelector('#voice-script');
  let linked={},providers={},needsCode=false,voices=[];
  const scene=utilityDialog.querySelector('#voice-scene'),character=utilityDialog.querySelector('#voice-character');
  const drafts=new Map(),initial=script.value;
  let draftKey='page';
  function syncScene(useVoice){
    drafts.set(draftKey,script.value);const inScene=scene.value!=='';
    draftKey=inScene?scene.value+'/'+character.value:'page';
    script.value=drafts.get(draftKey)??state.voiceScripts?.[draftKey]??(scene.value==='custom'?'':inScene?sceneLine(Number(scene.value),character.value):initial);
    utilityDialog.querySelector('#voice-character-field').hidden=!inScene;
    const note=utilityDialog.querySelector('#voice-script-note');note.hidden=!inScene;
    if(inScene)note.textContent='Original companion script. '+(linked[character.value]?'Character voice connected.':'Character voice unavailable. A device voice can preview this line.');
    if(useVoice && inScene){
      stopReading();
      const role=character.value;
      select.value=linked[role]?'remote-'+role:'device';updateReader();
    }
  }
  scene.onchange=character.onchange=()=>syncScene(true);
  utilityDialog.querySelector('#voice-save').onclick=()=>{
    if(!script.value.trim()){status.textContent='Enter a line to save.';script.focus();return;}
    const previous=state.voiceScripts,key=draftKey==='page'?'custom/'+character.value:draftKey;
    const value=script.value;state.voiceScripts={...previous,[key]:value};
    if(!textFits(previous?.[key],value)){state.voiceScripts=previous;status.textContent=playthroughFullText;return;}
    if(!save()){state.voiceScripts=previous;status.textContent='This script could not be saved.';return;}
    drafts.set(key,value);
    if(draftKey==='page'){scene.value='custom';syncScene(true);}
    status.textContent='Script saved to this playthrough.';
  };
  const endpoint=isHosted?'/api/narration':new URL('/narration',friendEndpoint).href;
  const options=()=>{
    const previous=select.value;
    // Only voices that run on the device: online browser voices send the script to the browser's maker.
    voices=(window.speechSynthesis?.getVoices()||[]).filter(voice=>voice.localService);
    select.replaceChildren(new Option(window.LeonidaFiles?.readScript?'Android system voice':'Device default voice','device'));
    voices.forEach((voice,i)=>select.add(new Option(voice.name+' · '+voice.lang,String(i))));
    for(const [role,name] of Object.entries(linked)){
      const provider=providers[role]||'ElevenLabs';
      select.add(new Option(provider+' · '+name,'remote-'+role));
    }
    if([...select.options].some(o=>o.value===previous))select.value=previous;
  };
  options();
  const available=()=>{if(select.isConnected)options();};
  window.speechSynthesis?.addEventListener('voiceschanged',available);
  const clean=()=>{stopReading();window.speechSynthesis?.removeEventListener('voiceschanged',available);};
  utilityDialog.addEventListener('close',clean,{once:true});
  // Remote narration exists only in the Studio edition on the owner's PC. The web and Android editions send
  // nothing beyond the optional friend card (privacy page and Play data safety), so they never ask the Worker.
  if(isHosted) fetch(endpoint,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(cfg=>{
    if(cfg && select.isConnected){linked=cfg.voices || (cfg.voice?{studio:cfg.voice}:{});providers=cfg.providers||{};needsCode=!!cfg.accessCode;options();if(scene.value!=='')syncScene(true);}
  }).catch(()=>{});
  function updateReader(){
    const provider=providers[select.value.slice(7)] || 'ElevenLabs';
    utilityDialog.querySelector('#voice-send-note').textContent='Read script sends this text to '+provider+' for AI narration.';
    utilityDialog.querySelector('#voice-provider-note').hidden=!select.value.startsWith('remote-');
    utilityDialog.querySelector('#voice-access-label').hidden=!needsCode;
  }
  select.onchange=()=>{
    stopReading();updateReader();
  };
  if(discoveryView?.legend || discoveryView?.active){scene.value=String(fieldScenes.length-1);syncScene(true);}
  utilityDialog.querySelector('#voice-stop').onclick=()=>{stopReading();status.textContent='Stopped.';};
  utilityDialog.querySelector('#voice-play').onclick=async()=>{
    stopReading();const text=script.value.trim().slice(0,2000);
    if(!text){status.textContent='Enter a script to read.';script.focus();return;}
    if(state.audio.mute){status.textContent='Turn off Mute all audio in Sound settings to listen.';return;}
    pauseRadio();
    const generation=voiceGeneration;
    try{
      if(select.value.startsWith('remote-')){
        const role=select.value.slice('remote-'.length);
        voiceCancel=new AbortController();status.textContent='Generating speech with '+(providers[role]||'ElevenLabs')+'…';
        const headers={'Content-Type':'application/json'};
        if(needsCode)headers.Authorization='Bearer '+utilityDialog.querySelector('#voice-access').value;
        const response=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({text,role}),signal:voiceCancel.signal});
        if(!response.ok){
          const message=await response.json().catch(()=>null);
          throw Error(typeof message==='string'?message:message?.error||'Reading unavailable ('+response.status+').');
        }
        const data=await response.blob();if(generation!==voiceGeneration)return;
        voiceAudio=new Audio(URL.createObjectURL(data));voiceAudio.onended=()=>{stopReading();status.textContent='Finished.';};await voiceAudio.play();if(generation===voiceGeneration)status.textContent=linked[role]+' is reading.';
      }else if(select.value==='device' && window.LeonidaFiles?.readScript){
        status.textContent=window.LeonidaFiles.readScript(text)?'Reading with the Android system voice.':'Android speech is unavailable. Check the text-to-speech engine in device settings.';
      }else if(window.speechSynthesis && window.SpeechSynthesisUtterance){
        const speech=new SpeechSynthesisUtterance(text);
        if(select.value!=='device')speech.voice=voices[Number(select.value)]||null;
        speech.onend=()=>{if(generation===voiceGeneration)status.textContent='Finished.';};
        speech.onerror=()=>{if(generation===voiceGeneration)status.textContent='This voice is unavailable. Select another device voice.';};
        status.textContent='Reading…';window.speechSynthesis.speak(speech);
      }else status.textContent='Speech synthesis is unavailable in this browser.';
    }catch(error){if(generation===voiceGeneration)status.textContent=error.message||'Playback unavailable.';}
  };
}
