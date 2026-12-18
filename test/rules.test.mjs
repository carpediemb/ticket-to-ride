import assert from "node:assert/strict";
import {
  TRAIN_COLORS,
  ROUTE_POINTS,
  PLAYER_COLORS,
  CITIES,
  ROUTES,
  DESTINATION_TICKETS,
  createInitialState,
  getLegalActions,
  applyAction,
  chooseBotAction,
  getPublicView,
  isTicketCompleted,
  computeLongestContinuousPath,
} from "../src/rules.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function makePlayers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Conductor ${i + 1}`,
    isBot: i > 0,
    isHost: i === 0,
  }));
}

function finishInitialTickets(state) {
  let s = state;
  for (const p of s.players) {
    const keepIds = p.pendingTickets.slice(0, 2).map((t) => t.id);
    const res = applyAction(s, p.id, { type: "keep_tickets", ticketIds: keepIds });
    assert.equal(res.ok, true, res.error);
    s = res.state;
  }
  assert.equal(s.phase, "playing");
  return s;
}

// ---------------------------------------------------------------------------
// 1. Static Board & Deck Integrity
// ---------------------------------------------------------------------------
test("Official USA map constants: 36 cities, 100 route segments (22 double), 30 tickets", () => {
  assert.equal(TRAIN_COLORS.length, 8);
  assert.equal(PLAYER_COLORS.length, 5);
  assert.deepEqual(ROUTE_POINTS, { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 });

  assert.equal(CITIES.length, 36);
  const cityIds = new Set(CITIES.map((c) => c.id));
  assert.equal(cityIds.size, 36, "City IDs must be unique");

  assert.equal(ROUTES.length, 100);
  const routeIds = new Set();
  const doubleGroups = new Map();
  const colorSpaceTotals = Object.fromEntries(TRAIN_COLORS.map((c) => [c, 0]));
  const colorRouteCounts = Object.fromEntries(TRAIN_COLORS.map((c) => [c, 0]));

  for (const r of ROUTES) {
    assert.ok(!routeIds.has(r.id), `Duplicate route ID: ${r.id}`);
    routeIds.add(r.id);
    assert.ok(cityIds.has(r.from), `Invalid route.from: ${r.from}`);
    assert.ok(cityIds.has(r.to), `Invalid route.to: ${r.to}`);
    assert.ok(r.length >= 1 && r.length <= 6, `Invalid length for ${r.id}`);
    assert.ok(r.color === "gray" || TRAIN_COLORS.includes(r.color), `Invalid color: ${r.color}`);
    if (r.color !== "gray") {
      colorSpaceTotals[r.color] += r.length;
      colorRouteCounts[r.color] += 1;
    }
    if (r.doubleGroup) {
      if (!doubleGroups.has(r.doubleGroup)) doubleGroups.set(r.doubleGroup, []);
      doubleGroups.get(r.doubleGroup).push(r);
      assert.ok(r.offset === -1 || r.offset === 1);
    } else {
      assert.equal(r.offset, 0);
    }
  }

  assert.equal(doubleGroups.size, 22, "Official USA board has exactly 22 double routes");
  for (const [grp, pair] of doubleGroups.entries()) {
    assert.equal(pair.length, 2, `Double group ${grp} must have 2 tracks`);
    assert.equal(pair[0].length, pair[1].length);
    assert.equal(pair[0].offset + pair[1].offset, 0);
  }

  // Official Ticket to Ride USA balance: every color has 7 routes totaling 27 spaces
  for (const c of TRAIN_COLORS) {
    assert.equal(colorRouteCounts[c], 7, `Color ${c} should have 7 routes`);
    assert.equal(colorSpaceTotals[c], 27, `Color ${c} should total 27 spaces`);
  }

  assert.equal(DESTINATION_TICKETS.length, 30);
  const ticketIds = new Set();
  for (const t of DESTINATION_TICKETS) {
    assert.ok(!ticketIds.has(t.id), `Duplicate ticket ID: ${t.id}`);
    ticketIds.add(t.id);
    assert.ok(cityIds.has(t.from), `Invalid ticket.from: ${t.from}`);
    assert.ok(cityIds.has(t.to), `Invalid ticket.to: ${t.to}`);
    assert.ok(t.points >= 4 && t.points <= 22);
  }
});

test("Initial state creates 110 train cards, 30 tickets, 45 trains, valid face-up market", () => {
  const state = createInitialState(makePlayers(4), { seed: 42 });
  assert.equal(state.phase, "initial_tickets");
  assert.equal(state.players.length, 4);

  // Verify 110 total train cards across hands + faceUp + deck + discard
  const counts = Object.fromEntries([...TRAIN_COLORS, "wild"].map((c) => [c, 0]));
  for (const p of state.players) {
    assert.equal(p.trains, 45);
    assert.equal(p.score, 0);
    assert.equal(p.pendingTickets.length, 3);
    assert.equal(p.readyInitial, false);
    const handSum = Object.values(p.hand).reduce((a, b) => a + b, 0);
    assert.equal(handSum, 4);
    for (const [c, n] of Object.entries(p.hand)) counts[c] += n;
  }
  for (const c of state.faceUp) {
    assert.ok(c !== null);
    counts[c] += 1;
  }
  for (const c of state.trainDeck) counts[c] += 1;
  for (const c of state.trainDiscard) counts[c] += 1;

  for (const c of TRAIN_COLORS) assert.equal(counts[c], 12, `Expected 12 ${c} cards`);
  assert.equal(counts.wild, 14, "Expected 14 wild cards");
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 110);

  // Market must have < 3 wilds
  const faceUpWilds = state.faceUp.filter((c) => c === "wild").length;
  assert.ok(faceUpWilds < 3, "Initial face-up market cannot have 3+ wilds");

  // 30 total tickets (4 * 3 pending + 18 in deck)
  assert.equal(state.ticketDeck.length + state.players.length * 3, 30);

  // Max 5 players slicing
  const state7 = createInitialState(makePlayers(7), { seed: 7 });
  assert.equal(state7.players.length, 5);
});

// ---------------------------------------------------------------------------
// 2. Initial Ticket Selection & Phase Transition
// ---------------------------------------------------------------------------
test("Initial ticket keeping enforces >=2 tickets and transitions to playing once all confirm", () => {
  const s0 = createInitialState(makePlayers(2), { seed: 101 });
  const p1 = s0.players[0];
  const p2 = s0.players[1];

  // Keeping only 1 must fail and not mutate state
  const bad = applyAction(s0, p1.id, { type: "keep_tickets", ticketIds: [p1.pendingTickets[0].id] });
  assert.equal(bad.ok, false);
  assert.equal(s0.players[0].readyInitial, false);

  // P2 can confirm before P1 (simultaneous initial ticket selection)
  const r1 = applyAction(s0, p2.id, {
    type: "keep_tickets",
    ticketIds: p2.pendingTickets.slice(0, 2).map((t) => t.id),
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.state.phase, "initial_tickets");
  assert.equal(r1.state.players[1].tickets.length, 2);
  assert.equal(r1.state.players[1].readyInitial, true);
  // 1 returned ticket goes to bottom of ticketDeck
  assert.equal(r1.state.ticketDeck.length, s0.ticketDeck.length + 1);
  assert.equal(r1.state.ticketDeck[0].id, p2.pendingTickets[2].id);

  // P1 confirms all 3
  const r2 = applyAction(r1.state, p1.id, {
    type: "keep_tickets",
    ticketIds: p1.pendingTickets.map((t) => t.id),
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.state.phase, "playing");
  assert.equal(r2.state.turnIndex, 0);
  assert.equal(r2.state.turnSubphase, "choose");
  assert.equal(r2.state.players[0].tickets.length, 3);
});

// ---------------------------------------------------------------------------
// 3. Card Drawing, Wild Single-Draw Rule, 3-Wild Wipe & Reshuffle
// ---------------------------------------------------------------------------
test("2-card draw, face-up wild single-draw rule, and cannot take face-up wild as 2nd card", () => {
  let s = finishInitialTickets(createInitialState(makePlayers(2), { seed: 12 }));
  s.faceUp = ["red", "blue", "wild", "green", "yellow"];
  s.trainDeck = ["black", "orange", "white", "purple", "red"];
  s.trainDiscard = [];

  // P1 draws face-up red -> enters draw_second
  let r = applyAction(s, "p1", { type: "draw_face_up", index: 0 });
  assert.equal(r.ok, true);
  s = r.state;
  assert.equal(s.turnIndex, 0);
  assert.equal(s.turnSubphase, "draw_second");

  // Cannot take face-up wild as 2nd draw
  const badWild = applyAction(s, "p1", { type: "draw_face_up", index: 2 });
  assert.equal(badWild.ok, false);

  // Take deck card as 2nd draw -> turn advances to P2
  r = applyAction(s, "p1", { type: "draw_deck" });
  assert.equal(r.ok, true);
  s = r.state;
  assert.equal(s.turnIndex, 1);
  assert.equal(s.turnSubphase, "choose");

  // P2 takes face-up wild -> turn immediately ends!
  r = applyAction(s, "p2", { type: "draw_face_up", index: 2 });
  assert.equal(r.ok, true);
  s = r.state;
  assert.equal(s.turnIndex, 0);
  assert.equal(s.turnSubphase, "choose");
});

test("3+ face-up wilds auto-wipe & deck reshuffle from discard", () => {
  let s = finishInitialTickets(createInitialState(makePlayers(2), { seed: 33 }));
  // Market currently has 2 wilds; next card on deck is a wild -> taking non-wild causes 3rd wild -> wipe!
  s.faceUp = ["red", "wild", "wild", "blue", "green"];
  s.trainDeck = ["orange", "yellow", "black", "purple", "white", "wild"];
  s.trainDiscard = [];

  const r = applyAction(s, "p1", { type: "draw_face_up", index: 0 });
  assert.equal(r.ok, true);
  s = r.state;
  const wildCount = s.faceUp.filter((c) => c === "wild").length;
  assert.ok(wildCount < 3, `Expected < 3 wilds after wipe, got ${wildCount}`);
  assert.equal(s.trainDiscard.length, 5, "Old 5 face-up cards should be discarded on wipe");

  // Test reshuffle when trainDeck is empty
  s.turnIndex = 0;
  s.turnSubphase = "choose";
  s.trainDeck = [];
  s.trainDiscard = ["red", "blue"];
  const r2 = applyAction(s, "p1", { type: "draw_deck" });
  assert.equal(r2.ok, true);
  assert.equal(r2.state.trainDeck.length, 1);
  assert.equal(r2.state.trainDiscard.length, 0);

  // Test infinite-loop guard when < 3 non-wilds exist anywhere
  s.turnIndex = 0;
  s.turnSubphase = "choose";
  s.faceUp = ["red", "wild", "wild", "blue", "wild"];
  s.trainDeck = ["wild"];
  s.trainDiscard = [];
  // Drawing red replaces with wild -> 4 wilds, only 1 non-wild total -> guard must stop immediately without hang
  const r3 = applyAction(s, "p1", { type: "draw_face_up", index: 0 });
  assert.equal(r3.ok, true);
});

// ---------------------------------------------------------------------------
// 4. Route Claiming & Double-Route Rules (2-3p vs 4-5p)
// ---------------------------------------------------------------------------
test("Route claiming: colored, gray, wilds, 2-3p double lock vs 4-5p double rule", () => {
  // 2-player game: claiming one track of double route locks the sibling for everyone
  let s2 = finishInitialTickets(createInitialState(makePlayers(2), { seed: 5 }));
  s2.players[0].hand = { purple: 0, white: 0, blue: 0, yellow: 2, orange: 0, black: 0, red: 2, green: 0, wild: 2 };
  s2.players[1].hand = { purple: 3, white: 3, blue: 3, yellow: 3, orange: 3, black: 3, red: 3, green: 3, wild: 3 };

  // Salt Lake City - Denver double route (len 3, red & yellow)
  const slcDenA = ROUTES.find((r) => r.from === "salt_lake_city" && r.to === "denver" && r.color === "red");
  const slcDenB = ROUTES.find((r) => r.from === "salt_lake_city" && r.to === "denver" && r.color === "yellow");
  assert.ok(slcDenA && slcDenB);

  // Wrong color must fail
  assert.equal(
    applyAction(s2, "p1", { type: "claim_route", routeId: slcDenA.id, color: "yellow", wilds: 1 }).ok,
    false
  );

  // Claim red track with 2 red + 1 wild
  const c1 = applyAction(s2, "p1", { type: "claim_route", routeId: slcDenA.id, color: "red", wilds: 1 });
  assert.equal(c1.ok, true);
  s2 = c1.state;
  assert.equal(s2.claimedRoutes[slcDenA.id], "p1");
  assert.equal(s2.players[0].trains, 42);
  assert.equal(s2.players[0].score, 4);
  assert.equal(s2.players[0].hand.red, 0);
  assert.equal(s2.players[0].hand.wild, 1);

  // In 2-player game, P2 CANNOT claim sibling track slcDenB
  const c2 = applyAction(s2, "p2", { type: "claim_route", routeId: slcDenB.id, color: "yellow", wilds: 0 });
  assert.equal(c2.ok, false);

  // 4-player game: P1 claims slcDenA -> P1 cannot claim slcDenB, but P2 CAN!
  let s4 = finishInitialTickets(createInitialState(makePlayers(4), { seed: 9 }));
  for (const p of s4.players) {
    p.hand = { purple: 4, white: 4, blue: 4, yellow: 4, orange: 4, black: 4, red: 4, green: 4, wild: 4 };
  }
  s4 = applyAction(s4, "p1", { type: "claim_route", routeId: slcDenA.id, color: "red", wilds: 0 }).state;
  // P2 claims slcDenB -> OK!
  const c4p2 = applyAction(s4, "p2", { type: "claim_route", routeId: slcDenB.id, color: "yellow", wilds: 0 });
  assert.equal(c4p2.ok, true);

  // Check same-player double lock in 4-player game
  let s4b = finishInitialTickets(createInitialState(makePlayers(4), { seed: 10 }));
  for (const p of s4b.players) {
    p.hand = { purple: 4, white: 4, blue: 4, yellow: 4, orange: 4, black: 4, red: 4, green: 4, wild: 4 };
  }
  s4b = applyAction(s4b, "p1", { type: "claim_route", routeId: slcDenA.id, color: "red", wilds: 0 }).state;
  // Advance back to p1
  s4b.turnIndex = 0;
  const selfDouble = applyAction(s4b, "p1", { type: "claim_route", routeId: slcDenB.id, color: "yellow", wilds: 0 });
  assert.equal(selfDouble.ok, false);

  // Gray route all-wilds claim
  const grayRoute = ROUTES.find((r) => r.id === "los_angeles__las_vegas");
  const grayClaim = applyAction(s4b, "p1", { type: "claim_route", routeId: grayRoute.id, color: "wild", wilds: 2 });
  assert.equal(grayClaim.ok, true);
  assert.equal(grayClaim.state.players[0].hand.wild, 2);
});

// ---------------------------------------------------------------------------
// 5. Destination Ticket BFS & Longest Continuous Path DFS (Cycles / Revisits)
// ---------------------------------------------------------------------------
test("Ticket completion BFS and Longest Continuous Path DFS (trees, cycles, figure-8)", () => {
  const s = finishInitialTickets(createInitialState(makePlayers(2), { seed: 1 }));
  const rByCities = (a, b) =>
    ROUTES.find((r) => (r.from === a && r.to === b) || (r.from === b && r.to === a));

  // Build a figure-8 sharing Denver:
  // Loop 1: Denver - Santa Fe (2) - El Paso (2) - Phoenix (3) - Denver (5) => 12
  // Loop 2: Denver - Omaha (4) - Kansas City (1) - Denver (4) => 9
  // Plus a tail: Omaha - Duluth (2)
  // Notice Denver has degree 4 (even), Omaha has degree 3 (odd), Duluth has degree 1 (odd), all others even!
  // So a continuous trail revisiting Denver & Omaha traverses EVERY SINGLE EDGE: 12 + 9 + 2 = 23!
  const edges = [
    rByCities("denver", "santa_fe"), // 2
    rByCities("santa_fe", "el_paso"), // 2
    rByCities("el_paso", "phoenix"), // 3
    rByCities("phoenix", "denver"), // 5
    rByCities("denver", "omaha"), // 4
    rByCities("omaha", "kansas_city"), // 1
    rByCities("kansas_city", "denver"), // 4
    rByCities("omaha", "duluth"), // 2
  ];
  for (const e of edges) {
    assert.ok(e);
    s.claimedRoutes[e.id] = "p1";
  }

  assert.equal(isTicketCompleted(s, "p1", { from: "duluth", to: "el_paso", points: 10 }), true);
  assert.equal(isTicketCompleted(s, "p1", { from: "duluth", to: "miami", points: 20 }), false);
  assert.equal(computeLongestContinuousPath(s, "p1"), 23);

  // Now add a non-Eulerian star/fork at Omaha: Omaha - Chicago (4)
  // Now Omaha has degree 4 (even), Duluth (1), Chicago (1)... wait that's still 2 odd vertices!
  // Let's add ANOTHER branch from Denver: Denver - Helena (4) AND Denver - Salt Lake City (3)
  // Now odd vertices: Duluth(1), Chicago(1), Helena(1), SLC(1) -> 4 odd vertices -> non-Eulerian DFS!
  // Best trail cannot use all 4 tails (can enter from 1 tail, traverse both loops, exit another tail):
  // Tails from Omaha: Duluth (2), Chicago (4)
  // Tails from Denver: Helena (4), SLC (3)
  // Best drops the two shortest tails? Wait: Duluth(2) + SLC(3) dropped -> keep Chicago(4) + Helena(4) + both loops (12+9) = 29!
  // Let's verify: Chicago -> Omaha(4) -> KC(1) -> Denver(4) -> SantaFe(2) -> ElPaso(2) -> Phoenix(3) -> Denver(5) -> Omaha(4)... wait Omaha-Denver is 4!
  // Trace carefully:
  // Chicago - Omaha (4)
  // Omaha - Denver (4)
  // Denver - Santa Fe (2) - El Paso (2) - Phoenix (3) - Denver (5) [loop1 = 12]
  // Denver - KC (4) - Omaha (1) [wait Omaha now used 3 edges, Duluth (2) is left! If we go Omaha -> Duluth (2) we get 4+4+12+4+1+2 = 27]
  // OR: Helena(4) -> Denver -> [loop1: 12] -> Denver -> KC(4) -> Omaha(1) -> Denver(4) -> SLC(3)? No, wait:
  // Helena(4) -> Denver -> [loop1: 12] -> Denver -> Omaha(4) -> Chicago(4)? That misses KC-Denver(4)+Omaha-KC(1).
  // Wait: if we go Helena(4) -> Denver -> [loop1: 12] -> Denver -> KC(4) -> Omaha(1) -> Chicago(4) -> total = 4+12+4+1+4 = 25, STILL missing Omaha-Denver(4)!
  // What about: Chicago(4) -> Omaha -> Denver(4) -> [loop1: 12] -> Denver -> KC(4) -> Omaha(1) -> Duluth(2) = 27!
  // Wait can we beat 27? Total of all edges is 23 + 4(Chi) + 4(Hel) + 3(SLC) = 34.
  // Because 4 vertices have odd degree (Duluth, Chicago, Helena, SLC), any single trail must leave at least 1 odd-to-odd pairing unused (minimum edge-cut between 2 unused odd vertices).
  // Pairing (Helena, SLC) through Denver drops Helena(4) + SLC(3) = 7 -> 34 - 7 = 27!
  // Pairing (Duluth, SLC) drops Duluth(2) + Omaha-Denver(4)? Wait: Omaha(even) -> Duluth(2) is 2, Denver->SLC(3) is 3, plus path between Omaha and Denver min is 4 (or KC+Omaha=5), total dropped >= 2+3+4 = 9 -> 25!
  // Pairing (Duluth, Chicago) through Omaha drops Duluth(2) + Chicago(4) = 6 -> 34 - 6 = 28!!
  // YES! Check trail of length 28:
  // Helena(4) -> Denver -> Santa Fe(2) -> El Paso(2) -> Phoenix(3) -> Denver(5) -> Omaha(4) -> KC(1) -> Denver(4) -> SLC(3) = 4+2+2+3+5+4+1+4+3 = 28!
  // Every edge used once, Denver visited 4 times!
  s.claimedRoutes[rByCities("omaha", "chicago").id] = "p1"; // 4
  s.claimedRoutes[rByCities("denver", "helena").id] = "p1"; // 4
  s.claimedRoutes[rByCities("salt_lake_city", "denver").id] = "p1"; // 3
  assert.equal(computeLongestContinuousPath(s, "p1"), 28);
});

// ---------------------------------------------------------------------------
// 6. Final Round Trigger & Exact 1-More-Turn-Each Rule + Tie-Breaking
// ---------------------------------------------------------------------------
test("Final round triggers at <=2 trains and gives every player (including trigger) 1 final turn", () => {
  let s = finishInitialTickets(createInitialState(makePlayers(3), { seed: 77 }));
  // Give P1 3 trains and cards to claim a 2-train route (leaving 1 train -> triggers finalRound!)
  s.players[0].trains = 3;
  s.players[0].hand.wild = 5;
  s.players[1].hand.wild = 5;
  s.players[2].hand.wild = 5;
  const route2 = ROUTES.find((r) => r.length === 2);

  // P1 claims route2 -> trains = 1 -> triggers final round (3 final turns remaining: P2, P3, P1)
  s = applyAction(s, "p1", { type: "claim_route", routeId: route2.id, color: "wild", wilds: 2 }).state;
  assert.equal(s.finalRound, true);
  assert.equal(s.finalTurnsRemaining, 3);
  assert.equal(s.turnIndex, 1);
  assert.equal(s.gameOver, false);

  // P2 takes final turn (draw 2 from deck) -> 2 remaining
  s = applyAction(s, "p2", { type: "draw_deck" }).state;
  s = applyAction(s, "p2", { type: "draw_deck" }).state;
  assert.equal(s.finalTurnsRemaining, 2);
  assert.equal(s.turnIndex, 2);
  assert.equal(s.gameOver, false);

  // P3 takes final turn -> 1 remaining (back to P1)
  s = applyAction(s, "p3", { type: "draw_deck" }).state;
  s = applyAction(s, "p3", { type: "draw_deck" }).state;
  assert.equal(s.finalTurnsRemaining, 1);
  assert.equal(s.turnIndex, 0);
  assert.equal(s.gameOver, false);

  // P1 takes their 1 final turn -> game finishes!
  s = applyAction(s, "p1", { type: "draw_deck" }).state;
  s = applyAction(s, "p1", { type: "draw_deck" }).state;
  assert.equal(s.phase, "finished");
  assert.equal(s.gameOver, true);
  assert.ok(s.winner !== null);
  assert.equal(s.standings.length, 3);
  assert.deepEqual(s.longestPathWinners, ["p1"]);
  const p1Standing = s.standings.find((x) => x.id === "p1");
  assert.equal(p1Standing.longestPathBonus, 10);
  assert.equal(p1Standing.longestPathLength, 2);
});

// ---------------------------------------------------------------------------
// 7. Public View Shape Validation
// ---------------------------------------------------------------------------
test("getPublicView matches exact schema and hides opponent private hands/tickets", () => {
  const s0 = createInitialState(makePlayers(3), { seed: 99 });
  const v0 = getPublicView(s0, "p1");

  assert.equal(v0.phase, "initial_tickets");
  assert.equal(v0.activePlayerId, null);
  assert.equal(v0.you.id, "p1");
  assert.equal(v0.you.minKeepTickets, 2);
  assert.equal(v0.you.canAct, true);
  assert.equal(v0.you.pendingTickets.length, 3);
  assert.equal(v0.you.canDrawFaceUp.length, 5);
  assert.equal(v0.players.length, 3);
  // Opponents should not expose hand or tickets array
  assert.equal(v0.players[1].hand, undefined);
  assert.equal(v0.players[1].tickets, undefined);
  assert.equal(v0.players[1].handCount, 4);

  // Spectator view (null viewer)
  const spec = getPublicView(s0, null);
  assert.equal(spec.you, null);

  // Playing phase view
  const s1 = finishInitialTickets(s0);
  const v1 = getPublicView(s1, "p1");
  assert.equal(v1.phase, "playing");
  assert.equal(v1.activePlayerId, "p1");
  assert.equal(v1.you.canAct, true);
  assert.equal(v1.you.canDrawDeck, true);
  assert.equal(v1.you.canDrawTickets, true);
  assert.equal(v1.you.canEndDraw, false);
  assert.equal(v1.you.minKeepTickets, 1);

  const v2 = getPublicView(s1, "p2");
  assert.equal(v2.you.canAct, false);
  assert.equal(v2.you.canDrawDeck, false);
  assert.deepEqual(v2.you.claimableRoutes, {});
});

// ---------------------------------------------------------------------------
// 8. Full Simulated Bot-vs-Bot Games (2p, 3p, 4p, 5p)
// ---------------------------------------------------------------------------
for (const numPlayers of [2, 3, 4, 5]) {
  test(`Full simulated ${numPlayers}-player bot-vs-bot game completes cleanly to gameOver`, () => {
    const players = makePlayers(numPlayers).map((p) => ({ ...p, isBot: true }));
    let state = createInitialState(players, { seed: 1000 + numPlayers * 37 });
    let steps = 0;
    const maxSteps = 2000;

    while (!state.gameOver && steps < maxSteps) {
      let actor = null;
      if (state.phase === "initial_tickets") {
        actor = state.players.find((p) => !p.readyInitial);
      } else {
        actor = state.players[state.turnIndex];
      }
      assert.ok(actor, "Must have an actor before gameOver");

      const action = chooseBotAction(state, actor.id);
      assert.ok(action, `Bot ${actor.id} must return a legal action`);
      const res = applyAction(state, actor.id, action);
      assert.equal(res.ok, true, `Bot produced illegal action ${JSON.stringify(action)}: ${res.error}`);
      state = res.state;
      steps++;
    }

    assert.equal(state.gameOver, true, `${numPlayers}p game did not finish within ${maxSteps} steps`);
    assert.equal(state.phase, "finished");
    assert.ok(state.winner && typeof state.winner.totalScore === "number");
    assert.equal(state.standings.length, numPlayers);
    assert.ok(state.longestPathWinners.length >= 1, "At least 1 player should win longest path");

    // Verify standings math and sort order
    for (let i = 0; i < state.standings.length; i++) {
      const st = state.standings[i];
      assert.equal(st.totalScore, st.routePoints + st.ticketPoints + st.longestPathBonus);
      if (i > 0) {
        assert.ok(state.standings[i - 1].totalScore >= st.totalScore);
      }
    }

    // Verify public view at finished state
    const finalView = getPublicView(state, state.players[0].id);
    assert.equal(finalView.gameOver, true);
    assert.equal(finalView.players[0].breakdown.totalScore, finalView.players[0].score);
    console.log(
      `   -> ${numPlayers}p finished in ${steps} steps | Winner: ${state.winner.name} (${state.winner.totalScore} pts, tickets ${state.winner.completedTickets}/${state.winner.completedTickets + state.winner.failedTickets}, LP ${state.winner.longestPathLength})`
    );
  });
}

console.log(`\nAll ${passed} tests passed!`);
