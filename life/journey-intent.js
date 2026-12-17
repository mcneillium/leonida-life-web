// A narrow fallback for short route requests. No origin, district, place or fact can come from this model.
const journeyIntentWeights = [0.8084, 0.3045, -0.4182, -0.4848, -0.3132, 3.4564, 2.0907, 2.4548, 3.0233, 2.3257, -6.3812, -2.5618, 0.0, 1.1714, -5.1768, 2.7533, 1.5066, 1.0324, 0.6027];
function journeyIntentSlots(question,follow){
  if(typeof question!=='string' || question.length>150 || /[^\x20-\x7e’‘]|[^\w\s.,'’‘?!-]|(?:^|\s)-\d|\d[.,-]\d/.test(question))return null;
  if(/\b(?:timebox|topic)\b/i.test(question))return null;
  const words=normalise(question)
    .replace(/\b(?:a |one )?quarter (?:of (?:an? )?)?hour\b/g,'15 minutes')
    .replace(/\bhalf (?:an? )?hour\b/g,'30 minutes')
    .replace(/\b(?:an|one|a whole) hour\b/g,'60 minutes')
    .replace(/\b(?:five|ten|fifteen|twenty|thirty|forty|forty five|sixty|ninety)\b(?= min)/g,
      w=>({five:5,ten:10,fifteen:15,twenty:20,thirty:30,forty:40,'forty five':45,sixty:60,ninety:90})[w])
    .replace(/\b(\d+)\s*min(?:ute)?s?\b/g,'$1min');
  const times=Array.from(words.matchAll(/\b(\d+)min\b/g));
  const goals=Array.from(words.matchAll(/\b(photos?|pictures?|pics?|cars?|vehicles?|nature|wildlife|collect[ia]bles?|variety|mixed|mix)\b/g));
  if(times.length>1 || goals.length>1)return null;
  const minutes=Number(times[0]?.[1]||0), raw=goals[0]?.[1], goal=raw &&
    (/^collect/.test(raw)?'collectibles':/^(car|vehicle)/.test(raw)?'cars':/^(wildlife|nature)/.test(raw)?'nature':/^(ph|pic)/.test(raw)?'photos':'variety');
  if(times.length && !(minutes>=5 && minutes<=120))return null;
  const bare=words.replace(/\b\d+min\b/g,'timebox').replace(goals[0]?.[0] || '\0','topic');
  // Even in a planning conversation, ownership, instructions, direct lookups and taking a picture
  // are separate actions. Never silently translate them into a change of itinerary.
  if(/^(?:can|could) i\b|\b(?:do (?:i|we|you)|how (?:do|can|to|should)|have (?:i|we|you)|take|find|get|my topic|your topic|our topic)\b/.test(bare))return null;
  if(goal && !minutes && /\b(?:have|got|ive|weve|new topic|one topic)\b/.test(bare))return null;
  // Unknown tokens fail closed. Keep the context parser in charge of named places, speech corrections and services.
  if(bare.split(' ').some(t=>!journeyIntentLexicon.has(t)))return null;
  const route=/\b(?:plan|tour|itinerary|trip|circuit|trail|route|journey|run|runs|outing|loop|exploring|explore|stops)\b/.test(bare);
  if(!route && !minutes && !(follow && goal))return null;
  const features=[true,follow,route,!!minutes,!!goal,
    /\b(?:make|plan|map|put|build|give|suggest|create|pick|recommend|design|find|set)\b/.test(bare),
    /\b(?:do|try|how about|what about|rather|like|feel like|want|lets|fancy|go for)\b/.test(bare),
    /\b(?:instead|this time|just|only|switch|change|swap|reduce|cut|extend|shorten|stretch|now|up)\b/.test(bare),
    /\b(?:around|nearby|round|from here|close by)\b/.test(bare),
    /\b(?:have|ive|got|spare|kill|free|available|weve)\b/.test(bare),
    /\b(?:does|did|was|where|when|why|is|are|how many|how long|whats|which|whose|can i see|can i get)\b/.test(bare),
    /\b(?:my|your|our|the|that|this|it) (?:trip|tour|route|plan|journey|trail|run|stops|topic)\b/.test(bare),
    /\btopic (?:of|from|on|in|at|for the)\b/.test(bare),
    /\b(?:topic|timebox) (?:trip|tour|route|plan|journey|trail|run|runs|outing|circuit|loop)\b/.test(bare),
    /\b(?:save|open|delete|cancel|remove|long|duration|next|last|back|see|share|show|repeat|stop|start|fast|far|away)\b/.test(bare),
    /^(?:please )?(?:a )?(?:timebox|topic|topic only|timebox topic|topic timebox)(?: (?:tour|trip|run|circuit|trail|journey|route|loop|outing))?(?: please)?$/.test(bare),
    /\b(?:topic|timebox) (?:now|instead|please|only|this time)\b/.test(bare),
    /\b(?:can|could|would) (?:you|we)\b/.test(bare),
    /\b(?:to|for|in) timebox\b/.test(bare)
  ];
  return {features,minutes,goal};
}
const journeyIntentLexicon=new Set(('timebox topic the with of an a some little few fresh different new good another something here in at close by from around nearby round for to please me you us we i it that this one my our your its can could would and up ive weve ive id like want got have spare kill free available need about only just now quick short longer shorter more time times do try lets rather go feel fancy how what any hunting places out together hunt focus on take today again right plan tour itinerary trip circuit trail route journey run runs outing loop exploring explore stops make map put build give suggest create pick recommend design find set instead switch change swap reduce cut extend shorten stretch does did was where when why is are many long whats which whose get save open delete cancel remove duration next last back see share show repeat stop start fast far away').split(' '));
function journeyIntent(question,follow){
  const slots=journeyIntentSlots(question,follow);
  if(!slots)return null;
  const {features,minutes,goal}=slots;
  if(features[10] || features[12] || features[14] || (!minutes && !goal && !features[5] && !features[6]))return null;
  if(features.reduce((sum,on,i)=>sum+(on?journeyIntentWeights[i]:0),0)<2)return null;
  return follow && (minutes || goal)?'Make it '+(minutes?minutes+' minutes ':'')+(goal||''):
    'Plan '+(minutes||20)+' minutes'+(goal?' for '+goal:'');
}
