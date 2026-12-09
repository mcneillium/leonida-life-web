// Search by meaning, on the player's device. "Somewhere to sell stolen stuff" finds Fences though no word is shared.
//
// life/assets/search/meaning.dat (built by life/build-meaning.py) has a table with a row of 256 small numbers for each piece of a word,
// from a small language model, and such a row for every section of text in the app's own records. What is typed becomes the mean of
// the rows of its pieces, and the records whose sections point the same way are the closest in meaning. That is a few million
// multiplications, about a millisecond or two: no network, no graphics chip, no library, and nothing typed leaves the device.
//
// The file comes in idle time (lateFetchAll in late-parts.js). Until it is here, and if it never comes or is damaged, meaningReady() is
// false and search is the word search of catalog-search.js alone.
//
// The story setting: a section counts only at the settings where its text may be read (a bit for each, worked out at build time by the
// app's own rules), and a record only if catalogVisible() lets it be named now.
// Words that say clothes or hair are wanted. Without one, "gator" is the animal and not the T-shirt.
const meaningDress=/\b(cloth\w*|wear\w*|outfits?|dress\w*|fashion|shirts?|t ?shirts?|tees?|tops?|trousers|pants|jeans|shorts|skirts?|jackets?|coats?|hood\w*|suits?|shoes?|boots?|sneakers|trainers|heels|sandals|socks|hats?|caps?|glasses|sunglasses|shades|masks?|gloves|belts?|bags?|jewel\w*|chains?|necklaces?|earrings?|rings?|watch\w*|hair\w*|beards?|braids?|swimwear|swimsuits?|bikinis?|underwear|lingerie|bras?)\b/i;
let meaningHeld=null,meaningLoading=null,meaningOff=false; // meaningOff: for measuring search without it
const meaningReady=()=>meaningHeld!==null && !meaningOff;
// How words and meaning are weighed against each other, set on the development queries (docs/SEARCH_EVALUATION.md, section 11). A record
// gets `words` for a perfect match of every word in its title, `every` when it holds all the words as typed, `name` or `start` when three
// words or more are its whole name or the start of it, and how close its meaning is (about .3 to .8). In place of the last, records without a
// vector get `none`, map pins that hold all of several words `pin`, and rows of raw data `raw`; one that has a vector and holds all the words
// never gets less than `floor`. `old` comes off records of the other games. A record that only the meaning finds needs `least`, no more than
// `spread` behind the closest, and at most `most` come in. `filter` is where the records Intel picked out go; a record as close as `same` goes
// above them. `taste` is all that memoryBoost() can add. What `every`,
// `floor` and `pin` give is for words in the name or the kind: `body` is how fast it shrinks when they stand somewhere in the text.
// `dress` comes off clothes and hair when no word asks for them.
const meaningWeights={words:.35,every:.2,name:1,start:.5,none:.3,floor:.4,pin:.4,raw:-.3,old:.8,same:.84,body:4,dress:.2,tail:.3,least:.4,spread:.3,most:24,filter:1.5,taste:.05};

function meaningRead(buffer) {
  const bytes=new Uint8Array(buffer),size=new DataView(buffer).getUint32(4,true);
  if(String.fromCharCode(...bytes.subarray(0,4))!=='LLM1')throw Error('Not the search table');
  const info=JSON.parse(new TextDecoder().decode(bytes.subarray(8,8+size))),pieces=info.pieces.split(' '),half=info.dims/2,count=info.sections;
  if(!Array.isArray(info.docs) || !Array.isArray(info.settings) || !Object.values(info.slang).every(plain=>typeof plain==='string'))throw Error('Not a table this app can read');
  let at=8+size;
  const take=length=>bytes.slice(at,at+=length); // a copy: the rest of the buffer is let go
  const lengths=take(pieces.length),rows=take(pieces.length*half),pairs=length=>new Uint16Array(take(length*2).buffer);
  const owner=pairs(count),open=pairs(count),packed=take(count*half);
  if(at!==bytes.length || packed.length!==count*half)throw Error('The search table is cut short');
  const sections=new Int8Array(count*info.dims),scale=new Float32Array(count);
  for(let s=0,from=0,to=0;s<count;s++) {
    let sum=0;
    for(let i=0;i<half;i++) {
      const pair=packed[from++],a=(pair&15)-8,b=(pair>>4)-8;
      sections[to++]=a;sections[to++]=b;sum+=a*a+b*b;
    }
    scale[s]=sum?1/Math.sqrt(sum):0;
  }
  const words=info.words.split(' '),slang=new Map(Object.entries(info.slang));
  const held={dims:info.dims,settings:info.settings,paths:info.docs,pieces:new Map(pieces.map((piece,i)=>[piece,i])),lengths,rows,owner,open,sections,scale,
    words,known:new Set(words),slang,phrases:[...slang.keys()].filter(key=>key.includes(' ')),fixes:new Map(),docs:null,last:null};
  // The file proves itself: a sentence whose vector was worked out when it was built has to come out the same here.
  const probe=meaningVector(info.probe[0],held);
  if(!probe || !(probe.reduce((sum,x,i)=>sum+x*info.probe[1][i],0)>=.995))throw Error('The search table does not add up');
  return held;
}
// Puts a good copy where a damaged one was saved, so that it is not fetched again on every visit.
async function meaningMend(file,copy) {
  for(const name of await caches.keys()) if(await caches.match(file,{cacheName:name}))return (await caches.open(name)).put(file,copy);
}
// Resolves to true once the table is ready and to false if it cannot be had now. A failed try may be made again.
function meaningLoad() {
  if(meaningHeld)return Promise.resolve(true);
  if(typeof DecompressionStream!=='function')return Promise.resolve(false);
  const file=ASSETS+'search/meaning.dat';
  const get=past=>fetch(file+past).then(async response=>{
    if(!response.ok)throw Error('Unavailable');
    const copy=past && window.caches?response.clone():null;
    const held=meaningRead(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if(copy)meaningMend(new URL(file,document.baseURI).href,copy).catch(()=>{});
    return held;
  });
  // offline.js keeps the file when it passes through. On a first visit the worker may not be there yet: ask once more when it is.
  const worker=canInstallWeb && !offlineShellOff && navigator.serviceWorker;
  if(!meaningLoading && worker && !worker.controller)worker.addEventListener('controllerchange',()=>fetch(file).then(again=>again.arrayBuffer()).catch(()=>{}),{once:true});
  // The second try has an address that no cache holds, for a copy that was saved damaged.
  return meaningLoading||=get('').catch(()=>get('?again='+Date.now())).then(held=>{
    meaningHeld=held;
    // Somebody is looking at an empty list: the words found nothing, the meaning may.
    const field=document.getElementById('global-search');
    if(field && document.querySelector('#global-results .search-none'))field.dispatchEvent(new InputEvent('input',{bubbles:true}));
    if(discoveryView?.page?.isConnected && normalise(discoveryView.query) && !discoveryView.stack)discoveryResults(); // the map's search may have a list to offer
    return true;
  }).catch(()=>{meaningLoading=null;return false;});
}

// Which of the settings the sections were sorted by is the player's now; -1 when everything is shown.
function meaningSetting(held) {
  if(!state.spoilers)return -1;
  const level=storyLevel(),name=!storyChosen()?'new':level==='where'?Math.max(0,Math.min(5,state.chapter)):level;
  return held.settings.indexOf(name);
}
// A word cut into the pieces the table has, the longest first, as the model was made.
function meaningPieces(word,held) {
  const found=[];
  for(let at=0;at<word.length;) {
    let end=word.length,piece;
    for(;end>at;end--) if((piece=held.pieces.get((at?'##':'')+word.slice(at,end)))!==undefined)break;
    if(end===at)return [];
    found.push(piece);at=end;
  }
  return found;
}
// Letters changed, missing, extra or swapped between two words, counted up to `most`.
function meaningDistance(a,b,most) {
  if(Math.abs(a.length-b.length)>most)return most+1;
  let before=null,row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++) {
    const next=[i];let least=i;
    for(let j=1;j<=b.length;j++) {
      let cost=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));
      if(i>1 && j>1 && a[i-1]===b[j-2] && a[i-2]===b[j-1])cost=Math.min(cost,before[j-2]+1);
      next.push(cost);if(cost<least)least=cost;
    }
    if(least>most)return most+1;
    before=row;row=next;
  }
  return row[b.length];
}
// The word that was meant: the word itself if it is one, the commonest word it starts if it is the last and half typed, or the closest
// word of the app's own text. Words are in order of how common they are, so the first of equals is taken.
function meaningSpelt(word,last,held) {
  if(word.length<3 || /\d/.test(word) || held.known.has(word) || held.pieces.has(word) || catalogIndex().terms.has(word))return word;
  const key=last?word+'…':word;
  if(held.fixes.has(key))return held.fixes.get(key);
  let best=last?held.words.find(other=>other.startsWith(word)):undefined;
  if(!best && word.length>3) {
    const most=word.length>6?2:1;let low=most+1;
    for(const other of held.words) {
      const away=meaningDistance(word,other,most);if(away>most)continue;
      const cost=away+(other[0]===word[0]?0:.6);
      if(cost<low){low=cost;best=other;}
    }
  }
  if(held.fixes.size>400)held.fixes.clear();
  held.fixes.set(key,best||'');
  return best||'';
}
// The words of a query as the table reads them: slang put plainly and spelling put right. `lost` counts words nothing is known of.
function meaningWords(query,held) {
  let text=' '+normalise(query.replace(/&#?\w+;/g,' ')).replace(/\bgta( (?:vi|6))?\b/g,' ').replace(/ +/g,' ').trim()+' ';
  for(const phrase of held.phrases)text=text.replace(' '+phrase+' ',' '+held.slang.get(phrase)+' ');
  const typed=text.trim().split(' ').slice(0,24),out=[];let lost=0;
  typed.forEach((word,i)=>{
    const plain=held.slang.get(word);
    if(plain!==undefined){if(plain)out.push(...plain.split(' '));return;}
    const spelt=meaningSpelt(word,i===typed.length-1,held);
    if(spelt)out.push(spelt);else lost++;
  });
  return {words:out,lost};
}
function meaningVector(text,held) {
  const sum=new Float32Array(held.dims),half=held.dims/2;let any=false;
  for(const word of text.split(' ')) for(const piece of meaningPieces(word,held)) {
    any=true;
    let square=0;const from=piece*half;
    for(let i=0;i<half;i++){const pair=held.rows[from+i],a=(pair&15)-8,b=(pair>>4)-8;square+=a*a+b*b;}
    const by=square?held.lengths[piece]/Math.sqrt(square):0;
    for(let i=0;i<half;i++){const pair=held.rows[from+i];sum[2*i]+=((pair&15)-8)*by;sum[2*i+1]+=((pair>>4)-8)*by;}
  }
  let length=0;for(const x of sum)length+=x*x;
  if(!any || !length)return null;
  length=Math.sqrt(length);
  for(let i=0;i<sum.length;i++)sum[i]/=length;
  return sum;
}
// A query that is nothing but one word or phrase of slang, put plainly: "gator" is "alligator". Empty for any other. The word search is asked
// for that as well, so that a record is found by its proper name.
function meaningPlain(query) {
  return meaningHeld?.slang.get(normalise(query)) || '';
}
// How close in meaning each record is to the query, from -1 to 1: its closest open section. Records without a section are left out.
function meaningScores(query) {
  const held=meaningHeld,index=catalogIndex(),setting=meaningSetting(held);
  if(held.docs?.index!==index)held.docs={index,list:held.paths.map(path=>index.byPath.get(path))};
  const {words,lost}=meaningWords(query,held);
  // Input that is half nonsense or more has no meaning to go by, nor has a lone letter.
  if(!words.length || lost>=words.length || words.join('').length<3)return null;
  const text=words.join(' ');
  if(held.last?.text===text && held.last.setting===setting && held.last.index===index)return held.last.scores;
  const vector=meaningVector(text,held);
  if(!vector)return null;
  const {dims,sections,scale,owner,open}=held,best=new Float32Array(held.paths.length).fill(-1);
  for(let s=0,at=0;s<owner.length;s++,at+=dims) {
    if(setting>=0 && !(open[s]>>setting&1) || setting<0 && state.spoilers)continue;
    let sum=0;
    for(let i=0;i<dims;i+=4)sum+=vector[i]*sections[at+i]+vector[i+1]*sections[at+i+1]+vector[i+2]*sections[at+i+2]+vector[i+3]*sections[at+i+3];
    sum*=scale[s];
    if(sum>best[owner[s]])best[owner[s]]=sum;
  }
  const scores=new Map();
  held.docs.list.forEach((doc,i)=>{if(doc && best[i]>(scores.get(doc) ?? -1))scores.set(doc,best[i]);});
  held.last={text,setting,index,scores};
  return scores;
}
// What Intel reads out of the query: "cars under 20k", "fastest bike", "fishing near key lento". Its records in its order.
// It is not asked again while it is answering, should it ever search with catalogSearch() itself.
let meaningAsking=false;
function meaningFilter(query) {
  if(meaningAsking || typeof intelQuick!=='function')return [];
  meaningAsking=true;
  let answer=null;
  try {
    answer=intelQuick(query);
    // A list ("93 matches for cars, up to $20,000") gets no card above the results, but with a figure in it its records are what was asked for.
    if(!answer && intelFix(normalise(query).split(' ').at(-1))===normalise(query).split(' ').at(-1)) {
      const list=intelClean(intelGuard(intelEngine(query,null)));
      if(list?.intent==='list' && list.known && !list.hiddenAll && list.query?.filters?.some(filter=>/[0-9]/.test(filter.label)))answer=list;
    }
  } catch { /* no filter to read */ } finally {meaningAsking=false;}
  return ['rank','pins','list'].includes(answer?.intent)?(answer.items || []).map(entry=>catalogIndex().byPath.get(entry.href)).filter(Boolean).slice(0,8):[];
}
// The order of the list. `hits` is what the words found (catalogWordSearch). Each record has a place on one scale: how well its words
// match, plus how close its meaning is. Records that share only the meaning come in when they are close enough. Without the table the
// order is that of the words alone.
let meaningTotals=new Map(); // how well each record did in the last search
function meaningRank(query,hits,wanted,group='') {
  const plain=meaningReady()?meaningPlain(query):'';
  if(plain) {
    const aside=catalogSetAside,also=catalogWordSearch(plain,group),most=new Map(hits.pairs);
    catalogSetAside=aside;
    for(const [doc,score] of also.pairs)most.set(doc,Math.max(score,most.get(doc) || 0));
    hits={...hits,pairs:[...most].sort((a,b)=>b[1]-a[1]),words:Math.max(1,hits.words),strict:new Set([...hits.strict,...also.strict])};
  }
  let scores=null;
  try {scores=meaningReady()?meaningScores(query):null;} catch {meaningHeld=null;} // a table that cannot be used: words alone
  const weigh=meaningWeights,asked=meaningReady()?meaningFilter(query).filter(wanted):[];
  // The word search leaves these out of a query: "sell car" is every record with a car in it. Here they count.
  const trade=/\b(buy|purchase|cost|price|sells?)\b/.test(normalise(query)),full=64*Math.max(1,hits.words+(trade?1:0)),place=new Map(),dressing=meaningDress.test(query);
  for(const [doc,score] of hits.pairs) {
    let total=weigh.words*score/full;
    if(scores) {
      const strict=hits.strict.has(doc) && !trade,firm=strict?weigh.body?Math.min(1,weigh.body*score/full):1:0;
      if(doc.data.base && (doc.data.base[3]!=='GTA VI' || doc.data.base[2]!=='en'))total-=weigh.old;
      if(doc.data.style && !dressing)total-=weigh.dress;
      total+=weigh.every*firm;
      if(hits.words>2)total+=doc.name===hits.phrase?weigh.name:doc.name.startsWith(hits.phrase)?weigh.start:0;
      const close=scores.get(doc);
      total+=close===undefined?(doc.data.table?weigh.raw:doc.data.pin && strict && hits.words>1?weigh.none+(weigh.pin-weigh.none)*firm:weigh.none):strict?Math.max(close,weigh.floor*firm):close;
    }
    place.set(doc,total);
  }
  if(scores) {
    const near=[...scores].filter(([doc,score])=>score>=weigh.least && !place.has(doc) && wanted(doc)).sort((a,b)=>b[1]-a[1]);
    const names=new Set(hits.pairs.map(([doc])=>doc.name));let added=0;
    for(const [doc,score] of near) {
      if(added>=weigh.most || score<near[0][1]-weigh.spread)break;
      if(names.has(doc.name))continue; // a mission has up to three records of one name; the closest stands for them
      names.add(doc.name);place.set(doc,score);added++;
    }
  }
  asked.forEach((doc,i)=>place.set(doc,weigh.filter-i*.01));
  // A guide on just what was asked ("Fastest cars") stands above the records Intel picked out.
  if(asked.length && scores)for(const [doc,score] of scores)if(score>=weigh.same && place.has(doc) && !asked.includes(doc))place.set(doc,weigh.filter+score);
  meaningTotals=place;
  const list=[...place].sort((a,b)=>b[1]-a[1]); // equals stay in the order of the words
  // The player's own taste, if the app knows it: memoryBoost(doc) gives 0 to 1, worth less than any clear difference between two records.
  if(typeof memoryBoost==='function') {
    const top=list.splice(0,60).map(([doc,score])=>[doc,score+weigh.taste*Math.max(0,Math.min(1,Number(memoryBoost(doc)) || 0))]);
    list.unshift(...top.sort((a,b)=>b[1]-a[1]));
  }
  // "Closest matches" when the first was found by its meaning, or by words that only stand somewhere in its text.
  const first=list[0]?.[0],found=first && hits.pairs.find(pair=>pair[0]===first);
  catalogClose=!!first && !asked.length && !!scores && (!found || found[1]/full<.25) && !first.name.includes(hits.phrase || query);
  // Then records far behind the first are only there for a stray word ("back" in "get my car back").
  const least=catalogClose?list[0][1]-weigh.tail:-Infinity;
  return list.filter((pair,i)=>i<3 || pair[1]>=least).map(pair=>pair[0]);
}
