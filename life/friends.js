const friendToken = /^[A-Za-z0-9_-]{43}$/;
const friendGroups = {missions:'Missions',objectives:'Mission objectives',steps:'Guide steps',finds:'Map finds',scans:'Vehicle scans'};
const friendStorage = () => 'leonida-friends-v1:'+STATE_KEY;
// The shape the Worker accepts; anything else from the network is refused before it is saved or shown.
const validFriendCard = card => !!card && typeof card.name==='string' && card.name.length<=48 && Number.isSafeInteger(card.revision) &&
  Object.keys(friendGroups).every(g=>Array.isArray(card[g]) && card[g].every(id=>typeof id==='string'));
const friendBook = key => JSON.parse(localStorage.getItem(key) || '{"contacts":[]}');
const writeFriendBook = (key,book) => localStorage.setItem(key,JSON.stringify(book));
const friendBytes = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
let friendCatalogue;
const friendSyncTimers = new Map();
const friendJobs = new Map();

function catalogueForFriends() {
  if(friendCatalogue)return friendCatalogue;
  const groups=Object.fromEntries(Object.keys(friendGroups).map(k=>[k,new Map()]));
  for(const m of missions){
    groups.missions.set(m.id,{label:m.title,guard:m});
    for(const [i,obj] of objectiveRows(m).entries())
      groups.objectives.set(m.id+'/'+i,{label:m.title+' · '+obj.label,guard:m});
  }
  for(const g of companionGuides)for(const s of g.steps)
    groups.steps.set(g.id+'/'+s.id,{get label(){return g.title+' · '+(s.title || s.body);},guard:g}); // a trading card's title follows the story
  for(const p of discoveryRecords().rows)groups.finds.set(p.id,{label:p.name,pin:p});
  for(const [id,name] of communityReference.vehicles)groups.scans.set(String(id),{label:typeof name==='string'?name:String(id)});
  friendCatalogue=groups;return groups;
}
function myFriendCard(name) {
  const card={name,missions:[],objectives:[],steps:[],finds:[...state.discoveryFound],scans:state.vehicleScans.map(String)};
  for(const m of missions){
    const rows=objectiveRows(m), ticks=new Set(state.missionObjectives[m.id] || []);
    rows.forEach((r,i)=>{if(ticks.has(r.key))card.objectives.push(m.id+'/'+i);});
    const guide=m.guide && findItem('guide',m.guide);
    if((rows.length && rows.every(r=>ticks.has(r.key))) || (guide?.steps.length && readProgress(guide).done===guide.steps.length) ||
       state.queue.some(s=>s.key===itemKey(m) && s.done))card.missions.push(m.id);
  }
  for(const g of companionGuides)for(const id of recordFor(g).steps)card.steps.push(g.id+'/'+id);
  for(const key of Object.keys(friendGroups))card[key]=[...new Set(card[key])].sort();
  return card;
}
async function friendRequest(method,token,card) {
  const res=await fetch(friendEndpoint,{method,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    headers:{Authorization:'Bearer '+token,...(card?{'Content-Type':'application/json'}:{})},body:card?JSON.stringify(card):undefined,
    signal:AbortSignal.timeout(15000)});
  if(!res.ok){
    const error=Error(res.status===404?'This friend code is unavailable. Ask for a current code.':res.status===429?'Too many requests. Try again in a minute.':'The progress service could not save or load this card. Try again.');
    error.status=res.status;throw error;
  }
  return res.json();
}
function serializeFriendJob(key,fn) {
  const previous=friendJobs.get(key) || Promise.resolve();
  const job=previous.catch(()=>{}).then(fn);
  friendJobs.set(key,job);
  job.finally(()=>{if(friendJobs.get(key)===job)friendJobs.delete(key);}).catch(()=>{});
  return job;
}
function publishFriendCard(key,owner,card) {
  return serializeFriendJob(key,async()=>{
    const book=friendBook(key);
    if(book.sharing?.owner!==owner)return;
    const digest=friendBytes(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(card)))));
    if(digest===book.sharing.digest && Date.now()-book.sharing.sent<86400000)return;
    const revision=Math.max(Date.now(),(book.sharing.sent || 0)+1);
    await friendRequest('PUT',book.sharing.owner,{...card,revision});
    const fresh=friendBook(key);
    if(fresh.sharing?.owner===book.sharing.owner){
      Object.assign(fresh.sharing,{sent:revision,digest});writeFriendBook(key,fresh);
    }
  });
}
function scheduleFriendSync(){
  const key=friendStorage(),sharing=friendBook(key).sharing;
  if(!sharing)return;
  // A player can leave this playthrough before the delayed write runs.
  const card=myFriendCard(sharing.name);
  clearTimeout(friendSyncTimers.get(key));
  friendSyncTimers.set(key,setTimeout(()=>{
    friendSyncTimers.delete(key);
    publishFriendCard(key,sharing.owner,card).catch(()=>{});
  },900));
}
document.addEventListener('life-saved',scheduleFriendSync);
window.addEventListener('online',scheduleFriendSync);
window.addEventListener('pageshow',scheduleFriendSync);

const friendReportPage='https://www.facebook.com/leonida.life.gta6';
function renderFriends() {
  const key=friendStorage(),book=friendBook(key),sharing=book.sharing;
  const fromHash=location.hash.split('/')[1] || '';
  const selected=book.contacts.find(c=>c.code===book.selected) || book.contacts[0];
  main.innerHTML='<section class="page-shell crew-page">'+pageHeading('MY SESSION','Friends','Compare the missions, checklist steps and map finds you each mark in Leonida Life.')+
    '<div class="crew-tools"><section><h2>Your friend code</h2>'+
    (sharing?'<p>Sharing as <strong>'+esc(sharing.name)+'</strong>. Anyone with this code can see your recorded progress.</p><label>Share this code<input readonly class="crew-code" value="'+esc(sharing.code)+'"></label><div class="crew-actions"><button data-crew="share">Share code</button><button data-crew="stop">Stop sharing</button></div>':
    '<p>Choose a display name to share your progress. Notes, email and saved routes stay private.</p><form data-crew-form="start"><label>Display name<input name="name" required maxlength="48" autocomplete="off" aria-describedby="crew-rules"></label><p id="crew-rules" class="crew-rules">Names must not be offensive or pretend to be someone else. You can stop sharing at any time.</p><button>Start sharing</button></form>')+
    '</section><section><h2>Add a friend</h2><form data-crew-form="add"><label>Their code or invite link<input name="invite" required maxlength="320" value="'+esc(friendToken.test(fromHash)?fromHash:'')+'" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button>Add friend</button></form><p>Exchange codes so you can both see each other’s progress.</p></section></div>'+
    '<p class="crew-status" role="status"></p><section class="crew-compare"><h2>Compare playthroughs</h2>'+
    (!selected?'<p>Your first comparison appears here when you add a friend.</p>':
    '<label>Friend<select class="crew-select">'+book.contacts.map(c=>'<option value="'+esc(c.code)+'" '+(selected.code===c.code?'selected':'')+'>'+esc(c.card.name)+'</option>').join('')+'</select></label><div class="crew-actions"><button data-crew="refresh">Refresh progress</button><button data-crew="remove">Remove friend</button></div>'+
    // There is no report service: the route is a message to the studio on its public page, and the words say so.
    '<p class="crew-report"><a href="'+friendReportPage+'" target="_blank" rel="noopener noreferrer">Report this name</a> opens our Facebook page in your browser, where you can send us a message about it.</p><div class="crew-results"></div>')+'</section></section>';
  const panel=main.querySelector('.crew-page'),status=panel.querySelector('[role=status]');
  // Keep an incoming invite visible. Returning players can go straight to the comparison.
  if (selected && !fromHash) panel.append(panel.querySelector('.crew-tools'));
  const message=s=>{if(panel.isConnected)status.textContent=s;};
  const repaint=s=>{if(panel.isConnected){renderFriends();main.querySelector('.crew-status').textContent=s;}};
  async function loadContact(code){
    const card=await friendRequest('GET',code);
    if(!validFriendCard(card))throw Error('Unrecognized progress card.');
    const current=friendBook(key);
    if(current.sharing?.code===code)throw Error('This is your own code. Paste your friend’s code here.');
    const existing=current.contacts.find(c=>c.code===code);
    if(existing)existing.card=card;else current.contacts.push({code,card});
    current.selected=code;writeFriendBook(key,current);
  }
  async function perform(button,fn){
    button.disabled=true;
    try{await fn();}catch(e){
      if(!button.isConnected)return;
      // Forms may be several screens from the comparison on a small phone.
      button.before(status);
      message(e instanceof TypeError?'Could not connect. Check your connection and try again.':e.message);
      status.scrollIntoView({block:'center'});
    }
    finally{button.disabled=false;}
  }
  panel.onsubmit=e=>{
    e.preventDefault();const form=e.target;
    perform(form.querySelector('button'),async()=>{
      if(form.dataset.crewForm==='start'){
        const name=form.elements.name.value.trim();if(!name)throw Error('Enter a display name.');
        if(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]/.test(name))throw Error('A display name cannot contain < or > or control characters.');
        const owner=friendBytes(crypto.getRandomValues(new Uint8Array(32)));
        const code=friendBytes(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner))));
        const current=friendBook(key);current.sharing={name,owner,code};writeFriendBook(key,current);
        try{await publishFriendCard(key,owner,myFriendCard(name));}catch(e){const latest=friendBook(key);if(latest.sharing?.owner===owner){delete latest.sharing;writeFriendBook(key,latest);}throw e;}
        repaint('Your progress is ready to share.');
      }else{
        let code=form.elements.invite.value.trim();
        if(code.includes('#friends/'))code=code.split('#friends/').pop();
        if(!friendToken.test(code))throw Error('Paste the full friend code or invitation link.');
        if(code===sharing?.code)throw Error('This is your own code. Paste your friend’s code here.');
        await loadContact(code);repaint('Friend added. Their shared progress is shown below.');
      }
    });
  };
  panel.onclick=e=>{
    const btn=e.target.closest('[data-crew]');if(!btn)return;
    perform(btn,async()=>{
      const action=btn.dataset.crew;
      if(action==='share'){
        const url='https://leonidalife.app/play.html#friends/'+sharing.code;
        if(navigator.share){try{await navigator.share({title:'Leonida Life friend invite',url});}catch(e){if(e.name!=='AbortError')throw e;}}
        else {try{await navigator.clipboard.writeText(url);message('Invite link copied.');}catch{panel.querySelector('.crew-code').select();message('Copy the selected code and send it to your friend.');}}
      }
      if(action==='stop'){
        await serializeFriendJob(key,async()=>{await friendRequest('DELETE',sharing.owner);const current=friendBook(key);if(current.sharing?.owner===sharing.owner){delete current.sharing;writeFriendBook(key,current);}});
        repaint('Sharing stopped. This code has expired.');
      }
      if(action==='remove'){const current=friendBook(key);current.contacts=current.contacts.filter(c=>c.code!==selected.code);writeFriendBook(key,current);repaint('Friend removed.');}
      if(action==='refresh'){await loadContact(selected.code);repaint('Latest shared progress loaded.');}
    });
  };
  if(selected){
    panel.querySelector('.crew-select').onchange=e=>{const current=friendBook(key);current.selected=e.target.value;writeFriendBook(key,current);renderFriends();};
    renderFriendComparison(panel.querySelector('.crew-results'),selected.card);
    friendRequest('GET',selected.code).then(card=>{
      if(!panel.isConnected || key!==friendStorage())return;
      const current=friendBook(key),contact=current.contacts.find(c=>c.code===selected.code);
      if(!contact || !validFriendCard(card) || card.revision<=contact.card.revision)return;
      contact.card=card;writeFriendBook(key,current);
      renderFriendComparison(panel.querySelector('.crew-results'),card);
    }).catch(err=>{
      if(!panel.isConnected)return;
      if(err.status===404){
        const current=friendBook(key);current.contacts=current.contacts.filter(c=>c.code!==selected.code);writeFriendBook(key,current);
        repaint('This friend code is no longer shared. Ask for a new code.');
      }else message('Showing the last comparison saved on this device.');
    });
  }
}
function renderFriendComparison(target,other) {
  const mine=myFriendCard('You'),catalog=catalogueForFriends();
  const filters=[...target.querySelectorAll('.crew-filters select')].map(select=>select.value);
  const date=new Date(other.revision).toLocaleString();
  target.innerHTML='<p>Last shared '+esc(date)+'</p><table><thead><tr><th>Progress</th><th>You</th><th>'+esc(other.name)+'</th><th>Both</th></tr></thead><tbody>'+
    Object.entries(friendGroups).map(([id,label])=>{const yours=new Set(mine[id]);return '<tr><th>'+label+'</th><td>'+yours.size+'</td><td>'+other[id].length+'</td><td>'+other[id].filter(x=>yours.has(x)).length+'</td></tr>';}).join('')+
    '</tbody></table><div class="crew-filters"><label>Activity<select>'+Object.entries(friendGroups).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label>'+
    '<label>Show<select><option value="them">Only '+esc(other.name)+'</option><option value="me">Only you</option><option value="both">Both</option></select></label></div><div class="crew-items"></div>';
  const [group,which]=target.querySelectorAll('select'),items=target.querySelector('.crew-items');
  if(filters.length===2){group.value=filters[0];which.value=filters[1];}
  let limit=40;
  function paint(){
    const a=new Set(mine[group.value]),b=new Set(other[group.value]);
    const chosen=which.value==='me'?[...a].filter(x=>!b.has(x)):which.value==='them'?[...b].filter(x=>!a.has(x)):[...a].filter(x=>b.has(x));
    let hidden=0;const labels=[];
    for(const id of chosen){
      const row=catalog[group.value].get(id);if(!row)continue;
      if((row.guard && !allowed(row.guard,state)) || (row.pin && state.spoilers && (!publicDiscoveryKinds.has(row.pin.kind) || discoveryLater(row.pin)))){hidden++;continue;}
      labels.push(String(row.label));
    }
    labels.sort((a,b)=>a.localeCompare(b));
    items.innerHTML=(labels.length?'<ul>'+labels.slice(0,limit).map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'<p>No visible entries in this comparison.</p>')+
      (hidden?'<p>'+hidden+' hidden by your spoiler settings.</p>':'')+(labels.length>limit?'<button type="button">Show more</button>':'');
    if(labels.length>limit)items.querySelector('button').onclick=()=>{limit+=40;paint();};
  }
  target.closest('.crew-page').addEventListener('storychange',paint);
  group.onchange=which.onchange=()=>{limit=40;paint();};paint();
}
