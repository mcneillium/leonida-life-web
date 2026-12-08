// What is confirmed about online play in Grand Theft Auto VI. Every row has a published source that was opened and
// read on the `checked` date; nothing here is inferred, and rumours and leaks are left out on purpose.
// `status` is 'official' (Rockstar Games, Take-Two or a platform store page) or 'press' (named reporting).
// `published` is the date on the source, or null where the page carries none (store and product pages).
// To add a row: open the source, write the summary in your own words, and record the source in DATA_SOURCES.md.
const onlineFacts = {
  checked: '2026-12-07',
  groups: [
    {id:'status', title:'Where things stand',
      intro:'Grand Theft Auto VI is a single-player game today. This is everything on record about online play.'},
    {id:'membership', title:'GTA+ in Leonida',
      intro:'The one online service that already reaches the story. Every benefit is optional.'},
    {id:'other', title:'The other GTA Online',
      intro:'The GTA Online you can play today belongs to Grand Theft Auto V and is set in Los Santos, not Leonida.'}
  ],
  rows: [
    {id:'not-announced', group:'status', status:'press', title:'No online mode has been announced',
      summary:'Rockstar Games has not announced an online mode for Grand Theft Auto VI: no name, no date and no features.',
      source:'VICE', url:'https://www.vice.com/en/article/how-long-will-gta-6-online-take-to-come-out/', published:'2026-12-01'},
    {id:'released-single-player', group:'status', status:'official', title:'Released on 19 November 2026 for PS5 and Xbox Series X|S',
      summary:'Rockstar’s launch announcement covers Jason and Lucia’s story and says nothing about an online mode.',
      source:'Rockstar Newswire', url:'https://www.rockstargames.com/newswire/article/39akk424a9oo53/grand-theft-auto-vi-now-available', published:'2026-11-19'},
    {id:'playstation-one-player', group:'status', status:'official', title:'PlayStation Store lists one player',
      summary:'The store page lists one player and offline play, describes the game as a single-player experience, and marks in-game purchases as optional.',
      source:'PlayStation Store (US)', url:'https://store.playstation.com/en-us/concept/10000730', published:null},
    {id:'xbox-single-player', group:'status', status:'official', title:'Xbox store lists single player only',
      summary:'The store page lists “Single player” among the game’s capabilities. Online multiplayer and co-op are not listed.',
      source:'Xbox store (US)', url:'https://www.xbox.com/en-US/games/store/grand-theft-auto-vi/9P3H4968GRSM', published:null},
    {id:'news-from-rockstar', group:'status', status:'press', title:'Take-Two leaves the announcement to Rockstar',
      summary:'Asked before launch when an online version, a PC version and user-made content would come, Take-Two’s chief executive Strauss Zelnick gave no dates and said its labels answer such questions in their own time.',
      source:'GamesBeat', url:'https://gamesbeat.com/gta-vi-awareness-and-participation-is-very-strong-indeed-strauss-zelnick-exclusive-interview/', published:'2026-11-09'},
    {id:'no-spending-at-launch', group:'status', status:'press', title:'No recurring spending was expected from the launch',
      summary:'At Take-Two’s shareholder meeting, Strauss Zelnick said the game was launching as a single-player experience on two platforms and that no recurrent consumer spending was expected from the launch.',
      source:'Inven Global', url:'https://www.invenglobal.com/articles/26226/take-two-ceo-addresses-gta-6-monetisation-and-management-criticism-at-shareholder-meeting', published:'2026-09-18'},

    {id:'gta-plus-covers-vi', group:'membership', status:'official', title:'GTA+ now includes bonuses in GTA VI',
      summary:'Rockstar’s launch announcement says the GTA+ membership now carries bonuses for Grand Theft Auto VI.',
      source:'Rockstar Newswire', url:'https://www.rockstargames.com/newswire/article/39akk424a9oo53/grand-theft-auto-vi-now-available', published:'2026-11-19'},
    {id:'gta-plus-benefits', group:'membership', status:'official', title:'What members get in the story',
      summary:'A ’90 Annis Venturas BLVD Elegy and a garage in the Crosstown District, to claim from Chapter 3; 10% more when selling owned vehicles; Scooter Bros Premium vehicle care, RydeMe premium membership, free scooter and bike rentals and Leonida metro benefits; and 10% off at selected weapon and clothes shops, hairdressers, tattooists and vehicle mod shops.',
      source:'Rockstar Games, GTA+ page', url:'https://www.rockstargames.com/VI/gta-plus', published:null},
    {id:'gta-plus-free-month', group:'membership', status:'official', title:'A free month came with digital copies bought before 20 November 2026',
      summary:'Redeem it by 31 March 2027 on PlayStation Store, or within 180 days of purchase on the Microsoft Store. After the month it renews at the normal monthly price until cancelled.',
      source:'Rockstar Games Customer Support', url:'https://support.rockstargames.com/articles/3SZF8cy8dG7lHsLf38uWK1/redeeming-the-one-month-gta-membership-included-with-your-grand-theft-auto-vi-pre-order', published:'2026-06-24'},
    {id:'gta-plus-price-us', group:'membership', status:'official', title:'$7.99 a month on the US PlayStation Store',
      summary:'The US PlayStation Store lists a one-month GTA+ subscription at $7.99. Prices in other regions and on Xbox were not checked.',
      source:'PlayStation Store (US)', url:'https://store.playstation.com/en-us/concept/10008506', published:null},

    {id:'gta-online-v-continues', group:'other', status:'press', title:'It stays supported',
      summary:'Strauss Zelnick has said Take-Two intends to keep supporting the existing GTA Online. It is a separate game from Grand Theft Auto VI.',
      source:'VICE', url:'https://www.vice.com/en/article/how-long-will-gta-6-online-take-to-come-out/', published:'2026-12-01'}
  ]
};
