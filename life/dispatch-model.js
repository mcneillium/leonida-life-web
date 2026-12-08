// The optional model is fetched only when the player requests the download.
const fieldModel = {
  url:'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf',
  bytes:491400032,
  sha256:'74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db',
};
let fieldModelStatus='',fieldModelDownload=null,fieldModelInstalled=false;
let dispatchEngineRevision=0;
function savedDispatchEngine(){
  try{return localStorage.getItem('leonida.dispatch.engine');}catch{return '';}
}
function chooseDispatchEngine(engine){
  dispatchEngine=engine;dispatchEngineRevision++;
  try{localStorage.setItem('leonida.dispatch.engine',engine);}catch{}
}
const fieldModelFile='qwen25-'+fieldModel.sha256+'.gguf';
function canStoreFieldModel(){return Boolean(navigator.storage?.getDirectory && window.TransformStream && crypto.subtle);}
async function modelDirectory(){
  const root=await navigator.storage.getDirectory();
  return root.getDirectoryHandle('leonida-models',{create:true});
}
async function storedFieldModel(){
  if(!canStoreFieldModel())return null;
  try{
    const directory=await modelDirectory();
    const handle=await directory.getFileHandle(fieldModelFile);
    const file=await handle.getFile();
    return file.size===fieldModel.bytes?file:null;
  }catch(error){if(error.name==='NotFoundError')return null;throw error;}
}
async function hasFieldModel(){return Boolean(await storedFieldModel());}
function showModelStatus(text){
  fieldModelStatus=text;
  const status=document.getElementById('dispatch-model-status');
  if(status)status.textContent=text;
}
async function installFieldModel(file){
  if(fieldModelDownload || dispatchRun)return;
  const task=new AbortController();
  const selection=dispatchEngineRevision;
  fieldModelDownload=task;
  dispatchRefresh();
  try{
    if(!canStoreFieldModel())throw Error('Open the secure app to install an on-device model.');
    if(file && file.size!==fieldModel.bytes)throw Error('Choose the Qwen2.5-0.5B-Instruct Q4_K_M GGUF file (491,400,032 bytes).');
    if(!packagedAndroid && 'caches' in window){
      showModelStatus('Saving the offline inference engine…');
      const runtime=await caches.open(pocketCache);
      for(const path of ['life/pocket/wllama.mjs','life/pocket/wllama.wasm']){
        if(!await runtime.match(path))await runtime.add(new Request(new URL(path,document.baseURI),{signal:task.signal}));
      }
    }
    const directory=await modelDirectory();
    const handle=await directory.getFileHandle(fieldModelFile,{create:true});
    if(!handle.createWritable)throw Error('This browser cannot save the optional model. Pocket AI is available.');
    let stream=file?.stream();
    if(!stream){
      showModelStatus('Connecting to the model download…');
      const options={signal:task.signal,credentials:'omit',referrerPolicy:'no-referrer'};
      // Studio can install its local verified copy even when this PC is disconnected.
      let response=isHosted?await fetch('life/local-models/'+fieldModelFile,options):null;
      if(!response?.ok)response=await fetch(fieldModel.url,options);
      if(!response.ok || !response.body)throw Error('Download unavailable. Retry or choose a local model file.');
      stream=response.body;
    }
    // A writable OPFS stream commits on close. A failed checksum aborts the temporary
    // write, and the WebView never needs a 491 MB ArrayBuffer or an in-memory Blob.
    const hash=window.sha256.create(),writable=await handle.createWritable();
    let received=0,shown=-1;
    await stream.pipeThrough(new TransformStream({
      transform(chunk,controller){
        received+=chunk.byteLength;
        if(received>fieldModel.bytes)throw Error('Unexpected model size. The download was discarded.');
        hash.update(chunk);controller.enqueue(chunk);
        const percent=Math.floor(received*100/fieldModel.bytes);
        if(percent!==shown){showModelStatus((file?'Importing':'Downloading')+' and verifying Qwen · '+percent+'%');shown=percent;}
      },
      flush(){
        if(received!==fieldModel.bytes || hash.hex()!==fieldModel.sha256)throw Error('Incomplete or invalid model file. Check the download and retry.');
      }
    })).pipeTo(writable,{signal:task.signal});
    fieldModelInstalled=true;
    if(!task.signal.aborted && selection===dispatchEngineRevision)chooseDispatchEngine('field');
    showModelStatus('Qwen is installed on this device.');
  }catch(error){
    showModelStatus(task.signal.aborted?'Download cancelled.':error.name==='QuotaExceededError'?
      'Device storage is full. Free up space and retry.':error.message || 'Could not install the model.');
  }finally{
    task.abort();fieldModelDownload=null;dispatchRefresh();
  }
}
async function removeFieldModel(){
  if(fieldModelDownload || dispatchRun)return;
  try{
    const directory=await modelDirectory();
    try{await directory.removeEntry(fieldModelFile);}catch(err){if(err.name!=='NotFoundError')throw err;}
    fieldModelInstalled=false;
    if(dispatchEngine==='field')chooseDispatchEngine('reference');
    if(pocketModelId==='field')await releasePocketRunner();
    showModelStatus('Qwen removed from this device.');
  }catch{showModelStatus('Could not remove the model. Try again.');}
  dispatchRefresh();
}
function fieldModelControls(){
  if(location.protocol==='file:' || !canStoreFieldModel())return '';
  return '<details class="dispatch-model"><summary>On-device models</summary><p>Pocket AI uses SmolLM2. For a larger language model, install Qwen2.5 0.5B. Both run on this device.</p>'+
    (fieldModelInstalled?'<button type="button" class="button quiet" data-action="dispatch-model-remove">Remove Qwen · 491 MB</button>':
      fieldModelDownload?'<button type="button" class="button quiet" data-action="dispatch-model-cancel">Cancel download</button>':
      '<button type="button" class="button" data-action="dispatch-model-get">Install Qwen · 491 MB</button>'+
        '<label class="dispatch-import">Or choose its GGUF file<input type="file" id="dispatch-model-file" accept=".gguf"></label>')+
    '<small id="dispatch-model-status" role="status">'+esc(fieldModelStatus)+'</small></details>';
}
// Model storage can be evicted independently of the saved playthrough.
async function refreshModelAvailability(){
  try{
    const exists=await hasFieldModel();
    if(fieldModelDownload || exists===fieldModelInstalled)return;
    fieldModelInstalled=exists;
    if(!exists && dispatchEngine==='field')chooseDispatchEngine('reference');
    if(exists && savedDispatchEngine()==='field' && !dispatchRun)dispatchEngine='field';
    dispatchRefresh();
  }catch{ /* Guide lookup remains available without persistent storage. */ }
}
