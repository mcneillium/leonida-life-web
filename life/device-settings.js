// Device preferences never enter a playthrough or a shared link. A per-view override wins.
const qualityNames=['Automatic','Battery Saver','Balanced','High','Ultra'];
const qualityChoice=()=>{const n=shellPrefs().quality;return Number.isInteger(n) && qualityNames[n]?n:0;};
function qualityTier(){
  const selected=qualityChoice();
  if(selected)return selected;
  if(navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches)return 2;
  return matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency||8)<=4?2:3;
}
function qualityApply(){
  document.documentElement.dataset.quality=String(qualityTier());
}
document.addEventListener('DOMContentLoaded',qualityApply,{once:true});
function deviceSettings(){
  return '<section class="set-group" aria-labelledby="set-device"><h2 id="set-device">Graphics and storage</h2>'+
    '<div class="set-row set-stack"><label for="quality-preset"><strong>Graphics quality</strong></label>'+
    '<select id="quality-preset">'+qualityNames.map((s,i)=>'<option value="'+i+'"'+(qualityChoice()===i?' selected':'')+'>'+s+'</option>').join('')+'</select>'+
    '<small>Applies to Home and automatic 3D views. A view can reduce detail to keep movement smooth.</small></div>'+
    '<details class="device-storage"><summary>Storage and downloads</summary><div role="status">Checking this device…</div><div data-packs></div></details></section>';
}
function wireDeviceSettings(page){
  page.querySelector('#quality-preset').onchange=e=>{
    setShellPref('quality',Number(e.target.value));qualityApply();
  };
  const details=page.querySelector('.device-storage'),status=details.querySelector('[role=status]'),list=details.querySelector('[data-packs]');
  let busy=false;
  details.ontoggle=()=>{if(details.open && !busy)inspect();};
  const mb=n=>n<1e6?Math.ceil(n/1000)+' KB':(n/1e6).toFixed(1)+' MB';
  async function inspect(note=''){
    busy=true;
    list.replaceChildren();
    try{
      await latePart('lens');
      if(!details.isConnected)return;
      const installed=lensInstalled();
      const space=await navigator.storage?.estimate?.().catch(()=>null);
      const cacheNames='caches' in window?await caches.keys():[];
      const cache=cacheNames.includes(lensPack.cache)?await caches.open(lensPack.cache):null;
      const atlas=installed || !!(navigator.serviceWorker?.controller && await window.caches?.match('life/assets/discovery/overview.webp'));
      status.textContent=[note,space?.quota?mb(space.usage)+' used for this site · '+mb(Math.max(0,space.quota-space.usage))+' available within browser quota.':'Storage totals unavailable.',
        atlas?'Offline map overview available.':'Offline map overview unconfirmed.',installed?'Lens comes with the Android app.':'Removing a download keeps your progress. Lens can fetch it again when you use it.'].filter(Boolean).join(' ');
      const groups=[['Vehicle recognition',Object.values(lensPack.files)],['Objective reader',Object.values(lensTextFiles)],['Scene matching',[lensSceneFile]]];
      for(const [name,files] of groups){
        const bytes=files.reduce((n,f)=>n+f[1],0);
        const local=installed?files:cache?(await Promise.all(files.map(async f=>await cache.match(f[0])?f:null))).filter(Boolean):[];
        const complete=local.length===files.length;
        const row=document.createElement('div');
        row.className='set-row';
        row.innerHTML='<span><strong>'+name+'</strong><small>'+mb(bytes)+' · '+(installed?'Included':complete?'On device':local.length?'Partly downloaded':'On demand')+'</small></span>';
        // Settings can fetch the data-only scene references. Executable Lens components remain on their existing path.
        if(!installed && (local.length || (files[0]===lensSceneFile && crypto.subtle && 'caches' in window))){
          const button=document.createElement('button');
          button.className='button ghost';button.type='button';
          button.textContent=local.length?'Remove':'Download';
          button.setAttribute('aria-label',button.textContent+' '+name);
          button.onclick=async()=>{
            if(busy)return;
            if(local.length && !button.dataset.confirm){
              button.dataset.confirm='yes';button.textContent='Confirm removal';
              button.setAttribute('aria-label','Confirm removal of '+name);return;
            }
            busy=true;button.disabled=true;
            let result='';
            try{
              if(local.length){
                for(const [path] of local)await cache.delete(path);
                result=name+' removed from offline storage.';
              }else{
                if(space?.quota && space.quota-space.usage<bytes)throw Error();
                const [path,size,hash]=lensSceneFile;
                status.textContent='Checking scene references…';
                const response=await fetch(path,{cache:'no-cache',redirect:'error',credentials:'same-origin'});
                if(!response.ok || Number(response.headers.get('Content-Length'))>size)throw Error();
                // A compressed or chunked response may have no usable Content-Length.
                const reader=response.body?.getReader();
                if(!reader)throw Error();
                const body=new Uint8Array(size);
                let offset=0;
                for(;;){
                  const {value,done}=await reader.read();
                  if(done)break;
                  if(value.byteLength>size-offset){await reader.cancel();throw Error();}
                  body.set(value,offset);offset+=value.byteLength;
                }
                if(offset!==size)throw Error();
                if(!crypto.subtle || !await lensRight(body,size,hash))throw Error();
                const store=await caches.open(lensPack.cache);
                await store.put(path,new Response(body,{headers:{'Content-Type':'application/octet-stream'}}));
                result='Scene references verified and saved.';
              }
            }catch{result='Could not update storage. Check your connection and available space.';}
            await inspect(result);
          };
          row.append(button);
        }
        list.append(row);
      }
      // Only disposable viewer files in this installation. Keep shell art, screens, thumbnails and other apps.
      if(!installed && cacheNames.length){
        const scope=new URL('.',location.href), prefix=scope.pathname==='/'?'ll-field-':'ll-project:'+scope.pathname+':';
        const photos=[];
        for(const name of cacheNames.filter(n=>n.startsWith(prefix) && /^(?:shell\d+|[a-f0-9]{16})$/.test(n.slice(prefix.length)))){
          const store=await caches.open(name);
          for(const request of await store.keys()){
            const path=new URL(request.url);
            if(!path.href.startsWith(scope.href) || path.search || path.hash)continue;
            const file=path.href.slice(scope.href.length);
            if(/^life\/assets\/hd\/[a-z0-9-]+-(?:detail\.webp|original\.jpg)$/.test(file) &&
              !file.startsWith('https://mcneillium.github.io/leonida-life-media/life/assets/hd/jason-and-lucia-rooftop-'))photos.push([store,request]);
          }
        }
        if(photos.length){
          const row=document.createElement('div');
          row.className='set-row';
          row.innerHTML='<span><strong>Full-size photos</strong><small>'+photos.length+' cached files. Previews stay available. Reopening a photo can use data.</small></span>';
          const clear=document.createElement('button');
          clear.type='button';clear.className='button ghost';clear.textContent='Clear HD photos';
          clear.onclick=async()=>{
            if(busy)return;
            if(!clear.dataset.confirm){clear.dataset.confirm='yes';clear.textContent='Confirm clearing HD photos';return;}
            busy=true;clear.disabled=true;
            let removed=0;
            try{for(const [store,request] of photos)if(await store.delete(request))removed++;}catch{}
            await inspect(removed===photos.length?'Cached HD photos cleared.':'Some files could not be cleared.');
          };
          row.append(clear);list.append(row);
        }
      }
    } catch {status.textContent='Storage information is unavailable. Your progress is unchanged.';}
    finally{busy=false;}
  }
}

// Keep the actual controls and event handlers in place. Searching never changes a preference.
function wireSettingsFinder(page){
  const groups=[...page.querySelectorAll(':scope > .set-group')];
  const menu=document.createElement('div');
  menu.className='settings-finder';
  menu.innerHTML='<label class="settings-query">'+phoneGlyph('search')+
    '<input type="search" aria-label="Find a setting" placeholder="Find a setting" autocomplete="off" maxlength="80"></label>'+
    '<p role="status" aria-live="polite"></p><nav aria-label="Settings sections"></nav>';
  page.querySelector('.hub-hero').after(menu);
  const input=menu.querySelector('input'),status=menu.querySelector('p'),nav=menu.querySelector('nav');
  const sections=groups.map(group=>{
    const title=group.querySelector('h2');
    const button=document.createElement('button');
    button.type='button';button.textContent=title.textContent;
    button.onclick=()=>{
      title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'start'});
    };
    nav.append(button);
    const entries=[...group.querySelectorAll(':scope > .set-row, :scope > details')].map(node=>{
      let text=node.textContent;
      if(node.classList.contains('device-storage'))text+=' Lens offline space downloads scenes recognition HD photos cache vehicle recognition objective reader scene matching';
      if(node.querySelector('[data-shell-wall]'))text+=' background picture home screen';
      if(node.querySelector('[data-shell-appearance]'))text+=' dark light theme';
      if(node.querySelector('[data-preferences=spoilers]'))text+=' chapters';
      if(node.querySelector('[href="#session"]'))text+=' restore save transfer';
      return {node,text:normalise(title.textContent+' '+text)};
    });
    return {group,entries,button};
  });
  function apply(){
    const bits=normalise(input.value).split(/\s+/).filter(Boolean);
    let count=0;
    for(const {group,entries,button} of sections){
      let matches=0;
      for(const {node,text} of entries){
        node.hidden=!bits.every(bit=>text.includes(bit));
        if(!node.hidden)matches++;
      }
      group.hidden=button.hidden=!matches;
      count+=matches;
    }
    status.textContent=!bits.length?'':count?count+(count===1?' setting matches':' settings match'):'No matches. Try “wallpaper”, “spoilers” or “storage”.';
    nav.hidden=!count;
  }
  input.addEventListener('input',apply);
  input.addEventListener('keydown',e=>{
    if(e.key==='Escape' && input.value){e.stopPropagation();e.preventDefault();input.value='';apply();}
    if(e.key==='Enter')nav.querySelector('button:not([hidden])')?.click();
  });
}
