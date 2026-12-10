// Points of no return and missables by chapter: what a player can lose, and when.
//
// Every row was read in a published guide and compared with others where any cover it (`checked`). The wording is ours; no
// article text is copied. `source` lists the pages read for that row. `agreement` is what they said between them:
// 'sources agree' (two or more say it can be lost), 'one source' (only one says so), 'sources disagree' (the note says
// about what). None of it was tested in the game by this project.
//
// gates:     {id, chapter, missionId, mission, title, summary, loses, keeps, before:[{id,text,link?,row?,source?,agreement?}], source, agreement}
//   `row` is the missable a step is about: ticking one ticks the other. A step has its own `source` and `agreement`
//   when fewer guides say it than say the rest.
// missables: {id, chapter, kind, title, recordId, until, untilMission, after?, walk?, note, more?, forHundred, source, agreement}
//   `note` says what to do and never what happens: it is read by a player who has only just begun the chapter. What
//   happens, and what is lost, goes in `more` (and a gate's `loses` and `keeps`), which the screen folds away.
//   walk: true marks a row that the walkthrough of its own record, or of the mission that closes it, says how to get.
//   kind is 'mission', 'weapon', 'item' or 'choice'. `missionId`, `recordId` and `untilMission` are GTA Base record ids
//   (gtabase-data.js). `until` is what closes it: a mission title, or a short phrase. `untilMission` is the record of
//   the mission, or null when no mission closes it or the library has no record of it.
//   The chapter of a row is its record's own. Five rows have no record that names one, and take it from a guide instead:
//   house-magazines and apartment-magazines (FandomWire), murals (games.gg), three-plate-club (Conquest Capped) and
//   gene-watch (HintAtlas).
//   after: 'maybe' marks a row that at least one guide says can still be had once its moment has passed.
//
// Titles here are story. Show a row only when storyAllows(row.chapter) is true (gtabase.js).
const storyFacts = (() => {
  const base = 'https://www.gtabase.com/gta-6/';
  const S = {
    missions: base+'missions/', money: base+'articles/how-to-keep-your-money-safe-in-gta-6', saves: base+'articles/how-to-save-your-game-in-gta-6',
    motel: base+'articles/everything-to-do-before-the-final-mission-of-chapter-2-in-gta-6', endings: base+'articles/gta-6-endings-explained',
    recalibration: base+'missions/recalibration',
    repairs: base+'articles/how-to-repair-jasons-house-in-gta-6', ultimate: base+'articles/how-to-claim-ultimate-edition-benefits-in-gta-6',
    hundred: 'https://www.gtabase.com/articles/gta-6/gta-6-100-completion-guide-interactive-checklist',
    trophies: 'https://www.gtabase.com/articles/gta-6/gta-6-achievements-trophies-list-ps5-xbox-series',
    powerpyx: 'https://www.powerpyx.com/gta-6-grand-theft-auto-vi-trophy-guide-roadmap/',
    finalboss: 'https://finalboss.io/grand-theft-auto-vi-missables-checklist-for-chapters-1-5',
    gameriv: 'https://gameriv.com/gta-6-all-points-of-no-return/',
    xboxplay: 'https://xboxplay.games/gta-6/gta-6-all-missables-points-of-no-return-full-guide-77710',
    fandomwire: 'https://fandomwire.com/gta-6-all-missables-checklist-every-chapter/',
    gamesgg: 'https://games.gg/grand-theft-auto-vi/guides/missable-missions-cutoff-points-grand-theft-auto-6/',
    keengamer: 'https://www.keengamer.com/articles/guides/gta-6-chapter-1-guide-all-missables-and-things-to-do-before-tourist-trap/',
    conquest: 'https://conquestcapped.com/guides/gta-6/missables/', meowdb: 'https://meowdb.com/gta6/missables',
    gurugamer: 'https://gurugamer.com/pc-console/gta-6-guide-missions-and-tasks-to-finish-before-each-point-of-no-return-27643',
    vgc: 'https://www.videogameschronicle.com/guide/gta-6-checking-out-walkthrough/',
    ofzen2: 'https://www.ofzenandcomputing.com/gta-6-chapter-2-missables-and-items-to-get-before-it-ends/',
    ofzen3: 'https://www.ofzenandcomputing.com/gta-6-chapter-3-missables-and-items-to-get-before-it-ends/',
    gtaboss: 'https://www.gtaboss.gg/gta-6/guides/gta-6-mission-ambulance-chaser', pooldroid: 'https://thedroidguy.com/gta-6-pool-day-mission-1294259',
    roonby: 'https://roonby.com/2026/11/30/all-120-legendary-weapon-locations-in-gta-6-complete-guide/amp/',
    beebom3: 'https://beebom.com/gta-6-chapter-3-missables-items/',
    butchard: 'https://www.player.one/rockstar-explains-why-gta-6-removed-mission-replay-saying-it-undermined-player-choices-story-164622', // quotes Rockstar's Scott Butchard, first published by Kotaku
    update: 'https://support.rockstargames.com/articles/2Xfk96a8GyQSMKFrogTzNL/gtavi-title-update-930-087-001-notes-ps5-xbox-series-x-or-s',
    hintatlas: 'https://github.com/WolfgangBai/gta6-spoiler-free-tools/tree/a741bceb59fcd1ce4287ed978d16763b0f69e53d', // the collection in community-reference-data.js
  };
  const mission = slug => base+'missions/'+slug, stranger = slug => base+'strangers/'+slug, rec = id => '#catalog/gtabase/'+id;
  const agree = 'sources agree', one = 'one source', differ = 'sources disagree';
  return {
    checked: '2026-12-07',
    sources: S,
    // True for the whole list, so it is said once. GTA Base and PowerPyx both say it of the 100% checklist.
    hundred: {text: 'Guides agree that nothing here blocks 100%: everything the checklist asks for can still be done after the story.', source: [S.hundred, S.powerpyx]},
    replay: {text: 'No mission replay, as Rockstar is reported to have said on 25 November, and no chapter select, guides say. A manual save in its own slot is the only way back.', source: [S.butchard, S.saves, S.finalboss, S.powerpyx]},
    stuck: {text: 'If a mission will not start, update the game first. Rockstar’s notes for the 30 November update list fixes for blocked missions and wrong Progress Menu entries.', source: [S.update]},
    // `name` is the game's own chapter title, shown only for chapters the player has reached. No mission counts: the
    // published totals do not agree (91, 108 and 109 main missions).
    chapters: [
      {id: 1, name: 'Just Like Paradise'},
      {id: 2, name: 'Paradise Lost'},
      {id: 3, name: 'T**s Ass Drug Money'},
      {id: 4, name: 'Vice City, Baby'},
      {id: 5, name: 'Top of the World, Ma'},
    ],
    gates: [
      {id: 'gate-1', chapter: 1, missionId: '0d1acc4bbd17a9f8c384', mission: 'Tourist Trap', title: 'Picking Lucia up from work on the beach',
        summary: 'This starts Tourist Trap. Three missions then run back to back into Chapter 2, with no free roam in between.',
        loses: ['The Key Lento house and everything left in it', 'Cash in your pocket, your BuckMe checking balance and the floorboard stash', 'Personal vehicles and any work done on them', 'Some of Jason’s fitness'],
        keeps: ['Family Savings, up to $5,000', 'Unique weapons', 'Jason and Lucia’s relationship level'],
        before: [
          {id: 'g1-save', text: 'Make a manual save in its own slot before Recalibration', link: rec('1664b80adf113d79289b')},
          // GTA Base's money article says cash carried into Recalibration is lost. KeenGamer's money guide also says to move it
          // before that mission, but not why, so it is not cited; other guides put the loss at Tourist Trap, the mission after.
          {id: 'g1-cash', text: 'Bank the cash in your pocket before Recalibration, the fishing trip with Cal. One guide says cash carried into it is lost', link: rec('03d49617f6cb194073fb'), source: [S.money], agreement: one},
          {id: 'g1-savings', text: 'Move $5,000 into Family Savings in BuckMe', link: rec('03d49617f6cb194073fb')},
          {id: 'g1-stash', text: 'Empty the floorboard stash, then bank or spend the rest'},
          {id: 'g1-jason', text: 'Finish anything you want to do as Jason before you start this', source: [S.recalibration], agreement: one},
          {id: 'g1-house', text: 'Read the magazines and books in and around the house', row: 'house-magazines'},
          {id: 'g1-mods', text: 'Hold off on car upgrades until Chapter 2'},
        ],
        source: [mission('tourist-trap'), S.money, S.keengamer, S.fandomwire, S.gameriv, S.gurugamer], agreement: agree},
      {id: 'gate-2', chapter: 2, missionId: '85e3c83eeddfac818958', mission: 'Checking Out', title: 'The bathroom door in the motel room',
        summary: 'Using it starts Checking Out, the last mission of the chapter.',
        loses: ['The Starlet Motel: your room, reception, kitchen and laundry. The story moves to Vice City', 'The cards and magazines inside it, at least in those spots', 'Small jobs and encounters that only happen at the motel'],
        // games.gg: balance, owned weapons, ammunition and vehicles. Conquest Capped: all money and owned items.
        keeps: ['Your bank balance and the weapons you own', 'Port Gellhorn itself: you can drive back later', 'Billy’s jobs, which carry on in Chapter 3'],
        before: [
          {id: 'g2-save', text: 'Make a manual save in its own slot', link: rec('1664b80adf113d79289b')},
          {id: 'g2-cards', text: 'Pick up the motel’s three cards: office bathroom, kitchen fridge, laundry', link: rec('7975316c5fc1fc930999'), row: 'motel-collectibles'},
          {id: 'g2-mags', text: 'Pick up its two magazines: reception desk, cafeteria counter', link: rec('7975316c5fc1fc930999'), row: 'motel-collectibles'},
          {id: 'g2-linda', text: 'Pay Linda what is owed on the room', link: rec('a4adeef681c1562cf0ef'), row: 'linda-necklace'},
          {id: 'g2-bank', text: 'Bank your cash. Guides differ on whether pocket cash carries over'},
        ],
        source: [mission('checking-out'), S.motel, S.vgc, S.gamesgg, S.conquest, S.gameriv, S.ofzen2], agreement: agree},
      {id: 'gate-3', chapter: 3, missionId: 'ebe3bae33e56dce145d2', mission: 'The Cartel Heist', title: 'Starting The Cartel Heist',
        summary: 'At the end of it, Go Now closes the chapter at once. Hang Out leaves you in free roam until you next go back to the Bayside apartment. Guides differ on this one: some say Chapter 3 has no true point of no return, others that the heist shuts what is listed here.',
        loses: ['The Bayside apartment, its two magazines and the laptop in it', 'Halifax’s side story, if it is unfinished', 'Yago’s timed race, if it is still waiting'],
        // Conquest Capped: all money and owned items. Ofzen and Computing's Chapter 3 page: gang operations.
        keeps: ['Money and everything you own', 'Gang operations. One guide says they come back after a while'],
        before: [
          {id: 'g3-save', text: 'Make a manual save in its own slot', link: rec('1664b80adf113d79289b')},
          {id: 'g3-laptop', text: 'Open the laptop in the apartment and claim the free garage and car', link: rec('cadf926cee5f22447216'), row: 'growler-garage'},
          {id: 'g3-halifax', text: 'Finish every part of Dubious Provenance', link: rec('49caf65c21d32e257a15'), row: 'statue-story'},
          {id: 'g3-timed', text: 'Clear anything on the map with an hourglass'},
          {id: 'g3-mags', text: 'Pick up the two magazines in the apartment: by the bathtub, by the television', row: 'apartment-magazines'},
        ],
        source: [S.beebom3, S.xboxplay, S.gameriv, S.fandomwire, S.gamesgg, S.conquest, S.ofzen3, S.finalboss, mission('ocean-beach')], agreement: differ},
      {id: 'gate-4', chapter: 4, missionId: 'a8d5a41bddf5d44ba2ee', mission: 'Sunset', title: 'The note at the Y Hotel front desk',
        summary: 'Collecting it starts Sunset, which runs on into Chapter 5. Guides say free roam stays shut until late in that chapter.',
        // games.gg and Conquest Capped both say the Chapter 4 safehouse goes; GTA Base's property page says that is the Y Hotel.
        loses: ['The Y Hotel suite, your safehouse in this chapter', 'Chapter 4’s timed side jobs', 'Free roam, for several missions'],
        keeps: ['Money and everything you own. One guide says the checking account is frozen for a while'],
        before: [
          {id: 'g4-save', text: 'Make a manual save in its own slot', link: rec('1664b80adf113d79289b')},
          {id: 'g4-timed', text: 'Clear anything on the map with an hourglass'},
          {id: 'g4-side', text: 'Finish any side job you are part way through'},
          {id: 'g4-wait', text: 'Leave the front desk alone until you are ready'},
        ],
        source: [mission('sunset'), S.gamesgg, S.conquest, S.gameriv, S.xboxplay, S.meowdb, S.finalboss], agreement: agree},
      {id: 'gate-5', chapter: 5, missionId: '03c1c0190bcb9a201a09', mission: 'Unfinished Business', title: 'Proceed, at the door of Abe’s office',
        summary: 'The game asks first: Postpone keeps you in free roam. Proceed runs straight through to the credits. Guides name this moment differently: one files it under Unfinished Business, others under Protective Custody.',
        loses: ['The chance to change your savings, the relationship and both Criminal Profiles'],
        keeps: ['Everything else. After the credits you are put back just before this door'],
        before: [
          {id: 'g5-save', text: 'Make a manual save in its own slot', link: rec('1664b80adf113d79289b')},
          {id: 'g5-fee', text: 'Have $150,000 in BuckMe for Abe’s fee', link: rec('03c1c0190bcb9a201a09')},
          {id: 'g5-savings', text: 'Put as much as you can into Family Savings', link: rec('13be4fdc829089904d95')},
          {id: 'g5-couple', text: 'Raise the relationship as far as you can', link: rec('0a36b871a9af6d82b64e'), row: 'ending-relationship'},
          {id: 'g5-profile', text: 'Bring both Criminal Profiles back towards Professional', link: rec('b6946d8b223d58314fe3')},
        ],
        source: [mission('unfinished-business'), mission('protective-custody'), S.endings, S.gameriv, S.xboxplay, S.gurugamer], agreement: agree},
    ],
    missables: [
      // Chapter 1
      {id: 'camp-cash', chapter: 1, walk: true, kind: 'item', title: 'Cash in the camp trailer', recordId: 'e7f5f6b482e93d526ea2', until: 'Gone Fishing', untilMission: 'e7f5f6b482e93d526ea2',
        note: 'Take it on the way to the seaplane. It also helps Jason’s Professional standing.', forHundred: false, source: [mission('gone-fishing'), S.gameriv, S.finalboss], agreement: agree},
      {id: 'macizo-cigars', chapter: 1, kind: 'item', title: 'Macizo cigars', recordId: 'e33a0b00266d8f91ea55', until: 'Pipework', untilMission: 'e33a0b00266d8f91ea55',
        note: 'Pick the box up from the street before you drive away.', more: 'Mandy throws it out there.', forHundred: false, source: [mission('pipework'), S.finalboss, S.fandomwire], agreement: agree},
      {id: 'arnolds-fate', chapter: 1, walk: true, kind: 'choice', title: 'Arnold at the docks', recordId: '34268ad8df551ea864e0', until: 'Hey Arnold!', untilMission: '34268ad8df551ea864e0',
        note: 'You get a choice about him that you cannot take back. Make a save first.', more: 'Letting him go keeps Jason’s record clean. Two guides say $10,000 is sent to you much later; a third calls that unconfirmed.', forHundred: false, source: [mission('hey-arnold'), S.endings, S.meowdb, S.conquest], agreement: differ},
      {id: 'homecoming-errands', chapter: 1, kind: 'mission', title: 'The five errands before Coming Home', recordId: '6daeb482d6e92e5cb28b', until: 'Coming Home', untilMission: '6daeb482d6e92e5cb28b',
        note: 'Groceries, flowers, a necklace, a haircut and Lucia’s clothes. Each one helps the relationship.', forHundred: false, source: [S.missions, S.gameriv, S.gamesgg, S.keengamer], agreement: agree},
      {id: 'house-repairs', chapter: 1, kind: 'mission', title: 'Repairs to Jason’s house', recordId: '6f6eb6c54fd4c8bd7a3a', until: 'Coming Home', untilMission: '6daeb482d6e92e5cb28b',
        note: 'Stairs, roof, balcony railing and bedroom wall. Do them before you start Coming Home.', more: 'They can only be done before Lucia moves in.', forHundred: false, source: [S.repairs, S.keengamer, S.gamesgg], agreement: agree},
      {id: 'lucias-sunglasses', chapter: 1, kind: 'item', title: 'Lucia’s sunglasses', recordId: '8687c272b3b27098bf58', until: 'Day Release', untilMission: '8687c272b3b27098bf58',
        note: 'On the yacht, find the couple at the rail of the middle deck and speak to them.', forHundred: false, source: [mission('day-release'), S.gameriv, S.fandomwire], agreement: agree},
      {id: 'clock-out', chapter: 1, kind: 'mission', title: 'Clock Out', recordId: '2f3a81539e3d4139ae56', until: 'The day Lucia calls', untilMission: null,
        note: 'Collect Lucia from work when she calls; one guide gives 4 pm as the limit. Another lists it as optional and does not call it missable.', forHundred: false, source: [S.missions, S.finalboss, S.gameriv], agreement: differ},
      {id: 'ring-the-bell', chapter: 1, kind: 'mission', title: 'Ring the Bell!', recordId: '89be96d180ce0f5e4135', until: 'Swamped', untilMission: 'a345cfc58e59a1530a57',
        note: 'Stop at the Rusty Anchor bar before you reach Brian at the marina. Skip it and the bar’s T-shirt and cap never go on sale.', forHundred: false, source: [mission('ring-the-bell'), S.gamesgg, S.conquest], agreement: agree},
      {id: 'donnies-prices', chapter: 1, walk: true, kind: 'item', title: 'Selling to Donnie', recordId: '457ef2573ef23e144156', until: 'Swamped', untilMission: 'a345cfc58e59a1530a57',
        note: 'Sell him what you found in Find the Lost Drugs before you start Swamped.', more: 'He stops buying here; Brian still buys afterwards.', forHundred: false, source: [S.keengamer, S.gamesgg, S.meowdb, S.conquest], agreement: agree},
      {id: 'donnies-38', chapter: 1, walk: true, kind: 'weapon', title: 'Donnie’s H&L .38', recordId: 'e48ec49dfa30fcbe8fa0', until: 'Don Gone', untilMission: '8950ce3c1b3efd2b3777',
        note: 'In the trunk of his car. Open the trunk while you have the car.', more: 'The mission ends with you getting rid of it.', forHundred: false, source: [mission('don-gone'), S.finalboss, S.keengamer, S.roonby], agreement: agree},
      {id: 'donnies-aviators', chapter: 1, kind: 'item', title: 'Donnie’s aviator sunglasses', recordId: '8950ce3c1b3efd2b3777', until: 'Don Gone', untilMission: '8950ce3c1b3efd2b3777',
        note: 'In his trailer. One guide puts them on the bathroom shelf.', more: 'You are there to pack up his things.', forHundred: false, source: [mission('don-gone'), S.gameriv, S.conquest], agreement: agree},
      {id: 'shirleys-rum', chapter: 1, walk: true, kind: 'mission', title: 'Get Shirley’s Rum', recordId: '6cef385c1b166b38a83f', until: 'Tourist Trap', untilMission: '0d1acc4bbd17a9f8c384',
        note: 'Shirley calls out near her house in Key Lento. Her second favour depends on this one.', forHundred: false, source: [mission('get-shirleys-rum'), S.finalboss, S.conquest], agreement: agree},
      {id: 'steal-the-scooter', chapter: 1, walk: true, kind: 'mission', title: 'Steal the Scooter', recordId: 'a358018233b9c95bcfcf', until: 'Tourist Trap', untilMission: '0d1acc4bbd17a9f8c384',
        note: 'Comes about a day after the rum. Guides say Shirley then lends you her car, and that it does not come back if you wreck it.', forHundred: false, source: [stranger('steal-the-scooter'), S.keengamer, S.gamesgg], agreement: agree},
      {id: 'balcony-meditation', chapter: 1, kind: 'mission', title: 'Meditate with Lucia', recordId: 'c6263104ed74c40e2b7d', until: 'Tourist Trap', untilMission: '0d1acc4bbd17a9f8c384',
        after: 'maybe', note: 'The morning after Down to Earth, follow Lucia to the balcony. One guide says the Positive Mental Attitude trophy does not need it; others say it might. Do it, and keep a Chapter 1 save.', forHundred: false, source: [mission('meditate-with-lucia'), S.trophies, S.powerpyx, S.keengamer, S.xboxplay], agreement: differ},
      {id: 'house-magazines', chapter: 1, kind: 'item', title: 'Magazines and books at Jason’s house', recordId: null, until: 'Tourist Trap', untilMission: '0d1acc4bbd17a9f8c384',
        after: 'maybe', note: 'Five are reported: inside, in the tool shed and on the back deck.', more: 'One guide says they turn up elsewhere later; others say these copies are gone.', forHundred: false, source: [S.fandomwire, S.keengamer, S.xboxplay, S.powerpyx], agreement: differ},
      {id: 'safehouse-vehicles', chapter: 1, kind: 'item', title: 'Ultimate Edition motorcycle and kayak', recordId: 'fdf756c652b81caf5563', until: 'Tourist Trap', untilMission: '0d1acc4bbd17a9f8c384',
        note: 'Both are at Jason’s house. Use them in Chapter 1.', more: 'They can only be used in this chapter.', forHundred: false, source: [S.ultimate, S.keengamer], agreement: agree},
      {id: 'andys-jacket', chapter: 1, kind: 'item', title: 'Andy’s jacket', recordId: '767fe001a4e0c1720f15', until: 'Home Sweet Home', untilMission: '767fe001a4e0c1720f15',
        note: 'Comes after the point of no return. Phone Andy, then get to her car unseen.', forHundred: false, source: [mission('home-sweet-home'), S.conquest], agreement: agree},
      // Chapter 2
      {id: 'ambulance-chaser', chapter: 2, kind: 'mission', title: 'Ambulance Chaser', recordId: '76c75be3884bf94dcee0', until: 'Slam Dunk', untilMission: null,
        note: 'Do it as soon as it comes up. Do not leave it waiting.', more: 'Leave it too long and the police find the ambulance. That hurts the relationship and can put the rent up.', forHundred: false, source: [mission('ambulance-chaser'), S.gtaboss], agreement: agree},
      {id: 'vickis-show', chapter: 2, kind: 'mission', title: 'Vicki’s number at Delights', recordId: '5ea6c0ddb8389ab6802e', until: 'Soon after Girls’ Trip', untilMission: null,
        note: 'A short scene. Go back to the club straight after the mission; it is not there for long.', forHundred: false, source: [S.xboxplay, S.fandomwire, S.gamesgg, S.conquest], agreement: agree},
      {id: 'hellspawn', chapter: 2, kind: 'weapon', title: 'Hellspawn Comshot 12', recordId: '0a3aebb80d257cfb67f5', until: 'Leaving the campsite after Defeat Satan', untilMission: null,
        note: 'It leans against the carved throne. Pick it up before you leave.', more: 'That is where you wake up. Leave without it and it is gone.', forHundred: false, source: [base+'weapons/hellspawn-comshot-12', stranger('defeat-satan')], agreement: one},
      {id: 'linda-necklace', chapter: 2, walk: true, kind: 'item', title: 'Lucia’s necklace', recordId: 'a4adeef681c1562cf0ef', until: 'Checking Out', untilMission: '85e3c83eeddfac818958',
        note: 'Only if you bought it in Chapter 1. Pay Linda for the room: $900 at first, more if you wait.', more: 'She holds the necklace until the room is paid for.', forHundred: false, source: [S.motel, S.gamesgg, S.conquest], agreement: agree},
      {id: 'wymans-car', chapter: 2, kind: 'mission', title: 'Helping Wyman with his car', recordId: '7975316c5fc1fc930999', until: 'Checking Out', untilMission: '85e3c83eeddfac818958',
        note: 'In the motel car park. Missing it does not stop Billy’s jobs.', forHundred: false, source: [S.motel, S.gamesgg, S.ofzen2], agreement: agree},
      {id: 'motel-collectibles', chapter: 2, kind: 'item', title: 'Cards and magazines in the motel', recordId: '7975316c5fc1fc930999', until: 'Checking Out', untilMission: '85e3c83eeddfac818958',
        after: 'maybe', note: 'Three cards and two magazines. The places are in the list above.', more: 'One guide says you lose access to these spots; several say other copies turn up elsewhere.', forHundred: false, source: [S.motel, S.finalboss, S.gamesgg, S.conquest], agreement: differ},
      // Chapter 3
      {id: 'halifax-watch', chapter: 3, walk: true, kind: 'item', title: 'Crowex Octane watch', recordId: '49caf65c21d32e257a15', until: 'Dubious Provenance', untilMission: '49caf65c21d32e257a15',
        note: 'Hand Halifax the statue when he first asks. One guide says he only offers the watch once; another says a later call works too.', forHundred: false, source: [mission('dubious-provenance'), S.ofzen3, S.conquest], agreement: differ},
      {id: 'caught-slipping', chapter: 3, kind: 'choice', title: 'The statue and Caught Slipping', recordId: '98784eaa68f7fe1058c8', until: 'Dubious Provenance', untilMission: '49caf65c21d32e257a15',
        note: 'Two guides say giving the statue away removes Caught Slipping. Another lists it as a main mission and gives no such condition. Save first if you want to see it.', forHundred: false, source: [mission('caught-slipping'), S.xboxplay, S.gamesgg], agreement: differ},
      {id: 'race-yago', chapter: 3, kind: 'mission', title: 'Race Against Yago', recordId: '41a20dea055b7923331b', until: 'The hourglass runs out', untilMission: null,
        note: 'His message comes a few days after Bumper to Bumper. Go as soon as it does, as Jason.', forHundred: false, source: [mission('race-against-yago'), S.xboxplay, S.finalboss, S.ofzen3], agreement: agree},
      {id: 'murals', chapter: 3, kind: 'item', title: 'The five 1010 murals', recordId: '98ac0570e8dc2d26ec48', until: 'The Snapmatic post expires', untilMission: null,
        note: 'The prize is a garage with a car in it. Open the post when you see it. One guide also wants all five found before the Sinfrontera National Bank job.', forHundred: false, source: [base+'properties/southside-storage', S.xboxplay, S.gamesgg, S.fandomwire], agreement: differ},
      {id: 'abandon-pete', chapter: 3, walk: true, kind: 'choice', title: 'Staying with Pete', recordId: '389e35a620f1bc93085e', until: 'Company Property', untilMission: '389e35a620f1bc93085e',
        note: 'Do not leave without him.', more: 'Leave him behind during the escape and some later side work is said to be closed to you.', forHundred: false, source: [mission('company-property')], agreement: one},
      {id: 'montys-1922', chapter: 3, walk: true, kind: 'weapon', title: 'Monty’s 1922', recordId: '7c6468e815d58cef6211', until: 'The Missing Link', untilMission: '2011a63599724584a917',
        after: 'maybe', note: 'It lies on the photo room floor. Four guides call it missable. Another says it can be found later in the back garden, by the pool stairs.', forHundred: false, source: [base+'weapons/montys-1992', mission('the-missing-link'), S.finalboss, S.gameriv, S.ofzen3, S.roonby], agreement: differ},
      {id: 'gils-kalinga', chapter: 3, walk: true, kind: 'weapon', title: 'Gil’s Kalinga .50', recordId: '8159256395b90fccfcfb', until: 'Safe Word', untilMission: '2a18f23599c3068730ed',
        note: 'Finish the safecracking practice. The pistol and $1,500 are inside the safe.', forHundred: false, source: [mission('safe-word'), S.gameriv, S.ofzen3, S.conquest], agreement: agree},
      {id: 'red-bag', chapter: 3, walk: true, kind: 'item', title: 'Boobie’s red bag', recordId: 'c325509483f886b60d1d', until: 'Bricked Up', untilMission: 'c325509483f886b60d1d',
        note: 'In the first room, worth $3,500. Take it before you go through.', forHundred: false, source: [S.gameriv, S.meowdb, S.ofzen3], agreement: agree},
      {id: 'cpd-moreland', chapter: 3, kind: 'weapon', title: 'CPD Moreland 850', recordId: '6e58afe5cc66658ec2a9', until: 'Leaving the scene of Capri Cops', untilMission: null,
        note: 'In the open trunk of the police car. Some guides have this job opening late in Chapter 2.', more: 'It lies beside your own gear.', forHundred: false, source: [base+'weapons/cpd-moreland-850', S.gamesgg, S.conquest], agreement: agree},
      {id: 'shayna', chapter: 3, kind: 'mission', title: 'Pick Up Shayna', recordId: '33b9d3450b71bb95c1db', until: 'The hourglass runs out', untilMission: null,
        after: 'maybe', note: 'Drive near Hamlet as Lucia until the text arrives, then go. One guide has met it in Chapters 3 and 4; some only in 4.', forHundred: false, source: [mission('this-is-a-free-call-from'), S.xboxplay, S.gameriv, S.finalboss], agreement: differ},
      {id: 'brainwasher', chapter: 3, kind: 'weapon', title: 'Brainwasher 1922', recordId: 'eb60a6114260ee06d001', until: 'Leaving the bunker in Project Rumba', untilMission: null,
        note: 'Beside the television in the last room. The pistol you are handed earlier is an ordinary one.', forHundred: false, source: [base+'weapons/brainwasher-1992', stranger('project-rumba-brainwashing')], agreement: one},
      {id: 'furry-dw9', chapter: 3, kind: 'weapon', title: 'Furry DW-9', recordId: '92fe9a695d9b38125ffa', until: 'No Paws Clause', untilMission: null,
        note: 'A night-time encounter in Crosstown. Offer him a ride quickly, then choose the gun.', more: 'It is over once the police reach Chase.', forHundred: false, source: [stranger('no-paws-clause'), S.roonby, S.conquest], agreement: agree},
      {id: 'gene-watch', chapter: 3, kind: 'item', title: 'Gene’s watch', recordId: null, until: 'Not known', untilMission: null,
        note: 'An evening roadside event in Ocean Beach: cover for Gene to be given it. Only one collection mentions it.', forHundred: null, source: [S.hintatlas], agreement: one},
      {id: 'statue-story', chapter: 3, walk: true, kind: 'mission', title: 'The later parts of Dubious Provenance', recordId: '49caf65c21d32e257a15', until: 'The Cartel Heist', untilMission: 'ebe3bae33e56dce145d2',
        note: 'If you turn Halifax down, call him later. Never call and the rest goes when the chapter ends.', forHundred: false, source: [mission('dubious-provenance'), S.xboxplay, S.fandomwire, S.ofzen3], agreement: agree},
      {id: 'growler-garage', chapter: 3, kind: 'item', title: 'Vanessa’s Growler and its garage', recordId: 'cadf926cee5f22447216', until: 'The Cartel Heist', untilMission: 'ebe3bae33e56dce145d2',
        note: 'The way in is on the laptop in the Bayside apartment.', more: 'The laptop goes when you move out.', forHundred: false, source: [base+'properties/del-rio-boulevard-garage', S.gameriv, S.gamesgg, S.fandomwire], agreement: agree},
      {id: 'apartment-magazines', chapter: 3, kind: 'item', title: 'Two magazines in the apartment', recordId: null, until: 'The Cartel Heist', untilMission: 'ebe3bae33e56dce145d2',
        after: 'maybe', note: 'By the bathtub and by the television.', more: 'One guide says magazines move elsewhere when a home closes; others count these as lost.', forHundred: false, source: [S.fandomwire, S.ofzen3, S.xboxplay, S.powerpyx], agreement: differ},
      // Chapter 4
      {id: 'pool-day', chapter: 4, kind: 'mission', title: 'Pool Day', recordId: '92baa7163842a28bae36', until: 'Moving on after Another Life', untilMission: null,
        note: 'Talk to Lucia on the balcony. One guide calls it missable; another says it starts by itself.', forHundred: false, source: [mission('pool-day'), S.pooldroid], agreement: differ},
      {id: 'eddies-party', chapter: 4, kind: 'mission', title: 'Attend Eddie Acosta’s Party', recordId: '5275576eec9183136f16', until: 'Not known', untilMission: null,
        note: 'There for a limited time. Eddie texts a few days after Pool Day; go alone.', more: 'It pays nothing. Eddie asks you for $50,000 once you are on the roof, and you can refuse.', forHundred: false, source: [mission('attend-eddie-acostas-party'), S.conquest], agreement: agree},
      {id: 'gainz-injection', chapter: 4, walk: true, kind: 'choice', title: 'The offer in Making Gainz', recordId: 'bf5633f33a4687d0eaec', until: 'Making Gainz', untilMission: 'bf5633f33a4687d0eaec',
        note: 'You get a choice that you cannot take back. No is the default.', more: 'Saying yes changes Lucia’s build for the rest of the game.', forHundred: false, source: [mission('making-gainz'), S.meowdb, S.hintatlas], agreement: agree},
      {id: 'bad-driver', chapter: 4, kind: 'mission', title: 'Bad Driver!', recordId: '16a557b2c66dc9320da7', until: 'Power Play', untilMission: '644b0739f2571919fcf5',
        note: 'Opens after Party Hard. It ends in a choice, so make a save first.', more: 'Killing Felipe pays $20,000; sparing him leads to a free car.', forHundred: false, source: [mission('bad-driver'), S.gamesgg, S.gameriv, S.xboxplay], agreement: agree},
      {id: 'petes-kz59', chapter: 4, kind: 'weapon', title: 'Pete’s KZ-59', recordId: '7a8629ee0c93c424d4c3', until: 'The Last Mile: Passing the Torch', untilMission: 'e83d21858626ca9fc569',
        note: 'On the table by the safe in his hangar. One guide marks it missable; another has seen no firm cut-off.', forHundred: false, source: [stranger('the-last-mile-passing-the-torch'), S.gameriv, S.conquest], agreement: differ},
      {id: 'dwnply-k17', chapter: 4, kind: 'weapon', title: 'DWNPLY’s K17', recordId: 'ea488b7443c9f012aa35', until: 'Headliners', untilMission: '931e23fe7c26d51ee8c0',
        note: 'Agree to stay at the club, then check the back room beyond the DJ booth.', forHundred: false, source: [mission('headliners'), S.conquest], agreement: agree},
      {id: 'franciscos-lmg', chapter: 4, kind: 'weapon', title: 'Francisco’s LMG 6', recordId: '890a23f584b3934b6e20', until: 'VCIA Takedown', untilMission: '58f9a3e82e024ea6f35b',
        note: 'On the ground. Pick it up as Jason before you get in the van.', more: 'It lies by the crashed truck.', forHundred: false, source: [mission('vcia-takedown'), S.gameriv, S.gamesgg, S.fandomwire], agreement: agree},
      {id: 'three-plate-club', chapter: 4, kind: 'item', title: 'Three Plate Club gym', recordId: null, until: 'VCIA Takedown', untilMission: '58f9a3e82e024ea6f35b',
        note: 'Use Kordell’s private floor before you start VCIA Takedown.', more: 'It closes when the airport job starts.', forHundred: false, source: [S.gamesgg, S.fandomwire, S.conquest], agreement: agree},
      // Chapter 5
      {id: 'ending-relationship', chapter: 5, kind: 'choice', title: 'The relationship level that counts', recordId: '0a36b871a9af6d82b64e', until: 'Proceed, at the door of Abe’s office', untilMission: '03c1c0190bcb9a201a09',
        note: 'One guide says you can still raise it after the credits and go again. Three others say it stays where it was when you chose Proceed. Treat it as fixed.', forHundred: false, source: [S.endings, S.gamesgg, S.conquest, S.gurugamer], agreement: differ},
    ],
  };
})();

// GENERATED by life/build-story.py from here down. Do not edit by hand.
// Chapter in which a story record is first met, for the records life/intel-data.js does not cover.
const storyRecords = {
  0: '301a88fa26b5c17a8b62 470bcfa1e2d48e90fe90 4f25bc8a92cab53f6ebe 5179bba2f7fe0e7994de 7042d5f99584c779f191 7142d5e59a42185c8acb 73928899144824e5c983 7569771e347b3e8998dc 763f1e010bd18872d776 784ecefdfca6733f5fd5 86bf60756cf3387dddd1 8f82a5ca4bf2619c6e33 94339ffecbc1bbead634 9739f365df62a36704e2 97b48cc4e3dba685ba21 9a61291f2dedecc65a04 9aeea0785fd991b4c011 ac684d014e38f971bcc7 c6d94ca2c19b986a8813 ee43ead1f44d6e5ef010',
  1: '07d9c719dc3ae6c4d71e 12febc44a5bf69d10ac6 1458f0a6e079f2307205 1b5a95a9d446fb7a59c0 1de5a94002602b4aa9f7 210f0be255d9fc249f53 2870a4fb2b6fa8e3ebd5 28843449981005ca0e27 2977ef126a37aefc1bc0 2bc33f04a8f0de83bd74 2dbd71a1ec201400a81f 3884650fbe898f07ac21 3d0b2268d1fbc2db0475 3dafcadc72906a985c0a 4f9f94579e3e0ddd78eb 54356af9fe626693c837 545318b06b0a2e2cc30f 5533005cf153a6c86c3a 5c2497ddc84c0748962b 7e631a99b347979d6b75 821657935c5abeb0f42c 850834844ff3c4aa9cf0 87de6c9fcfce13a973c6 8a053c16e1e75ea9fdc6 a171c2782e9293079af1 a358018233b9c95bcfcf a9c5e66ceca243812777 af8aa98ee5c8e22be990 b4c1b27f232fa25065fb b903e0ed4ebdb9dba80d b9c0eaffda7a1883b637 c5ec02d9368112048a6d d78ea13bc0241b1c8a24 de186c28433a0c4e325d dee59b1a41a3cf1a271c e3dd11fe4e390d91802d e48ec49dfa30fcbe8fa0 f5e80f65264f0604b3a3',
  2: '0211543d23a7d21e6a9f 02ffcf1e8a7d7b2b6532 0686d6a3609dcf3a76cf 0a3aebb80d257cfb67f5 0abef8ef9f543c92c36d 0ac4b00cca89328251c7 1111477b3a4cc8b1b6e6 17645163baab99a3d5f6 18bc93241554854cdebb 1a4fec6ecdd8ef3c8adc 1f810ac789ea4ef1a876 22b58e5b81a11c49d86c 22c02c82d01a07273aa7 233caae3f44d341a17ff 247d693581bb278c6edd 270413657417e668718b 3122f0fd335e04d6fd6a 38e87436fbd733a217f6 3bed93740e8306b68a16 3d47a96d631b6d053bef 3dc6ed5ab178cadf9101 4259c6d936e1c5edf22e 457874abd46edbcf34c7 49a08f4045e19396dd9b 4a3d2a20502e13409591 4af54bd2617e201d9de7 4e27a21fbc120ebd58c8 51276b69d7ac762fa8c8 51bf7e279fa6e7f98c30 51d9e7c0dddf89f0d366 54a4ff16b9627c91f52e 554e54f826eaeee02932 581ab312d50b33cbaea4 58238c3bec3ccdebc818 59eda164447a35a2cd07 5aaac1ea1228636ace48 5bd8b762a55519ad21dd 5bf4907f4c10cfc1fea8 62abb52b5dee036ec7fc 6360a0a1005bfb91f80f 650516dc42f0a0c63833 6697ab43494c58401a4d 698cbfcdf34cdbe08b26 6a69c2b51fec069dc902 6a7a5f70207194b3fdec 6b3da1f84c999fc17e81 6c540cc97cc3244bd84d 6e989d289232e667ae12 738e37a0c321f8952bc7 7ab57c1ac43d715dce27 7b337795eff367a61ed8 7b99c9e3c2e4b5fa2f4f 7f5a5e21b00139c68c40 8413c317d1d846b13a17 89328c4ef1fc9eb2c70e 8a6d1773bf900aa8529e 8c382eeaaa309a92ac69 8cb1e4777830a9c7a0ac 8fad888f033573892e1f 9103a699bd9583717f87 963228f8d066cfe6cc4a 9767cc452334dcb4b5c3 98f28ac7654a79230dc7 99573fb36525b170aed4 9a15727ef79333fd22a6 a22468aac2e9a81c768e a340e59a6586eebad90f a8c602771c6deb60d88f a8e8101e07b3bfa0a77b ac98f5692e8cf9a5396e ae37683da8262ed7827d b17c8024a65cdfa14a6a b39402608d2d8cb1e44c b59f1cd64cc37cd28dd6 b79a09d361f40317f3fb b8c6b09013b927915104 b93f406308c024f3a94c c4226ac85ccab796394f c6681eb9cb6f31e5e52e ca8cbcc94d5f6bce3000 cbcd04db426f678f4d60 ccded5740e4120cfe7ff ce9be4b1982ffff65f4e d11032b6e80436ee0012 d4e3f1c7b4a8447142a6 d77d96dc4b154ab12014 d7dc5fac0745197c62b1 dac80d2edf613ead079b dbe5ae9368c17e21b0e9 ddf6ec369a45aa086c8b de1a47b288cfb5ec985f deb8b51b60f1b4bbc79e e146047668bd55d3fbf0 e49c0999d89b448a8bb8 e52f35252c65933050a5 e57f979ad430895c7d70 e8d8f1da547577f2e3ab eb4c91696cd7156eb56b eb65a7d059adc62279b2 ef94e2eaea3773e30a24 f0494d808888e2c49300 f1413aa633d82c8bdfae f17e758ac6f235d7d905 f3bcd92de86ac6c577c4 f896f6dd1991854f1ec6 fa9fdf49dfe9153ec3ab fac6d8e804d1b1bfb830 fbc45adafd96df08c7e9 fc33201c4f88b87daa8c fdef8ed3b997a8258950 ffa4e167cb9623649cff',
  3: '00535bfac51b453efc42 0102848b155067a1f57d 06670f2c0cb3e1129434 06683c152f186620a0d3 083953d853966e9b4a84 0c1bd3c69a7f6ffa721b 0dada62ce1158c23695d 0f5839e7ef7593ef5fe7 0f86fdc607e84c6e0545 1069b2772510936d7c56 10c4b034dae6b5d2ed5e 1156877d0e43376ec265 11decf6cd6c97ed33ba7 13d6e0b00fc3687a4219 140035b3629570944bb2 179f492d49e183116a6d 19b0c17faac97ce4e6fc 1ade0a74247bff4f8631 1c9ed6068d2acfba43bd 1ca78409cbdf39c61785 1e2c2f7721cd871da545 1fa764b0243a4294f17a 210272087d42ec85a61c 21beb7460f2d8871df76 2338dbcea8ccec4df5ca 235a4bfd91d6901ce336 23a36008cc4733a370a9 24ad19bec0c4eb3816e6 25ecdbbfabcaf1d1bee7 298a154870f12a1040fb 2a44755bbd6b5b4869a7 2aeb4bb441b1974d252d 2b25840f986a202bbff2 2c515c418225c1d5ab9f 2c71813838f466cfa547 2d02a0281cf454b61dce 307fd30d98f0dc637ee6 32a70a068d165bb7230e 36b22f461dcc7f93f122 37fbb306df24b72ef6c1 396a982a4a3088ea9e6b 39a70afafeda500ddfa2 3c289da85e758ba20cc6 3da6d47fafe23947b232 41b6bfe907956ed90379 4415b4b22ae02e1e7d4d 45253c1bf87ff338cbad 45dda704003cacc4645b 478a74197524eb5de66a 4b1b36f3485964d41f11 4d90139ff93d896610ed 4e2287d7cab7183606dc 4e783c7c1872a306ed9b 4f5dfdbaea74c32bc2c0 502f052418cb7a61c4cc 5427a3484f13e01b348c 5446ea3cac98e74990f7 557d47c66ed5f8e0a026 55d7ff0964a90a27a22b 55eece2fc9dabd15641c 5622849a5868887b8415 563a8db659c03397f860 56c1c186532707373579 581acf6c9891bf99a2ef 591bbb9a78c4f6f9aebf 5a11c3d8f648e93688fb 5ad20da7a3e9199c5311 5b9b2d083ef2c820cbf2 5bbd2165c4f9fdec2fa2 5ce750dffc7129a5a134 61216f9f1c7418841214 617f702142620a3a38a4 649b3ed939702c383058 698e86faeda13b42fb34 6a2ffd5ac67bc9eff17b 6b678be8a85c2e90b263 6b986f786118d15cfecc 6d310bd9da01de3f93e3 6e58afe5cc66658ec2a9 7182f0121b55a6e2ddd6 7296d1a1754968c87dd4 73447ebe24f729bb5c47 751382ed93efe5e68600 760d4db0eb47c8613a98 76626b3f3acadcc8de95 766af654ea11b480550c 77eb7c46ff89b061a98f 7ac32c9c6d3d02590089 7c6468e815d58cef6211 7eac65cbb3be6c3b9ba5 7f1738f2db804f447058 7ff097a37308ca526cb2 810aae65197db0e7a967 8159256395b90fccfcfb 822b60cd4c01ba1ee0b9 83f70fdf5b1987305cfc 8513b7fe8ac6f0821215 8628235bb7a732422b06 86c60012cbabe0f17e5e 8aa1ae0e12e564d18b03 8d68f462d04bf18ec5c5 8df3f883212420cf35c6 92fe9a695d9b38125ffa 94281366d655149bba15 94b2c7b8414e2c665a4c 94dd518ce17c9fe29a37 9522ce04743fddd1d2d2 9531c3f16f988e1442e9 965b7dab8811b555ca05 9696d18ce3ac58fe51c0 97a8584e97ab775d41a8 987e8b233970373d32aa 98ac0570e8dc2d26ec48 9927ef58fbf4fa813abe 9a9000f515899f6a3e1f 9be924ef58a027db68b1 a022161f6cba4993fcc0 a75557095b3c0865b534 a92d55bf5dec7f711405 a94c19047abf7f0db565 ad572920c9c286ffc4e8 adc45cd219240102f491 ae0a6b6a371c854dfabe b03445f3a6e7bbd7cad8 b1dfaff44de89e47480c b21922c04434f953a480 b3066554b17b1e210d89 b32aeea25cf845818881 b380581fed7c6ed376f0 b732d2f1e5ff7c2c95ac bb6cde243e1b0790ed8e bdd6518167bce37f2201 c15330fc528cb8cda1ca c3deefb5f1bfcc1bce20 c3e2645c498b1ed0f3da c4eacaf5ccb537aece2b ca293e68bec1db941e3a cadf926cee5f22447216 cbfd3fdadda71a033b5c cc3a1f1bb7e45badecd9 ce860e88a07b4cbca99b d0e9c02984670983ef73 d2ff44df960fdb8bc6d7 d92118d7cbef02824f36 dabdbe2b75d34796d525 dad39e52a61a690a1b87 dcbe3cff6cfa572b97ec dd79c9bb2eedf9ccbe57 dd8b45d365cadc6b4632 ddbb4e3e81f6f56ba2ad de2c09e39c074f5d5301 e3ffca373dabffffdcc1 e53623a71496c3df46d1 e8ea191f0965d662337b e914a03bf07537fbe73b e993108dd1a819ab3773 e9a832559f520873c51e eb60a6114260ee06d001 ecc3bf97056677ae92ca f20f1cfedee826a24a80 f43b6f760a8f4dff3a42 f5d9651cf313a25364ab f8217e9409514dadc433 f858d4bc006c674e0dc8 f958cf2794a6343e8cd3 f982949c6a5583754356 f9a44c87f125d8c79565 fc4f9b04dbc1ab54b368 fd1edbd311a018589978 ff4a011acfd5b4cbfa7e ff962e8aebd5f2091051',
  4: '06a34d2deb89aeefba2f 07c4bca95b2c181aed2f 0808b0f9c79865c4979c 08cf8030936fdc292fba 0f26bea2b505a4e858b7 1082615465a1fd359f7f 139a24257cee0f4200f1 17d06cb3605dd7090a43 1c76c144bf583e542bd1 2194cb05ab9bf5e2731d 256d297306dd41cbd9f8 27221e17a9039de02e2c 2b91cf831969b9f76bdc 2fa6c444f2c0b4f6a1cc 3259c7b17f7b9c540d4e 34db8ef01ff0a6b21bc2 38b61abee260150d0d33 3aab2f014fc55c0f7a1c 45f88d7076aea0576db8 4fac1e8d716d83f811e2 517610bc79555dcf0e25 56b30bbc29690971c75c 571c8424e363f3f9253c 57d0bde59f0674cdab10 586f7714b552d80a7201 68be40fc707b53da3a56 6a63233a03422d345319 6c8477f0c44dd436fea5 71f6eb32bb3e69a6196c 774d9f5da1473f59d2d9 7a57e5b56ca645b26fc3 7a8629ee0c93c424d4c3 874e18cb413c575e2f0c 877ddb6f69bf52fdee7a 890a23f584b3934b6e20 8d3ef2c62602b6c03d5d 968498b57d317d99de53 98c840d7eeb7c250553f 9b74db28c8dcfcb897ba 9e77ec66392242074b7c a1a944c8834ccd369c3c a6481bc7f51375d38037 ac6e9542ebbdf918d4d9 ae0dd1c3c0c53d6c505b b1ad1a7bdb29c0030d3f bb20739d97169c6f7e49 bb33604ab8bb75b1764c bba243b8eb903ee2f6f4 bf4d38e977aec9d4e67b c1886f80f5ed0ad079c0 c5c2519a156980780ae1 d15edeb9c60dd200aa6f d5d375affe2982d7f62b d9c46d73e36596e3b5eb db3c27bb199e3e7c6515 e3e0a0181f9478441bc2 e74d00298eaef84ba777 e83d21858626ca9fc569 ea488b7443c9f012aa35 eb6c2d80133014fd3466 ebe002a2d0447fcfab25 ec6b6d218c77139b9a54 eff85a927d1214e8409c f1fcf1acd409734cf0bd f57e64197e596b20c41b f63216c24c184b798e6f',
  5: '11a016352947a91bd629 16326e1653a68ef69d01 183c550707e3d19ee6fe 1a62a0e79bb2bfab1d8e 249607c651b55c184578 2697652978f7abe49c92 283ce4e84983c5c9643c 28b5134c6e0b591b4d14 34bdac20f870dfe25d16 34f0b539a77a13078dca 382738bb571b8c63c409 623498ba50f9ba579b35 71455bd59fe42d9df95c 721fc6880a09f1c92e54 78cd38e97b457fbb781e 81851a7dc08b2af27318 8733a41e6de525c2b6d9 9ff04d9073c135cd7540 a2230b19e40fca0bd4fd add706250dde043ee004 b15ff883e1e35e956af1 b2e197e6342ad534b766 b53eefcc817fa8203369 b57b377c87b43253f9af b81728df6dd872fce73c c2a3e7ede480dd6307fb d0b41e37817c065528c7 e9be6bfd315da2b5abe3 ed3df8cea2c53fb12eb8',
  6: '103b9a293c66e56f3fe8 65d8c913b353e3f335cc 698b784d91b01ec67698 81312c3e31a205741c27 8bc460381bd892b9cfb1 ff2887309c047d3deb5d',
};
// The same for map pins: the homes and garages the story hands out, and vehicles and weapons with a chapter.
// `open` are garages it has no part in; 6 is for "Show everything" only.
const storyPins = {
  0: 'L266 safehouse-001',
  2: 'L304 garage-010 safehouse-003 standout-vehicle-148 standout-vehicle-184 standout-vehicle-200 standout-vehicle-259 standout-vehicle-260 standout-vehicle-261 standout-vehicle-263 unique-weapon-006 unique-weapon-072 unique-weapon-085 vehicle-spawn-243 vehicle-spawn-246',
  3: 'L475 garage-016 garage-017 garage-018 safehouse-002 safehouse-007 standout-vehicle-063 standout-vehicle-112 unique-weapon-012 unique-weapon-071 unique-weapon-088 unique-weapon-091 unique-weapon-094',
  4: 'L16 garage-011 safehouse-005 unique-weapon-074 unique-weapon-092 unique-weapon-093',
  5: 'garage-012 garage-013 safehouse-006 unique-weapon-086',
  6: 'easter-egg-068',
  open: 'garage-001 garage-002 garage-003 garage-004 garage-005 garage-006 garage-007 garage-008 garage-009 garage-014 garage-015 garage-019 garage-020 garage-021',
};
// Pins that keep their name but whose note waits for that chapter.
const storyPinNotes = {1: 'random-event-534', 4: 'random-event-611', 5: 'magazine-128 clothing-pickups-004', 6: 'weapon-spawn-072'};
// Garages whose price on the map is the one with BuckMe Gold, and the full price from their record.
const pinFullPrices = {"garage-009": "$21,000", "garage-002": "$5,000", "garage-003": "$15,000", "garage-004": "$30,000", "garage-005": "$9,500", "garage-006": "$27,000", "garage-007": "$42,500", "garage-008": "$50,000"};
// Garages that only the map lists.
const pinUnverified = 'garage-015 garage-020 garage-021';
// The chapter from which each guide of the library opens (guide-chapters.json).
const storyGuides = {
  0: '01abd9903a25d87baeb8 02e5db08b3f003b9fee6 069da3254a9f5f7e8f8f 0c6ab19fe73979456be2 107cbe91ad4279c3fbf6 149003a7cd9fc0435581 1664b80adf113d79289b 25cbd6decf0c801bf6b4 2a8fe67deccf93d51ca4 30e4d688a0f241c82d43 31e3ea96bbf08474c000 336dbebb3cdd4f921f53 35738346c29fc74eb6c5 3c544b3da77ff49daa75 3e5274324560c28d6bb6 41e5e5df07f9cef43bb6 446434075593a93e9bf5 4f2031b3098854fed7c2 518551e234a2aff2832e 580523d98b1ed3c021fd 5a7b9b47e5ca434445e4 5ae21f596efeeb35c7e7 657d9d59eb09e0f4d80d 67e7dcedbab553e88b57 7492dbc311e66c49a484 760a5a11498676838f8e 769b056e05098111c221 786223e040f8d1c39859 7bd21e78c1f6a8e30717 7e3196de49be8a300d77 84805731990ca9832e73 8a1c72aef382211dfbcc 8f079a634855592e800d 8fc945e17890fb4536c9 92572c7e517cb7528716 9640e927b0777f77d4d8 9cd0e5907717d0597870 9ff8e7ebcb83017c7f1a a170120b363c3717a9f8 a19e10e02e8ebb409b0f a1a5466df0a63ec90218 a1c5b6edb8a449bfe82b a26a9305e96976391812 a2c157d3b42a7093142a a5294be3c05e11a340f0 a5db885389115f38cb84 b0a7a3b2669d31d840eb b6207df5b625bb4a9c1d c2209fdb6c33a5a3003f c2988487e3876052b540 c5ab1f6697488f3a7bfb c6277b41de2af9967f78 c9cbcb5e115d368092c4 cf7be4c7b5ea79203309 d06d9b968546381a6d2f d5813e861903952826a9 d6991b353caac897985a e7769ac7d5749553ddc1 eae45f540965a0c3831e f512c18cfdd1a0212ce0 f73583361bc9130722c4 f80008a5e88ae8f98f1d fb0425fd0a5cf32c35f1 fdb9958b71ffd7c56aed ff789deedf04e2240641 ff955be4aa0cf4b99780',
  1: '03d49617f6cb194073fb 0a36b871a9af6d82b64e 13be4fdc829089904d95 352d05fc3bf906dbaccd 448369b56b9e2ced3916 477deae4d80e21cc33e5 57afb62a8de6fcd9743d 595363ec0799ab577b6c 5c7092cb7c30cabd60bf 6129f23bc7ea994208c5 6243a1c6f898346e5565 6f6eb6c54fd4c8bd7a3a 891ae29accdce3da8330 b3762aeb4542839e0393 b6946d8b223d58314fe3 b8ee0f345e01c04efac0 ba158d1093212f1f6fb6 c94d09f0d68d88c5d027 d58ccb2e0b36828abad3 dbae508a8965e0b225a9 dd271b5c367fb476485a e463f229e182830ee327 eeec3106ce939fc0f082 fd44b5719979fe02d5af fdf756c652b81caf5563',
  2: '0aa4d292f0987ea10681 0c1b8709cf0863b7c050 427759a34596d48c69b7 4c862762f98d5147ae6d 7975316c5fc1fc930999 94d137bd214372d11a20 bec491fe62830530bd07',
  3: '0e4a94eb76b8cc5644f2 f8501df4d336e059ad3f',
};
