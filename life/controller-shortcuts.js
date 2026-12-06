// Default console bindings from the credited play reports; the pictures depict inputs.
const controlSources = {
  grind:'https://grindcoast.com/gta-6-news/gta-6-hidden-controls-the-game-doesnt-explain',
  pc:'https://www.pcgamer.com/games/grand-theft-auto/15-hidden-gta-6-controls-and-features-you-should-know-about/',
  intel:'https://rockstarintel.com/30-hidden-gta-6-controls-and-secret-mechanics-you-probably-missed/',
  kotaku:'https://kotaku.com/here-are-some-super-useful-control-shortcuts-gta-6-doesnt-tell-you-about-2000759100',
};
const controlButtons = {
  exit:['Triangle','Y'],door:['Square','X'],rest:['Circle','B'],stick:['R3','RS'],
  trigger:['L2','LT'],left:['D-pad left','D-pad left'],right:['D-pad right','D-pad right'],up:['D-pad up','D-pad up'],
};
const consoleShortcuts = [
  {id:'idle-engine',title:'Leave the engine running',context:'Driving',note:'Use the exit button twice as you get out. The parked car keeps its engine and lights on.',inputs:[['Double-tap','exit']],tags:'park ignition headlights leave radio on',sources:['pc','kotaku']},
  {id:'radio-power',title:'Switch the car radio on or off',context:'Driving',note:'Use this while seated in a vehicle to toggle the music without opening the station selector.',inputs:[['Double-tap','left']],tags:'mute stereo silence music',sources:['pc','kotaku']},
  {id:'indicators',title:'Use the turn signals',context:'Driving',note:'Choose the direction of your turn while driving.',inputs:[['Indicate left','left'],['Indicate right','right']],tags:'indicators blinkers signal driving',sources:['pc','intel']},
  {id:'driver-door',title:'Swing open the driver’s door',context:'Driving',note:'Press the button from the driver’s seat to swing the door outward.',inputs:[['Tap','door']],tags:'car open driver door',sources:['pc','intel']},
  {id:'talk-from-car',title:'Talk from the driver’s seat',context:'Driving',note:'Pull up near a pedestrian and hold the directional button to bring up interaction options.',inputs:[['Hold','up']],tags:'greet talk locals interact window',sources:['pc']},
  {id:'road-rage',title:'Shout at another driver',context:'Driving',note:'Click the right stick while driving to trigger the road-rage interaction.',inputs:[['Click','stick']],tags:'road rage yell traffic',sources:['pc','kotaku']},
  {id:'boat-deck',title:'Walk on the deck while cruising',context:'Boating',note:'At the helm of a moving boat, use the exit input twice to leave the controls and walk on deck while the boat continues ahead.',inputs:[['Double-tap','exit']],tags:'deck boat helm cruise water',sources:['intel','kotaku']},
  {id:'inspect-first-person',title:'Read a sign in first person',context:'On foot',note:'Stand still near the sign. Keep the trigger held as you click the right stick to look around from the character’s viewpoint.',inputs:[['Hold','trigger'],['Then click','stick']],tags:'first person inspect poster look closer',sources:['pc','intel']},
  {id:'rest',title:'Lean against the scenery',context:'On foot',note:'Stand beside a wall or the edge of a dock. The nearby surface determines the resting pose.',inputs:[['Hold','rest']],tags:'rest lean relax sit waterfront',sources:['pc','intel']},
  {id:'headlights',title:'Cycle the headlights',context:'Driving',note:'Reports differ on the timing. PC Gamer describes one press and Kotaku describes two. Check for a change in the beams between attempts.',inputs:[['Try a tap or double-tap','rest']],tags:'headlights high beams light switch',sources:['pc','kotaku']},
];

function controllerArticle(control) {
  const panels=['PS5','Xbox Series X|S'].map((label,index)=>{
    const prefix=index?'xbox':'ps5';
    const inputs=control.inputs.map(([action,button])=>'<li><img width="54" height="54" alt="" src="'+
      ASSETS+'controller/'+prefix+'-'+button+'.webp"><span>'+esc(action)+'<strong>'+
      esc(controlButtons[button][index])+'</strong></span></li>').join('');
    return '<section><h2>'+label+'</h2><ul>'+inputs+'</ul></section>';
  });
  return '<p class="controller-note">'+esc(control.note)+'</p><div class="controller-panels">'+panels.join('')+
    '</div>'+catalogAnchor('#catalog/group/Console%20controls','All console controls','class="button"');
}
