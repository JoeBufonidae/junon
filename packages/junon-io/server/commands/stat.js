const BaseCommand = require("./base_command")
const Constants = require("../../common/constants")
const Protocol = require('../../common/util/protocol')
const EntityGroup = require("./../entities/entity_group")
const Helper = require("../../common/helper")
const Mobs = require("../entities/mobs/index")
const Buildings = require("../entities/buildings/index")
const Item = require("../entities/item")

class Stat extends BaseCommand {

  getUsage() {
    return [
      "Manages the stats of an entity, weapon or player",
      "/stat [mob_type|building_type|weapon|player]",
      "/stat [mob_type|building_type|weapon|player] <flags>",
      "/stat [mob_type|building_type|weapon|player] <stat>:*[multiply]",
      "/stat [suit|suit_id] [oxygen|equipTime|defense|immunity|durability|floorStamina|asteroidStamina|speed|light]:[value]",
      "ex: /stat Space_Suit oxygen:500 equipTime:2 immunity:poison,fire",
      "ex: /stat Combat_Armor speed:default",
      "ex: /stat Lead_Pipe damage:8"
    ]
  }
  
  allowOwnerOnly() {
    return true
  }

  perform(caller, args) {
    const type = args[0]

    let keyValueArgs = args.slice(1)
    let keyValueMap = this.convertKeyValueArgsToObj(keyValueArgs)

    let klassName = this.sector.klassifySnakeCase(type)

    if (this.performSuitStat(caller, type, klassName, keyValueMap)) return

    if (Object.keys(keyValueMap).length === 0) {
      // read only
      let mobKlass = Mobs[klassName]
      if (mobKlass) {
        caller.showChatSuccess(this.formatMobStat(mobKlass))
        return
      }

      let buildingKlass = Buildings[klassName]
      if (buildingKlass) {
        caller.showChatSuccess(this.formatBuildingStat(buildingKlass))
        return
      }

      let itemKlass = Item.getKlassByName(klassName)
      if (itemKlass && itemKlass.prototype.isWeapon()) {
        caller.showChatSuccess(this.formatWeaponStat(itemKlass))
        return
      }

      let player = this.game.getPlayerByNameOrId(type)
      if (player) {
        caller.showChatSuccess(this.formatEntityStat(player))
        return
      }

      let id = parseInt(type) 
      let entity = this.game.getEntity(id)
      if (entity) {
        caller.showChatSuccess(this.formatEntityStat(entity))
      }

      return
    }

    //assigning stat
    let mobKlass = Mobs[klassName]
    if (mobKlass) {
      let mobType = mobKlass.prototype.getType()
      let stat = this.getMobStat(mobType, mobKlass)
      this.modifyStat(stat, keyValueMap, caller)

      this.sector.setCustomMobStat(mobType, stat)
      caller.showChatSuccess(this.formatMobStat(mobKlass))
      return
    }

    let buildingKlass = Buildings[klassName]
    if (buildingKlass) {
      let buildingType = buildingKlass.prototype.getType()
      let stat = this.getBuildingStat(buildingType, buildingKlass)
      this.modifyStat(stat, keyValueMap, caller)

      this.sector.setCustomBuildingStat(buildingType, stat)
      caller.showChatSuccess(this.formatBuildingStat(buildingKlass))
      return
    }

    let itemKlass = Item.getKlassByName(klassName)
    if (itemKlass && itemKlass.prototype.isWeapon()) {
      let itemType = itemKlass.prototype.getType()
      let stat = this.getWeaponStat(itemType, itemKlass)
      this.modifyStat(stat, keyValueMap, caller)

      this.sector.setCustomItemStat(itemType, stat)
      caller.showChatSuccess(this.formatWeaponStat(itemKlass))
      return
    }

    let id = parseInt(type)
    let entity = this.game.getPlayerByNameOrId(type) || this.game.getEntity(id)
    if (entity) {
      if (!entity.isMob() && !entity.isBuilding() && !entity.isPlayer() && !entity.isItem()) return
      if (entity.isPlayer() && keyValueMap.maxHealthPenalty !== undefined) {
        // live value (oxygen and hunger damage change it), so it is set on the player and not saved as a custom stat
        const value = parseInt(keyValueMap.maxHealthPenalty)
        const baseMax = entity.getBaseMaxHealth()
        if (isNaN(value) || value < 0 || value > baseMax) {
          caller.showChatError("valid value for maxHealthPenalty is [0-" + baseMax + "]")
          return
        }
        entity.maxHealthPenalty = value
        entity.onStateChanged("maxHealthPenalty")
        entity.setHealth(entity.health) // clamps health to the new usable max
        entity.onStateChanged("health")
        delete keyValueMap.maxHealthPenalty
        if (Object.keys(keyValueMap).length === 0) {
          caller.showChatSuccess(this.formatEntityStat(entity))
          return
        }
      }
      let stat = this.getEntityStat(entity)
      this.modifyStat(stat, keyValueMap, caller)
      if (entity.isPlayer() && stat.minZoom > stat.maxZoom) {
        caller.showChatError("minZoom cannot be greater than maxZoom")
        return
      }
      if (!entity.isPlayer() && stat.usage != null && entity.instance && entity.instance.usage != null) {
        entity.instance.setUsage(stat.usage)
      }
      this.sector.setCustomEntityStat(entity.id, stat)
      if (entity.isPlayer()) {
        entity.setHealth(entity.health) // keep current health within the new usable max (base max minus penalty) so clients do not clamp it and show a fake damage effect
        entity.setViewDistance(stat.fovRange)
        if (this.sector.isFovMode() && !entity.isControllingGhost()) entity.assignFov()
        entity.emitSocket("SetZoom", {
          level: entity.zoomLevel || 1,
          minZoom: stat.minZoom,
          maxZoom: stat.maxZoom
        })
      }
      caller.showChatSuccess(this.formatEntityStat(entity))
    }
  }

  getSuitStatRules() {
    // name typed in the command -> name stored, allowed range
    return {
      oxygen:     { key: "oxygen",     min: 0,   max: 100000,  whole: true },
      equipTime:  { key: "equipTime",  min: 0,   max: 600 },
      defense:    { key: "defense",    min: 0,   max: 9999999, whole: true },
      immunity:   { key: "immunity" },
      durability: { key: "capacity",   min: 1,   max: 9999999, whole: true },
      // steps walked per point of stamina, so higher is better
      floorStamina:    { key: "walkStaminaFloor",    min: 1, max: 1000, whole: true },
      asteroidStamina: { key: "walkStaminaAsteroid", min: 1, max: 1000, whole: true },
      speed:      { key: "speed",      min: 1,   max: 50,      whole: true },
      light:      { key: "lightLevel", min: 0,   max: 1 }
    }
  }

  getImmunityNames() {
    return ["poison", "miasma", "fire", "fear", "spin", "paralyze"]
  }

  // returns the value to store, or undefined when the text is not allowed
  parseSuitStat(name, rule, text) {
    if (name === "immunity") {
      const names = String(text).toLowerCase().split(",").filter((part) => part)
      if (names.length === 1 && names[0] === "none") return "none"
      if (names.length === 0 || !names.every((part) => this.getImmunityNames().includes(part))) return undefined
      return [...new Set(names)].join(",")
    }

    const value = Number(text)
    if (text === "" || text === undefined || !Number.isFinite(value)) return undefined
    if (value < rule.min || value > rule.max) return undefined
    if (rule.whole && !Number.isInteger(value)) return undefined

    // brightness is stored as a percent + 1 so it travels as a whole number
    return name === "light" ? Math.round(value * 100) + 1 : value
  }

  // handles /stat for suits and armor. returns false when the target is not one
  performSuitStat(caller, type, klassName, keyValueMap) {
    let klass = Item.getKlassByName(klassName)
    let suitItem = null

    if (!klass || !klass.prototype.isArmor || !klass.prototype.isArmor()) {
      const entity = /^\d+$/.test(type) ? this.game.getEntity(parseInt(type)) : null
      if (!entity || !entity.isItem || !entity.isItem() || !entity.isArmor()) return false

      suitItem = entity
      klass = entity.getKlass(entity.type)
    }

    const suitType = klass.prototype.getType()
    const statMap = suitItem ? this.sector.entityCustomStats : this.sector.itemCustomStats
    const id = suitItem ? suitItem.id : suitType

    if (Object.keys(keyValueMap).length === 0) {
      caller.showChatSuccess(this.formatSuitStat(klass, suitItem))
      return true
    }

    const rules = this.getSuitStatRules()
    const stats = Object.assign({}, statMap[id])
    let isChanged = false

    for (let name in keyValueMap) {
      const rule = rules.hasOwnProperty(name) ? rules[name] : null
      const text = keyValueMap[name]

      if (!rule) {
        caller.showChatError("No such suit stat " + name + ". Use: " + Object.keys(rules).join(", "))
      } else if (text === "default") {
        delete stats[rule.key]
        isChanged = true
      } else {
        const value = this.parseSuitStat(name, rule, text)
        if (value === undefined) {
          const range = name === "immunity" ? "none, or any of " + this.getImmunityNames().join(",") : "[" + rule.min + "-" + rule.max + "]"
          caller.showChatError("valid value for " + name + " is " + range)
        } else {
          stats[rule.key] = value
          isChanged = true
        }
      }
    }

    if (isChanged) {
      if (suitItem) {
        this.sector.setCustomEntityStat(id, stats)
      } else {
        this.sector.setCustomItemStat(id, stats)
      }
      this.refreshSuitWearers()
    }

    caller.showChatSuccess(this.formatSuitStat(klass, suitItem))
    return true
  }

  // tank sizes and immunities may have changed under players who are wearing a suit right now
  refreshSuitWearers() {
    this.game.getPlayerList().forEach((player) => {
      const armor = player.getArmorEquipment()
      if (armor && armor.hasOxygen()) armor.onOxygenChanged(armor.getOxygen(), player)
    })
  }

  formatSuitStat(klass, suitItem) {
    const type = klass.prototype.getType()
    const own = (suitItem && this.sector.entityCustomStats[suitItem.id]) || {}
    const forType = this.sector.itemCustomStats[type] || {}
    const custom = Object.assign({}, forType, own)
    const constants = klass.prototype.getConstants()
    const stats = constants.stats || {}
    const pick = (key, fallback) => custom.hasOwnProperty(key) ? custom[key] : fallback

    const immunity = pick("immunity", klass.prototype.getDefaultImmunity().join(",") || "none")
    const equipTime = pick("equipTime", constants.equipDelaySeconds !== undefined ? constants.equipDelaySeconds : 5)
    const light = custom.hasOwnProperty("lightLevel") ? (custom.lightLevel - 1) / 100 : (constants.brightness || 0)

    return `oxygen:${pick("oxygen", stats.oxygen || 0)} ` +
           `equipTime:${equipTime} ` +
           `defense:${pick("defense", stats.defense || 0)} ` +
           `immunity:${immunity} ` +
           `durability:${pick("capacity", stats.usageCapacity || 100)} ` +
           `floorStamina:${pick("walkStaminaFloor", constants.walkStaminaFloor || Constants.Player.walkStaminaFloor)} ` +
           `asteroidStamina:${pick("walkStaminaAsteroid", constants.walkStaminaAsteroid || Constants.Player.walkStaminaAsteroid)} ` +
           `speed:${pick("speed", Constants.Player.speed)} ` +
           `light:${light}`
  }

  modifyStat(stat, keyValueMap, caller) {
    for (let key in stat) {
      if (keyValueMap[key]) {
        let value
        if (key === "fovImmunity") {
          const raw = String(keyValueMap[key]).toLowerCase()
          value = raw === "true" || raw === "1" ? true
            : raw === "false" || raw === "0" ? false
            : NaN
        } else if (keyValueMap[key] && keyValueMap[key][0] === '*') {
          // multiplier
          const multiplier = (key === "minZoom" || key === "maxZoom")
            ? parseFloat(keyValueMap[key].slice(1))
            : parseInt(keyValueMap[key].slice(1))
          value = stat[key] * multiplier
        } else {
          value = (key === "minZoom" || key === "maxZoom")
            ? parseFloat(keyValueMap[key])
            : parseInt(keyValueMap[key])
        }
        
        if (this.isStatValid(key, value)) {
          stat[key] = value
        } else if(key != "constructor") {
          caller.showChatError("valid value for " + key + " is " + this.getValidRange(key))
        }
      }
    }
  }

  getValidRange(key) {
    if (key === 'health') {
      return "[0-9999999]"
    } else if (key === 'damage') {
      return "[0-9999999]"
    } else if (key === 'speed') {
      return "[1-50]"
    } else if (key === 'reload') {
      return "[100-100000]"
    } else if (key === 'range') {
      return "[1-4096]"
    } else if (key === 'capacity') {
      return "[1-10000]"
    } else if (key === 'usage') {
      return "[0-10000]"
    } else if (key === 'minZoom' || key === 'maxZoom') {
      return "[0.1-10]"
    } else if (key === 'fovRange') {
      return "[1-8192]"
    } else if (key === 'sightRadius') {
      return "[1-50] blocks"
    } else if (key === 'fovAngle') {
      return "[1-360]"
    } else if (key === 'maxHealthRegen') {
      return "[0-9999] (0 turns regen off)"
    } else if (key === 'respawnTime') {
      return "[0-3600] seconds"
    } else if (key === 'fovImmunity') {
      return "[true/false or 1/0]"
    }
  }

  isStatValid(key, value) {
    if (key === 'fovImmunity') return typeof value === "boolean"
    if (isNaN(value)) return false

    switch(key) {
      case 'health':
        return parseInt(value) >= 0 && parseInt(value) <= 9999999
      case 'damage':
        return parseInt(value) >= 0 && parseInt(value) <= 9999999
      case 'speed':
        return parseInt(value) >= 1 && parseInt(value) <= 50
      case 'range':
        return parseInt(value) >= 1 && parseInt(value) <= 4096
      case 'reload':
        return parseInt(value) >= 100 && parseInt(value) <= 100000
      case 'capacity':
        return parseInt(value) >= 1 && parseInt(value) <= 10000
      case 'usage':
        return parseInt(value) >= 0 && parseInt(value) <= 10000
      case 'minZoom':
      case 'maxZoom':
        return parseFloat(value) >= 0.1 && parseFloat(value) <= 10
      case 'fovRange':
        return Number.isInteger(value) && value >= 1 && value <= 8192
      case 'sightRadius':
        return Number.isInteger(value) && value >= 1 && value <= 50
      case 'fovAngle':
        return Number.isInteger(value) && value >= 1 && value <= 360
      case 'respawnTime':
        return Number.isInteger(value) && value >= 0 && value <= 3600
      case 'maxHealthRegen':
        return Number.isInteger(value) && value >= 0 && value <= 9999
      default: return;
    }
  }

  getMobStat(mobType,mobKlass) {
    if (this.sector.mobCustomStats[mobType]) {
      return this.sector.mobCustomStats[mobType]
    } else {
      return {
        health: mobKlass.prototype.getMaxHealth(),
        damage: mobKlass.prototype.getDamage(),
        speed: mobKlass.prototype.getSpeed(),
        range: mobKlass.prototype.getAttackRange()
      }
    }
  }

  getWeaponStat(itemType,itemKlass) {
    if (this.sector.itemCustomStats[itemType]) {
      return this.sector.itemCustomStats[itemType]
    } else {
      return {
        damage: itemKlass.prototype.getEquipmentDamage(),
        range: itemKlass.prototype.getRange(),
        reload: itemKlass.prototype.getReload(),
        capacity: itemKlass.prototype.getUsageCapacity()
      }
    }
  }

  getBuildingStat(buildingType,buildingKlass) {
    if (this.sector.buildingCustomStats[buildingType]) {
      return this.sector.buildingCustomStats[buildingType]
    }

    if (buildingKlass.prototype.isTower()) {
      return {
        health: buildingKlass.prototype.getMaxHealth(),
        damage: buildingKlass.prototype.getDamage(),
        range: buildingKlass.prototype.getAttackRange()
      }
    } else {
      return {
        health: buildingKlass.prototype.getMaxHealth()
      }
    }
  }

  getEntityStat(entity) {
    if (entity.isPlayer()) {
      const custom = this.sector.entityCustomStats[entity.id] || {}
      return {
        health: custom.health != null ? custom.health : entity.getBaseMaxHealth(),
        minZoom: custom.minZoom != null ? custom.minZoom : (entity.minZoom || 0.5),
        maxZoom: custom.maxZoom != null ? custom.maxZoom : (entity.maxZoom || 3),
        fovRange: custom.fovRange != null ? custom.fovRange : entity.getMaxViewDistance(),
        fovAngle: custom.fovAngle != null ? custom.fovAngle : entity.getFovAngle(),
        fovImmunity: custom.fovImmunity === true,
        sightRadius: entity.getSightRadius(),
        respawnTime: entity.getRespawnCooldown() / 1000,
        maxHealthRegen: custom.maxHealthRegen != null ? custom.maxHealthRegen : entity.getDefaultMaxHealthRegen()
      }
    }

    if (this.sector.entityCustomStats[entity.id]) {
      return this.sector.entityCustomStats[entity.id]
    }

    if (entity.isItem() && entity.isWeapon()) {
      return {
        damage: entity.getDamage(),
        range: entity.getAttackRange(),
        reload: entity.getReload(),
        usage: entity.instance ? entity.instance.usage : null,
        capacity: entity.instance ? entity.instance.getUsageCapacity() : 0
      }
    } else if (entity.isTower()) {
      return {
        health: entity.getMaxHealth(),
        damage: entity.getDamage(),
        range: entity.getAttackRange()
      }
    } else if (entity.isBuilding()) {
      if (this.sector.entityCustomStats[entity.id]) {
        return {
          health: this.sector.entityCustomStats[entity.id].health
        }
      } else {
        return {
          health: entity.getMaxHealth()
        }
      }
    } else if (entity.isMob()) {
      return {
        health: entity.getMaxHealth(),
        damage: entity.getDamage(),
        speed: entity.getSpeed(),
        range: entity.getAttackRange()
      }
    } else if (entity.isPlayer()) {
      return {
        health: entity.getMaxHealth()
      }
    }
  }

  formatMobStat(klass) {
    let type = klass.prototype.getType()

    if (this.sector.mobCustomStats[type]) {
      return `health:${this.sector.mobCustomStats[type].health} ` + 
             `damage:${this.sector.mobCustomStats[type].damage} ` + 
             `speed:${this.sector.mobCustomStats[type].speed} ` + 
             `range:${this.sector.mobCustomStats[type].range}`
    } else {
      return `health:${klass.prototype.getMaxHealth()} ` + 
             `damage:${klass.prototype.getDamage()} ` + 
             `speed:${klass.prototype.getSpeed()} ` + 
             `range:${klass.prototype.getAttackRange()}`
    }
  }

  formatBuildingStat(klass) {
    let type = klass.prototype.getType()

    if (klass.prototype.isTower()) {
      if (this.sector.buildingCustomStats[type]) {
        return `health:${this.sector.buildingCustomStats[type].health} ` + 
               `damage:${this.sector.buildingCustomStats[type].damage} ` + 
               `range:${this.sector.buildingCustomStats[type].range}`
      } else {
        return `health:${klass.prototype.getMaxHealth()} ` + 
               `damage:${klass.prototype.getDamage()} ` + 
               `range:${klass.prototype.getAttackRange()}`
      }
    } else {
      if (this.sector.buildingCustomStats[type]) {
        return `health:${this.sector.buildingCustomStats[type].health} `
      } else {
        return `health:${klass.prototype.getMaxHealth()} ` 
      }
    }
  }

  formatWeaponStat(klass) {
    let type = klass.prototype.getType()

    if (this.sector.itemCustomStats[type]) {
      return `damage:${this.sector.itemCustomStats[type].damage} ` +
             `range:${this.sector.itemCustomStats[type].range} ` +
             `reload:${this.sector.itemCustomStats[type].reload} ` +
             `capacity:${this.sector.itemCustomStats[type].capacity}`
    } else {
      return `damage:${klass.prototype.getEquipmentDamage()} ` +
             `range:${klass.prototype.getRange()} ` +
             `reload:${klass.prototype.getReload()} ` +
             `capacity:${klass.prototype.getUsageCapacity()}`
    }
  }

  formatEntityStat(entity) {
    let stats = {}

    if (this.sector.entityCustomStats[entity.id]) {
      if (entity.isPlayer()) {
        const custom = this.sector.entityCustomStats[entity.id]
        stats['health'] = custom.health
        stats['minZoom'] = custom.minZoom != null ? custom.minZoom : (entity.minZoom || 0.5)
        stats['maxZoom'] = custom.maxZoom != null ? custom.maxZoom : (entity.maxZoom || 3)
        stats['fovRange'] = custom.fovRange != null ? custom.fovRange : entity.getMaxViewDistance()
        stats['fovAngle'] = entity.getFovAngle()
        stats['sightRadius'] = entity.getSightRadius()
        stats['fovImmunity'] = custom.fovImmunity === true
        stats['respawnTime'] = entity.getRespawnCooldown() / 1000
        stats['maxHealthPenalty'] = entity.maxHealthPenalty || 0
        stats['maxHealthRegen'] = custom.maxHealthRegen != null ? custom.maxHealthRegen : entity.getDefaultMaxHealthRegen()
      } else if (entity.isMob()) {
        stats['health'] = this.sector.entityCustomStats[entity.id].health
        stats['damage'] = this.sector.entityCustomStats[entity.id].damage
        stats['speed']  = this.sector.entityCustomStats[entity.id].speed
        stats['range']  = this.sector.entityCustomStats[entity.id].range
      } else if (entity.isBuilding()) {
        if (entity.isTower()) {
          stats['health'] = this.sector.entityCustomStats[entity.id].health
          stats['damage'] = this.sector.entityCustomStats[entity.id].damage
          stats['range']  = this.sector.entityCustomStats[entity.id].range
        } else {
          stats['health'] = this.sector.entityCustomStats[entity.id].health
        }
      } else if (entity.isItem() && entity.isWeapon()) {
        stats['damage']   = this.sector.entityCustomStats[entity.id].damage
        stats['range']    = this.sector.entityCustomStats[entity.id].range
        stats['reload']   = this.sector.entityCustomStats[entity.id].reload
        stats['usage']    = entity.instance ? entity.instance.usage : null
        stats['capacity'] = entity.instance ? entity.instance.getUsageCapacity() : 0
      }
    } else {
      if (entity.isMob()) {
        stats['health'] = entity.getMaxHealth()
        stats['damage'] = entity.getDamage()
        stats['speed'] = entity.getSpeed()
        stats['range'] = entity.getAttackRange()
      } else if (entity.isBuilding()) {
        stats['health'] = entity.getMaxHealth()
        if (entity.isTower()) {
          stats['damage'] = entity.getDamage()
          stats['range'] = entity.getAttackRange()
        }
      } else if (entity.isPlayer()) {
        stats['health'] = entity.getBaseMaxHealth()
        stats['minZoom'] = entity.minZoom || 0.5
        stats['maxZoom'] = entity.maxZoom || 3
        stats['fovRange'] = entity.getMaxViewDistance()
        stats['fovAngle'] = entity.getFovAngle()
        stats['sightRadius'] = entity.getSightRadius()
        stats['fovImmunity'] = false
        stats['respawnTime'] = entity.getRespawnCooldown() / 1000
        stats['maxHealthPenalty'] = entity.maxHealthPenalty || 0
        stats['maxHealthRegen'] = entity.getDefaultMaxHealthRegen()
      } else if (entity.isWeapon()) {
        stats['damage'] = entity.getDamage()
        stats['range'] = entity.getAttackRange()
        stats['reload'] = entity.getReload()
        stats['usage'] = entity.instance ? entity.instance.usage : null
        stats['capacity'] = entity.instance ? entity.instance.getUsageCapacity() : 0
      }
    }

    return Object.keys(stats).map((key) => {
      let value = stats[key]
      return `${key}:${value}`
    }).join(" ")
  }
}

module.exports = Stat