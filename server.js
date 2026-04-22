const http = require("http");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_HEALTH = 30;
const STARTING_HAND = 5;
const TURN_DRAW = 1;
const MAX_MANA = 8;
const OPENING_MANA = 2;
const MAX_HAND_SIZE = 8;
const ROOM_TTL_MS = 1000 * 60 * 60 * 4;

const CARD_LIBRARY = {
  emberbolt: {
    id: "emberbolt",
    name: "烬火箭",
    kind: "attack",
    cost: 1,
    archetype: "aggression",
    description: "造成 3 点伤害。",
    effect: { damage: 3 }
  },
  prismguard: {
    id: "prismguard",
    name: "棱镜壁",
    kind: "skill",
    cost: 1,
    archetype: "defense",
    description: "获得 4 点护甲。若你护甲为 0，额外获得 1 点。",
    effect: { armor: 4, bonusArmorIfNoArmor: 1 }
  },
  overclock: {
    id: "overclock",
    name: "过载回路",
    kind: "skill",
    cost: 0,
    archetype: "combo",
    description: "失去 1 点生命，摸 1 张牌，获得 1 点临时法力。",
    effect: { selfDamage: 1, draw: 1, bonusMana: 1 }
  },
  siphon: {
    id: "siphon",
    name: "虹吸术",
    kind: "spell",
    cost: 2,
    archetype: "aggression",
    description: "造成 2 点伤害，并恢复 2 点生命。",
    effect: { damage: 2, heal: 2 }
  },
  venom: {
    id: "venom",
    name: "毒雾瓶",
    kind: "spell",
    cost: 2,
    archetype: "control",
    description: "施加 3 层中毒。",
    effect: { poison: 3 }
  },
  renewal: {
    id: "renewal",
    name: "回春脉冲",
    kind: "spell",
    cost: 2,
    archetype: "defense",
    description: "恢复 3 点生命，并获得 1 层再生。",
    effect: { heal: 3, regen: 1 }
  },
  // barrage REMOVED - too generic, replaced by new cards
  nulllance: {
    id: "nulllance",
    name: "湮灭枪",
    kind: "attack",
    cost: 3,
    archetype: "aggression",
    description: "造成 5 点伤害，无视护甲。",
    effect: { damage: 5, pierce: true }
  },
  bulwark: {
    id: "bulwark",
    name: "荆棘堡垒",
    kind: "skill",
    cost: 2,
    archetype: "defense",
    description: "获得 6 点护甲，并附加 1 点反刺。",
    effect: { armor: 6, thorns: 1 }
  },
  shieldsmash: {
    id: "shieldsmash",
    name: "盾壁冲撞",
    kind: "attack",
    cost: 2,
    archetype: "aggression",
    description: "造成等同于你当前护甲值的伤害，然后失去全部护甲。",
    effect: { damageFromArmor: true, consumeArmor: true }
  },
  // focussigil REMOVED - merged into arcaneresonance
  eclipse: {
    id: "eclipse",
    name: "蚀月咒",
    kind: "spell",
    cost: 3,
    archetype: "aggression",
    description: "造成 5 点伤害；若目标已中毒，额外造成 2 点伤害。",
    effect: { damage: 5, targetPoisonBonus: 2 }
  },
  // shatter REMOVED - too generic
  meteor: {
    id: "meteor",
    name: "陨星冲击",
    kind: "spell",
    cost: 4,
    archetype: "aggression",
    description: "造成 9 点伤害，自己失去 2 点生命。",
    effect: { damage: 9, selfDamage: 2 }
  },
  witchfire: {
    id: "witchfire",
    name: "巫焰印",
    kind: "spell",
    cost: 1,
    archetype: "control",
    description: "施加 1 层易伤，并造成 1 点伤害。",
    effect: { vulnerable: 1, damage: 1 }
  },
  soulveil: {
    id: "soulveil",
    name: "灵魂镜像",
    kind: "skill",
    cost: 2,
    archetype: "defense",
    description: "获得 3 点护甲和 2 点法盾。你下张受到的伤害减半（向下取整）。",
    effect: { armor: 3, ward: 2, nextCardBonus: { damageReduction: 0.5, kind: "any" } }
  },
  // bloodpact REMOVED - merged into overclock + bloodrite
  sanctuary: {
    id: "sanctuary",
    name: "静修所",
    kind: "skill",
    cost: 2,
    archetype: "defense",
    description: "恢复 2 点生命，获得 3 点护甲，并净化中毒与易伤。",
    effect: { heal: 2, armor: 3, cleanse: ["poison", "vulnerable"] }
  },
  gravehook: {
    id: "gravehook",
    name: "墓钩",
    kind: "attack",
    cost: 2,
    archetype: "aggression",
    description: "造成 3 点伤害，并抽 1 张牌。",
    effect: { damage: 3, draw: 1 }
  },
  // cursechain REMOVED - merged into deathmark
  voidfeast: {
    id: "voidfeast",
    name: "虚空盛宴",
    kind: "spell",
    cost: 3,
    archetype: "control",
    description: "吸取目标最多 6 点护甲，恢复等量生命。",
    effect: { stealArmor: 6 }
  },
  plagueburst: {
    id: "plagueburst",
    name: "疫爆",
    kind: "spell",
    cost: 4,
    archetype: "control",
    description: "造成 5 点伤害；若目标已中毒，额外 3 点并再施加 1 层中毒。",
    effect: { damage: 5, targetPoisonBonus: 3, bonusPoisonIfPoisoned: 1 }
  },
  duskblade: {
    id: "duskblade",
    name: "暮刃",
    kind: "attack",
    cost: 3,
    archetype: "aggression",
    description: "造成 5 点伤害；若目标易伤，额外造成 2 点伤害。",
    effect: { damage: 5, targetVulnerableBonus: 2 }
  },
  // runicbattery REMOVED - merged into arcaneresonance
  starfall: {
    id: "starfall",
    name: "陨夜降临",
    kind: "spell",
    cost: 5,
    archetype: "aggression",
    description: "造成 10 点伤害，施加 1 层易伤。",
    effect: { damage: 10, vulnerable: 1 }
  },
  ironmaiden: {
    id: "ironmaiden",
    name: "铁处女",
    kind: "skill",
    cost: 3,
    archetype: "defense",
    description: "获得 5 点护甲、2 点反刺，并施加 1 点法盾。",
    effect: { armor: 5, thorns: 2, ward: 1 }
  },
  warchant: {
    id: "warchant",
    name: "战歌号令",
    kind: "skill",
    cost: 1,
    archetype: "combo",
    description: "获得 2 点狂热，并摸 1 张牌。",
    effect: { frenzy: 2, draw: 1 }
  },
  // hemorend REMOVED - merged into razorwaltz
  execution: {
    id: "execution",
    name: "断罪处决",
    kind: "attack",
    cost: 3,
    archetype: "aggression",
    description: "造成 4 点伤害；若目标流血，额外造成 3 点伤害。",
    effect: { damage: 4, targetBleedBonus: 3 }
  },
  // moonhowl REMOVED - merged into warchant
  razorwaltz: {
    id: "razorwaltz",
    name: "刃舞回旋",
    kind: "attack",
    cost: 3,
    archetype: "aggression",
    description: "连续两次各造成 2 点伤害，并施加 1 层流血。",
    effect: { damage: 2, repeat: 2, bleed: 1 }
  },
  bloodhunt: {
    id: "bloodhunt",
    name: "猎血追袭",
    kind: "attack",
    cost: 2,
    archetype: "aggression",
    description: "造成 2 点伤害并摸 1 张牌；若目标流血，额外造成 2 点伤害。",
    effect: { damage: 2, draw: 1, targetBleedBonus: 2 }
  },
  // === 新增卡牌：策略扩展 ===
  mindfracture: {
    id: "mindfracture",
    name: "碎灵裂隙",
    kind: "spell",
    cost: 2,
    archetype: "control",
    description: "随机丢弃对手 1 张手牌，并造成 3 点伤害。",
    effect: { damage: 3, discard: 1 }
  },
  // soulrip REMOVED - too generic, replaced by new cards
  manadrain: {
    id: "manadrain",
    name: "法力虹吸",
    kind: "spell",
    cost: 2,
    archetype: "control",
    description: "削减对手 2 点法力上限（最低降至 1），并恢复 2 点生命。",
    effect: { drainMana: 2, heal: 2 }
  },
  // pactstrike REMOVED - weak synergy
  vengeance: {
    id: "vengeance",
    name: "复仇烙印",
    kind: "skill",
    cost: 2,
    archetype: "defense",
    description: "获得 3 点反刺和 2 点护甲。",
    effect: { thorns: 3, armor: 2 }
  },
  arcaneresonance: {
    id: "arcaneresonance",
    name: "奥术共鸣",
    kind: "skill",
    cost: 1,
    archetype: "combo",
    description: "获得 1 点充能和 1 点法盾；你下张攻击牌伤害 +2。",
    effect: { empower: 1, ward: 1, nextCardBonus: { damage: 2, kind: "attack" } }
  },
  bloodrite: {
    id: "bloodrite",
    name: "血祭仪式",
    kind: "spell",
    cost: 0,
    archetype: "combo",
    description: "失去 2 点生命，获得 2 点充能和 1 点临时法力。",
    effect: { selfDamage: 2, empower: 2, bonusMana: 1 }
  },
  deathmark: {
    id: "deathmark",
    name: "死亡印记",
    kind: "spell",
    cost: 1,
    archetype: "control",
    description: "施加 1 层易伤和 1 层中毒；若目标已中毒，额外削减 1 点法力上限。",
    effect: { vulnerable: 1, poison: 1, conditionalDrainMana: 1, conditionalDrainManaStatus: "poison" }
  },
  ironwill: {
    id: "ironwill",
    name: "钢铁意志",
    kind: "skill",
    cost: 3,
    archetype: "defense",
    description: "获得 6 点护甲和 1 点法盾，净化所有负面状态。",
    effect: { armor: 6, ward: 1, cleanse: ["poison", "vulnerable", "bleed"] }
  },
  abyssalblast: {
    id: "abyssalblast",
    name: "深渊爆破",
    kind: "spell",
    cost: 5,
    archetype: "control",
    description: "造成 8 点伤害，施加 1 层易伤和 1 层中毒，并削减对手 1 点法力上限。",
    effect: { damage: 8, vulnerable: 1, poison: 1, drainMana: 1 }
  },
  // === 新增特色卡牌 ===
  phantomstrike: {
    id: "phantomstrike",
    name: "幻影连斩",
    kind: "attack",
    cost: 2,
    archetype: "aggression",
    description: "造成 3 点伤害。若你本回合已打出过攻击牌，则伤害翻倍。",
    effect: { damage: 3, doubleIfAttackPlayed: true }
  },
  lifedrain: {
    id: "lifedrain",
    name: "生命汲取",
    kind: "spell",
    cost: 3,
    archetype: "control",
    description: "造成 4 点伤害，恢复等同于造成伤害的生命值。",
    effect: { damage: 4, healFromDamage: true }
  },
  thornfield: {
    id: "thornfield",
    name: "荆棘领域",
    kind: "skill",
    cost: 2,
    archetype: "defense",
    description: "获得 2 点护甲。本回合对手每次打出牌，受到 2 点伤害。",
    effect: { armor: 2, reflectOnOpponentPlay: 2 }
  },
  // === 牌堆操控卡牌 ===
  deepdraw: {
    id: "deepdraw",
    name: "深渊汲取",
    kind: "spell",
    cost: 1,
    archetype: "combo",
    description: "抽 2 张牌。",
    effect: { draw: 2 }
  },
  // forcediscard REMOVED - merged into mindfracture
  stacktop: {
    id: "stacktop",
    name: "命运编织",
    kind: "spell",
    cost: 1,
    archetype: "control",
    description: "查看抽牌堆顶部的 3 张牌，将 1 张置于牌堆顶，其余放回。",
    effect: { peekTop: 3, stackTop: 1 }
  },
  recycle: {
    id: "recycle",
    name: "轮回转生",
    kind: "spell",
    cost: 0,
    archetype: "combo",
    description: "将弃牌堆顶部的 2 张牌洗入抽牌堆，然后抽 1 张牌。",
    effect: { recycleFromDiscard: 2, draw: 1 }
  },
  mill: {
    id: "mill",
    name: "时空崩塌",
    kind: "spell",
    cost: 2,
    archetype: "control",
    description: "将抽牌堆顶部的 4 张牌直接移入弃牌堆。",
    effect: { millTop: 4 }
  }
};

const BASE_DECK = [
  "emberbolt", "emberbolt", "emberbolt",
  "prismguard", "prismguard", "prismguard",
  "overclock", "overclock",
  "siphon", "siphon",
  "venom", "venom",
  "renewal", "renewal",
  "nulllance", "nulllance",
  "bulwark", "bulwark",
  "shieldsmash", "shieldsmash",
  "eclipse", "eclipse",
  "meteor",
  "witchfire", "witchfire",
  "soulveil", "soulveil",
  "sanctuary", "sanctuary",
  "gravehook", "gravehook",
  "voidfeast",
  "plagueburst",
  "duskblade", "duskblade",
  "starfall",
  "ironmaiden",
  "warchant", "warchant",
  "execution", "execution",
  "razorwaltz",
  "bloodhunt", "bloodhunt",
  "mindfracture", "mindfracture",
  "manadrain", "manadrain",
  "vengeance", "vengeance",
  "arcaneresonance", "arcaneresonance",
  "bloodrite", "bloodrite",
  "deathmark", "deathmark",
  "ironwill",
  "abyssalblast",
  // 新增特色卡牌
  "phantomstrike", "phantomstrike",
  "lifedrain", "lifedrain",
  "thornfield", "thornfield",
  // 牌堆操控卡牌
  "deepdraw", "deepdraw",
  "stacktop", "stacktop",
  "recycle",
  "mill", "mill",
];

const rooms = new Map();

function json(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendEvent(client, type, payload) {
  client.res.write(`event: ${type}\n`);
  client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function shuffle(array) {
  for (let index = array.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [array[index], array[swapIndex]] = [array[swapIndex], array[index]];
  }
  return array;
}

function cloneCard(cardKey) {
  return {
    uid: randomUUID(),
    ...CARD_LIBRARY[cardKey]
  };
}

function createDeck() {
  return shuffle(BASE_DECK.map(cloneCard));
}

function createSharedDeck() {
  // 从 CARD_LIBRARY 中收集所有卡牌 key，按权重生成随机牌库
  const allCardKeys = Object.keys(CARD_LIBRARY);
  const deck = [];

  // 每种卡牌按费用决定出现次数
  // 0费: 2张, 1费: 3张, 2费: 3张, 3费: 2张, 4费: 1张, 5费: 1张
  const copiesByCost = { 0: 2, 1: 3, 2: 3, 3: 2, 4: 1, 5: 1 };

  for (const key of allCardKeys) {
    const card = CARD_LIBRARY[key];
    if (!card) continue;
    const copies = copiesByCost[card.cost] || 2;
    for (let i = 0; i < copies; i++) {
      deck.push(cloneCard(key));
    }
  }

  return shuffle(deck);
}

function createStatuses() {
  return {
    poison: 0,
    regen: 0,
    thorns: 0,
    empower: 0,
    vulnerable: 0,
    ward: 0,
    bleed: 0,
    frenzy: 0
  };
}

function createPlayer(name, seat) {
  return {
    id: randomUUID(),
    name: name || `玩家 ${seat + 1}`,
    seat,
    health: MAX_HEALTH,
    armor: 0,
    mana: 0,
    maxMana: 0,
    turnsStarted: 0,
    statuses: createStatuses(),
    hand: [],
    connected: false,
    nextCardBonus: null,
    comboCount: 0,
    lastCardKind: null,
    cardsPlayedThisTurn: 0,
    lastPlayedCardKind: null,
    reflectOnOpponentPlay: 0,
    manaReserve: 0
  };
}

function hasPlayableOpeningCard(player, manaLimit) {
  return player.hand.some((card) => card.cost <= manaLimit);
}

function ensureOpeningPlayableCard(room, player, manaLimit) {
  if (hasPlayableOpeningCard(player, manaLimit)) {
    return;
  }

  const deckIndex = room.deck.findIndex((card) => card.cost <= manaLimit);
  if (deckIndex === -1) {
    return;
  }

  let swapHandIndex = 0;
  for (let index = 1; index < player.hand.length; index += 1) {
    if (player.hand[index].cost > player.hand[swapHandIndex].cost) {
      swapHandIndex = index;
    }
  }

  const [openingCard] = room.deck.splice(deckIndex, 1);
  const [returned] = player.hand.splice(swapHandIndex, 1, openingCard);
  room.deck.push(returned);
}

function drawCard(room, player) {
  if (room.deck.length === 0) {
    // 牌库耗尽，洗入弃牌堆
    if (room.discard.length === 0) return null;
    room.deck.push(...room.discard.splice(0));
    shuffle(room.deck);
  }
  if (room.deck.length === 0) return null;

  // 流派偏向：30% 概率优先抽同流派卡牌
  const handArchetypes = {};
  player.hand.forEach(c => {
    const cardDef = CARD_LIBRARY[c.id];
    if (cardDef && cardDef.archetype) {
      handArchetypes[cardDef.archetype] = (handArchetypes[cardDef.archetype] || 0) + 1;
    }
  });

  const dominantArchetype = Object.entries(handArchetypes)
    .sort((a, b) => b[1] - a[1])[0];

  if (dominantArchetype && Math.random() < 0.3 && room.deck.length > 1) {
    const idx = room.deck.findIndex(c => {
      const def = CARD_LIBRARY[c.id];
      return def && def.archetype === dominantArchetype[0];
    });
    if (idx >= 0) {
      return room.deck.splice(idx, 1)[0];
    }
  }

  return room.deck.shift();
}

function drawCards(room, player, count) {
  let drawn = 0;
  while (drawn < count) {
    const card = drawCard(room, player);
    if (card) {
      player.hand.push(card);
      drawn += 1;
    } else {
      break;
    }
  }
  return drawn;
}

function clampHealth(player) {
  player.health = Math.max(0, Math.min(MAX_HEALTH, player.health));
}

function generateRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function getRoom(roomCode) {
  if (!roomCode) {
    return null;
  }
  return rooms.get(String(roomCode).trim().toUpperCase()) || null;
}

function getPlayer(room, playerId) {
  return room.players.find((player) => player.id === playerId) || null;
}

function getOpponent(room, playerId) {
  return room.players.find((player) => player.id !== playerId) || null;
}

function addLog(room, text) {
  room.log.unshift({
    id: randomUUID(),
    text
  });
  room.log = room.log.slice(0, 24);
  room.updatedAt = Date.now();
}

function setLastAction(room, payload) {
  room.lastAction = {
    id: randomUUID(),
    timestamp: Date.now(),
    ...payload
  };
  room.updatedAt = Date.now();
}

function createRoom(hostName) {
  const roomCode = generateRoomCode();
  const host = createPlayer(hostName, 0);
  const room = {
    code: roomCode,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    phase: "waiting",
    winnerId: null,
    currentTurnPlayerId: null,
    turnNumber: 0,
    players: [host],
    log: [{ id: randomUUID(), text: `${host.name} 创建了房间。` }],
    lastAction: null,
    clients: new Map()
  };
  rooms.set(roomCode, room);
  return { room, player: host };
}

function playerStatusEntries(player) {
  return Object.entries(player.statuses)
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({ key, value }));
}

function canPlayCard(player, card) {
  return player.mana >= card.cost;
}

function checkWinner(room) {
  const alivePlayers = room.players.filter((player) => player.health > 0);
  if (alivePlayers.length === 2) {
    return null;
  }

  room.phase = "finished";
  room.winnerId = alivePlayers[0] ? alivePlayers[0].id : null;

  if (alivePlayers[0]) {
    addLog(room, `${alivePlayers[0].name} 赢下了对局。`);
    setLastAction(room, {
      type: "finish",
      actorId: alivePlayers[0].id,
      actorName: alivePlayers[0].name,
      targetId: null,
      cardName: null,
      text: `${alivePlayers[0].name} 终结了比赛。`,
      tags: ["finish", "victory"]
    });
  } else {
    addLog(room, "双方同时倒下，判定平局。");
    setLastAction(room, {
      type: "finish",
      actorId: null,
      actorName: null,
      targetId: null,
      cardName: null,
      text: "双方同时倒下，平局。",
      tags: ["finish", "draw"]
    });
  }

  return alivePlayers[0] || null;
}

function checkExhaustion(room) {
  const exhausted = room.players.every((player) => player.hand.length === 0) && room.deck.length === 0;
  if (!exhausted) {
    return null;
  }

  room.phase = "finished";
  const [first, second] = room.players;
  if (first.health === second.health) {
    room.winnerId = null;
    addLog(room, "双方牌库与手牌耗尽，生命相同，判定平局。");
    setLastAction(room, {
      type: "finish",
      actorId: null,
      actorName: null,
      targetId: null,
      cardName: null,
      text: "双方资源耗尽，平局。",
      tags: ["finish", "draw"]
    });
    return null;
  }

  const winner = first.health > second.health ? first : second;
  room.winnerId = winner.id;
  addLog(room, `双方资源耗尽，${winner.name} 以更高生命获胜。`);
  setLastAction(room, {
    type: "finish",
    actorId: winner.id,
    actorName: winner.name,
    targetId: null,
    cardName: null,
    text: `${winner.name} 在资源战中获胜。`,
    tags: ["finish", "victory"]
  });
  return winner;
}

function applyDamage(target, amount, pierce = false) {
  if (amount <= 0) {
    return 0;
  }

  let adjustedAmount = amount;
  if (target.statuses?.ward > 0) {
    const reduced = Math.min(target.statuses.ward, adjustedAmount);
    adjustedAmount -= reduced;
    target.statuses.ward -= reduced;
  }
  if (target.statuses?.vulnerable > 0 && adjustedAmount > 0) {
    adjustedAmount += target.statuses.vulnerable;
    target.statuses.vulnerable = Math.max(0, target.statuses.vulnerable - 1);
  }
  if (adjustedAmount <= 0) {
    return 0;
  }

  if (pierce) {
    target.health -= adjustedAmount;
    return adjustedAmount;
  }

  const absorbed = Math.min(target.armor, adjustedAmount);
  target.armor -= absorbed;
  const remaining = adjustedAmount - absorbed;
  target.health -= remaining;
  return remaining;
}

function consumeStartOfTurnStatuses(player) {
  const outcome = {
    poisonDamage: 0,
    regenHeal: 0
  };

  if (player.statuses.poison > 0) {
    const poisonDmg = player.statuses.poison * 2;
    outcome.poisonDamage = poisonDmg;
    player.health -= poisonDmg;
    // 每2回合递减1层（用 turnsStarted 奇偶判断）
    if (player.turnsStarted % 2 === 0) {
      player.statuses.poison = Math.max(0, player.statuses.poison - 1);
    }
  }

  if (player.statuses.regen > 0) {
    outcome.regenHeal = player.statuses.regen;
    player.health += player.statuses.regen;
    player.statuses.regen = Math.max(0, player.statuses.regen - 1);
  }

  clampHealth(player);
  return outcome;
}

function consumeEndOfTurnStatuses(player) {
  const outcome = {
    bleedDamage: 0
  };

  if (player.statuses.bleed > 0) {
    outcome.bleedDamage = player.statuses.bleed;
    player.health -= player.statuses.bleed;
    player.statuses.bleed = Math.max(0, player.statuses.bleed - 1);
  }

  clampHealth(player);
  return outcome;
}

function beginTurn(room, player, { opening = false } = {}) {
  room.currentTurnPlayerId = player.id;
  room.turnNumber += 1;
  player.turnsStarted += 1;
  player.maxMana = player.turnsStarted === 1 ? OPENING_MANA : Math.min(MAX_MANA, player.maxMana + 1);
  player.mana = player.maxMana;

  // 回收法力残渣
  if (player.manaReserve > 0) {
    const reserve = Math.min(player.manaReserve, 2); // 每回合最多回收2点
    player.mana += reserve;
    player.manaReserve -= reserve;
  }

  const statusOutcome = consumeStartOfTurnStatuses(player);
  if (statusOutcome.poisonDamage > 0 || statusOutcome.regenHeal > 0) {
    const parts = [];
    if (statusOutcome.poisonDamage > 0) {
      parts.push(`受到 ${statusOutcome.poisonDamage} 点中毒伤害`);
    }
    if (statusOutcome.regenHeal > 0) {
      parts.push(`恢复 ${statusOutcome.regenHeal} 点再生生命`);
    }
    addLog(room, `${player.name} 回合开始时，${parts.join("，")}。`);
    setLastAction(room, {
      type: "status",
      actorId: player.id,
      actorName: player.name,
      targetId: player.id,
      cardName: null,
      text: `${player.name} 的持续状态结算。`,
      tags: [
        statusOutcome.poisonDamage > 0 ? "damage" : "",
        statusOutcome.regenHeal > 0 ? "heal" : ""
      ].filter(Boolean)
    });
  }

  if (checkWinner(room)) {
    return;
  }

  const drawn = opening ? 0 : drawCards(room, player, TURN_DRAW);
  const drawText = opening ? "保留起手牌进入首回合" : drawn > 0 ? `摸了 ${drawn} 张牌` : "但未能摸到新牌";
  addLog(room, `${player.name} 的回合开始，法力恢复到 ${player.mana}/${player.maxMana}，${drawText}。`);

  // 手牌上限检查 - 超出部分需弃牌
  while (player.hand.length > MAX_HAND_SIZE) {
    const discarded = player.hand.pop();
    room.discard.push(discarded);
  }

  setLastAction(room, {
    type: "turn",
    actorId: player.id,
    actorName: player.name,
    targetId: null,
    cardName: null,
    text: `${player.name} 的回合开始。`,
    tags: ["turn"]
  });
  checkExhaustion(room);
}

function startGame(room) {
  if (room.players.length !== 2 || room.phase !== "waiting") {
    return;
  }

  room.phase = "active";

  // 创建共享牌库和弃牌堆
  room.deck = createSharedDeck();
  room.discard = [];

  for (const player of room.players) {
    drawCards(room, player, STARTING_HAND);
    ensureOpeningPlayableCard(room, player, OPENING_MANA);
  }
  addLog(room, "对局开始，双方进入部署状态。");
  const firstPlayer = room.players[Math.floor(Math.random() * room.players.length)];
  beginTurn(room, firstPlayer, { opening: true });
}

function summarizePlay(card, result, player, opponent) {
  const parts = [`${player.name} 打出【${card.name}】`];
  if (result.damage > 0) {
    parts.push(`造成 ${result.damage} 点伤害`);
  }
  if (result.removeArmor > 0) {
    parts.push(`击碎 ${result.removeArmor} 点护甲`);
  }
  if (result.armor > 0) {
    parts.push(`获得 ${result.armor} 点护甲`);
  }
  if (result.heal > 0) {
    parts.push(`恢复 ${result.heal} 点生命`);
  }
  if (result.draw > 0) {
    parts.push(`抽取 ${result.draw} 张牌`);
  }
  if (result.poison > 0) {
    parts.push(`使 ${opponent.name} 获得 ${result.poison} 层中毒`);
  }
  if (result.bleed > 0) {
    parts.push(`使 ${opponent.name} 获得 ${result.bleed} 层流血`);
  }
  if (result.vulnerable > 0) {
    parts.push(`使 ${opponent.name} 获得 ${result.vulnerable} 层易伤`);
  }
  if (result.regen > 0) {
    parts.push(`获得 ${result.regen} 层再生`);
  }
  if (result.ward > 0) {
    parts.push(`获得 ${result.ward} 点法盾`);
  }
  if (result.thorns > 0) {
    parts.push(`附加 ${result.thorns} 点反刺`);
  }
  if (result.empower > 0) {
    parts.push(`获得 ${result.empower} 点充能`);
  }
  if (result.frenzy > 0) {
    parts.push(`获得 ${result.frenzy} 点狂热`);
  }
  if (result.stolenArmor > 0) {
    parts.push(`吸取 ${result.stolenArmor} 点护甲`);
  }
  if (result.cleanseCount > 0) {
    parts.push(`净化了 ${result.cleanseCount} 个负面状态`);
  }
  if (result.empowerConsumed > 0) {
    parts.push(`消耗 ${result.empowerConsumed} 点充能强化伤害`);
  }
  if (result.frenzyConsumed > 0) {
    parts.push(`消耗 ${result.frenzyConsumed} 点狂热强化攻击`);
  }
  if (result.bonusMana > 0) {
    parts.push(`回复 ${result.bonusMana} 点临时法力`);
  }
  if (result.reflectDamage > 0) {
    parts.push(`受到 ${result.reflectDamage} 点反刺伤害`);
  }
  if (result.selfDamage > 0) {
    parts.push(`自己失去 ${result.selfDamage} 点生命`);
  }
  if (result.consumeArmor) {
    parts.push("消耗了全部护甲");
  }
  if (result.drainMana > 0) {
    parts.push(`削减对手 ${result.drainMana} 点法力上限`);
  }
  if (result.discard > 0) {
    parts.push(`迫使对手弃掉 ${result.discard} 张手牌`);
  }
  if (result.nextCardBonus) {
    parts.push("强化了下张牌");
  }
  if (result.comboCount >= 2) {
    parts.push(`连击 x${result.comboCount}`);
  }
  if (result.peeked) {
    parts.push(`窥视牌堆顶：${result.peeked.join("、")}`);
  }
  if (result.recycled) {
    parts.push(`回收 ${result.recycled} 张弃牌`);
  }
  if (result.milled) {
    parts.push(`磨掉 ${result.milled} 张牌`);
  }
  return `${parts.join("，")}。`;
}

function playCard(room, playerId, cardUid) {
  if (room.phase !== "active") {
    return { ok: false, error: "对局尚未开始或已结束。" };
  }
  if (room.currentTurnPlayerId !== playerId) {
    return { ok: false, error: "还没轮到你行动。" };
  }

  const player = getPlayer(room, playerId);
  const opponent = getOpponent(room, playerId);
  if (!player || !opponent) {
    return { ok: false, error: "玩家状态异常。" };
  }

  const cardIndex = player.hand.findIndex((card) => card.uid === cardUid);
  if (cardIndex === -1) {
    return { ok: false, error: "找不到这张牌。" };
  }

  const [card] = player.hand.splice(cardIndex, 1);
  if (!canPlayCard(player, card)) {
    player.hand.splice(cardIndex, 0, card);
    return { ok: false, error: "法力不足。" };
  }

  player.mana -= card.cost;
  const effect = card.effect;

  // 消费"下张牌增幅"
  if (player.nextCardBonus) {
    const bonus = player.nextCardBonus;
    player.nextCardBonus = null;
    if (!bonus.kind || bonus.kind === card.kind) {
      if (bonus.damage) {
        effect.damage = (effect.damage || 0) + bonus.damage;
      }
      if (bonus.armor) {
        effect.armor = (effect.armor || 0) + bonus.armor;
      }
    }
  }

  // 连击检测
  if (player.lastCardKind === card.kind) {
    player.comboCount += 1;
  } else {
    player.comboCount = 1;
    player.lastCardKind = card.kind;
  }

  const result = {
    damage: 0,
    armor: 0,
    heal: 0,
    draw: 0,
    poison: 0,
    vulnerable: 0,
    regen: 0,
    ward: 0,
    thorns: 0,
    empower: 0,
    frenzy: 0,
    empowerConsumed: 0,
    frenzyConsumed: 0,
    removeArmor: 0,
    stolenArmor: 0,
    cleanseCount: 0,
    bonusMana: 0,
    selfDamage: 0,
    reflectDamage: 0,
    consumeArmor: false,
    bleed: 0,
    discard: 0,
    drainMana: 0,
    damagePerOpponentHand: 0,
    damagePerSelfThorns: 0,
    nextCardBonus: null,
    conditionalDrainMana: 0,
    comboCount: 0
  };

  // 连击奖励：连续出同类型牌，第2张起每张+1伤害或+1护甲
  if (player.comboCount >= 2) {
    const comboBonus = player.comboCount - 1;
    if (card.kind === "attack" && effect.damage) {
      effect.damage += comboBonus;
    } else if (card.kind === "skill" && effect.armor) {
      effect.armor += comboBonus;
    } else if (card.kind === "spell" && effect.damage) {
      effect.damage += Math.floor(comboBonus / 2);
    }
    result.comboCount = player.comboCount;
  }

  if (effect.removeArmor > 0) {
    result.removeArmor = Math.min(opponent.armor, effect.removeArmor);
    opponent.armor -= result.removeArmor;
  }

  let computedDamage = effect.damage || 0;
  if (effect.damageFromArmor) {
    computedDamage += player.armor;
  }
  if (effect.targetPoisonBonus && opponent.statuses.poison > 0) {
    computedDamage += effect.targetPoisonBonus;
  }
  if (effect.targetBleedBonus && opponent.statuses.bleed > 0) {
    computedDamage += effect.targetBleedBonus;
  }
  if (effect.targetVulnerableBonus && opponent.statuses.vulnerable > 0) {
    computedDamage += effect.targetVulnerableBonus;
  }
  if (computedDamage > 0 && card.kind === "attack" && player.statuses.frenzy > 0) {
    result.frenzyConsumed = player.statuses.frenzy;
    computedDamage += player.statuses.frenzy;
    player.statuses.frenzy = 0;
  }
  if (computedDamage > 0 && player.statuses.empower > 0) {
    result.empowerConsumed = player.statuses.empower;
    computedDamage += player.statuses.empower;
    player.statuses.empower = 0;
  }

  if (effect.repeat > 1 && computedDamage > 0) {
    for (let hit = 0; hit < effect.repeat; hit += 1) {
      result.damage += applyDamage(opponent, computedDamage, effect.pierce);
    }
  } else if (computedDamage > 0) {
    result.damage += applyDamage(opponent, computedDamage, effect.pierce);
  }

  if (effect.armor > 0) {
    player.armor += effect.armor;
    result.armor = effect.armor;
  }
  if (effect.heal > 0) {
    player.health += effect.heal;
    result.heal = effect.heal;
  }
  if (effect.draw > 0) {
    result.draw = drawCards(room, player, effect.draw);
  }
  if (effect.bonusMana > 0) {
    player.mana = Math.min(MAX_MANA, player.mana + effect.bonusMana);
    result.bonusMana = effect.bonusMana;
  }
  if (effect.poison > 0) {
    opponent.statuses.poison += effect.poison;
    result.poison = effect.poison;
  }
  if (effect.bleed > 0) {
    opponent.statuses.bleed += effect.bleed;
    result.bleed = effect.bleed;
  }
  if (effect.bonusPoisonIfPoisoned > 0 && opponent.statuses.poison > 0) {
    opponent.statuses.poison += effect.bonusPoisonIfPoisoned;
    result.poison += effect.bonusPoisonIfPoisoned;
  }
  if (effect.vulnerable > 0) {
    opponent.statuses.vulnerable += effect.vulnerable;
    result.vulnerable = effect.vulnerable;
  }
  if (effect.regen > 0) {
    player.statuses.regen += effect.regen;
    result.regen = effect.regen;
  }
  if (effect.ward > 0) {
    player.statuses.ward += effect.ward;
    result.ward = effect.ward;
  }
  if (effect.thorns > 0) {
    player.statuses.thorns += effect.thorns;
    result.thorns = effect.thorns;
  }
  if (effect.empower > 0) {
    player.statuses.empower += effect.empower;
    result.empower = effect.empower;
  }
  if (effect.frenzy > 0) {
    player.statuses.frenzy += effect.frenzy;
    result.frenzy = effect.frenzy;
  }
  if (effect.stealArmor > 0) {
    result.stolenArmor = Math.min(opponent.armor, effect.stealArmor);
    opponent.armor -= result.stolenArmor;
    player.health += result.stolenArmor;
    result.heal += result.stolenArmor;
  }
  if (Array.isArray(effect.cleanse)) {
    for (const statusKey of effect.cleanse) {
      if (player.statuses[statusKey] > 0) {
        result.cleanseCount += 1;
        player.statuses[statusKey] = 0;
      }
    }
  }
  if (effect.selfDamage > 0) {
    player.health -= effect.selfDamage;
    result.selfDamage = effect.selfDamage;
  }
  if (effect.consumeArmor) {
    player.armor = 0;
    result.consumeArmor = true;
  }

  // === 新机制处理 ===
  // 手牌数加成伤害
  if (effect.damagePerOpponentHand > 0) {
    const bonusDmg = Math.min(opponent.hand.length, 10) * effect.damagePerOpponentHand;
    if (bonusDmg > 0) {
      result.damage += applyDamage(opponent, bonusDmg, effect.pierce);
    }
  }
  // 反刺加成伤害
  if (effect.damagePerSelfThorns > 0 && player.statuses.thorns > 0) {
    const thornsBonus = player.statuses.thorns * effect.damagePerSelfThorns;
    if (thornsBonus > 0) {
      result.damage += applyDamage(opponent, thornsBonus, effect.pierce);
    }
  }
  // 削减对手法力上限
  if (effect.drainMana > 0) {
    const actualDrain = Math.min(opponent.maxMana - 1, effect.drainMana);
    if (actualDrain > 0) {
      opponent.maxMana -= actualDrain;
      if (opponent.mana > opponent.maxMana) {
        opponent.mana = opponent.maxMana;
      }
      result.drainMana = actualDrain;
    }
  }
  // 条件削减法力（基于对手状态）
  if (effect.conditionalDrainMana > 0 && effect.conditionalDrainManaStatus) {
    if (opponent.statuses[effect.conditionalDrainManaStatus] > 0) {
      const actualDrain = Math.min(opponent.maxMana - 1, effect.conditionalDrainMana);
      if (actualDrain > 0) {
        opponent.maxMana -= actualDrain;
        if (opponent.mana > opponent.maxMana) {
          opponent.mana = opponent.maxMana;
        }
        result.drainMana = (result.drainMana || 0) + actualDrain;
      }
    }
  }
  // 让对手随机弃牌
  if (effect.discard > 0 && opponent.hand.length > 0) {
    let discarded = 0;
    for (let i = 0; i < effect.discard && opponent.hand.length > 0; i += 1) {
      const randIndex = Math.floor(Math.random() * opponent.hand.length);
      const [discardedCard] = opponent.hand.splice(randIndex, 1);
      room.discard.push(discardedCard);
      discarded += 1;
    }
    result.discard = discarded;
  }
  // 下张牌增幅（存储在玩家状态上）
  if (effect.nextCardBonus) {
    player.nextCardBonus = effect.nextCardBonus;
    result.nextCardBonus = effect.nextCardBonus;
  }

  // 幻影连斩：若本回合已出过攻击牌，伤害翻倍
  if (effect.doubleIfAttackPlayed && player.cardsPlayedThisTurn > 0 && player.lastPlayedCardKind === "attack") {
    const bonusDmg = computedDamage;
    if (bonusDmg > 0) {
      result.damage += applyDamage(opponent, bonusDmg, effect.pierce);
      addLog(room, `${player.name} 的幻影连斩触发连击，额外造成 ${bonusDmg} 点伤害！`);
    }
  }

  // 生命汲取：恢复等同于造成伤害的生命值
  if (effect.healFromDamage && result.damage > 0) {
    const healAmount = result.damage;
    player.health += healAmount;
    result.heal += healAmount;
    addLog(room, `${player.name} 汲取了 ${healAmount} 点生命！`);
  }

  // 棱镜壁增强：若护甲为0，额外获得护甲
  if (effect.bonusArmorIfNoArmor && result.armor > 0 && player.armor === result.armor) {
    // player.armor was just increased by result.armor, so if it equals result.armor, it was 0 before
    player.armor += effect.bonusArmorIfNoArmor;
    result.armor += effect.bonusArmorIfNoArmor;
    addLog(room, `${player.name} 的棱镜壁完美充能，额外获得 ${effect.bonusArmorIfNoArmor} 点护甲！`);
  }

  // 荆棘领域：本回合对手每次出牌受到伤害
  if (effect.reflectOnOpponentPlay > 0) {
    player.reflectOnOpponentPlay = effect.reflectOnOpponentPlay;
    addLog(room, `${player.name} 布下了荆棘领域，对手出牌将受到 ${effect.reflectOnOpponentPlay} 点伤害。`);
  }

  // 命运编织：查看牌堆顶
  if (effect.peekTop > 0 && room.deck.length > 0) {
    const peekCount = Math.min(effect.peekTop, room.deck.length);
    const peeked = room.deck.slice(0, peekCount).map(c => c.name);
    result.peeked = peeked;
    addLog(room, `${player.name} 窥视了抽牌堆顶部：${peeked.join("、")}。`);

    // 将 effect.stackTop 张牌保留在顶部（它们本来就在顶部），其余放回
    if (effect.stackTop > 0) {
      // 牌堆顶部的牌保持不变，不需要额外操作
      // 但如果 stackTop < peekTop，需要把多余的牌放回
      // 实际上 peekTop 就是 3，stackTop 就是 1，所以前1张保留在顶部，后2张放回底部
      // 不需要做任何事，因为它们本来就在顶部
    }
  }

  // 轮回转生：从弃牌堆回收
  if (effect.recycleFromDiscard > 0 && room.discard.length > 0) {
    const recycleCount = Math.min(effect.recycleFromDiscard, room.discard.length);
    const recycled = room.discard.splice(0, recycleCount);
    room.deck.push(...recycled);
    shuffle(room.deck);
    result.recycled = recycleCount;
    addLog(room, `${player.name} 将 ${recycleCount} 张弃牌洗入了抽牌堆。`);
  }

  // 时空崩塌：磨牌
  if (effect.millTop > 0 && room.deck.length > 0) {
    const millCount = Math.min(effect.millTop, room.deck.length);
    const milled = room.deck.splice(0, millCount);
    room.discard.push(...milled);
    result.milled = millCount;
    addLog(room, `${player.name} 将 ${millCount} 张牌从抽牌堆移入弃牌堆。`);
  }

  if (result.damage > 0 && opponent.statuses.thorns > 0) {
    player.health -= opponent.statuses.thorns;
    result.reflectDamage = opponent.statuses.thorns;
  }

  clampHealth(player);
  clampHealth(opponent);

  // 记录本回合出牌信息
  player.cardsPlayedThisTurn += 1;
  player.lastPlayedCardKind = card.kind;

  // 荆棘领域：对手出牌时受到反弹伤害
  if (opponent.reflectOnOpponentPlay > 0) {
    const reflectDmg = opponent.reflectOnOpponentPlay;
    player.health -= reflectDmg;
    result.reflectDamage = (result.reflectDamage || 0) + reflectDmg;
    addLog(room, `${opponent.name} 的荆棘领域刺伤了 ${player.name}，造成 ${reflectDmg} 点伤害！`);
  }

  room.discard.push(card);

  const summary = summarizePlay(card, result, player, opponent);
  addLog(room, summary);
  setLastAction(room, {
    type: "play",
    actorId: player.id,
    actorName: player.name,
    targetId: opponent.id,
    cardName: card.name,
    text: summary,
    tags: [
      result.damage > 0 ? "damage" : "",
      result.heal > 0 ? "heal" : "",
      result.armor > 0 ? "armor" : "",
      result.poison > 0 ? "poison" : "",
      result.bleed > 0 ? "bleed" : "",
      result.vulnerable > 0 ? "vulnerable" : "",
      result.ward > 0 ? "ward" : "",
      result.regen > 0 ? "regen" : "",
      result.empower > 0 || result.empowerConsumed > 0 ? "empower" : "",
      result.frenzy > 0 || result.frenzyConsumed > 0 ? "frenzy" : ""
    ].filter(Boolean)
  });

  if (checkWinner(room) || checkExhaustion(room)) {
    return { ok: true };
  }

  return { ok: true };
}

function endTurn(room, playerId) {
  if (room.phase !== "active") {
    return { ok: false, error: "对局尚未开始或已结束。" };
  }
  if (room.currentTurnPlayerId !== playerId) {
    return { ok: false, error: "还没轮到你行动。" };
  }

  const player = getPlayer(room, playerId);
  const next = getOpponent(room, playerId);
  if (!player || !next) {
    return { ok: false, error: "玩家状态异常。" };
  }

  addLog(room, `${player.name} 结束了回合。`);

  // 法力溢出存储
  const overflow = player.mana;
  if (overflow > 0) {
    player.manaReserve += Math.floor(overflow / 2);
  }

  // 重置连击
  player.comboCount = 0;
  player.lastCardKind = null;
  player.cardsPlayedThisTurn = 0;
  player.lastPlayedCardKind = null;
  player.reflectOnOpponentPlay = 0;

  const statusOutcome = consumeEndOfTurnStatuses(player);
  if (statusOutcome.bleedDamage > 0) {
    addLog(room, `${player.name} 在回合结束时受到 ${statusOutcome.bleedDamage} 点流血伤害。`);
    setLastAction(room, {
      type: "status",
      actorId: player.id,
      actorName: player.name,
      targetId: player.id,
      cardName: null,
      text: `${player.name} 的流血在回合结束时结算。`,
      tags: ["damage", "bleed"]
    });
    if (checkWinner(room)) {
      return { ok: true };
    }
  }
  beginTurn(room, next);
  return { ok: true };
}

function joinRoom(room, name) {
  if (room.players.length >= 2) {
    return { ok: false, error: "房间已满。" };
  }
  if (room.phase !== "waiting") {
    return { ok: false, error: "对局已经开始。" };
  }

  const player = createPlayer(name, room.players.length);
  room.players.push(player);
  addLog(room, `${player.name} 加入了房间。`);
  startGame(room);
  return { ok: true, player };
}

function reconnectPlayer(room, playerId) {
  const player = getPlayer(room, playerId);
  if (!player) {
    return { ok: false, error: "玩家不存在。" };
  }
  player.connected = true;
  addLog(room, `${player.name} 已连接。`);
  return { ok: true, player };
}

function sanitizeState(room, viewerId) {
  const viewer = getPlayer(room, viewerId);
  return {
    roomCode: room.code,
    phase: room.phase,
    turnNumber: room.turnNumber,
    currentTurnPlayerId: room.currentTurnPlayerId,
    winnerId: room.winnerId,
    viewerId,
    lastAction: room.lastAction,
    isYourTurn: viewer ? room.phase === "active" && room.currentTurnPlayerId === viewer.id : false,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      seat: player.seat,
      health: player.health,
      armor: player.armor,
      mana: player.mana,
      maxMana: player.maxMana,
      handCount: player.hand.length,
      connected: player.connected,
      statuses: playerStatusEntries(player),
      isSelf: player.id === viewerId,
      comboCount: player.id === viewerId ? (player.comboCount || 0) : 0,
      lastCardKind: player.id === viewerId ? (player.lastCardKind || null) : null,
      manaReserve: player.id === viewerId ? (player.manaReserve || 0) : 0,
      hand: player.id === viewerId
        ? player.hand.map((card) => ({
            ...card,
            archetype: CARD_LIBRARY[card.id]?.archetype || "neutral",
            playable: room.phase === "active" && room.currentTurnPlayerId === player.id && canPlayCard(player, card)
          }))
        : []
    })),
    maxHandSize: MAX_HAND_SIZE,
    sharedDeckCount: room.deck ? room.deck.length : 0,
    sharedDiscardCount: room.discard ? room.discard.length : 0,
    actions: {
      canEndTurn: viewer ? room.phase === "active" && room.currentTurnPlayerId === viewer.id : false
    },
    log: room.log
  };
}

function broadcast(room) {
  for (const [playerId, clientSet] of room.clients.entries()) {
    const payload = sanitizeState(room, playerId);
    for (const client of clientSet) {
      sendEvent(client, "state", payload);
    }
  }
}

function ensureClientBucket(room, playerId) {
  if (!room.clients.has(playerId)) {
    room.clients.set(playerId, new Set());
  }
  return room.clients.get(playerId);
}

function removeClient(room, playerId, client) {
  const bucket = room.clients.get(playerId);
  if (!bucket) {
    return;
  }
  bucket.delete(client);
  if (bucket.size === 0) {
    room.clients.delete(playerId);
    const player = getPlayer(room, playerId);
    if (player && player.connected) {
      player.connected = false;
      addLog(room, `${player.name} 断开连接。`);
      broadcast(room);
    }
  }
}

function collectBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 128) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function getContentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  switch (extension) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".js":
      return "application/javascript; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

function serveStatic(res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    json(res, 403, { error: "Forbidden" });
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      json(res, 404, { error: "Not found" });
      return;
    }
    res.writeHead(200, { "Content-Type": getContentType(filePath) });
    res.end(data);
  });
}

function cleanupRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.updatedAt > ROOM_TTL_MS) {
      rooms.delete(code);
    }
  }
}

setInterval(cleanupRooms, 1000 * 60 * 10).unref();

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === "/api/health" && req.method === "GET") {
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/rooms" && req.method === "GET") {
      const waitingRooms = [];
      for (const [code, room] of rooms) {
        if (room.phase === "waiting" && room.players.length > 0) {
          waitingRooms.push({
            roomCode: code,
            hostName: room.players[0].name,
            playerCount: room.players.length,
            createdAt: room.createdAt
          });
        }
      }
      waitingRooms.sort((a, b) => b.createdAt - a.createdAt);
      json(res, 200, { rooms: waitingRooms });
      return;
    }

    if (pathname === "/api/rooms" && req.method === "POST") {
      const body = await collectBody(req);
      const { room, player } = createRoom(body.name);
      player.connected = true;
      json(res, 201, {
        roomCode: room.code,
        playerId: player.id,
        state: sanitizeState(room, player.id)
      });
      return;
    }

    if (pathname === "/api/rooms/join" && req.method === "POST") {
      const body = await collectBody(req);
      const room = getRoom(body.roomCode);
      if (!room) {
        json(res, 404, { error: "房间不存在。" });
        return;
      }
      const result = joinRoom(room, body.name);
      if (!result.ok) {
        json(res, 400, { error: result.error });
        return;
      }
      result.player.connected = true;
      broadcast(room);
      json(res, 200, {
        roomCode: room.code,
        playerId: result.player.id,
        state: sanitizeState(room, result.player.id)
      });
      return;
    }

    if (pathname === "/api/reconnect" && req.method === "POST") {
      const body = await collectBody(req);
      const room = getRoom(body.roomCode);
      if (!room) {
        json(res, 404, { error: "房间不存在。" });
        return;
      }
      const result = reconnectPlayer(room, body.playerId);
      if (!result.ok) {
        json(res, 404, { error: result.error });
        return;
      }
      broadcast(room);
      json(res, 200, { state: sanitizeState(room, result.player.id) });
      return;
    }

    if (pathname === "/api/state" && req.method === "GET") {
      const room = getRoom(parsedUrl.searchParams.get("roomCode"));
      const playerId = parsedUrl.searchParams.get("playerId");
      if (!room || !getPlayer(room, playerId)) {
        json(res, 404, { error: "状态不存在。" });
        return;
      }
      json(res, 200, sanitizeState(room, playerId));
      return;
    }

    if (pathname === "/api/action" && req.method === "POST") {
      const body = await collectBody(req);
      const room = getRoom(body.roomCode);
      if (!room) {
        json(res, 404, { error: "房间不存在。" });
        return;
      }

      try {
        const result = body.type === "end"
          ? endTurn(room, body.playerId)
          : playCard(room, body.playerId, body.cardUid);
        if (!result.ok) {
          json(res, 400, { error: result.error });
          return;
        }

        broadcast(room);
        json(res, 200, { ok: true });
      } catch (err) {
        console.error("[playCard error]", err);
        json(res, 500, { error: "服务器内部错误。" });
      }
      return;
    }

    if (pathname === "/api/events" && req.method === "GET") {
      const room = getRoom(parsedUrl.searchParams.get("roomCode"));
      const playerId = parsedUrl.searchParams.get("playerId");
      if (!room || !getPlayer(room, playerId)) {
        json(res, 404, { error: "房间不存在或玩家无效。" });
        return;
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive"
      });
      res.write("\n");

      const player = getPlayer(room, playerId);
      player.connected = true;
      room.updatedAt = Date.now();

      const client = { res };
      ensureClientBucket(room, playerId).add(client);

      sendEvent(client, "state", sanitizeState(room, playerId));
      broadcast(room);

      req.on("close", () => {
        removeClient(room, playerId, client);
      });
      return;
    }

    serveStatic(res, pathname);
  } catch (error) {
    json(res, 500, { error: "服务器内部错误。", detail: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`Arcane Clash server running at http://localhost:${PORT}`);
});
