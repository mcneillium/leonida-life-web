// How the wanted and heat system works in Grand Theft Auto VI, for the Heat app. Facts only, written for this app.
// Every source was opened and read on the `checked` date. Rows marked 'both' are in at least two of them; rows marked
// 'gtabase' were written from that guide alone. The note about the 30 November update is from Rockstar Support's patch notes. Nothing here was checked in the game. Record of the sources: DATA_SOURCES.md.
// `near` names map pin types (as in discovery-data.js) where the player can do what the row says.
const heatFacts = {
  checked: '2026-12-07',
  sources: [
    {id:'gtabase', label:'GTA Base, wanted level and heat guide', url:'https://www.gtabase.com/articles/gta-6/gta-6-wanted-level-explained-police-system-guide', published:'2026-12-01'},
    {id:'promax', label:'Gaming ProMax, heat icons guide', url:'https://gamingpromax.com/gta-6-all-heat-icons/', published:'2026-11-27'},
    {id:'gamesradar', label:'GamesRadar, wanted levels and heat', url:'https://www.gamesradar.com/games/grand-theft-auto/gta-6-wanted-levels-heat/', published:'2026-11-23'},
    {id:'patch', label:'Rockstar Support, 30 November update', url:'https://support.rockstargames.com/articles/2Xfk96a8GyQSMKFrogTzNL/gtavi-title-update-930-087-001-notes-ps5-xbox-series-x-or-s', published:'2026-11-30'}
  ],
  intro: 'The game has six wanted stars. How the stars look says what the police are doing, and the marks under them say what the police can use to recognise you. After you lose them, the area around where you were last seen stays hot for a while.',
  states: [
    {id:'responding', name:'Police on their way', source:'both',
      means:'A crime has been reported and officers are heading to the scene. They have not seen you yet.',
      helps:'Leave quickly. This is the easiest moment to get away without a chase.'},
    {id:'unknown', name:'Suspect unknown', source:'both', look:'The stars are hollow.',
      means:'An incident was reported but the police do not know who did it.',
      helps:'Walk or drive away without drawing attention.'},
    {id:'pursuit', name:'In pursuit', source:'gtabase',
      means:'Officers can see you and know who they are chasing.',
      helps:'Break their line of sight and get out of the search area. Slowing them down works better than killing them, which brings a harder response.'},
    {id:'lost', name:'Lost sight of you', source:'both', look:'The stars flash once you are outside the search area.',
      means:'The police cannot see you but are still searching.',
      helps:'Stay hidden and keep out of the search area until the stars go.'},
    {id:'heat', name:'Heat', source:'both',
      means:'The chase is over, but the area around where you were last seen is marked on the map. Being spotted there, or committing another crime there, brings the stars back.',
      helps:'Clear the marks under the stars (below), then leave the area or lie low.'},
    {id:'heat-unknown', name:'Heat, suspect unknown', source:'both',
      means:'The area is hot but the police have no description of you, your partner or your vehicle.',
      helps:'Keep a low profile. A new crime in the area gives them a description.'}
  ],
  known: [
    {id:'appearance', name:'Your face', glyph:'face', source:'both',
      means:'The police can recognise your face.',
      clear:['Put on or take off a hat, glasses or a mask.','Change your hairstyle at a salon or barber.','Next time, put a mask on before the job and take it off once you are out of sight.'],
      near:[['Hair salon','Hair salon']]},
    {id:'vehicle', name:'Your vehicle', glyph:'car', source:'both',
      means:'The police can recognise the vehicle you are using.',
      clear:['Switch to a different vehicle.','Respray it at a Pay ’n’ Spray. Some vehicles are refused, depending on the tracker fitted.'],
      near:[["Pay 'n' Spray",'Pay ’n’ Spray']]},
    {id:'outfit', name:'Your clothes', glyph:'shirt', source:'both',
      means:'The police know what you are wearing.',
      clear:['Change outfit at a safehouse wardrobe or a clothes shop.','Keep a spare outfit in the boot of your own vehicle and change there.'],
      near:[['Clothes shop','Clothes shop'],['Safehouse','Safehouse']]},
    {id:'weapon', name:'A weapon on show', glyph:'weapon', source:'both',
      means:'A weapon carried in the open draws attention from police and bystanders.',
      clear:['Holster it. A handgun can be hidden this way.','Rifles and shotguns stay visible: drop them or put them in a vehicle boot.'],
      near:[]},
    {id:'partner', name:'Your partner', glyph:'pair', source:'both',
      means:'The police can recognise your partner, so the two of you together are easier to spot.',
      clear:['Split up from the partner menu. If either of you is caught while you are apart, you are still busted.'],
      near:[]},
    {id:'cctv', name:'Camera footage on site', glyph:'camera', source:'both',
      means:'A business recorded the crime on its own cameras, and the police can use the recording once they arrive.',
      clear:['The recording is kept on the premises and can be destroyed there.','If that did not work for you, update the game: the 30 November update fixed a fault with it.'],
      near:[]},
    {id:'cloud', name:'Camera footage in the cloud', glyph:'cloud', source:'both',
      means:'The recording is stored off the premises. It cannot be destroyed.',
      clear:['There is no way to remove it. Clear the other marks and leave the area.'],
      near:[]}
  ],
  tips: [
    {text:'Bloodstains can make officers suspicious. A shower at a safehouse cleans you up.', source:'gtabase', near:[['Safehouse','Safehouse']]},
    {text:'Getting killed or arrested costs the cash you are carrying, so pay it in at an ATM before a risky job.', source:'gtabase', near:[['ATM','ATM']]},
    {text:'Police do not show on the minimap as they did in earlier games.', source:'gtabase', near:[]}
  ]
};
