// Chapter 1 and 2 missions that previously opened only their source listing.
registerMissionGuides(1, [
  {
    id: "ch1-gear-up",
    landmark: "Andrew’s counter in the Ammu-Nation near Jason’s Key Lento home.",
    steps: [
      ["Visit Andrew after Gone Fishing", "Drive from Jason’s house to the marked gun shop and speak to Andrew behind the counter."],
      ["Choose the longarm you can afford", "Use his shop menu to buy either eligible longarm. The shotgun costs less. Leave the store to trigger the scripted encounter and wait for the mission to resolve."],
    ],
    stops: [
      ["safehouse-001", "Jason’s house, Key Lento"],
    ],
  },
  {
    id: "ch1-unwanted-attention",
    landmark: "North Key Lento beach → Hamlet impound → Pay ’n’ Spray → Brian’s garage.",
    steps: [
      ["Pick up Cal at the beach", "Meet Cal in northern Key Lento and take him to the Hamlet impound. His new police radio app runs on the phone automatically."],
      ["Identify the Phoenix", "At the rear of the lot, look for the red sports car attached to a tow vehicle. Use the game’s unhook action and get in the Phoenix."],
      ["Deliver the repaired car", "Once the chase objective clears, take the Phoenix to the marked Pay ’n’ Spray and then Brian’s garage. Pick up the $150."],
      ["Finish the wardrobe tutorial", "Follow the on-screen hat and glasses prompt. Buy a different outfit in the gun store next door to complete Cal’s introduction."],
    ],
  },
  {
    id: "ch1-hey-arnold",
    landmark: "Pool bar in south Key Lento → liquor shop → Maroon Key → radar station and docks.",
    steps: [
      ["Wait for Brian’s call", "After Pipework, meet Brian at the pool bar and drive his car to the liquor shop to collect Cal."],
      ["Find Arnold on Maroon Key", "Enter the pink search area until a precise marker appears at the small building. Continue to the radar station for the meeting."],
      ["Follow the chase to the docks", "Stay on Arnold’s marked route. When he leaves the car, follow on foot to the docks. Letting him swim away also completes Brian’s request."],
    ],
  },
  {
    id: "ch1-island-dreams",
    landmark: "Island Dreams on the Key Lento beach → offshore trench → wreck.",
    steps: [
      ["Meet Kenton and board", "After Hey Arnold!, visit Kenton’s shop and take the bachelor party to the offshore marker. Equip the yellow scuba gear at the stern."],
      ["Guide the party through the trench", "Swim with the group through the underwater passage. Once at the wreck, select the metal detector from the lower-right inventory slot."],
      ["Recover the three treasures", "Sweep the seabed outside the wreck. A green detector light and a chest icon mark a find. Continue until the pink search area disappears."],
      ["Bring the group back up", "Lift the grate trapping Dobbs and follow the return-to-boat objective through the shark encounter. Either outcome advances the story."],
    ],
    stops: [
      ["fence-014", "Kenton’s shop"],
    ],
  },
  {
    id: "ch1-feng-shui",
    landmark: "Jason’s living room and fridge, Key Lento.",
    steps: [
      ["Come home after Island Dreams", "Enter the house when Cal’s visit is marked. Take a beer from the fridge and sit with him."],
      ["Rearrange the living room", "Use the furniture interactions for the TV, coffee table, couch and chair. Accept the table position when Cal asks, or test it again."],
      ["Play both games", "Try the locked door and hillside in Tenebrae Lux until Jason switches games. Play Street Trash III until the scene advances. A call about Lucia comes the next morning."],
    ],
    stops: [
      ["safehouse-001", "Jason’s house, Key Lento"],
    ],
  },
  {
    id: "ch1-coming-home",
    landmark: "Hamlet Correctional reception → Rusty Anchor in north Key Lento → beach.",
    steps: [
      ["Wait for the release call", "After Feng Shui, Lucia first phones ahead. Use the wait for her second call to finish errands. Bring Andy’s clothes in the car trunk if you collected them."],
      ["Collect Lucia at Hamlet", "Go to reception at the correctional facility. After the scene at the gate, take Lucia to the Rusty Anchor."],
      ["Carry both drinks outside", "Order two Pindayho beers from the bartender. Pick up the second from the counter and take both behind the bar to Lucia."],
      ["Finish the evening", "Meet your friends, dance with Lucia and play pool with Mattia. After the encounter with D-Man, follow Lucia to the beach."],
    ],
    stops: [
      ["food-and-drink-002", "The Rusty Anchor"],
    ],
  },
  {
    id: "ch1-clean-up-after-donnie",
    landmark: "Docks southwest of Hamlet → shack downriver → Donnie’s Key Lento trailer.",
    steps: [
      ["Ask the fisherman", "Follow Donnie’s call to the pink area in the swamps. Talk to the man on the docks and inspect the package on his right under the roof."],
      ["Visit the shack downstream", "Use the nearby boat to reach the marked shack to the south. Resolve the encounter and collect the bag inside."],
      ["Deliver the bag", "Go to the green fence marker at Donnie’s trailer and use the drop container. The $600 payment arrives later in Jason’s mailbox."],
    ],
    stops: [
      ["fence-006", "Donnie’s trailer"],
    ],
  },
  {
    id: "ch1-down-to-earth",
    landmark: "Brian’s marina office → Bobcat Bay → Jason’s dock and terrace.",
    steps: [
      ["Start at the marina", "After Clean Up After Donnie and Buck Me, meet Brian in his office. Follow him outside and use the washer until the green dirt disappears from Cal’s boat."],
      ["Meet the boat in Bobcat Bay", "Take Lucia in the seaplane to the northwest marker. Land on the water and use the package interaction as Lucia handles the plane."],
      ["Complete the delivery route", "Follow the three flight markers. The game changes the last delivery to an airborne drop. Turn back toward Jason’s dock when Lucia sees her missed calls."],
      ["Finish at the house", "Follow the downstairs objective and meet Lucia out front. After the conversation, follow her onto the terrace for your first meditation spot."],
    ],
    stops: [
      ["landmark-002", "Brian’s Boat Works & Marina"],
      ["safehouse-001", "Jason’s house, Key Lento"],
    ],
  },
  {
    id: "ch1-find-the-lost-drugs",
    landmark: "Four marked swamp search zones, south to north from the Recreation Area to Thorpe Adventures.",
    steps: [
      ["Recreation Area · two signals", "After Down to Earth, start in the southern zone. Check the tree by the beach and the water at the end of the southern dock. Packages flash yellow and beep."],
      ["Burned Houses · three signals", "Check the shore by the second burned house from the east, the lone burned house across the water, and the blue paddling pool in the southwest."],
      ["Pelican Valley · two signals", "Look on the ground by the alligators. Both packages lie close together inside this third search circle."],
      ["Thorpe Adventures · the shed", "Inspect the opened package out front. Collect the half brick inside the shed to clear the final zone. Carry the finds to Brian or Donnie if selling them."],
    ],
    stops: [
      ["fence-005", "Brian’s lockup"],
      ["fence-006", "Donnie’s trailer"],
    ],
  },
  {
    id: "ch1-day-release",
    landmark: "Rusty Anchor → yacht off Vice City → Huxley Motel.",
    steps: [
      ["Join the group at the bar", "After Mattia’s call, order a drink at the back of the Rusty Anchor. Take the speedboat from behind the bar to the yacht."],
      ["Try the yacht activities", "Pick whether Lucia rides with Jason. Finish the jet ski circuit, play the bottle challenge, then visit Kat and select a dress."],
      ["Find Mattia below deck", "Descend two decks, circling the boat to reach the second staircase. Go into the middle room on the lowest deck."],
      ["Follow the party ashore", "Stay behind Mattia’s car until the Huxley Motel marker appears. Follow him inside, dance and look for Jason to finish the evening."],
    ],
    stops: [
      ["food-and-drink-002", "The Rusty Anchor"],
    ],
  },
  {
    id: "ch1-clear-skies",
    landmark: "Southwind seaplane and tiki bar → two swamp airstrips.",
    steps: [
      ["Meet the pilots in the afternoon", "After Brian calls, approach Donnie’s plane in Southwind. Use the wait prompt if early. Speak to Brian at the tiki bar just up the street."],
      ["Follow the flight markers", "Take off and fly to the ocean intercept. Keep with Pete’s marked plane to the first landing strip, then land at the northwest strip for Donnie’s meeting."],
      ["Find Donnie in the next building", "After the scene, head farther up the strip to Donnie’s marker and interact with the chair to free him. Escort him back to the plane."],
      ["Catch the departing plane", "Use a bike for the final runway chase. Take the boarding prompt when you catch up to Donnie."],
    ],
  },
  {
    id: "ch1-swamped",
    landmark: "Back room of Brian’s marina → Kingfishers camp in northwest Mariana County.",
    steps: [
      ["Meet Brian behind the marina", "After Day Release, Clear Skies and Building a Life, enter the back room. Drive Brian’s truck to the camp and follow him to the pig pen."],
      ["Inspect the pen", "Let Doug finish speaking, then use the inspection prompt. Keep with Brian’s green marker as the encounter moves toward the helicopter."],
      ["Reach Lori’s boat", "Follow Lori’s marked route from the helicopter, then continue by boat. Draw alongside until the jump prompt appears and complete the rescue sequence."],
      ["Talk to Lucia at home", "After returning home, choose whether to tell Lucia about Brian’s retirement. Sharing the news improves the relationship."],
    ],
    stops: [
      ["landmark-002", "Brian’s Boat Works & Marina"],
      ["safehouse-001", "Jason’s house, Key Lento"],
    ],
  },
  {
    id: "ch1-don-gone",
    landmark: "Donnie’s trailer and parked car in Key Lento; leave on the road north.",
    steps: [
      ["Pack the trailer", "After Swamped, enter Donnie’s trailer. Pick up the bag from the bed and use Focus to spot the remaining belongings."],
      ["Check the trunk before leaving the car", "Drive Donnie’s car north out of Key Lento. Open its trunk before completing the final vehicle objective to collect the missable Donnie’s H&L .38 variant."],
      ["Finish the vehicle objective", "With the collectible secured, complete the marked vehicle-disposal objective to close the errand."],
    ],
    stops: [
      ["fence-006", "Donnie’s trailer"],
    ],
  },
  {
    id: "ch1-donnies-lost-drugs",
    landmark: "Leonida Straits, offshore north of Key Lento; search the southeast part of the marked water.",
    steps: [
      ["Reach the offshore circle", "After Swamped, take a boat into the marked ocean search zone. Look below the southeast part of the circle."],
      ["Search the sunken boat", "Dive to the wreck on the bottom. Open the compartment at the stern and collect the bag."],
      ["Return for the payout", "Bring the find to Brian’s lockup in Key Lento for the $1,200 payment."],
    ],
    stops: [
      ["fence-005", "Brian’s lockup"],
    ],
  },
  {
    id: "ch1-recalibration",
    landmark: "Jason’s house → liquor shop → waterfront at the back of Cal’s house.",
    steps: [
      ["Bring Cal a six-pack", "Return home after Lucia calls. Pick a six-pack from the marked store’s fridge, then find Cal behind his house on the waterside lounger."],
      ["Catch dinner", "Take Cal’s boat to the fishing marker. Cast, wait for the bite and use the on-screen reel controls until the catch comes in."],
      ["Cook the fish", "Dock at Cal’s and use the grill to his right. Turn all three pieces until both sides change colour and Cal takes them."],
      ["Find Lucia out front", "Speak to Lucia at the front of the house and drive her home. Use the coming break to finish any Key Lento errands before Tourist Trap."],
    ],
    stops: [
      ["safehouse-001", "Jason’s house, Key Lento"],
    ],
  },
  {
    id: "ch1-tourist-trap",
    landmark: "Southern Key Lento beach → visitor centre lockers → Cal’s waterfront.",
    steps: [
      ["Finish Key Lento errands first", "Make a separate game save before meeting Lucia on the southern beach. Starting Tourist Trap closes Chapter 1 free roam and leads into the next chapter without a break."],
      ["Find the visitor centre locker", "Walk up the ramp to the far end of the long walkway. Take the bag from the locker, then go back towards the car to trigger the scene."],
      ["Keep the bag with the group", "Follow the officer during the story sequence. When control returns, collect the bag and follow Jason through the marked escape route."],
      ["Reach Cal by boat", "Follow the waypoints into open water. Drive to Cal’s waterfront and stay for the switch to Lucia at Jason’s house."],
    ],
  },
  {
    id: "ch1-home-sweet-home",
    landmark: "Jason’s burning Key Lento house → the island’s main road.",
    steps: [
      ["Return as Lucia", "Tourist Trap hands control straight to Lucia outside the house. Enter for the stash objective and finish the encounter inside."],
      ["Leave when the objective changes", "Use the front door when the fire takes over. The stash is lost in the story; waiting inside fails the sequence."],
      ["Reach the edge of the marked area", "Follow the route toward Key Lento’s main road and continue to the edge of the search zone. The hospital scene begins automatically."],
    ],
    stops: [
      ["safehouse-001", "Jason’s house, Key Lento"],
    ],
  },
  {
    id: "ch1-discharge-time",
    landmark: "Hospital reception → pink floor line → Jason’s room 203.",
    steps: [
      ["Follow the coloured line", "As Lucia, turn left and go upstairs. Check with reception or follow the pink line through the left door to room 203."],
      ["Keep up with the wheelchair sequence", "Stay with the moving wheelchair as the game alternates between the pair. When Jason falls, follow the on-screen crawl-to-item prompt."],
      ["Finish the ambulance ride", "Complete the scripted ambulance section until the motel scene starts. What’s in the Bag? follows immediately in Chapter 2."],
    ],
  },
]);

registerMissionGuides(2, [
  {
    id: "ch2-whats-in-the-bag",
    landmark: "Starlet Motel room, with the contents of the visitor centre bag.",
    steps: [
      ["Examine the statuette", "Discharge Time leads into the motel scene. As Lucia, rotate the small statue until you can read the note on its underside."],
      ["Inspect the hard drive", "Continue to the drive in the bag. Let the conversation finish to unlock Lucia’s Chapter 2 free roam and the Paradise Lost achievement."],
    ],
    stops: [
      ["safehouse-003", "Starlet Motel"],
    ],
  },
  {
    id: "ch2-girls-trip",
    landmark: "Starlet Motel Room 10 → Delights → Dunk’s trailer, boatyard and car wash.",
    steps: [
      ["Speak to Zach", "After Overnight Charges and Just Moved In, find Zach between the motel room and reception. Knock on Room 10 and pay Vicki $50."],
      ["Return to Room 10", "Show the pills to Jason, then confront Vicki. Take her to Delights in Port Gellhorn and follow her conversation with Frankie."],
      ["Trace Dunk’s route", "Visit his trailer, ask at the boatyard, then head to the car wash. Resolve the conversation there and raise the shutter."],
      ["Meet Dunk at the farm", "Follow his car to the farm. Approach him and use Vicki’s car to bring him home to his trailer."],
    ],
    stops: [
      ["safehouse-003", "Starlet Motel"],
      ["nightclub-002", "Delights"],
      ["fence-008", "Dunk’s trailer"],
    ],
  },
  {
    id: "ch2-pick-up-a-gun",
    landmark: "Gellhorn Outfitters, the Ammu-Nation in Port Gellhorn.",
    steps: [
      ["Visit the marked shop", "After Girl’s Trip, take Lucia to Gellhorn Outfitters and enter the store."],
      ["Use the green locker or the counter", "Retrieve a previously owned item from the green gun locker, or make a purchase at the counter. Either completes this optional objective."],
    ],
    stops: [
      ["ammu-nation-023", "Gellhorn Outfitters"],
    ],
  },
  {
    id: "ch2-moses",
    landmark: "Moses’s Port Gellhorn garage and the yard directly behind it.",
    steps: [
      ["Drive into the garage", "After Girl’s Trip, bring Lucia and a car to Moses. Follow him outside to the three parked vehicles."],
      ["Scan the practice vehicles", "Use the in-game WAiNK scanner on all three. Read the tracker status at the bottom right. Pick up the item beside Moses and complete the marked Montagne XL tutorial."],
      ["Register a personal car", "Moses can register a vehicle whose scan reports no tracker. If your first car qualifies, use it. Otherwise return with one that does and complete the registration prompt to unlock Scooter Bros."],
    ],
    stops: [
      ["fence-007", "Moses’s auto shop"],
    ],
  },
  {
    id: "ch2-new-look",
    landmark: "The marked hair salon in Port Gellhorn.",
    steps: [
      ["Visit as Lucia", "Girl’s Trip unlocks the salon objective. Go to the marked shop in Port Gellhorn and speak to the stylist."],
      ["Confirm a haircut", "Preview a hairstyle and purchase it. The mission clears as soon as the purchase goes through."],
    ],
    stops: [
      ["haircut-017", "Pearl House Hair Salon, Port Gellhorn"],
    ],
  },
  {
    id: "ch2-painkiller-supplier",
    landmark: "Phone calls from Dunk; follow the Story list while working around Port Gellhorn.",
    steps: [
      ["Check the Story list", "After Girl’s Trip, look for Painkiller Supplier under Map → Story. It is a waiting objective and has no destination marker yet."],
      ["Wait for the second call", "Work on the other available Chapter 2 tasks. Dunk’s first call changes the entry to Dunk Will Be in Touch. The next call opens Slam Dunk at his trailer."],
    ],
    stops: [
      ["fence-008", "Dunk’s trailer"],
    ],
  },
  {
    id: "ch2-ambulance-chaser",
    landmark: "Barn just east of Starlet Motel, reached by the rear stairs.",
    steps: [
      ["Find the ambulance", "After your first exit from the Chapter 2 motel room, head to the nearby barn and use the stairs behind it. The ambulance leaves as you reach it."],
      ["Use the quad bike", "Take the ATV inside the barn and stay with the ambulance. It stops at a tree south of the starting point."],
      ["Finish at the crash site", "Complete the marked disposal interaction and move clear as the objective ends."],
    ],
    stops: [
      ["safehouse-003", "Starlet Motel"],
    ],
  },
  {
    id: "ch2-behind-on-payments",
    landmark: "Linda’s desk in Starlet Motel reception.",
    steps: [
      ["Set aside $900", "After Overnight Charges, check Lucia’s balance. If it is short, complete other jobs and return with the full room payment."],
      ["Pay Linda at reception", "Speak to Linda at the motel desk and hand over the $900. Check that the payment task clears before moving on."],
    ],
    stops: [
      ["safehouse-003", "Starlet Motel"],
    ],
  },
  {
    id: "ch2-slam-dunk",
    landmark: "Dunk’s Port Gellhorn trailer → docks → airstrip southwest of town.",
    steps: [
      ["Wait for Dunk’s invitation", "Complete the pending early Chapter 2 missions and wait for both calls. At the trailer, follow Dunk to his waiting spot by the convenience store."],
      ["Take Dr. Bill to the docks", "Follow the encounter at Bill’s car. Drive to the dock gate and stay behind the guide walking to the office. Leave the compound when the meeting breaks down."],
      ["Regroup for the airstrip meeting", "After the chase, approach Bill when he leaves the car. Continue to the marked strip southwest of Gellhorn. Find Dunk after the encounter there."],
      ["Return to the trailer", "Drive Dunk back to the starting point. The following motel scene delivers the medicine to Jason. A later BuckMe payment comes from Dunk."],
    ],
    stops: [
      ["fence-008", "Dunk’s trailer"],
    ],
  },
  {
    id: "ch2-collect-chemicals-for-kyle",
    landmark: "Leonard County gate → white van at the back → McKittrick Farm barn.",
    steps: [
      ["Read Kyle’s follow-up", "Roughly a game day after the crop-dusting job, Kyle texts the pickup. Speak to the woman at the gate and walk to the white van at the far end."],
      ["Inspect the delivery", "Meet the group beside the van and inspect the cargo. The quoted price is $5,000. The game also permits a refusal branch."],
      ["Park in Kyle’s barn", "Return the marked van to the farm and drive it inside the barn. Speak to Kyle for $1,000. Tasting his strawberry is optional."],
    ],
    stops: [
      ["random-event-105", "McKittrick Farm job marker"],
    ],
  },
  {
    id: "ch2-daily-driver",
    landmark: "Moses’s photo search area in Port Gellhorn → his garage.",
    steps: [
      ["Match the photo", "After meeting Moses, open his picture message. Look in the middle of the search circle for the white ’82 Crawler."],
      ["Deliver the Crawler", "Take it directly to Moses’s nearby garage. Delivering it in good condition adds $500 to the $1,250 payment. Watch for his message about the Port Gellhorn garage."],
    ],
    stops: [
      ["fence-007", "Moses’s auto shop"],
    ],
  },
  {
    id: "ch2-breakfast-run",
    landmark: "Starlet Motel room → Hank’s Waffles → marked storefronts → motel.",
    steps: [
      ["Answer Jason and return", "After Slam Dunk, wait for Jason to call and the motel icon to turn pink. Visit your room and stay through the recovery scene."],
      ["Play through the breakfast stops", "Drive to Hank’s Waffles. Complete the timed on-screen objective at each business. Leaving the diner or entering the car advances the montage."],
      ["Return to the motel", "After the final stop, get back in the car and finish the pursuit. The scene at Starlet resumes the following morning and leads straight into Coffee Break."],
    ],
    stops: [
      ["safehouse-003", "Starlet Motel"],
      ["food-and-drink-001", "Hank’s Waffles"],
    ],
  },
  {
    id: "ch2-twist-wrist-smash-grab",
    landmark: "Billy’s marked bench in Port Gellhorn → bike route → hilltop rendezvous.",
    steps: [
      ["Wait at the bench", "After the first mud club race, read Billy’s phone invitation. Interact with the marked bench and take the Highwayman Sanchez he brings."],
      ["Stay on the bike route", "Ride with Billy and the crew as they follow the van. The van’s crash at a tree is scripted. Reach the crash site on your bike."],
      ["Return the mission bag", "Follow the interaction behind the van and collect the single bag. Rejoin Billy and follow his bike up the mountain for the $2,000 payout."],
    ],
  },
  {
    id: "ch2-hit-avery-pawn",
    landmark: "Avery Pawn in Port Gellhorn → optional drop at Dunk’s trailer.",
    steps: [
      ["Find the correct storefront", "After Coffee Break, select the optional Avery Pawn entry and use the pawn shop pin. The guide photos show the store and its display cases."],
      ["Complete the store objective", "Collect the marked valuables. The back-room safe is optional; use a combination obtained in your own game if investigating it."],
      ["Finish and cash in", "Leave the shop and clear the game’s wanted-state objective. Dunk’s trailer accepts the bag for cash after the mission completes."],
    ],
    stops: [
      ["smash-n-grab-034", "Avery Pawn storefront"],
      ["fence-008", "Dunk’s trailer"],
    ],
  },
  {
    id: "ch2-hit-kingpin-bowling",
    landmark: "Kingpin Bowling in Port Gellhorn; the pool table and small office are in the northeast corner.",
    steps: [
      ["Visit after Coffee Break", "Follow the optional job marker to the bowling alley. For Let’s Go Bowling, keep track of three separate valuables on this visit."],
      ["Find the style collectible", "Check the southeast room for the luxury watch. At the northeast pool table, collect the Gutterball Moreland 850 variant."],
      ["Check the office and leave", "The third valuable is in the small northeast office safe. Complete its in-game interaction and leave the compound. The achievement registers after you have driven away with all three."],
    ],
    stops: [
      ["gang-operation-004", "Kingpin Bowling"],
    ],
  },
  {
    id: "ch2-impounded-vehicle",
    landmark: "Port Gellhorn vehicle impound beside the police station.",
    steps: [
      ["Locate Lucia’s car", "After Coffee Break, open the map and look for the green personal-vehicle icon in Port Gellhorn. It identifies the car held following Breakfast Run."],
      ["Retrieve the marked vehicle", "At the impound, enter the car that matches the green icon and complete the departure and wanted-state objectives. Lucia regains her personal vehicle."],
    ],
    stops: [
      ["police-station-018", "Port Gellhorn vehicle impound"],
    ],
  },
  {
    id: "ch2-veteran-hunted",
    landmark: "Bret’s cabin in northern Lummox County → marked woodland → cabin processing area.",
    steps: [
      ["Arrive as Jason alone", "During the savings objective after Coffee Break, wait for Bret’s text while playing Jason. Leave Lucia behind before visiting the northern cabin."],
      ["Follow the woodland trail", "Drive Bret to the marked woods. Turn on Focus and follow the white track until it turns yellow. Study the deer with the binoculars or scope before continuing."],
      ["Deliver the animal", "Finish Bret’s hunting tutorial, then wait for his truck and use the stow prompt. Back at the cabin, carry the deer inside to the processing marker."],
    ],
  },
  {
    id: "ch2-afternoon-delight",
    landmark: "Delights in Port Gellhorn → dressing room → docks to meet Vicki.",
    steps: [
      ["Enter for ladies’ night", "Once Vicki calls after Coffee Break, go to Delights. Lucia enters through the front. Follow Jason’s separate backstage objective to Mario’s dressing room."],
      ["Choose whether to dance", "Helping Mario opens the stage routine. Refusing skips the dance and changes the next scene. Both branches still lead to the backstage office."],
      ["Meet Vicki with the bag", "Complete the office objective and leave the club. After the chase, the dance route stops at the clothes shop before you drive to Vicki. The shorter route goes straight to the docks. Her $10,000 arrives the next day."],
    ],
    stops: [
      ["nightclub-002", "Delights"],
    ],
  },
  {
    id: "ch2-checking-out",
    landmark: "Starlet Motel bathroom door → cafeteria → road to Vice City.",
    steps: [
      ["Finish the motel errands", "Once the main jobs and $15,000 savings goal are complete, wait for your partner’s call. Return to your room. Interacting with the bathroom door starts the move and ends your stay here."],
      ["Rejoin at the cafeteria", "After the room sequence, go to the cafeteria at the side of the property to find Lucia. Follow Jason toward the road through the next character switch."],
      ["Transfer to the car", "As Lucia, take the bike and follow Jason’s marked car. Draw alongside when the jump prompt appears, then complete the vehicle sequence together."],
    ],
    stops: [
      ["safehouse-003", "Starlet Motel"],
    ],
  },
]);
