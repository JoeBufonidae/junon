const path = require('path')
const protobuf = require('protobufjs')
const Stat = require('../../server/commands/stat')
const Item = require('../../server/entities/item')

global.debugMode = false

const Protocol = require('../../common/util/protocol')

beforeAll(async () => {
  await new Promise((resolve, reject) => Protocol.initServer(error => error ? reject(error) : resolve()))
})

function setup() {
  const messages = []
  const sector = {
    itemCustomStats: {},
    entityCustomStats: {},
    klassifySnakeCase: (name) => name.split("_").join(""),
    setCustomItemStat(type, stats) { this.itemCustomStats[type] = stats },
    setCustomEntityStat(id, stats) { this.entityCustomStats[id] = stats }
  }
  const command = Object.create(Stat.prototype)
  command.sector = sector
  command.game = { getPlayerList: () => [], getEntity: () => null }
  const caller = { showChatSuccess: (m) => messages.push(m), showChatError: (m) => messages.push("ERROR " + m) }
  const run = (text) => { messages.length = 0; command.perform(caller, text.split(" ")); return messages.join(" | ") }

  const suit = (name) => {
    const klass = Item.getKlassByName(name)
    const instance = Object.create(klass.prototype)
    instance.sector = sector
    instance.item = { id: 99 }
    return instance
  }

  return { sector, run, suit }
}

test('/stat changes every part of a suit', () => {
  const { run, suit } = setup()
  run('Space_Suit oxygen:500 equipTime:2.5 defense:3 immunity:poison,fire durability:50 floorStamina:70 asteroidStamina:40 speed:20 light:0.5')

  const armor = suit('SpaceSuit')
  expect(armor.getMaxOxygen()).toEqual(500)
  expect(armor.getEquipDelaySeconds()).toEqual(2.5)
  expect(armor.getDefense()).toEqual(3)
  expect(armor.getImmunity()).toEqual(["poison", "fire"])
  expect(armor.getUsageCapacity()).toEqual(50)
  expect(armor.getWalkStaminaLimit('walkStaminaFloor')).toEqual(70)
  expect(armor.getWalkStaminaLimit('walkStaminaAsteroid')).toEqual(40)
  expect(armor.getWearerSpeed()).toEqual(20)
})

test('oxygen gives a tank to a suit without one, starting full', () => {
  const { run, suit } = setup()
  expect(suit('LabCoat').hasOxygen()).toEqual(false)
  run('Lab_Coat oxygen:80')

  const coat = suit('LabCoat')
  expect(coat.hasOxygen()).toEqual(true)
  expect(coat.getOxygen()).toEqual(80)
})

test('default removes a change and bad values are refused', () => {
  const { run, suit } = setup()
  run('Hazmat_Suit immunity:none')
  expect(suit('HazmatSuit').getImmunity()).toEqual([])
  run('Hazmat_Suit immunity:default')
  expect(suit('HazmatSuit').getImmunity()).toEqual(["poison", "miasma"])
  expect(run('Hazmat_Suit speed:99')).toContain("ERROR")
  expect(run('Hazmat_Suit immunity:lasers')).toContain("ERROR")
})

test('reading a suit shows its stats', () => {
  const { run } = setup()
  expect(run('Space_Suit')).toEqual("oxygen:300 equipTime:5 defense:0 immunity:none durability:1000 floorStamina:45 asteroidStamina:35 speed:8 light:0.8")
})

test('suit stats survive a save, including zeros', async () => {
  const root = await protobuf.load(path.join(__dirname, '../../../junon-common/protocol/save_formats/save_v40.proto'))
  const CustomStat = root.lookupType('CustomStat')
  const stats = { oxygen: 0, equipTime: 0, defense: 0, immunity: "none", walkStaminaFloor: 45, walkStaminaAsteroid: 35, speed: 20, lightLevel: 1 }
  const loaded = Object.assign({}, CustomStat.decode(CustomStat.encode(CustomStat.fromObject(stats)).finish()))
  expect(loaded).toEqual(stats)
})

test('walking stamina depends on the suit and the ground', () => {
  const Player = require('../../server/entities/player')
  const { suit } = setup()
  const limits = (armor) => [false, true].map((isOnAsteroid) => {
    const player = Object.create(Player.prototype)
    player.isOnRockLikeTile = () => isOnAsteroid
    player.getArmorEquipment = () => armor
    return player.getStaminaConsumptionThreshold("walk")
  })

  expect(limits(null)).toEqual([60, 30])
  expect(limits(suit('LabCoat'))).toEqual([60, 30])
  expect(limits(suit('SpaceSuit'))).toEqual([45, 35])
  expect(limits(suit('CombatArmor'))).toEqual([30, 25])
  expect(limits(suit('HazmatSuit'))).toEqual([24, 18])
  expect(limits(suit('ImperialSpecialForcesArmor'))).toEqual([24, 18])
})

test('a suit immunity blocks fire, fear, spin and paralyze for players', () => {
  const Player = require('../../server/entities/player')
  const makePlayer = (immunity) => {
    const player = Object.create(Player.prototype)
    player.getArmorEquip = () => ({ getImmunity: () => immunity })
    player.sector = { game: { timestamp: 0 } }
    ;['onEffectAdded', 'onEffectRemoved', 'onEffectLevelChanged'].forEach((name) => { player[name] = () => {} })
    return player
  }
  const effects = ['fire', 'fear', 'spin', 'paralyze']

  const unprotected = makePlayer([])
  const protectedPlayer = makePlayer(effects)
  effects.forEach((effect) => {
    unprotected.setEffectLevel(effect, 1)
    protectedPlayer.setEffectLevel(effect, 1)
    expect(unprotected.getEffectLevel(effect)).toEqual(1)
    expect(protectedPlayer.getEffectLevel(effect)).toEqual(0)
  })

  // the suit goes on while the effects are active
  unprotected.getArmorEquip = () => ({ getImmunity: () => effects })
  unprotected.clearBlockedEffects()
  effects.forEach((effect) => expect(unprotected.getEffectLevel(effect)).toEqual(0))
})
