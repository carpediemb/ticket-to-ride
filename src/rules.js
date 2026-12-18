/**
 * Official Ticket to Ride (USA) Rules Engine & Smart Bot AI
 * Zero-dependency ES Module.
 */

export const TRAIN_COLORS = [
  "purple",
  "white",
  "blue",
  "yellow",
  "orange",
  "black",
  "red",
  "green",
];

export const ROUTE_POINTS = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 };

export const PLAYER_COLORS = ["red", "blue", "green", "yellow", "black"];

export const CITIES = [
  { id: "vancouver", name: "Vancouver", x: 95, y: 58, labelDx: 0, labelDy: -14 },
  { id: "seattle", name: "Seattle", x: 88, y: 108, labelDx: -10, labelDy: -12 },
  { id: "portland", name: "Portland", x: 68, y: 160, labelDx: -14, labelDy: 14 },
  { id: "san_francisco", name: "San Francisco", x: 58, y: 330, labelDx: -8, labelDy: 18 },
  { id: "los_angeles", name: "Los Angeles", x: 118, y: 435, labelDx: -10, labelDy: 18 },
  { id: "las_vegas", name: "Las Vegas", x: 178, y: 395, labelDx: 0, labelDy: -14 },
  { id: "phoenix", name: "Phoenix", x: 212, y: 468, labelDx: 0, labelDy: 18 },
  { id: "calgary", name: "Calgary", x: 212, y: 65, labelDx: 0, labelDy: -14 },
  { id: "helena", name: "Helena", x: 295, y: 162, labelDx: 0, labelDy: -14 },
  { id: "salt_lake_city", name: "Salt Lake City", x: 238, y: 285, labelDx: 0, labelDy: -14 },
  { id: "denver", name: "Denver", x: 368, y: 318, labelDx: 0, labelDy: -14 },
  { id: "santa_fe", name: "Santa Fe", x: 355, y: 412, labelDx: -12, labelDy: -12 },
  { id: "el_paso", name: "El Paso", x: 342, y: 502, labelDx: 0, labelDy: 18 },
  { id: "winnipeg", name: "Winnipeg", x: 432, y: 74, labelDx: 0, labelDy: -14 },
  { id: "duluth", name: "Duluth", x: 536, y: 152, labelDx: 0, labelDy: -14 },
  { id: "omaha", name: "Omaha", x: 508, y: 255, labelDx: -14, labelDy: -10 },
  { id: "kansas_city", name: "Kansas City", x: 532, y: 322, labelDx: 12, labelDy: -12 },
  { id: "oklahoma_city", name: "Oklahoma City", x: 512, y: 404, labelDx: 16, labelDy: 14 },
  { id: "dallas", name: "Dallas", x: 528, y: 482, labelDx: -18, labelDy: 14 },
  { id: "houston", name: "Houston", x: 564, y: 534, labelDx: 8, labelDy: 18 },
  { id: "sault_st_marie", name: "Sault St. Marie", x: 672, y: 118, labelDx: 0, labelDy: -14 },
  { id: "chicago", name: "Chicago", x: 652, y: 240, labelDx: 0, labelDy: -14 },
  { id: "saint_louis", name: "Saint Louis", x: 612, y: 332, labelDx: 0, labelDy: -14 },
  { id: "little_rock", name: "Little Rock", x: 598, y: 420, labelDx: 12, labelDy: 14 },
  { id: "new_orleans", name: "New Orleans", x: 648, y: 526, labelDx: 0, labelDy: 18 },
  { id: "toronto", name: "Toronto", x: 775, y: 165, labelDx: 0, labelDy: -14 },
  { id: "pittsburgh", name: "Pittsburgh", x: 772, y: 255, labelDx: 0, labelDy: -14 },
  { id: "nashville", name: "Nashville", x: 702, y: 376, labelDx: 0, labelDy: -14 },
  { id: "atlanta", name: "Atlanta", x: 748, y: 434, labelDx: 0, labelDy: 18 },
  { id: "montreal", name: "Montréal", x: 868, y: 86, labelDx: 0, labelDy: -14 },
  { id: "boston", name: "Boston", x: 932, y: 156, labelDx: 12, labelDy: -10 },
  { id: "new_york", name: "New York", x: 888, y: 224, labelDx: 24, labelDy: 4 },
  { id: "washington", name: "Washington", x: 852, y: 294, labelDx: 24, labelDy: 4 },
  { id: "raleigh", name: "Raleigh", x: 824, y: 372, labelDx: 20, labelDy: 4 },
  { id: "charleston", name: "Charleston", x: 836, y: 444, labelDx: 24, labelDy: 4 },
  { id: "miami", name: "Miami", x: 862, y: 566, labelDx: 0, labelDy: 18 },
];

// Official 78 city pairs (56 single + 22 double = 100 route segments)
// Every non-gray color has exactly 7 routes totaling 27 spaces.
const RAW_ROUTES = [
  // Pacific Northwest & West Coast
  ["vancouver", "seattle", 1, ["gray", "gray"]],
  ["vancouver", "calgary", 3, ["gray"]],
  ["seattle", "calgary", 4, ["gray"]],
  ["seattle", "helena", 6, ["yellow"]],
  ["seattle", "portland", 1, ["gray", "gray"]],
  ["portland", "salt_lake_city", 6, ["blue"]],
  ["portland", "san_francisco", 5, ["green", "purple"]],
  ["san_francisco", "salt_lake_city", 5, ["orange", "white"]],
  ["san_francisco", "los_angeles", 3, ["yellow", "purple"]],
  ["los_angeles", "las_vegas", 2, ["gray"]],
  ["los_angeles", "phoenix", 3, ["gray"]],
  ["los_angeles", "el_paso", 6, ["black"]],

  // Mountain West & Southwest
  ["las_vegas", "salt_lake_city", 3, ["orange"]],
  ["phoenix", "santa_fe", 3, ["gray"]],
  ["phoenix", "el_paso", 3, ["gray"]],
  ["phoenix", "denver", 5, ["white"]],
  ["calgary", "winnipeg", 6, ["white"]],
  ["calgary", "helena", 4, ["gray"]],
  ["helena", "winnipeg", 4, ["blue"]],
  ["helena", "duluth", 6, ["orange"]],
  ["helena", "omaha", 5, ["red"]],
  ["helena", "denver", 4, ["green"]],
  ["helena", "salt_lake_city", 3, ["purple"]],
  ["salt_lake_city", "denver", 3, ["red", "yellow"]],
  ["denver", "omaha", 4, ["purple"]],
  ["denver", "kansas_city", 4, ["black", "orange"]],
  ["denver", "oklahoma_city", 4, ["red"]],
  ["denver", "santa_fe", 2, ["gray"]],
  ["santa_fe", "oklahoma_city", 3, ["blue"]],
  ["santa_fe", "el_paso", 2, ["gray"]],
  ["el_paso", "oklahoma_city", 5, ["yellow"]],
  ["el_paso", "dallas", 4, ["red"]],
  ["el_paso", "houston", 6, ["green"]],

  // Northern Plains, Central & South
  ["winnipeg", "sault_st_marie", 6, ["gray"]],
  ["winnipeg", "duluth", 4, ["black"]],
  ["duluth", "sault_st_marie", 3, ["gray"]],
  ["duluth", "toronto", 6, ["purple"]],
  ["duluth", "chicago", 3, ["red"]],
  ["duluth", "omaha", 2, ["gray", "gray"]],
  ["omaha", "chicago", 4, ["blue"]],
  ["omaha", "kansas_city", 1, ["gray", "gray"]],
  ["kansas_city", "saint_louis", 2, ["blue", "purple"]],
  ["kansas_city", "oklahoma_city", 2, ["gray", "gray"]],
  ["oklahoma_city", "little_rock", 2, ["gray"]],
  ["oklahoma_city", "dallas", 2, ["gray", "gray"]],
  ["dallas", "little_rock", 2, ["gray"]],
  ["dallas", "houston", 1, ["gray", "gray"]],
  ["houston", "new_orleans", 2, ["gray"]],

  // Great Lakes, Midwest & Deep South
  ["sault_st_marie", "montreal", 5, ["black"]],
  ["sault_st_marie", "toronto", 2, ["gray"]],
  ["chicago", "toronto", 4, ["white"]],
  ["chicago", "pittsburgh", 3, ["orange", "black"]],
  ["chicago", "saint_louis", 2, ["green", "white"]],
  ["saint_louis", "pittsburgh", 5, ["green"]],
  ["saint_louis", "nashville", 2, ["gray"]],
  ["saint_louis", "little_rock", 2, ["gray"]],
  ["little_rock", "nashville", 3, ["white"]],
  ["little_rock", "new_orleans", 3, ["green"]],
  ["new_orleans", "atlanta", 4, ["yellow", "orange"]],
  ["new_orleans", "miami", 6, ["red"]],

  // East Coast, Northeast & Southeast
  ["toronto", "montreal", 3, ["gray"]],
  ["toronto", "pittsburgh", 2, ["gray"]],
  ["pittsburgh", "new_york", 2, ["white", "green"]],
  ["pittsburgh", "washington", 2, ["gray"]],
  ["pittsburgh", "raleigh", 2, ["gray"]],
  ["pittsburgh", "nashville", 4, ["yellow"]],
  ["nashville", "raleigh", 3, ["black"]],
  ["nashville", "atlanta", 1, ["gray"]],
  ["atlanta", "raleigh", 2, ["gray", "gray"]],
  ["atlanta", "charleston", 2, ["gray"]],
  ["atlanta", "miami", 5, ["blue"]],
  ["montreal", "boston", 2, ["gray", "gray"]],
  ["montreal", "new_york", 3, ["blue"]],
  ["boston", "new_york", 2, ["yellow", "red"]],
  ["new_york", "washington", 2, ["orange", "black"]],
  ["washington", "raleigh", 2, ["gray", "gray"]],
  ["raleigh", "charleston", 2, ["gray"]],
  ["charleston", "miami", 4, ["purple"]],
];

export const ROUTES = [];
for (const [from, to, length, colors] of RAW_ROUTES) {
  if (colors.length === 1) {
    ROUTES.push({
      id: `${from}__${to}`,
      from,
      to,
      length,
      color: colors[0],
      doubleGroup: null,
      offset: 0,
    });
  } else {
    const group = `${from}__${to}`;
    ROUTES.push({
      id: `${group}__a`,
      from,
      to,
      length,
      color: colors[0],
      doubleGroup: group,
      offset: -1,
    });
    ROUTES.push({
      id: `${group}__b`,
      from,
      to,
      length,
      color: colors[1],
      doubleGroup: group,
      offset: 1,
    });
  }
}

export const DESTINATION_TICKETS = [
  { id: "t_la_ny", from: "los_angeles", to: "new_york", points: 21 },
  { id: "t_dul_hou", from: "duluth", to: "houston", points: 8 },
  { id: "t_ssm_nash", from: "sault_st_marie", to: "nashville", points: 8 },
  { id: "t_ny_atl", from: "new_york", to: "atlanta", points: 6 },
  { id: "t_por_nash", from: "portland", to: "nashville", points: 17 },
  { id: "t_van_mon", from: "vancouver", to: "montreal", points: 20 },
  { id: "t_dul_ep", from: "duluth", to: "el_paso", points: 10 },
  { id: "t_tor_mia", from: "toronto", to: "miami", points: 10 },
  { id: "t_por_phx", from: "portland", to: "phoenix", points: 11 },
  { id: "t_dal_ny", from: "dallas", to: "new_york", points: 11 },
  { id: "t_cal_slc", from: "calgary", to: "salt_lake_city", points: 7 },
  { id: "t_cal_phx", from: "calgary", to: "phoenix", points: 13 },
  { id: "t_la_mia", from: "los_angeles", to: "miami", points: 20 },
  { id: "t_win_lr", from: "winnipeg", to: "little_rock", points: 11 },
  { id: "t_sf_atl", from: "san_francisco", to: "atlanta", points: 17 },
  { id: "t_kc_hou", from: "kansas_city", to: "houston", points: 5 },
  { id: "t_la_chi", from: "los_angeles", to: "chicago", points: 16 },
  { id: "t_den_pit", from: "denver", to: "pittsburgh", points: 11 },
  { id: "t_chi_sfe", from: "chicago", to: "santa_fe", points: 9 },
  { id: "t_van_sfe", from: "vancouver", to: "santa_fe", points: 13 },
  { id: "t_bos_mia", from: "boston", to: "miami", points: 12 },
  { id: "t_chi_no", from: "chicago", to: "new_orleans", points: 7 },
  { id: "t_mon_atl", from: "montreal", to: "atlanta", points: 9 },
  { id: "t_sea_ny", from: "seattle", to: "new_york", points: 22 },
  { id: "t_den_ep", from: "denver", to: "el_paso", points: 4 },
  { id: "t_hel_la", from: "helena", to: "los_angeles", points: 8 },
  { id: "t_win_hou", from: "winnipeg", to: "houston", points: 12 },
  { id: "t_mon_no", from: "montreal", to: "new_orleans", points: 13 },
  { id: "t_ssm_okc", from: "sault_st_marie", to: "oklahoma_city", points: 9 },
  { id: "t_sea_la", from: "seattle", to: "los_angeles", points: 9 },
];

// Fast lookup maps
const CITY_BY_ID = Object.fromEntries(CITIES.map((c) => [c.id, c]));
const ROUTE_BY_ID = Object.fromEntries(ROUTES.map((r) => [r.id, r]));
const ROUTES_BY_DOUBLE_GROUP = new Map();
for (const r of ROUTES) {
  if (r.doubleGroup) {
    if (!ROUTES_BY_DOUBLE_GROUP.has(r.doubleGroup)) {
      ROUTES_BY_DOUBLE_GROUP.set(r.doubleGroup, []);
    }
    ROUTES_BY_DOUBLE_GROUP.get(r.doubleGroup).push(r);
  }
}

const ALL_CARD_KEYS = [...TRAIN_COLORS, "wild"];
const COLOR_NAME = {
  purple: "Pink",
  white: "White",
  blue: "Blue",
  yellow: "Yellow",
  orange: "Orange",
  black: "Black",
  red: "Red",
  green: "Green",
  wild: "Locomotive",
};

// ============================================================================
// Internal Utilities
// ============================================================================

function makeRng(seed) {
  if (typeof seed !== "number") return Math.random;
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function emptyHand() {
  return {
    purple: 0,
    white: 0,
    blue: 0,
    yellow: 0,
    orange: 0,
    black: 0,
    red: 0,
    green: 0,
    wild: 0,
  };
}

function cloneState(state) {
  return {
    ...state,
    trainDeck: [...state.trainDeck],
    trainDiscard: [...state.trainDiscard],
    faceUp: [...state.faceUp],
    ticketDeck: state.ticketDeck.map((t) => ({ ...t })),
    claimedRoutes: { ...state.claimedRoutes },
    log: [...state.log],
    longestPathWinners: state.longestPathWinners ? [...state.longestPathWinners] : [],
    standings: state.standings ? state.standings.map((s) => ({ ...s })) : null,
    winner: state.winner ? { ...state.winner } : null,
    players: state.players.map((p) => ({
      ...p,
      hand: { ...p.hand },
      tickets: p.tickets.map((t) => ({ ...t })),
      pendingTickets: (p.pendingTickets || []).map((t) => ({ ...t })),
      breakdown: p.breakdown ? { ...p.breakdown } : null,
    })),
  };
}

function pushLog(state, message) {
  state.lastAction = message;
  state.log.push(message);
  if (state.log.length > 60) {
    state.log = state.log.slice(-60);
  }
}

function drawOneTrainCard(state, rng = Math.random) {
  if (state.trainDeck.length === 0) {
    if (state.trainDiscard.length === 0) return null;
    state.trainDeck = shuffleInPlace([...state.trainDiscard], rng);
    state.trainDiscard = [];
  }
  return state.trainDeck.pop() ?? null;
}

function refillFaceUp(state, rng = Math.random, logWipe = true) {
  for (let i = 0; i < 5; i++) {
    if (state.faceUp[i] === null) {
      state.faceUp[i] = drawOneTrainCard(state, rng);
    }
  }

  // Official rule: if 3 or more face-up cards are Locomotives ("wild"),
  // discard all 5 face-up cards and immediately deal 5 replacement cards.
  // Safe guard prevents infinite loop when fewer than 3 non-wild cards exist in total.
  let wipes = 0;
  while (wipes < 20) {
    let wildCount = 0;
    let presentCount = 0;
    for (let i = 0; i < 5; i++) {
      if (state.faceUp[i] !== null) {
        presentCount++;
        if (state.faceUp[i] === "wild") wildCount++;
      }
    }
    if (wildCount < 3) break;

    // Count total available non-wild cards across faceUp + trainDeck + trainDiscard
    let totalNonWilds = 0;
    let totalCards = 0;
    for (const c of state.faceUp) {
      if (c !== null) {
        totalCards++;
        if (c !== "wild") totalNonWilds++;
      }
    }
    for (const c of state.trainDeck) {
      totalCards++;
      if (c !== "wild") totalNonWilds++;
    }
    for (const c of state.trainDiscard) {
      totalCards++;
      if (c !== "wild") totalNonWilds++;
    }

    // If mathematically impossible to form a market of min(5, totalCards) with <= 2 wilds, stop.
    const targetSize = Math.min(5, totalCards);
    if (totalNonWilds <= targetSize - 3 || presentCount === 0) break;

    // Discard all face-up cards and deal fresh ones
    for (let i = 0; i < 5; i++) {
      if (state.faceUp[i] !== null) {
        state.trainDiscard.push(state.faceUp[i]);
        state.faceUp[i] = null;
      }
    }
    for (let i = 0; i < 5; i++) {
      state.faceUp[i] = drawOneTrainCard(state, rng);
    }
    wipes++;
  }

  if (wipes > 0 && logWipe) {
    state.log.push("3+ Locomotives appeared face-up — market wiped and replaced!");
  }
}

function getSiblingRoute(route) {
  if (!route.doubleGroup) return null;
  const pair = ROUTES_BY_DOUBLE_GROUP.get(route.doubleGroup);
  if (!pair) return null;
  return pair[0].id === route.id ? pair[1] : pair[0];
}

function isRouteOpenForPlayer(state, playerId, route) {
  if (state.claimedRoutes[route.id]) return false;
  const sibling = getSiblingRoute(route);
  if (sibling && state.claimedRoutes[sibling.id]) {
    // 2-3 players: only ONE track of a double route may be claimed in total
    if (state.players.length <= 3) return false;
    // 4-5 players: a single player cannot claim both tracks of a double route
    if (state.claimedRoutes[sibling.id] === playerId) return false;
  }
  return true;
}

function getClaimPaymentOptions(player, route) {
  if (player.trains < route.length) return [];
  const len = route.length;
  const maxWilds = Math.min(len, player.hand.wild || 0);
  const options = [];
  let addedAllWilds = false;

  const colorsToCheck = route.color === "gray" ? TRAIN_COLORS : [route.color];

  for (const color of colorsToCheck) {
    const avail = player.hand[color] || 0;
    const minWilds = Math.max(0, len - avail);
    for (let wilds = minWilds; wilds <= maxWilds; wilds++) {
      const colorCount = len - wilds;
      if (colorCount === 0) {
        if (!addedAllWilds) {
          addedAllWilds = true;
          options.push({
            color: route.color === "gray" ? "wild" : route.color,
            colorCount: 0,
            wilds: len,
          });
        }
      } else if (avail >= colorCount) {
        options.push({ color, colorCount, wilds });
      }
    }
  }

  // If player couldn't use any color (e.g. 0 of required color) but has enough wilds for all-wild payment
  if (!addedAllWilds && maxWilds >= len) {
    options.push({
      color: route.color === "gray" ? "wild" : route.color,
      colorCount: 0,
      wilds: len,
    });
  }

  // Sort by fewest wilds first, then color order
  options.sort((a, b) => {
    if (a.wilds !== b.wilds) return a.wilds - b.wilds;
    return ALL_CARD_KEYS.indexOf(a.color) - ALL_CARD_KEYS.indexOf(b.color);
  });

  return options;
}

function getTicketCombinations(pendingTickets, minKeep) {
  const n = pendingTickets.length;
  const combos = [];
  const totalMasks = 1 << n;
  for (let mask = 1; mask < totalMasks; mask++) {
    const ids = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) ids.push(pendingTickets[i].id);
    }
    if (ids.length >= minKeep) {
      combos.push(ids);
    }
  }
  return combos;
}

function hasAnySecondDraw(state) {
  if (state.trainDeck.length + state.trainDiscard.length > 0) return true;
  for (let i = 0; i < 5; i++) {
    if (state.faceUp[i] !== null && state.faceUp[i] !== "wild") return true;
  }
  return false;
}

// ============================================================================
// Graph Algorithms: Ticket Completion (BFS) & Longest Continuous Path (DFS)
// ============================================================================

export function isTicketCompleted(state, playerId, ticket) {
  if (ticket.from === ticket.to) return true;
  const adj = new Map();
  for (const r of ROUTES) {
    if (state.claimedRoutes[r.id] !== playerId) continue;
    if (!adj.has(r.from)) adj.set(r.from, []);
    if (!adj.has(r.to)) adj.set(r.to, []);
    adj.get(r.from).push(r.to);
    adj.get(r.to).push(r.from);
  }
  if (!adj.has(ticket.from) || !adj.has(ticket.to)) return false;

  const visited = new Set([ticket.from]);
  const queue = [ticket.from];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === ticket.to) return true;
    const neighbors = adj.get(cur);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

export function computeLongestContinuousPath(state, playerId) {
  // Collect all routes owned by playerId
  const edges = [];
  const adj = new Map();
  for (const r of ROUTES) {
    if (state.claimedRoutes[r.id] !== playerId) continue;
    const idx = edges.length;
    edges.push({ idx, from: r.from, to: r.to, length: r.length });
    if (!adj.has(r.from)) adj.set(r.from, []);
    if (!adj.has(r.to)) adj.set(r.to, []);
    adj.get(r.from).push({ to: r.to, length: r.length, idx });
    adj.get(r.to).push({ to: r.from, length: r.length, idx });
  }
  if (edges.length === 0) return 0;

  // Decompose into connected components for fast pruning & Eulerian shortcut
  const seenNode = new Set();
  let best = 0;

  for (const startNode of adj.keys()) {
    if (seenNode.has(startNode)) continue;

    // BFS to gather component nodes & total edge length
    const compNodes = [];
    const compEdgeIds = new Set();
    const q = [startNode];
    seenNode.add(startNode);
    let head = 0;
    while (head < q.length) {
      const u = q[head++];
      compNodes.push(u);
      for (const e of adj.get(u)) {
        compEdgeIds.add(e.idx);
        if (!seenNode.has(e.to)) {
          seenNode.add(e.to);
          q.push(e.to);
        }
      }
    }

    let compTotalLength = 0;
    for (const eid of compEdgeIds) compTotalLength += edges[eid].length;
    if (compTotalLength <= best) continue;

    // Eulerian trail/circuit check: if <= 2 vertices have odd degree,
    // a single continuous edge-disjoint path traverses EVERY edge in this component!
    let oddDegreeCount = 0;
    for (const u of compNodes) {
      if (adj.get(u).length % 2 === 1) oddDegreeCount++;
    }
    if (oddDegreeCount <= 2) {
      best = compTotalLength;
      continue;
    }

    // Exact DFS with remaining-length branch-and-bound pruning
    const used = new Uint8Array(edges.length);

    const dfs = (u, curLen, remainingLen) => {
      if (curLen > best) best = curLen;
      if (curLen + remainingLen <= best) return;
      const list = adj.get(u);
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (used[e.idx]) continue;
        used[e.idx] = 1;
        dfs(e.to, curLen + e.length, remainingLen - e.length);
        used[e.idx] = 0;
        if (best === compTotalLength) return;
      }
    };

    // Start from odd-degree vertices first (likely to yield near-optimal bound quickly)
    const orderedStarts = [...compNodes].sort((a, b) => {
      const da = adj.get(a).length;
      const db = adj.get(b).length;
      const oa = da % 2 === 1 ? 0 : 1;
      const ob = db % 2 === 1 ? 0 : 1;
      if (oa !== ob) return oa - ob;
      return da - db;
    });

    for (const u of orderedStarts) {
      dfs(u, 0, compTotalLength);
      if (best === compTotalLength) break;
    }
  }

  return best;
}

function finalizeGame(state) {
  const lpByPlayer = {};
  let maxLP = 0;

  for (const p of state.players) {
    const lp = computeLongestContinuousPath(state, p.id);
    lpByPlayer[p.id] = lp;
    if (lp > maxLP) maxLP = lp;
  }

  const longestPathWinners =
    maxLP > 0
      ? state.players.filter((p) => lpByPlayer[p.id] === maxLP).map((p) => p.id)
      : [];

  const standings = [];
  for (const p of state.players) {
    const routePoints = p.score;
    let ticketPoints = 0;
    let completedTickets = 0;
    let failedTickets = 0;
    for (const t of p.tickets) {
      if (isTicketCompleted(state, p.id, t)) {
        completedTickets++;
        ticketPoints += t.points;
      } else {
        failedTickets++;
        ticketPoints -= t.points;
      }
    }
    const longestPathLength = lpByPlayer[p.id];
    const longestPathBonus = longestPathWinners.includes(p.id) ? 10 : 0;
    const totalScore = routePoints + ticketPoints + longestPathBonus;

    const breakdown = {
      id: p.id,
      name: p.name,
      color: p.color,
      routePoints,
      ticketPoints,
      completedTickets,
      failedTickets,
      longestPathLength,
      longestPathBonus,
      totalScore,
    };
    p.breakdown = breakdown;
    p.score = totalScore;
    standings.push(breakdown);
  }

  standings.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.completedTickets !== a.completedTickets) return b.completedTickets - a.completedTickets;
    if (b.longestPathBonus !== a.longestPathBonus) return b.longestPathBonus - a.longestPathBonus;
    return b.longestPathLength - a.longestPathLength;
  });

  state.longestPathWinners = longestPathWinners;
  state.standings = standings;
  state.winner = standings[0] || null;
  state.phase = "finished";
  state.gameOver = true;
  state.turnSubphase = "finished";

  const winnerName = state.winner ? state.winner.name : "Nobody";
  const winScore = state.winner ? state.winner.totalScore : 0;
  pushLog(state, `Game over! ${winnerName} wins with ${winScore} points!`);
}

function advanceTurn(state, wasPass = false) {
  if (!wasPass) {
    state.consecutivePasses = 0;
  } else if (state.consecutivePasses >= state.players.length) {
    finalizeGame(state);
    return;
  }

  const activePlayer = state.players[state.turnIndex];

  if (state.finalRound) {
    state.finalTurnsRemaining -= 1;
    if (state.finalTurnsRemaining <= 0) {
      finalizeGame(state);
      return;
    }
  } else if (activePlayer.trains <= 2) {
    state.finalRound = true;
    state.finalTurnsRemaining = state.players.length;
    state.log.push(
      `Final round triggered! ${activePlayer.name} has ${activePlayer.trains} train${
        activePlayer.trains === 1 ? "" : "s"
      } left — every player gets 1 last turn.`
    );
  }

  state.turnIndex = (state.turnIndex + 1) % state.players.length;
  state.turnSubphase = "choose";
}

// ============================================================================
// Public API: createInitialState, getLegalActions, applyAction, getPublicView
// ============================================================================

export function createInitialState(players, options = {}) {
  const rng = options.rng || makeRng(options.seed);
  const sliced = (players || []).slice(0, 5);

  // Build 110-card official train deck: 12 of each of 8 colors + 14 wild locomotives
  const trainDeck = [];
  for (const c of TRAIN_COLORS) {
    for (let i = 0; i < 12; i++) trainDeck.push(c);
  }
  for (let i = 0; i < 14; i++) trainDeck.push("wild");
  shuffleInPlace(trainDeck, rng);

  // Build 30-card official destination ticket deck
  const ticketDeck = DESTINATION_TICKETS.map((t) => ({ ...t }));
  shuffleInPlace(ticketDeck, rng);

  const gamePlayers = sliced.map((p, idx) => {
    const hand = emptyHand();
    for (let i = 0; i < 4; i++) {
      const card = trainDeck.pop();
      if (card) hand[card] = (hand[card] || 0) + 1;
    }
    const pendingTickets = [];
    for (let i = 0; i < 3; i++) {
      const t = ticketDeck.pop();
      if (t) pendingTickets.push(t);
    }
    return {
      id: p.id,
      name: p.name || `Conductor ${idx + 1}`,
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isBot: !!p.isBot,
      isHost: !!p.isHost,
      trains: 45,
      score: 0,
      hand,
      tickets: [],
      pendingTickets,
      readyInitial: false,
      breakdown: null,
    };
  });

  const state = {
    phase: "initial_tickets",
    gameOver: false,
    turnIndex: 0,
    turnSubphase: "choose",
    finalRound: false,
    finalTurnsRemaining: null,
    consecutivePasses: 0,
    trainDeck,
    trainDiscard: [],
    faceUp: [null, null, null, null, null],
    ticketDeck,
    claimedRoutes: {},
    players: gamePlayers,
    winner: null,
    standings: null,
    longestPathWinners: [],
    lastAction: "Choose at least 2 destination tickets to begin.",
    log: ["All aboard! Choose at least 2 destination tickets to begin."],
  };

  refillFaceUp(state, rng, false);
  return state;
}

export function getLegalActions(state, playerId) {
  if (!state || state.gameOver || state.phase === "finished") return [];
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];

  if (state.phase === "initial_tickets") {
    if (player.readyInitial || !player.pendingTickets || player.pendingTickets.length === 0) {
      return [];
    }
    const minKeep = Math.min(2, player.pendingTickets.length);
    return getTicketCombinations(player.pendingTickets, minKeep).map((ticketIds) => ({
      type: "keep_tickets",
      ticketIds,
    }));
  }

  if (state.phase !== "playing") return [];
  const active = state.players[state.turnIndex];
  if (!active || active.id !== playerId) return [];

  if (state.turnSubphase === "keep_tickets") {
    if (!player.pendingTickets || player.pendingTickets.length === 0) return [];
    return getTicketCombinations(player.pendingTickets, 1).map((ticketIds) => ({
      type: "keep_tickets",
      ticketIds,
    }));
  }

  if (state.turnSubphase === "draw_second") {
    const actions = [];
    if (state.trainDeck.length + state.trainDiscard.length > 0) {
      actions.push({ type: "draw_deck" });
    }
    for (let i = 0; i < 5; i++) {
      if (state.faceUp[i] !== null && state.faceUp[i] !== "wild") {
        actions.push({ type: "draw_face_up", index: i });
      }
    }
    if (actions.length === 0) {
      actions.push({ type: "end_draw" });
    }
    return actions;
  }

  // turnSubphase === "choose"
  const actions = [];

  if (state.trainDeck.length + state.trainDiscard.length > 0) {
    actions.push({ type: "draw_deck" });
  }

  for (let i = 0; i < 5; i++) {
    if (state.faceUp[i] !== null) {
      actions.push({ type: "draw_face_up", index: i });
    }
  }

  for (const route of ROUTES) {
    if (!isRouteOpenForPlayer(state, playerId, route)) continue;
    const opts = getClaimPaymentOptions(player, route);
    for (const o of opts) {
      actions.push({
        type: "claim_route",
        routeId: route.id,
        color: o.color,
        wilds: o.wilds,
      });
    }
  }

  if (state.ticketDeck.length > 0) {
    actions.push({ type: "draw_tickets" });
  }

  if (actions.length === 0) {
    actions.push({ type: "pass" });
  }

  return actions;
}

export function applyAction(state, playerId, action) {
  if (!state || state.gameOver || state.phase === "finished") {
    return { ok: false, error: "Game is already finished." };
  }
  if (!action || typeof action !== "object" || typeof action.type !== "string") {
    return { ok: false, error: "Invalid action." };
  }

  const playerIdx = state.players.findIndex((p) => p.id === playerId);
  if (playerIdx === -1) {
    return { ok: false, error: "Player not found." };
  }

  // --- Initial Tickets Phase ---
  if (state.phase === "initial_tickets") {
    if (action.type !== "keep_tickets") {
      return { ok: false, error: "You must choose your starting destination tickets first." };
    }
    const origPlayer = state.players[playerIdx];
    if (origPlayer.readyInitial) {
      return { ok: false, error: "You have already selected your starting tickets." };
    }
    const ids = Array.isArray(action.ticketIds) ? action.ticketIds : [];
    const uniqueIds = [...new Set(ids)];
    const minKeep = Math.min(2, origPlayer.pendingTickets.length);
    if (uniqueIds.length !== ids.length) {
      return { ok: false, error: "Duplicate ticket IDs." };
    }
    if (uniqueIds.length < minKeep) {
      return { ok: false, error: `You must keep at least ${minKeep} destination tickets.` };
    }
    const pendingSet = new Set(origPlayer.pendingTickets.map((t) => t.id));
    for (const id of uniqueIds) {
      if (!pendingSet.has(id)) {
        return { ok: false, error: "Ticket is not among your pending tickets." };
      }
    }

    const next = cloneState(state);
    const p = next.players[playerIdx];
    const keepSet = new Set(uniqueIds);
    const kept = [];
    const returned = [];
    for (const t of p.pendingTickets) {
      if (keepSet.has(t.id)) kept.push(t);
      else returned.push(t);
    }
    p.tickets.push(...kept);
    // Return unkept tickets to bottom of ticketDeck (draws pop from end)
    for (const t of returned) {
      next.ticketDeck.unshift(t);
    }
    p.pendingTickets = [];
    p.readyInitial = true;

    pushLog(next, `${p.name} kept ${kept.length} starting destination tickets.`);

    if (next.players.every((pl) => pl.readyInitial)) {
      next.phase = "playing";
      next.turnIndex = 0;
      next.turnSubphase = "choose";
      pushLog(next, `All conductors ready! ${next.players[0].name} goes first.`);
    }

    return { ok: true, state: next };
  }

  // --- Playing Phase ---
  if (state.phase !== "playing") {
    return { ok: false, error: "Game is not in playing phase." };
  }
  if (state.turnIndex !== playerIdx) {
    return { ok: false, error: "It is not your turn." };
  }

  // Subphase: keep_tickets (mid-game)
  if (state.turnSubphase === "keep_tickets") {
    if (action.type !== "keep_tickets") {
      return { ok: false, error: "You must choose at least 1 drawn destination ticket." };
    }
    const origPlayer = state.players[playerIdx];
    const ids = Array.isArray(action.ticketIds) ? action.ticketIds : [];
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length !== ids.length) {
      return { ok: false, error: "Duplicate ticket IDs." };
    }
    if (uniqueIds.length < 1) {
      return { ok: false, error: "You must keep at least 1 destination ticket." };
    }
    const pendingSet = new Set(origPlayer.pendingTickets.map((t) => t.id));
    for (const id of uniqueIds) {
      if (!pendingSet.has(id)) {
        return { ok: false, error: "Ticket is not among your pending tickets." };
      }
    }

    const next = cloneState(state);
    const p = next.players[playerIdx];
    const keepSet = new Set(uniqueIds);
    const kept = [];
    const returned = [];
    for (const t of p.pendingTickets) {
      if (keepSet.has(t.id)) kept.push(t);
      else returned.push(t);
    }
    p.tickets.push(...kept);
    for (const t of returned) {
      next.ticketDeck.unshift(t);
    }
    p.pendingTickets = [];

    pushLog(
      next,
      `${p.name} kept ${kept.length} new destination ticket${kept.length === 1 ? "" : "s"}.`
    );
    advanceTurn(next);
    return { ok: true, state: next };
  }

  // Subphase: draw_second
  if (state.turnSubphase === "draw_second") {
    if (action.type === "end_draw") {
      const next = cloneState(state);
      const p = next.players[playerIdx];
      pushLog(next, `${p.name} ended their card draw.`);
      advanceTurn(next);
      return { ok: true, state: next };
    }

    if (action.type === "draw_deck") {
      if (state.trainDeck.length + state.trainDiscard.length === 0) {
        return { ok: false, error: "Train deck is empty." };
      }
      const next = cloneState(state);
      const p = next.players[playerIdx];
      const card = drawOneTrainCard(next);
      if (!card) return { ok: false, error: "Train deck is empty." };
      p.hand[card] = (p.hand[card] || 0) + 1;
      pushLog(next, `${p.name} drew a second train card from the deck.`);
      advanceTurn(next);
      return { ok: true, state: next };
    }

    if (action.type === "draw_face_up") {
      const idx = action.index;
      if (!Number.isInteger(idx) || idx < 0 || idx > 4) {
        return { ok: false, error: "Invalid face-up card index." };
      }
      const card = state.faceUp[idx];
      if (!card) {
        return { ok: false, error: "That face-up slot is empty." };
      }
      if (card === "wild") {
        return { ok: false, error: "Cannot take a face-up Locomotive as your second draw." };
      }
      const next = cloneState(state);
      const p = next.players[playerIdx];
      next.faceUp[idx] = null;
      p.hand[card] = (p.hand[card] || 0) + 1;
      refillFaceUp(next);
      pushLog(next, `${p.name} drew a face-up ${COLOR_NAME[card]} train card.`);
      advanceTurn(next);
      return { ok: true, state: next };
    }

    return { ok: false, error: "You must draw a second train card (or end draw)." };
  }

  // Subphase: choose
  if (action.type === "draw_deck") {
    if (state.trainDeck.length + state.trainDiscard.length === 0) {
      return { ok: false, error: "Train deck is empty." };
    }
    const next = cloneState(state);
    const p = next.players[playerIdx];
    const card = drawOneTrainCard(next);
    if (!card) return { ok: false, error: "Train deck is empty." };
    p.hand[card] = (p.hand[card] || 0) + 1;
    pushLog(next, `${p.name} drew a train card from the deck.`);

    if (hasAnySecondDraw(next)) {
      next.turnSubphase = "draw_second";
    } else {
      advanceTurn(next);
    }
    return { ok: true, state: next };
  }

  if (action.type === "draw_face_up") {
    const idx = action.index;
    if (!Number.isInteger(idx) || idx < 0 || idx > 4) {
      return { ok: false, error: "Invalid face-up card index." };
    }
    const card = state.faceUp[idx];
    if (!card) {
      return { ok: false, error: "That face-up slot is empty." };
    }
    const next = cloneState(state);
    const p = next.players[playerIdx];
    next.faceUp[idx] = null;
    p.hand[card] = (p.hand[card] || 0) + 1;
    refillFaceUp(next);

    if (card === "wild") {
      pushLog(next, `${p.name} took a face-up Locomotive (counts as both draws).`);
      advanceTurn(next);
    } else {
      pushLog(next, `${p.name} drew a face-up ${COLOR_NAME[card]} train card.`);
      if (hasAnySecondDraw(next)) {
        next.turnSubphase = "draw_second";
      } else {
        advanceTurn(next);
      }
    }
    return { ok: true, state: next };
  }

  if (action.type === "claim_route") {
    const route = ROUTE_BY_ID[action.routeId];
    if (!route) {
      return { ok: false, error: "Route not found." };
    }
    if (!isRouteOpenForPlayer(state, playerId, route)) {
      return { ok: false, error: "That route is unavailable." };
    }

    const origPlayer = state.players[playerIdx];
    if (origPlayer.trains < route.length) {
      return { ok: false, error: "Not enough train cars remaining." };
    }

    const wilds = action.wilds;
    if (!Number.isInteger(wilds) || wilds < 0 || wilds > route.length) {
      return { ok: false, error: "Invalid number of wild cards." };
    }
    const colorCount = route.length - wilds;
    const payColor = action.color;

    if ((origPlayer.hand.wild || 0) < wilds) {
      return { ok: false, error: "Not enough Locomotive cards." };
    }

    if (colorCount > 0) {
      if (!TRAIN_COLORS.includes(payColor)) {
        return { ok: false, error: "Invalid train card color." };
      }
      if (route.color !== "gray" && payColor !== route.color) {
        return { ok: false, error: `This route requires ${COLOR_NAME[route.color]} cards.` };
      }
      if ((origPlayer.hand[payColor] || 0) < colorCount) {
        return { ok: false, error: `Not enough ${COLOR_NAME[payColor]} train cards.` };
      }
    } else {
      // All wilds payment
      if (
        route.color !== "gray" &&
        payColor !== route.color &&
        payColor !== "wild" &&
        payColor !== undefined
      ) {
        return { ok: false, error: "Invalid payment color for route." };
      }
    }

    const next = cloneState(state);
    const p = next.players[playerIdx];

    if (colorCount > 0) {
      p.hand[payColor] -= colorCount;
      for (let i = 0; i < colorCount; i++) next.trainDiscard.push(payColor);
    }
    if (wilds > 0) {
      p.hand.wild -= wilds;
      for (let i = 0; i < wilds; i++) next.trainDiscard.push("wild");
    }

    p.trains -= route.length;
    const pts = ROUTE_POINTS[route.length] || 0;
    p.score += pts;
    next.claimedRoutes[route.id] = playerId;

    // If face-up had empty slots due to prior deck exhaustion, refill from newly discarded cards
    if (next.faceUp.some((c) => c === null)) {
      refillFaceUp(next);
    }

    const fromName = CITY_BY_ID[route.from]?.name || route.from;
    const toName = CITY_BY_ID[route.to]?.name || route.to;
    pushLog(next, `${p.name} claimed ${fromName} – ${toName} (${route.length} trains, +${pts} pts).`);
    advanceTurn(next);
    return { ok: true, state: next };
  }

  if (action.type === "draw_tickets") {
    if (state.ticketDeck.length === 0) {
      return { ok: false, error: "No destination tickets remaining." };
    }
    const next = cloneState(state);
    const p = next.players[playerIdx];
    const count = Math.min(3, next.ticketDeck.length);
    const drawn = [];
    for (let i = 0; i < count; i++) {
      drawn.push(next.ticketDeck.pop());
    }
    p.pendingTickets = drawn;
    next.turnSubphase = "keep_tickets";
    pushLog(next, `${p.name} drew ${drawn.length} destination ticket${drawn.length === 1 ? "" : "s"} to consider.`);
    return { ok: true, state: next };
  }

  if (action.type === "pass") {
    const legal = getLegalActions(state, playerId);
    if (!legal.some((a) => a.type === "pass")) {
      return { ok: false, error: "Cannot pass when legal moves are available." };
    }
    const next = cloneState(state);
    const p = next.players[playerIdx];
    next.consecutivePasses = (next.consecutivePasses || 0) + 1;
    pushLog(next, `${p.name} had no legal moves and passed.`);
    advanceTurn(next, true);
    return { ok: true, state: next };
  }

  return { ok: false, error: `Unknown action type: ${action.type}` };
}

export function getPublicView(state, viewerPlayerId) {
  const activePlayerId =
    state.phase === "playing" && state.players[state.turnIndex]
      ? state.players[state.turnIndex].id
      : null;

  const viewer = viewerPlayerId
    ? state.players.find((p) => p.id === viewerPlayerId) || null
    : null;

  let you = null;
  if (viewer) {
    const isInitialActor = state.phase === "initial_tickets" && !viewer.readyInitial;
    const isPlayingActor = state.phase === "playing" && activePlayerId === viewer.id;
    const canAct = isInitialActor || isPlayingActor;

    const claimableRoutes = {};
    if (isPlayingActor && state.turnSubphase === "choose") {
      for (const r of ROUTES) {
        if (!isRouteOpenForPlayer(state, viewer.id, r)) continue;
        const opts = getClaimPaymentOptions(viewer, r);
        if (opts.length > 0) {
          claimableRoutes[r.id] = opts;
        }
      }
    }

    const deckHasCards = state.trainDeck.length + state.trainDiscard.length > 0;
    const canDrawDeck =
      isPlayingActor &&
      (state.turnSubphase === "choose" || state.turnSubphase === "draw_second") &&
      deckHasCards;

    const canDrawFaceUp = [false, false, false, false, false];
    if (isPlayingActor && state.turnSubphase === "choose") {
      for (let i = 0; i < 5; i++) {
        canDrawFaceUp[i] = state.faceUp[i] !== null;
      }
    } else if (isPlayingActor && state.turnSubphase === "draw_second") {
      for (let i = 0; i < 5; i++) {
        canDrawFaceUp[i] = state.faceUp[i] !== null && state.faceUp[i] !== "wild";
      }
    }

    const canDrawTickets =
      isPlayingActor && state.turnSubphase === "choose" && state.ticketDeck.length > 0;

    const canEndDraw = isPlayingActor && state.turnSubphase === "draw_second";

    you = {
      id: viewer.id,
      hand: { ...viewer.hand },
      tickets: viewer.tickets.map((t) => ({
        ...t,
        completed: isTicketCompleted(state, viewer.id, t),
      })),
      pendingTickets: (viewer.pendingTickets || []).map((t) => ({ ...t })),
      minKeepTickets: state.phase === "initial_tickets" ? 2 : 1,
      canAct,
      claimableRoutes,
      canDrawDeck,
      canDrawFaceUp,
      canDrawTickets,
      canEndDraw,
    };
  }

  return {
    phase: state.phase,
    gameOver: !!state.gameOver,
    turnIndex: state.turnIndex,
    activePlayerId,
    turnSubphase: state.turnSubphase,
    finalRound: !!state.finalRound,
    finalTurnsRemaining: state.finalTurnsRemaining,
    trainDeckCount: state.trainDeck.length,
    trainDiscardCount: state.trainDiscard.length,
    ticketDeckCount: state.ticketDeck.length,
    faceUp: [...state.faceUp],
    claimedRoutes: { ...state.claimedRoutes },
    lastAction: state.lastAction,
    log: state.log.slice(-12),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: !!p.isBot,
      isHost: !!p.isHost,
      trains: p.trains,
      score: state.phase === "finished" && p.breakdown ? p.breakdown.totalScore : p.score,
      handCount: Object.values(p.hand).reduce((a, b) => a + b, 0),
      ticketCount: p.tickets.length,
      readyInitial: !!p.readyInitial,
      breakdown: state.phase === "finished" ? p.breakdown : null,
    })),
    you,
    winner: state.winner,
    standings: state.standings,
    longestPathWinners: state.longestPathWinners || [],
  };
}

// ============================================================================
// Smart Bot AI
// ============================================================================

function findShortestPathForTicket(state, botId, ticket, botHand = null) {
  // Dijkstra over own routes (cost 0) and open routes (cost based on length & hand synergy)
  const dist = new Map();
  const prev = new Map();
  const visited = new Set();

  // Build adjacency of traversable routes
  const adj = new Map();
  for (const r of ROUTES) {
    const owner = state.claimedRoutes[r.id];
    let weight;
    if (owner === botId) {
      weight = 0;
    } else if (isRouteOpenForPlayer(state, botId, r)) {
      let discount = 0;
      if (botHand) {
        if (r.color === "gray") {
          let bestCol = 0;
          for (const c of TRAIN_COLORS) {
            if ((botHand[c] || 0) > bestCol) bestCol = botHand[c];
          }
          discount = Math.min(r.length, bestCol) * 0.22;
        } else {
          discount = Math.min(r.length, botHand[r.color] || 0) * 0.28;
        }
      }
      weight = Math.max(0.4, r.length - discount);
    } else {
      continue;
    }

    if (!adj.has(r.from)) adj.set(r.from, []);
    if (!adj.has(r.to)) adj.set(r.to, []);
    adj.get(r.from).push({ to: r.to, route: r, weight });
    adj.get(r.to).push({ to: r.from, route: r, weight });
  }

  dist.set(ticket.from, 0);

  while (true) {
    let u = null;
    let bestD = Infinity;
    for (const [city, d] of dist.entries()) {
      if (!visited.has(city) && d < bestD) {
        bestD = d;
        u = city;
      }
    }
    if (u === null || u === ticket.to) break;
    visited.add(u);

    const neighbors = adj.get(u);
    if (!neighbors) continue;
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      const nd = bestD + edge.weight;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { from: u, route: edge.route });
      }
    }
  }

  if (!dist.has(ticket.to)) return null;

  const neededRoutes = [];
  let trainsNeeded = 0;
  let cur = ticket.to;
  while (cur !== ticket.from) {
    const step = prev.get(cur);
    if (!step) break;
    if (state.claimedRoutes[step.route.id] !== botId) {
      neededRoutes.push(step.route);
      trainsNeeded += step.route.length;
    }
    cur = step.from;
  }

  return { trainsNeeded, neededRoutes };
}

function chooseBotInitialTickets(state, botId, legal) {
  const bot = state.players.find((p) => p.id === botId);
  const byId = Object.fromEntries(bot.pendingTickets.map((t) => [t.id, t]));
  const pathByTicket = {};
  for (const t of bot.pendingTickets) {
    pathByTicket[t.id] = findShortestPathForTicket(state, botId, t, bot.hand);
  }

  let bestAction = legal[0];
  let bestScore = -Infinity;

  for (const act of legal) {
    const unionRoutes = new Map();
    let totalPoints = 0;
    let reachable = true;
    for (const tid of act.ticketIds) {
      const t = byId[tid];
      totalPoints += t.points;
      const info = pathByTicket[tid];
      if (!info) {
        reachable = false;
      } else {
        for (const r of info.neededRoutes) unionRoutes.set(r.id, r);
      }
    }
    if (!reachable) continue;

    let combinedTrains = 0;
    for (const r of unionRoutes.values()) combinedTrains += r.length;

    // Reward high points & overlapping shared corridors, penalize overcommitting > 28 trains
    let score = totalPoints * 1.4 - combinedTrains * 0.85;
    if (combinedTrains > 30) score -= (combinedTrains - 30) * 3.5;
    if (act.ticketIds.length === 2) score += 2.0; // slight preference for low-risk 2 tickets

    if (score > bestScore) {
      bestScore = score;
      bestAction = act;
    }
  }

  return bestAction;
}

function chooseBotMidgameTickets(state, botId, legal) {
  const bot = state.players.find((p) => p.id === botId);
  const byId = Object.fromEntries(bot.pendingTickets.map((t) => [t.id, t]));
  const infoById = {};
  for (const t of bot.pendingTickets) {
    infoById[t.id] = findShortestPathForTicket(state, botId, t, bot.hand);
  }

  let bestAction = legal[0];
  let bestScore = -Infinity;

  for (const act of legal) {
    const unionRoutes = new Map();
    let score = 0;
    for (const tid of act.ticketIds) {
      const t = byId[tid];
      const info = infoById[tid];
      if (!info) {
        // Unreachable ticket is guaranteed negative points!
        score -= t.points * 2.5 + 30;
      } else if (info.trainsNeeded === 0) {
        // Already completed! Free points!
        score += t.points * 2.2 + 12;
      } else {
        for (const r of info.neededRoutes) unionRoutes.set(r.id, r);
        if (info.trainsNeeded <= bot.trains - 3) {
          score += t.points * 1.15 - info.trainsNeeded * 1.1;
        } else {
          score -= t.points * 1.6 + info.trainsNeeded;
        }
      }
    }
    let totalUnionTrains = 0;
    for (const r of unionRoutes.values()) totalUnionTrains += r.length;
    if (totalUnionTrains > bot.trains - 1) {
      score -= (totalUnionTrains - bot.trains + 1) * 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestAction = act;
    }
  }

  return bestAction;
}

export function chooseBotAction(state, botId) {
  const legal = getLegalActions(state, botId);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  if (state.phase === "initial_tickets") {
    return chooseBotInitialTickets(state, botId, legal);
  }

  if (state.turnSubphase === "keep_tickets") {
    return chooseBotMidgameTickets(state, botId, legal);
  }

  const bot = state.players.find((p) => p.id === botId);
  if (!bot) return legal[0];

  // Analyze uncompleted tickets and identify needed routes & colors
  const neededRouteWeight = new Map(); // routeId -> priority weight
  const neededColorWeight = {};
  for (const c of TRAIN_COLORS) neededColorWeight[c] = 0;

  let uncompletedCount = 0;
  let reachableUncompleted = 0;
  for (const t of bot.tickets) {
    if (isTicketCompleted(state, botId, t)) continue;
    uncompletedCount++;
    const info = findShortestPathForTicket(state, botId, t, bot.hand);
    if (!info || info.trainsNeeded > bot.trains) continue;
    reachableUncompleted++;
    const ticketUrgency = 1 + t.points / 10;
    for (const r of info.neededRoutes) {
      const bottleneckBonus = r.doubleGroup === null ? 1.35 : 1.0;
      neededRouteWeight.set(
        r.id,
        (neededRouteWeight.get(r.id) || 0) + ticketUrgency * bottleneckBonus
      );
      if (r.color !== "gray") {
        const deficit = Math.max(0, r.length - (bot.hand[r.color] || 0));
        neededColorWeight[r.color] += (deficit > 0 ? deficit + 1 : 0.4) * ticketUrgency;
      }
    }
  }

  // Own city set (to favor extending longest continuous path)
  const ownCities = new Set();
  for (const r of ROUTES) {
    if (state.claimedRoutes[r.id] === botId) {
      ownCities.add(r.from);
      ownCities.add(r.to);
    }
  }

  const handTotal = Object.values(bot.hand).reduce((a, b) => a + b, 0);

  // --- Subphase: choose ---
  if (state.turnSubphase === "choose") {
    const claimActions = legal.filter((a) => a.type === "claim_route");

    // Pick best payment per routeId (fewest wilds, preserving needed colors on gray routes)
    const bestPayByRoute = new Map();
    for (const a of claimActions) {
      const prev = bestPayByRoute.get(a.routeId);
      const payCost = (act) => {
        const colReserve =
          act.color !== "wild" ? (neededColorWeight[act.color] || 0) * 0.4 : 0;
        return act.wilds * 10 + colReserve;
      };
      if (!prev || payCost(a) < payCost(prev)) {
        bestPayByRoute.set(a.routeId, a);
      }
    }

    // 1. Claim a route needed for an uncompleted ticket!
    let bestNeededClaim = null;
    let bestNeededScore = -Infinity;
    for (const [routeId, act] of bestPayByRoute.entries()) {
      const w = neededRouteWeight.get(routeId) || 0;
      if (w <= 0) continue;
      const r = ROUTE_BY_ID[routeId];
      // Avoid burning too many wilds early unless route is critical or long
      if (act.wilds >= 3 && bot.trains > 18 && r.length <= 3) continue;
      const sc = w * 10 + r.length * 2.2 - act.wilds * 2.0;
      if (sc > bestNeededScore) {
        bestNeededScore = sc;
        bestNeededClaim = act;
      }
    }
    if (bestNeededClaim) return bestNeededClaim;

    // 2. If all tickets done and plenty of trains left, draw more tickets!
    const drawTicketsAct = legal.find((a) => a.type === "draw_tickets");
    if (
      drawTicketsAct &&
      reachableUncompleted === 0 &&
      uncompletedCount === 0 &&
      bot.trains >= 16 &&
      !state.finalRound &&
      bot.tickets.length < 6
    ) {
      return drawTicketsAct;
    }

    // 3. Endgame or large hand or no tickets left: claim high-value long route!
    const shouldClaimForPoints =
      state.finalRound ||
      bot.trains <= 10 ||
      reachableUncompleted === 0 ||
      handTotal >= 12;

    if (shouldClaimForPoints && bestPayByRoute.size > 0) {
      let bestPointClaim = null;
      let bestPointScore = -Infinity;
      for (const [routeId, act] of bestPayByRoute.entries()) {
        const r = ROUTE_BY_ID[routeId];
        // Don't waste trains on 1-2 length filler unless finalRound or low trains
        if (r.length <= 2 && !state.finalRound && bot.trains > 8 && handTotal < 15) {
          continue;
        }
        const connectsOwn = ownCities.has(r.from) || ownCities.has(r.to) ? 2.5 : 0;
        const pts = ROUTE_POINTS[r.length] || 0;
        const sc = pts * 2.0 + connectsOwn - act.wilds * 1.5;
        if (sc > bestPointScore) {
          bestPointScore = sc;
          bestPointClaim = act;
        }
      }
      if (bestPointClaim) return bestPointClaim;
    }
  }

  // --- Card Drawing (both "choose" and "draw_second") ---
  const faceUpActions = legal.filter((a) => a.type === "draw_face_up");
  const deckAction = legal.find((a) => a.type === "draw_deck");

  // Determine most accumulated colors (helpful for gray routes & long high-point routes)
  let maxHandColorCount = 0;
  for (const c of TRAIN_COLORS) {
    if ((bot.hand[c] || 0) > maxHandColorCount) maxHandColorCount = bot.hand[c];
  }

  let bestFaceUp = null;
  let bestFaceUpScore = -Infinity;
  for (const act of faceUpActions) {
    const card = state.faceUp[act.index];
    let score = 0;
    if (card === "wild") {
      // Face-up wild costs both draws — strong if we have < 2 wilds or need multiple colors
      score = (bot.hand.wild || 0) < 2 ? 4.2 : 2.6;
    } else {
      const need = neededColorWeight[card] || 0;
      const inHand = bot.hand[card] || 0;
      score = need * 3.0 + inHand * 0.75;
      if (inHand >= 2 && inHand === maxHandColorCount) score += 1.2;
    }
    if (score > bestFaceUpScore) {
      bestFaceUpScore = score;
      bestFaceUp = act;
    }
  }

  if (bestFaceUp && bestFaceUpScore >= 2.2) {
    return bestFaceUp;
  }
  if (deckAction) return deckAction;
  if (bestFaceUp) return bestFaceUp;

  return legal[0];
}
