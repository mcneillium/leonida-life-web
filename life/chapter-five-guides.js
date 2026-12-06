// Stable guide IDs keep checklist records independent of the mission index order.
(() => {
  const routes = [
    {
      id: "story-ch5-bird-in-the-hand",
      source: "research-gta-6-bird-in-the-hand-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Tequesta Retreat penthouse → coast guard base → Key Lento → hangar",
      precision: "The pin locates the building. The room and current mission marker are inside the penthouse.",
      prerequisite: "Finish Starting from Zero in Chapter 4.",
      summary: "Find Giorgio in the gym, identify Lucia’s survey targets and take over the helicopter controls when prompted.",
      steps: [
        ["Dress and go downstairs", "Use the bedroom wardrobe, then go down one floor. The door beside the lifts leads into the gym where Giorgio is waiting."],
        ["Identify the four survey targets", "Fly to the base marker. As Lucia, look at the open garage and the group by the pallet near the water. After the helicopter turns, inspect the drawbridge and the boat by the dock."],
        ["Meet Kevin near Key Lento", "Follow the bridge marker west of Vice City, then fly south. When the jump starts, land on the marked boat and drive to the next checkpoint."],
        ["Reach the roof hatch", "Stay with Vinny through the night sequence. Follow the hangar objective and enter through the marked hatch on the roof."],
        ["Board for the return flight", "As Lucia, operate the walkway console at the end of the hangar. When the helicopter backs out, board on cue and complete the character-switch prompts during the flight."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
    {
      id: "story-ch5-taking-liberties",
      source: "research-gta-6-taking-liberties-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Tequesta Retreat penthouse, spa beside the gym → Giorgio’s office",
      precision: "The pin locates the building. The room and current mission marker are inside the penthouse.",
      prerequisite: "Finish Bird in the Hand.",
      summary: "The spa and the office are two separate stops in this short conversation mission.",
      steps: [
        ["Meet Giorgio in the spa", "Back at the penthouse, head for the gym. Take the marked room beside it and approach Giorgio in the spa."],
        ["Follow him to his office", "Wait for him to stand, then stay with him upstairs. Let the office conversation finish. Vinny and Mattia become available separately afterwards."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
    {
      id: "story-ch5-doggie-bag",
      source: "research-gta-6-doggie-bag-meet-vinny-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Tequesta Retreat pool balcony → ship’s upper deck → southeast helipad",
      precision: "The pin locates the building. The room and current mission marker are inside the penthouse.",
      prerequisite: "Finish Taking Liberties, then meet Vinny on the balcony beside the pool.",
      summary: "Find Rocco on the ship and bring him to the waiting helicopter.",
      steps: [
        ["Meet Vinny and board", "Start beside the penthouse pool. When control returns as Lucia, enter the open loading bay and follow the marker through the blue Storage door to the ship."],
        ["Reach the upper deck", "Follow the interior route to the lift and ride up. Head outside, turning southeast along the ship towards the pool. Look for Rocco nearby."],
        ["Bring Rocco with you", "Let the dog approach, focus on him and select the biscuit interaction. Wait for the objective to change to the landing zone."],
        ["Find the helipad", "Follow the outer deck towards the far southeast end. Board the waiting helicopter to finish the pickup."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
    {
      id: "story-ch5-vc-baby",
      source: "research-gta-6-vc-baby-talk-to-mattia-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Tequesta Retreat penthouse → garage lift → hospital northeast of the building",
      precision: "The penthouse pin locates Kat and Mattia’s starting building. Enter the garage through the car lift during the driving branch.",
      prerequisite: "Finish Taking Liberties and approach Kat and Mattia at the penthouse.",
      summary: "Choose whether to help Mattia. Accepting opens a timed hospital drive and changes a later credits scene.",
      steps: [
        ["Follow Mattia to the lift", "Start the conversation with Kat and Mattia, then walk with them to the elevator. Accept Mattia’s request to drive him, or refuse to end the mission here."],
        ["Get the fob if you accepted", "Stay near the living area while Lucia draws Dardan away. When his phone lands in the pool, take the key fob from the couch."],
        ["Use the car lift", "Rejoin Mattia by the car elevator. Ride down and choose a vehicle in Giorgio’s garage."],
        ["Make the hospital visit", "Take the hospital marker northeast. You have just under four minutes. Follow Mattia indoors when you arrive and stay for the return to the penthouse."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
        ["garage-013", "Pegassi Residences garage"],
      ],
    },
    {
      id: "story-ch5-operation-savage-glory",
      source: "research-gta-6-operation-savage-glory-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Tequesta Retreat penthouse → marked bridge → cargo ship → National Coast Guard offices",
      precision: "The pin locates the building. The room and current mission marker are inside the penthouse.",
      prerequisite: "Complete both Doggie Bag and VC Baby. Meet Vinny upstairs.",
      summary: "Follow both protagonists through the bridge, ship and cargo pickup. The completion scene restores your equipment and opens the penthouse.",
      steps: [
        ["Reach the first checkpoint", "Meet Vinny upstairs in the penthouse. As Lucia, drive the boat to the marked pier and finish the on-screen bridge objective."],
        ["Stay with Rocco on deck", "The game switches to Jason. After landing, follow Rocco between the marked containers. Each interaction advances his search. Board Kevin’s helicopter when it arrives."],
        ["Follow Vinny below the bridge", "Back as Lucia, finish the control-room interaction. Enter the water, follow Vinny through the marked tunnel and continue to the coast guard offices."],
        ["Open the shutter", "Find the large garage room inside the building and use the shutter interaction. When the view switches to Jason, follow the flight marker back towards the base."],
        ["Finish the cargo pickup", "Follow the truck and switch characters on cue until Lucia gets the winch prompt. Attach it and complete the return flight. Check the penthouse for your recovered gear."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
    {
      id: "story-ch5-honest-abe",
      source: "research-gta-6-honest-abe-negotiate-a-deal-with-abe-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Pegassi Residences exit → Abe’s office in Downtown Vice City",
      precision: "The penthouse pin identifies the departure building. Abe’s office gets its own story marker after you leave.",
      prerequisite: "Complete Operation Savage Glory.",
      summary: "Leave the penthouse to trigger the next meeting and reopen free roam after Abe’s conversation.",
      steps: [
        ["Step outside the penthouse", "After Operation Savage Glory, leave the residence for the first time. The story updates to the office visit."],
        ["Meet Abe downtown", "Go to the marked Lucretia Law Firm and enter the office. Watch the conversation, then leave to resume free roam and see Abe’s fee in the story list."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
    {
      id: "story-ch5-unfinished-business",
      source: "research-gta-6-unfinished-business-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Story list and phone → Lucretia Law Firm, Downtown Vice City",
      precision: "This planning objective appears in the Story list. The next physical destination is Abe’s office after payment.",
      prerequisite: "Finish Honest Abe.",
      summary: "Use the last free-roam interval before the two-part finale. Your banking app and the law firm’s reply tell you when it is ready.",
      steps: [
        ["Find the entry in Story", "Open the map’s Story section after leaving Abe. Unfinished Business appears there without a new waypoint. Use this interval for remaining errands."],
        ["Prepare your balance", "Keep $150,000 available for the law firm. Review Family Savings before meeting Abe again: the finale affects cash on hand, while deposited family funds are preserved."],
        ["Check the new message", "Pay Abe through BuckMe and wait for the firm’s reply. Its suggested $2 million family balance is optional for starting the finale."],
        ["Choose when to return", "Go to Abe’s Downtown office when you are ready for two consecutive missions. Choose Postpone at the confirmation to keep exploring."],
      ],
      stops: [
      ],
    },
    {
      id: "story-ch5-pay-abes-fee",
      source: "research-gta-6-pay-abes-fee-walkthrough-chapter-5",
      region: "vice-city",
      placeId: null,
      landmark: "BuckMe on the in-game phone, after the Downtown law office meeting",
      precision: "The payment is made entirely on the in-game phone. No trip or pin is required.",
      prerequisite: "Finish Honest Abe and have $150,000 available.",
      summary: "Send the Chapter 5 fee to the correct recipient and watch the Story list update.",
      steps: [
        ["Check the active fee", "Open the Story list after leaving Abe’s office. The Chapter 5 objective asks for $150,000. The earlier Chapter 4 payment was $75,000."],
        ["Pay Lucretia Law Group", "Open BuckMe on the phone. Select the law group and send $150,000. Confirm that the objective clears once."],
        ["Look for Abe’s invitation", "Read the follow-up message and use the office marker when ready to start Protective Custody."],
      ],
      stops: [
      ],
    },
    {
      id: "story-ch5-protective-custody",
      source: "research-gta-6-protective-custody-walkthrough",
      region: "vice-city",
      placeId: null,
      landmark: "Abe’s Downtown office → Pegassi penthouse → southeast Panos Plaza → Hamlet precinct and warehouse",
      precision: "The precinct and penthouse pins are route landmarks. Start at Abe’s own Downtown story marker.",
      prerequisite: "Pay Abe’s $150,000 fee. Accepting his office prompt starts both final missions in sequence.",
      summary: "Keep track of the drop bench and each character switch on the trip from the plaza to Hamlet.",
      steps: [
        ["Confirm at Abe’s office", "Choose Postpone for more free roam or accept to continue. Drive back to the penthouse and play Lucia’s shot at the pool table."],
        ["Find the drop bench", "As Jason, head to the far southeast corner of Panos Plaza. Sit on the marked bench, then return towards Dardan after the pickup."],
        ["Follow the precinct sequence", "Walk with Fitzroy to the holding cell. When the game cuts to Lucia, complete the transport escape prompts and ride south towards Jason."],
        ["Reach the warehouse", "As Jason, follow Fitzroy through the station. Continue toward the east exit, then the armoury. Cross to the marked warehouse when the objective changes."],
        ["Bring the two routes together", "Lucia resumes on Hamlet’s outskirts. Follow the warehouse marker to Jason and complete the final encounter with Méndez. The next mission begins automatically."],
      ],
      stops: [
        ["police-station-008", "Hamlet Police Station"],
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
    {
      id: "story-ch5-the-end-of-the-road",
      source: "research-gta-6-the-end-of-the-road-walkthrough",
      region: "leonida-keys",
      placeId: "key-lento",
      landmark: "Brian’s hangar in Key Lento → Tequesta Retreat → Cal’s house → Fleming Key",
      precision: "Key Lento is the printed island label. The penthouse pin marks the building in the middle of the route.",
      prerequisite: "Protective Custody leads straight into this finale.",
      summary: "Retrieve the hard drive, reunite in the garage and make the final choice at Fleming Key.",
      steps: [
        ["Leave Brian’s hangar", "Prepare at the hangar, then walk out of the pink minimap zone. After the flight, guide Jason to the back office and approach Giorgio’s desk to connect Cal’s equipment."],
        ["Recover the drive", "Play through Lucia’s flight section. Back inside as Jason, climb the collapsed floor opposite and go around the lifts to reach the office. Collect the drive from the floor."],
        ["Reunite in the garage", "As Lucia, run to the far end of the falling crane and use the jump prompt. As Jason, descend the lift shaft and help her out from under the debris."],
        ["Reach Cal’s house", "Cross to the blue car on the far side of the garage. Complete the car sequence and take the lift at the construction site. Follow the new driving marker to Cal."],
        ["Choose at Fleming Key", "Drive south until the car stops. Swim For It leaves Lucia free and Jason in prison. No Surrender ends with both protagonists dead. The credits reflect your choice."],
      ],
      stops: [
        ["safehouse-006", "Pegassi Residences penthouse"],
      ],
    },
  ];

  for (const route of routes) {
    const mission = missions.find((item) => item.chapter === 5 && item.source === route.source);
    if (!mission) continue;
    const guide = addGuide(route.id, mission.title, "Story missions", 5, route.summary, route.steps, {
      checked: "2026-12-01",
      missionId: mission.id,
      region: route.region,
      source: route.source,
      sourceLabel: "Mission research · PowerPyx",
      prerequisite: route.prerequisite,
      aliases: [route.landmark],
      encounter: {
        landmark: route.landmark,
        placeId: route.placeId,
        precision: route.precision,
        discoveryStops: route.stops.map(([id, label]) => ({ id, label })),
      },
    });
    mission.guide = guide.id;
    mission.region = route.region;
    companionGuides.push(guide);
    library.push(guide);
  }
})();
