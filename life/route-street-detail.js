function routeStreetFiles(trail) {
  const map=fieldMapEditions.find(item=>item.id==='gtadb-day');
  if(!map?.native || !validDiscoveryTrail(trail))return [];
  const result=new Set();
  const stops=readableStops(trail);
  // Keep one ring of full resolution blocks around each stop. Include the lower
  // level for the same area so zooming out still shows roads when disconnected.
  for(const level of [map,map.native]){
    const density=2**level.sourceLevel,step=level.tileSize/density;
    const columns=Math.ceil(level.dimensions[0]/level.tileSize),rows=Math.ceil(level.dimensions[1]/level.tileSize);
    const origin=level.tileOrigin.map(v=>v*256/density);
    for(const p of stops){
      const x=Math.floor((p.x-origin[0])/step),y=Math.floor((p.y-origin[1])/step);
      for(let j=Math.max(0,y-1);j<=Math.min(rows-1,y+1);j++){
        for(let i=Math.max(0,x-1);i<=Math.min(columns-1,x+1);i++){
          result.add(mapEditionFile(map,(level===map?'':'native/')+i+'-'+j+'.'+level.tileFormat));
        }
      }
    }
  }
  for(const pin of stops){
    if(pin.shot && /^[\w-]+\.(jpg|webp)$/i.test(pin.shot))result.add(discoveryCaptureBase+pin.shot);
  }
  return [...result];
}
function routeStreetControls(){
  if(!packagedAndroid && !canInstallWeb)return '';
  return '<div class="route-street-controls"><button type="button" class="discovery-link" data-discovery="trail-download">Save street detail for these stops</button> <output aria-live="polite"></output></div>';
}
async function saveRouteStreets(trail,control,view){
  if(control.disabled)return;
  const files=routeStreetFiles(trail),status=control.parentElement.querySelector('output');
  if(!files.length){status.textContent='Street detail is unavailable for these stops.';return;}
  control.disabled=true;
  let port,timer;
  try{
    status.textContent='Preparing maps and location photographs…';
    if(packagedAndroid){
      for(const [index,file] of files.entries()){
        const response=await fetch(file+'?keepRoute=1',{cache:'no-store'});
        if(!response.ok)throw Error('Reconnect and retry to finish saving these stops.');
        await response.blob();
        status.textContent='Saving street detail · '+(index+1)+' of '+files.length+' files';
      }
    }else{
      const worker=await offlineWorker(),channel=new MessageChannel();
      port=channel.port1;
      await new Promise((resolve,reject)=>{
        function resetTimeout(){clearTimeout(timer);timer=setTimeout(()=>reject(Error('Offline setup timed out. Reload the app and retry.')),45000);}
        resetTimeout();
        port.onmessage=({data})=>{
          if(data.error){reject(Error(data.error));return;}
          if(data.ok){resolve();return;}
          resetTimeout();
          status.textContent='Saving street detail · '+data.count+' of '+files.length+' files';
        };
        worker.postMessage({type:'route-street-detail',files},[channel.port2]);
      });
    }
    const count=readableStops(trail).length;
    status.textContent='Saved for offline use around '+count+(count===1?' stop.':' stops.');
    if(discoveryView===view && control.isConnected){
      const select=view.page.querySelector('#discovery-theme');
      select.value='gtadb-day';select.dispatchEvent(new Event('change'));
    }
  }catch(error){status.textContent=error.message || 'Could not save the map. Reconnect and retry.';}
  finally{clearTimeout(timer);port?.close();control.disabled=false;}
}
