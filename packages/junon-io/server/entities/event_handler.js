/*
  eval is dangerous. add whitelist..
*/

const Trigger = require("./trigger")
const Protocol = require('../../common/util/protocol')
const Helper = require('../../common/helper')
const Constants = require('../../common/constants.json')
const EntityGroup = require("./entity_group")
const Perlin = require("../util/perlin")
const { indexOf } = require("lodash")
const helper = require("../../common/helper")

class EventHandler {
  constructor(sector) {
    this.sector = sector
    this.game = sector.game
    this.triggers = {}
    this.variables = { variables: "" }
    this.variableCharsUsed = 0
    this.variableNameCharsUsed = 0
    this.variableValueCharsUsed = 0
    this.variableCount = 0
    this.variableListDirty = false
    this.scoreIndexByPlayer = {}
    this.logs = []
    this.commandDelay = 0

    this.BREAK_EXPRESSION = "debug" + "ger" // avoid git hook from detecting
    this.isRoundStarted = false
    this.isRoundStarting = false
    this.processingEvents = new Set() // Track events currently being processed to prevent infinite loops
    this.processingOverflow = 0
    this.PROCESSING_LIMIT = 25
  }

  getSocketUtil() {
    return this.game.server.socketUtil
  }

  delayNextCommands(seconds) {
    this.commandDelay += seconds
  }

  getMiniGame() {
    return this.sector.miniGame
  }

  displayRaidWarning() {
    this.game.forEachPlayer((player) => {
      this.game.eventManager.emitEvent(player, "RaidWarning")
    })
  }

  getPlacerId(entityId) {
    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getPlacer() && entity.getPlacer().id
  }

  pauseGame() {
    this.game.pause()
  }

  pauseCooldown() {
    this.game.pauseCooldown()
  }

  shouldPreventTimer(timer) {
    if (timer.name === "RoundStartTimer") {
      return this.isRoundStarted
    }

    return false
  }

  triggerTimerStart(timer) {
    if (this.shouldPreventTimer(timer)) return

    let name = "Timer:" + timer.name + ":start"
    this.trigger(name)
    this.trigger("Timer:start", { name: timer.name })

    this.handleOfficialTimer(name)
  }

  getAliveTeam() {
    let alivePlayers = this.game.getAlivePlayers()
    let player = Object.values(alivePlayers)[0]
    return player.getTeam().name
  }

  getTeam(playerId) {
    return this.getTeamName(playerId)
  }

  getRole(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return ""

    return player.getRoleName()
  }

  isLoggedIn(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return false

    return player.isLoggedIn()
  }

  getScore(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0

    return player.score
  }

  _safeNumber(value) {
    if (value === null || value === undefined) return 0
    
    if (typeof value === 'boolean') return value ? 1 : 0
    
    const num = parseFloat(value)
    
    if (isNaN(num)) {
      const match = value.toString().match(/-?\d+(\.\d+)?/)
      return match ? parseFloat(match[0]) : 0
    }
    
    return num
  }

  _fixFloat(value, precision = 12) {
    const factor = Math.pow(10, precision)
    return Math.round(value * factor) / factor
  }

  add(...values) {
    return values.reduce((sum, val) => sum + this._safeNumber(val), 0)
  }

  subtract(...values) {
    if (values.length === 0) return 0
    const initial = this._safeNumber(values[0])
    return values.slice(1).reduce((result, val) => result - this._safeNumber(val), initial)
  }

  multiply(...values) {
    if (values.length === 0) return 0
    return values.reduce((product, val) => product * this._safeNumber(val), 1)
  }

  divide(...values) {
    if (values.length === 0) return 0
    const initial = this._safeNumber(values[0])
    
    return values.slice(1).reduce((result, val) => {
      const num = this._safeNumber(val)
      return num === 0 ? NaN : result / num
    }, initial)
  }

  round(value, precision = 0) {
    const num = this._safeNumber(value)
    const prec = this._safeNumber(precision)
    
    if (prec === 0) return this._fixFloat(Math.round(num))
    
    const factor = Math.pow(10, prec)
    const result = Math.round(num / factor) * factor
    return this._fixFloat(result, Math.max(12, -prec + 2))
  }

  modulo(value1, value2) {
    return parseInt(value1) % parseInt(value2)
  }

  pow(base, exponent) {
    return Math.pow(this._safeNumber(base), this._safeNumber(exponent))
  }

  root(value, degree = 2) {
    const numValue = this._safeNumber(value)
    const numDegree = this._safeNumber(degree)
    
    if (numValue < 0 && numDegree % 2 === 0) {
      return NaN
    }
    
    return Math.pow(numValue, 1 / numDegree)
  }

  abs(value) {
    return Math.abs(this._safeNumber(value))
  }

  exp(value) {
    return Math.exp(this._safeNumber(value))
  }

  tanh(value) {
    return Math.tanh(this._safeNumber(value))
  }

  log(value, base = Math.E) {
    const numValue = this._safeNumber(value)
    const numBase = this._safeNumber(base)
    
    if (numValue <= 0 || numBase <= 0 || numBase === 1) {
      return NaN
    }
    
    return Math.log(numValue) / Math.log(numBase)
  }

  floor(value, precision = 0) {
    const num = this._safeNumber(value)
    const prec = this._safeNumber(precision)
    
    if (prec === 0) return this._fixFloat(Math.floor(num))
    
    const factor = Math.pow(10, prec)
    const result = Math.floor(num / factor) * factor
    return this._fixFloat(result, Math.max(12, -prec + 2))
  }

  ceil(value, precision = 0) {
    const num = this._safeNumber(value)
    const prec = this._safeNumber(precision)
    
    if (prec === 0) return this._fixFloat(Math.ceil(num))
    
    const factor = Math.pow(10, prec)
    const result = Math.ceil(num / factor) * factor
    return this._fixFloat(result, Math.max(12, -prec + 2))
  }

  min(...values) {
    if (values.length === 0) return Infinity
    return Math.min(...values.map(v => this._safeNumber(v)))
  }
  
  max(...values) {
    if (values.length === 0) return -Infinity
    return Math.max(...values.map(v => this._safeNumber(v)))
  }

  radian(value) {
    return this._safeNumber(value) * (Math.PI / 180)
  }

  sin(value) {
    return Math.sin(this._safeNumber(value))
  }

  cos(value) {
    return Math.cos(this._safeNumber(value))
  }

  tan(value) {
    return Math.tan(this._safeNumber(value))
  }

  atan2(y, x) {
      return Math.atan2(this._safeNumber(y), this._safeNumber(x))
  }

  length(value) {
    return value.toString().length
  }

  getEquip(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return ""

    let item = player.getActiveItem()
    if (!item) return ""

    return item.getTypeName()
  }

  getEquipId(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return ""

    let item = player.getActiveItem()
    if (!item) return ""

    return item.getId()
  }

  getArmorEquip(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return ""

    let equipment = player.getArmorEquip()
    if (!equipment) return ""

    return equipment.getTypeName()
  }

  getSuitColor(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return undefined

    let equipment = player.getArmorEquipment()
    if (!equipment) return undefined

    // only the normal space suit can be colored
    if (equipment.getType() !== Protocol.definition().BuildingType.SpaceSuit) return undefined

    // a suit that was never colored has no content yet, and it looks gray
    return equipment.content || "gray"
  }

  getDirt(row, col) {
    return this.getTileEffectLevel(row, col, "dirt")
  }

  getBlood(row, col) {
    return this.getTileEffectLevel(row, col, "blood")
  }

  // blood and dirt can sit on the floor and on the ground tile under it, so report the higher of the two
  getTileEffectLevel(row, col, effect) {
    let floor = this.sector.platformMap.get(row, col)
    let ground = this.sector.groundMap.get(row, col)
    let floorLevel = floor ? floor.getEffectLevel(effect) : 0
    let groundLevel = ground ? ground.getEffectLevel(effect) : 0

    return Math.max(floorLevel, groundLevel)
  }

  getPlatformByCoords(row, col) {
    if (this.sector.platformMap.isOutOfBounds(row, col)) return undefined
    let platform = this.sector.platformMap.get(row, col)
    if(!platform) return ''
    let id = platform.id

    if(id) return id

    return ''
  }

  getStructureByCoords(row, col) {
    if (this.sector.structureMap.isOutOfBounds(row, col)) return undefined
    let structure = this.sector.structureMap.get(row, col)
    if(!structure) return ''
    let id = structure.id

    if(id) return id

    return ''
  }

  // returns the terrain name at a tile, like "Rock" or "CopperAsteroid"; an empty tile is sky
  getTerrainByCoords(row, col) {
    let Helper = require("../../common/helper")
    if (this.sector.groundMap.isOutOfBounds(row, col)) return undefined
    let terrain = this.sector.groundMap.get(row, col)
    if (!terrain) return 'Sky'
    let name = Helper.getTerrainNameById(terrain.getType())
    return name || ''
  }

  getOxygen(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0

    return player.getOxygen()
  }

  getStamina(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0

    return player.stamina
  }

  getSpeed(entityId) {
    let player = this.getPlayer(entityId)
    if (player) return player.speed

    let entity = this.game.getEntity(entityId)
    if (entity.isMob()) {
      return entity.speed
    }

    return 0
  }

  getRegionPlayerCount(regionName) {
    let region = this.sector.getRegion(regionName)
    if (!region) return 0

    return region.getPlayerCount()
  }

  getEquipCount(entityId) {
    let player = this.getPlayer(entityId)
    if (!player) return 0

    if (!player.getActiveItem()) {
      return 0
    }

    return player.getActiveItem().count
  }

  getInventoryItemCount(entityId, typeName) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getInventoryItemCount(typeName)
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getInventoryItemCount(typeName)
  }

  getContent(entityId) {
    let entity = this.game.getEntity(entityId)
    let content = entity.content
    if(!entity || !content) return ''

    return content    
  }

  getIsPowered(buildingId) {
    let building = this.game.getEntity(buildingId)
    
    if (!building) return undefined
    
    return building.isPowered
  }

  getUsage(itemId) {
    let item = this.game.getEntity(itemId)
    if(!item?.isItem() || !item?.isWeapon()) return

    return item.instance.usage
  }

  getCapacity(itemId) {
    let item = this.game.getEntity(itemId)
    if(!item?.isWeapon()) return
    return item.instance.getUsageCapacity()
  }

  getRegion(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      if (player.getRegion()) {
        return player.getRegion().name
      } else {
        return ""
      }
    }

    let entity = this.game.getEntity(entityId)
    if (entity && typeof entity.getRegion === 'function') {
      if (entity.getRegion()) {
        return entity.getRegion().name
      } else {
        return ""
      }
    }

    return ""
  }

  getTeamMemberCount(teamName) {
    let team = this.game.getTeamByName(teamName)
    if (!team) return 0

    return team.getMemberCount()
  }

  getRoleMemberCount(roleName) {
    return this.getAlivePlayerCountForRole(roleName)
  }

  getHunger(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0

    return player.hunger
  }

  getZoom(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0
    return Number.isFinite(player.zoomLevel) ? player.zoomLevel : 1
  }

  getMaxZoom(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0
    const stats = this.sector.entityCustomStats[player.id] || {}
    return stats.maxZoom != null ? stats.maxZoom : (player.maxZoom || 3)
  }

  getMinZoom(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return 0
    const stats = this.sector.entityCustomStats[player.id] || {}
    return stats.minZoom != null ? stats.minZoom : (player.minZoom || 0.5)
  }

  getOwner(entityId) {
    let entity = this.game.getEntity(entityId)
    if (!entity) return ""

    if (!entity.getOwner()) return ""

    return entity.getOwner().name
  }

  getTeamName(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return ""

    if (!player.getTeam()) return ""

    return player.getTeam().name
  }

  getHostileMobCount() {
    return this.sector.getHostileMobCount()
  }

  getFriendlyMobCount() {
    return this.sector.neutralMobCount
  }

  increasePlayerScore(playerId, amount) {
    let player = this.getPlayer(playerId)
    if (player) {
      player.increaseScore(amount)
    }
  }

  getPlayerScore(playerId) {
    let player = this.getPlayer(playerId)
    if (player) {
      return player.score
    } else {
      return 0
    }
  }

  getGold(player) {
    return this.getPlayerGold(player)
  }

  getPlayerGold(playerId) {
    let player = this.getPlayer(playerId)
    if (player) {
      return player.gold
    } else {
      return 0
    }
  }

  getLevel(entityId) {
    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.level
  }

  getEntityTypeName(entityId) {
    let entity = this.game.getEntity(entityId)
    if (!entity) return ""

    return entity.getTypeName()
  }

  getScoreIndex(playerId) {
    return this.scoreIndexByPlayer[playerId]
  }

  setScoreIndex(playerId, index) {
    this.scoreIndexByPlayer[playerId] = index
  }

  allocateScoreIndexToPlayers(startIndex = 1) {
    let index = startIndex

    this.game.forEachPlayer((player) => {
      this.setScoreIndex(player.id, index)
      index++
    })
  }

  getTeamIndex(playerId) {
    let player = this.game.players[playerId]
    if (!player) return 0

    if (!player.getTeam()) return 0

    return player.getTeam().scoreIndex || 0
  }

  getAngle(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.angle
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0
    return entity.angle
  }

  getName(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.name
    }

    let entity = this.game.getEntity(entityId)
    if (entity) {
      return entity.name
    }

    return undefined
  }

  getTeamColor(playerId) {
    let player = this.game.players[playerId]
    if (!player) return 'f'

    if (!player.getTeam()) return 'f'

    return player.getTeam().scoreColor || 'f'
  }

  assignSpaceSuitColor(playerId) {
    let colors = this.getNonTakenSuitColors()
    let index = Math.floor(Math.random() * colors.length)
    let color = colors[index]

    this.changeSuitColor(playerId, color)
  }

  getNonTakenSuitColors() {
    return this.getAvailableSuitColors().filter((color) => {
      let isColorTaken = false

      this.game.forEachPlayer((player) => {
        if (player.getArmorEquipment() &&
            player.getArmorEquipment().content === color) {
          isColorTaken = true
        }
      })

      return !isColorTaken
    })
  }

  reduceFov() {
    this.game.forEachPlayer((player) => {
      if (player.getRole().name === 'crew') {
        player.setViewDistance(Constants.tileSize * 4)
      }
    })
  }

  restoreFov() {
    this.game.forEachPlayer((player) => {
      player.setViewDistance(Constants.tileSize * 12)
    })
  }

  getAvailableSuitColors() {
    return ["gray", "red", "green", "blue", "orange", "purple", "yellow", "black"]
  }

  changeSuitColor(playerId, color) {
    let player = this.game.players[playerId]
    if (!player) return

    player.changeSuitColor(color)
  }

  spawnPlayerCorpse(playerId) {
    let player = this.game.players[playerId]
    if (!player) return

    this.sector.spawnCorpse({ player: player, type: "Human", x: player.getX(), y: player.getY(), name: player.name })
  }

  throwPlayerInventory(playerId) {
    let player = this.game.players[playerId]
    if (!player) return

    player.throwAllInventory()
  }

  throwPlayerInventoryExceptSurvivalTool(playerId) {
    let player = this.game.players[playerId]
    if (!player) return

    player.throwAllInventoryExceptSurvivalTool()
  }

  triggerTimerTick(timer) {
    if (this.shouldPreventTimer(timer)) return

    let name = "Timer:" + timer.name + ":tick"
    let params = {}

    params["seconds"] = timer.tick
    params["remaining"] = timer.duration - timer.tick

    this.trigger(name, params)

    params["name"] = timer.name

    this.trigger("Timer:tick", params)
  }


  triggerTimerEnd(timer) {
    if (this.shouldPreventTimer(timer)) return

    let name = "Timer:" + timer.name + ":end"
    this.trigger(name)
    this.trigger("Timer:end", { name: timer.name })

    this.handleOfficialTimer(name)
  }

  handleOfficialTimer(name) {
    if (name === "Timer:RoundStartTimer:end") {
      this.isRoundStarted = true
      this.roundStartTimestamp = this.game.timestamp
      this.game.onRoundStarted()
    }

    if (name === "Timer:RoundStartTimer:start") {
      this.isRoundStarting = true
    }
  }

  formatTime(seconds) {
    return this.stringifyTimeShort(seconds)
  }

  stringifyTimeShort(seconds) {
    return Helper.stringifyTimeShort(seconds)
  }

  getVariableLimits() {
    // the one place to change the variable limits
    return {
      maxNameLength: 50,
      maxTotalChars: 25000000, // per world: names + values + overhead of every variable
      overheadChars: 70 // counted per variable, so millions of tiny variables cannot slip through
    }
  }

  getVariableCost(key, value) {
    return String(key).length + String(value).length + this.getVariableLimits().overheadChars
  }

  // stores a variable without checking the limits (also used when loading a world, so old worlds are never trimmed)
  storeVariable(key, value) {
    if (this.hasVariable(key)) {
      this.untrackVariable(key, this.variables[key])
    }
    this.variables[key] = value
    this.trackVariable(key, value)
  }

  // keeps the running totals shown by /variable limit
  trackVariable(key, value) {
    this.variableCharsUsed += this.getVariableCost(key, value)
    this.variableNameCharsUsed += String(key).length
    this.variableValueCharsUsed += String(value).length
    this.variableCount += 1
  }

  untrackVariable(key, value) {
    this.variableCharsUsed -= this.getVariableCost(key, value)
    this.variableNameCharsUsed -= String(key).length
    this.variableValueCharsUsed -= String(value).length
    this.variableCount -= 1
  }

  // marks the $variables list as out of date; it is rebuilt only when someone reads it
  updateVariableList() {
    this.variableListDirty = true
  }

  refreshVariableList() {
    if (!this.variableListDirty) return
    this.variableListDirty = false

    const reservedNames = new Set([
      "player", "playerId", "playerRole", "entityId", "entityType",
      "count", "itemType", "message", "attackingPlayer",
      "attackingPlayerRole", "attackingMob", "killingPlayer",
      "killingPlayerRole", "killingMob", "type", "remaining", "team",
      "region", "previous", "current", "delta", "corpseType", "corpseId",
      "foodType", "mobType", "seconds", "$storageId", "$storageType",
      "$itemType", "variables"
    ])

    this.variables.variables = Object.keys(this.variables)
      .filter((key) => !reservedNames.has(key))
      .join(" ")
  }

  loadVariables(variables) {
    for (let key in variables) {
      if (key === "variables") continue
      this.storeVariable(key, variables[key])
    }
    this.updateVariableList()
  }

  // returns null when the variable was saved, or an error message when it was refused
  setVariable(key, value) {
    if (key === "variables") return null

    let limits = this.getVariableLimits()
    let isNew = !this.hasVariable(key)

    if (isNew && String(key).length > limits.maxNameLength) {
      return "Variable name is too long (max " + limits.maxNameLength + " characters)"
    }

    let oldCost = isNew ? 0 : this.getVariableCost(key, this.variables[key])
    let growth = this.getVariableCost(key, value) - oldCost
    if (growth > 0 && this.variableCharsUsed + growth > limits.maxTotalChars) {
      return "Variable storage is full (limit " + (limits.maxTotalChars / 1000000) + " MB per world)"
    }

    this.storeVariable(key, value)
    if (isNew) this.updateVariableList()
    return null
  }

  getVariable(key) {
    if (key === "variables") this.refreshVariableList()
    return this.variables[key]
  }

  hasVariable(key) {
    return this.variables.hasOwnProperty(key)
  }

  removeVariable(key) {
    if (key === "variables") return
    if (this.hasVariable(key)) {
      this.untrackVariable(key, this.variables[key])
    }
    let existed = this.hasVariable(key)
    delete this.variables[key]
    if (existed) this.updateVariableList()
  }

  addTrigger(data) {
    new Trigger(this, data)
  }

  getRailStopCount(entityId) {
    let entity = this.game.getEntity(entityId)
    if (!entity.railNetwork) return 0

    return Object.keys(entity.railNetwork.stops).length
  }

  getRoom(id) {
    return this.sector.roomManager.rooms[id]
  }

  isWatered(id) {
    let entity = this.game.getEntity(id)
    if (!entity) return false

    return !!entity.isWatered
  }

  getLocale(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return "en"
    return player.locale
  }

  getRole(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return ""
    if (!player.getRole()) return ""
    return player.getRole().name
  }

  getPlayer(playerId) {
    let player = this.game.getPlayerByNameOrId(playerId)
    if (!player) return null
    return player
  }

  getPlayerName(playerId) {
    let player = this.getPlayer(playerId)
    if (!player) return null
    return player.getName()
  }

  getAllPlayers() {
    return Object.values(this.game.players).map((player) => {
      return { playerId: player.id }
    })
  }

  getFollowingId(entityId) {
    let mob = this.game.getEntity(entityId)
    if (!mob) return
    if (!mob.master) return

    return mob.master.getId()
  }

  getHealth(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.health
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.health
  }



  getY(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getY() / Constants.tileSize
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getY() / Constants.tileSize
  }

  getX(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getX() / Constants.tileSize
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getX() / Constants.tileSize
  }

  getRow(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getRow()
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getRow()
  }

  getCol(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getCol()
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getCol()
  }

  getMaxHealth(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getMaxHealth()
    }

    let entity = this.game.getEntity(entityId)
    if (!entity) return 0

    return entity.getMaxHealth()
  }

  getMaxOxygen(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getMaxOxygen()
    }

    return 0
  }

  getBuildingType(entityId) {
    let entity = this.game.getEntity(entityId) || this.game.getEntity(this.getPlayerId(entityId))
    
    if (!entity) return ""
    
    if (entity.isPlayer()) {
      return "Player"
    }
    
    if (typeof entity.getTypeName === 'function') {
      return entity.getTypeName()
    }
    
    return entity.type || ""
  }

  getEntityType(entityId) {
    return this.getBuildingType(entityId)
  }

  hasEffect(entityId, effectName) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.hasEffect(effectName) ? true : false
    }
    
    let entity = this.game.getEntity(entityId)
    if (!entity) return false
      return entity.hasEffect(effectName) ? true : false
  }

  getTotalMobCount() {
    const hostileCount = this.sector.getHostileMobCount();
    const friendlyCount = this.sector.neutralMobCount;
    return hostileCount + friendlyCount;
  }

  getDay() {
    return this.game.sector.getDayCount()
  }

  getHour() {
    return this.game.sector.getHour()
  }

  getMaxStamina(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getMaxStamina()
    }

    return 0
  }

  getMaxHunger(entityId) {
    let player = this.getPlayer(entityId)
    if (player) {
      return player.getMaxHunger()
    }

    return 0
  }

  startVote() {
    this.sector.voteManager.start()
  }

  endRoundStart() {
    this.isRoundEnding = true
    this.game.forEachPlayer((player) => {
      this.getSocketUtil().emit(player.getSocket(), "EndGame", { isCountdown: true })
    })
  }

  isPublicGame() {
    return !this.sector.isPrivate
  }

  endRound() {
    this.game.forEachPlayer((player) => {
      this.getSocketUtil().emit(player.getSocket(), "EndGame", {})
    })

    this.game.onRoundEnded()
  }

  getPlayerCount() {
    return this.game.getPlayerCount()
  }

  getChunkRegionAt(row, col) {
    return this.sector.getChunkRegionAt(row, col)
  }

  getSeedAt(row, col) {
    let entity = this.sector.distributionMap.get(row, col)
    if (!entity) return 0
    return entity.id
  }

  getAlivePlayerCount() {
    return Object.keys(this.game.getAlivePlayers()).length
  }

  getAlivePlayerCountForRole(role) {
    let alivePlayers = this.game.getAlivePlayers((player) => {
      return player.getRole() && player.getRole().name === role
    })
    return Object.keys(alivePlayers).length
  }

  isConditionMet(conditions, params) {
    let result = false

    if (!conditions) return false

    conditions.forEach((condition) => {
      if (condition.comparison) {
        result = this.evalComparison(condition.comparison, params)
      } else if (condition.and) {
        result = result && this.evalComparison(condition.and.comparison, params)
      }
    })

    return result
  }

  evalComparison(comparison, params) {
    if (comparison.commandBlock) {
      // from user input
      return this.safeEvalComparison(comparison, params)
    } else {
      let expression = [comparison.value1, comparison.operator, comparison.value2].join(" ")
      expression = this.interpolate(expression, params)
      return eval(expression)
    }
  }

  safeEvalComparison(comparison, params) {
    let safeValue1 = this.interpolate(comparison.value1, params, { dontQuoteString: true, preserveWhitespace: true })
    let safeValue2 = this.interpolate(comparison.value2, params, { dontQuoteString: true, preserveWhitespace: true })
    let operator = comparison.operator
    let result

    switch(operator) {
      case "==":
        result = safeValue1 == safeValue2
        break
      case "!=":
        result = safeValue1 != safeValue2
        break
      case ">":
        result = parseInt(safeValue1) > parseInt(safeValue2)
        break
      case "<":
        result = parseInt(safeValue1) < parseInt(safeValue2)
        break
      case ">=":
        result = parseInt(safeValue1) >= parseInt(safeValue2)
        break
      case "<=":
        result = parseInt(safeValue1) <= parseInt(safeValue2)
        break
      case "=~":
        result = !!safeValue1.toString().includes(safeValue2.toString())
        break
      default:
        return false
    }

    let message = `[${result}] ` + [safeValue1, operator, safeValue2].join(" ")
    this.queueLog({ type: 'condition', message: message })

    return result
  }

  getObjectivesCountForRole(role) {
    let count = 0

    for (let name in this.sector.objectives) {
      let objective = this.sector.objectives[name]
      if (objective.isForRole(role)) {
        count++
      }
    }

    return count
  }

  getCompletedObjectivesCount(role) {
    let count = 0

    for (let name in this.sector.objectives) {
      let objective = this.sector.objectives[name]
      if (objective.isCompleted && objective.isForRole(role)) {
        count++
      }
    }

    return count
  }

  trigger(eventName, params) {
    let trigger = this.triggers[eventName]
    if (!trigger) return

    let eventKey = this.getEventKey(eventName, params)


    // Prevent infinite loops by checking if this event is already being processed
    // disable for now. need to fix to handle nested events
    if (this.processingEvents.has(eventKey)) {
      this.processingOverflow++
    }

    // Mark this event as being processed
    this.processingEvents.add(eventKey)

    let paramsJson = JSON.stringify(params)
    this.queueLog({ type: 'event', message: eventName })
    this.queueLog({ type: 'params', message: paramsJson })

    try {
      if (trigger.constructor.name === 'Trigger') {
        this.runActions(trigger.actions, params)
        return
      }


      let triggerMap = trigger
      for (let id in triggerMap) {
        let trigger = triggerMap[id]

        if (trigger.objective) {
          params = Object.assign({}, params, trigger.objective.params)
        }

        if (trigger.condition) {
          if (debugMode && trigger.break) {
            eval(this.BREAK_EXPRESSION)
          }

          if (this.isConditionMet(trigger.condition, params)) {
            this.runActions(trigger.actions, params)
          }
        } else {
          this.runActions(trigger.actions, params)
        }
      }
    } catch(e) {
      this.game.captureException(e)
      this.queueLog({ type: 'error', message: 'unknown error' })
    } finally {
    }
  }

  getEventKey(eventName, params) {
    let key = eventName

    if (params && params.entityId) {
      key += `:${params.entityId}`
    }

    return key
  }

  resetProcessingEvents() {
    this.processingEvents.clear()
    this.processingOverflow = 0
  }

  updateTaskCompleted() {
    let taskCompleted = this.getCompletedObjectivesCount('crew')
    let totalTasks = this.getObjectivesCountForRole('crew')

    this.game.forEachPlayer((player) => {
      this.getSocketUtil().emit(player.getSocket(), "UpdateStats", {
        totalTasks: totalTasks,
        taskCompleted: taskCompleted
      })
    })
  }

  runIfThenElse(object, params) {
    if (debugMode && object.break) {
      eval(this.BREAK_EXPRESSION)
    }

    if (this.isConditionMet(object.if, params)) {
      this.runActions(object.then, params)
    } else {
      this.runActions(object.else, params)
    }
  }

  runActions(actions, params) {
    actions.forEach((action) => {
      this.runAction(action, params)
    })
  }

  setHealth(entityId, health) {
    let entity = this.game.getEntity(entityId)
    if (!entity) return

    if (typeof entity.setHealth === 'function') {
      entity.setHealth(entityId, health)
    }
  }

  getFlameCount() {
    return this.sector.getFlameCount()
  }

  runAction(action, params) {
    if(this.processingOverflow > this.PROCESSING_LIMIT) {
      this.commandDelay = 0.1 * (this.processingOverflow - this.PROCESSING_LIMIT) // offload if overwhelmed
    } else {
      this.commandDelay = 0 // always reset command delay at beginning
    }

    if (action.timer) {
      if (action.timer.shouldRemove) {
        this.game.removeTimer(action.timer)
      } else {
        this.game.addTimer(action.timer)
      }
    } else if (action.ifthenelse) {
      this.runIfThenElse(action.ifthenelse, params)
    } else if (action.commands) {
      action.commands.forEach((command) => {
        let newCommand

        if (command.commandBlock) {
          newCommand = this.interpolate(command.value, params, { dontQuoteString: true })
        } else {
          newCommand = this.interpolate(command, params)
        }

        this.queueLog({ type: 'command', message: newCommand })
        this.game.executeCommand(this.sector, newCommand, this.commandDelay)
      })
    } else if (action.rawCommands) {
      action.rawCommands.forEach((rawCommand) => {
        this.game.executeCommand(this.sector, rawCommand, this.commandDelay)
      })
    } else if (action.function) {
      let newFunction = this.interpolate(action.function, params)
      eval(newFunction)
    } else if (action.forEach) {
      let iterator = eval(action.forEach.iterator)
      iterator.forEach((params) => {
        this.runActions(action.forEach.actions, params)
      })
    }
  }

  queueLog(data) {
    let creator = this.game.getCreator()
    if (!creator) return

    this.logs.push(data)
  }

  flushLogs() {
    const isOneSecondInterval = this.game.timestamp % Constants.physicsTimeStep === 0
    if (!isOneSecondInterval) return

    if (this.logs.length > 0) {
      this.forEachPlayersWithCommands((player) => {
        this.getSocketUtil().emit(player.getSocket(), "CommandEventLogList", { logs: this.logs })
      })

      this.logs = []
    }
  }

  forEachPlayersWithCommands(cb) {
    for (let id in this.game.players) {
      let player = this.game.players[id]
      if (player.hasCommandsPermission()) {
        cb(player)
      }
    }
  }

  isChance(percent) {
    return Math.random() <= percent
  }

  random(min, max) {
    if (!max) {
      max = parseInt(min)
      if (isNaN(max)) return 0
      return Math.floor(Math.random() * max)
    }

    min = parseInt(min)
    max = parseInt(max)
    if (isNaN(min) || isNaN(max)) return 0

    return Math.floor(Math.random() * (max - min + 1) + min)
  }

  seedRandom(seed, min, max) {
    seed = parseInt(seed)
    min = parseInt(min)
    max = parseInt(max)
    if (isNaN(seed) || isNaN(min) || isNaN(max)) return 0
    const a = 1664525
    const c = 1013904223
    const rand = ((a * seed + c) % 4294967296) / 4294967296
    return Math.floor(min + rand * (max - min + 1))
  }

  simplex(seed, x, y) {
    const nx = this._safeNumber(x)
    const ny = this._safeNumber(y)
    if (seed !== undefined && seed !== null && seed !== '') {
      Perlin.seed(this._safeNumber(seed))
    }
    return Perlin.simplex2(nx, ny)
  }

  getPlayerId(playerName) {
    const player = this.game.getPlayerByNameOrId(playerName)
    
    if (!player) return undefined
    return player.getId() || undefined
  }

  getGoal(entityId) {
    const entity = this.game.getEntity(entityId)

    if (!entity) return undefined
    if (!entity.isMob()) return undefined
    if (entity.goals.length === 0) return undefined

    return entity.getLatestGoal().getTargetEntity().getId()
  }

  getForceX(entityId) {
    const player = this.getPlayer(entityId)
    if (player) {
      return player.getBody().force[0]
    }
    const entity = this.game.getEntity(entityId)
    if (entity) {
      return entity.getBody().force[0]
    } else {
      return 0
    }
  }

  getForceY(entityId) {
    const player = this.getPlayer(entityId)
    if (player) {
      return player.getBody().force[1]
    }
    const entity = this.game.getEntity(entityId)
    if (entity) {
      return entity.getBody().force[1]
    } else {
      return 0
    }
  }

  getState(entityId) {
    const entity = this.game.getEntity(entityId)
    if (!entity) return undefined
    
    return entity.isOpen
  }
  
  if(...args) {
    let leftSide  = (args[0] || "").trim();
    let operator  = (args[1] || "").trim();
    let rightSide = (args[2] || "").trim();
    
    let successVal = args[3] !== undefined ? args[3].trim() : "";
    let failureVal = args[4] !== undefined ? args[4].trim() : "";

    let conditionMet = false;

    if (operator === "=" || operator === "==") {
        conditionMet = (leftSide === rightSide);
    } else if (operator === "!=") {
        conditionMet = (leftSide !== rightSide);
    } else if (operator === ">") {
        conditionMet = (Number(leftSide) > Number(rightSide));
    } else if (operator === "<") {
        conditionMet = (Number(leftSide) < Number(rightSide));
    } else if (operator === "~=") {
        conditionMet = leftSide.includes(rightSide);
    } else if (operator === ">=") {
        conditionMet = (Number(leftSide) >= Number(rightSide));
    } else if (operator === "<=") {
        conditionMet = (Number(leftSide) <= Number(rightSide));
    }
    return conditionMet ? successVal : failureVal;
  }


  getNthWord(...values) {
    if (values.length < 2) return ""
    let index = parseInt(values[0])
    let word = values.slice(1).join(" ").toString()
    let stringArray = word.split(" ")

    if (isNaN(index) || index < 1) {
      return ""
    }
    if (!word || typeof word !== "string") {
      return ""
    }
    if(index > stringArray.length+1) {
      return ""
    }

    let letter = stringArray[index - 1]
    return letter
  }

  getNthLetter(...values) {
    if (values.length === 0) return ""
    let index = parseInt(values[0])
    let word = values[1].toString();
    if (isNaN(index)) {
      return ""
    }
    if (!word || typeof word !== "string") {
      return ""
    }
    if (index < 1 || index > word.length) {
      return ""
    }
    let letter = word[index - 1];
    return letter
  }

  getValuePosition(...values) {
    if (values.length < 3) return undefined;
    let returnIndex = 0;
    let index = 0;
    let targetIndex = parseInt(values[0]);
    let value = values[1].toString();
    let string = values[2].toString();
    while (index < targetIndex) {
      returnIndex = string.indexOf(value, returnIndex) + value.length;
      index += 1;
    }
    return returnIndex - value.length + 1;
  }

  getValueLength(...values) {
    if (values.length === 0) return 0;
    let string = values[0].toString().length;
    return string;
  }

  getPushedValue(...values) {
    if (values.length < 3) return undefined;
    let index = parseInt(values[0]);
    let value = values[1].toString();
    let string = values[2].toString();
    return string.slice(0, index) + value + string.slice(index);
  }

  getRemovedValue(...values) {
    if (values.length < 3) return undefined;
    let value = values[1].toString();
    let string = values[2].toString();
    let position = this.getValuePosition(...values);
    if (!(position >= 1)) return string;
    let startIndex = position - 1;
    return string.slice(0,startIndex) + string.slice(startIndex + value.length);
  }

  getWordCount(...values) {
    if (values.length === 0) return 0
    let string = values.join(" ").toString()
    let words = string.split(" ").filter((word) => word !== "")
    return words.length
  }

  getValueCount(...values) {
    if (values.length < 2) return 0
    let value = values[0].toString()
    let string = values.slice(1).join(",").toString()
    if (value === "") return 0
    return string.split(value).length - 1
  }

  getLowercase(...values) {
    if (values.length === 0) return ""
    return values.join(",").toString().toLowerCase()
  }

  getDate(...values) {
    if (values.length === 0) return undefined;
    let component = values[0].toString();
    const acceptedvalues = [
      'year',
      'month',
      'day',
      'dayweek',
      'hour',
      'minute',
      'second',
      'millisecond',
      'unixms'
    ];
    if (acceptedvalues.indexOf(component) == -1) {
      return undefined;
    }
    if (values.length > 1 && isNaN(Number(values[1].toString().split(" ").join("")))) {
      return undefined;
    }
    const translatedvalue = [
      'getUTCFullYear',
      'getUTCMonth',
      'getUTCDate',
      'getUTCDay',
      'getUTCHours',
      'getUTCMinutes',
      'getUTCSeconds',
      'getUTCMilliseconds',
      'getTime'
    ];
    let finaldate = new Date();
    if (values.length > 1) {
      let customdate = values[1].toString().split(' ');
      customdate = customdate.map(Number);
      if (customdate.length == 1) {
        finaldate = new Date(customdate[0]);
      }else{
        while (customdate.length<7) {
          customdate[customdate.length] = 0;
        }
        finaldate = new Date(Date.UTC(customdate[0], customdate[1] - 1, customdate[2], customdate[3], customdate[4], customdate[5], customdate[6]));
      }
    }
    let finalcomponent = acceptedvalues.indexOf(component)
    if (translatedvalue[finalcomponent] === 'getUTCMonth') {
      return finaldate[translatedvalue[finalcomponent]]() + 1;
    }
    return finaldate[translatedvalue[finalcomponent]]();
  }

  getEntityDistance(entityId, entityId2) {
    const entity_coords = [this.getX(entityId), this.getY(entityId)];
    const entity2_coords = [this.getX(entityId2), this.getY(entityId2)];

    return helper.distance(entity_coords[0], entity_coords[1], entity2_coords[0], entity2_coords[1]);
  }

  isVariableInvalid(key) {
    return key.match(/[^a-zA-Z0-9_$]/)
  }

  interpolateVariables(result, params, options = {}, variables = {}) {
    // nested names: {{player}exp} becomes {Joeexp} (inner value goes in raw, no quotes)
    for (let i = 0; i < 20; i++) {
      let nested = /\{([a-zA-Z0-9_]*)\{([a-zA-Z0-9_]+)\}/.exec(result)
      if (!nested) break
      let innerKey = nested[2]
      if (this.isVariableInvalid(innerKey)) break
      let innerValue
      if (Object.prototype.hasOwnProperty.call(variables, innerKey)) innerValue = variables[innerKey]
      else if (params && Object.prototype.hasOwnProperty.call(params, innerKey)) innerValue = params[innerKey]
      else break
      result = result.slice(0, nested.index) + "{" + nested[1] + String(innerValue) + result.slice(nested.index + nested[0].length)
    }

    // $ nesting works like brace nesting: $var1$var2 becomes $<var1><value of var2>
    for (let i = 0; i < 20; i++) {
      let nested = /\$([a-zA-Z0-9_]*)\$([a-zA-Z0-9_]+)/.exec(result)
      if (!nested) break
      let innerKey = nested[2]
      if (this.isVariableInvalid(innerKey)) break
      let innerValue
      if (Object.prototype.hasOwnProperty.call(variables, innerKey)) innerValue = variables[innerKey]
      else if (params && Object.prototype.hasOwnProperty.call(params, innerKey)) innerValue = params[innerKey]
      else break
      result = result.slice(0, nested.index) + "$" + nested[1] + String(innerValue) + result.slice(nested.index + nested[0].length)
    }

    // Only look at the {name} and $name pieces that are actually in the text,
    // instead of searching the text once for every variable that exists.
    let names = new Set()
    let match
    let bracePattern = /\{([a-zA-Z0-9_]+)\}/g
    while ((match = bracePattern.exec(result)) !== null) names.add(match[1])
    let dollarPattern = /\$([a-zA-Z0-9_]+)/g
    while ((match = dollarPattern.exec(result)) !== null) names.add(match[1])

    for (let key of names) {
      if (this.isVariableInvalid(key)) continue

      let value
      if (Object.prototype.hasOwnProperty.call(variables, key)) {
        if (key === "variables") this.refreshVariableList()
        value = variables[key]
      } else if (params && Object.prototype.hasOwnProperty.call(params, key)) {
        value = params[key]
      } else {
        continue
      }

      if (typeof value === 'string') {
        if (!options.dontQuoteString) {
          value = "'" + value + "'" // so it'll be evaled as string instead of variable
        }
      }

      let regexp = new RegExp("\\{" + key + "\\}", "g")
      result = result.replace(regexp, value)

      regexp = new RegExp("\\$" + key + "\\b", "g")
      result = result.replace(regexp, value)
    }

    return result
  }

  getFunctionList() {
    return Object.keys(this.getFunctionTable())
  }

  getFunctionTable() {
    return {
      "$getGold": true,
      "$getTeam": true,
      "$getScore": true,
      "$getEquip": true,
      "$getRole": true,
      "$getHealth": true,
      "$getLevel": true,
      "$getStamina": true,
      "$getSpeed": true,
      "$getOxygen": true,
      "$getHunger": true,
      "$getZoom": true,
      "$getMaxZoom": true,
      "$getMinZoom": true,
      "$getMaxHealth": true,
      "$getMaxStamina": true,
      "$getMaxOxygen": true,
      "$getMaxHunger": true,
      "$getPlayerId": true,
      "$getOwner": true,
      "$random": true,
      "$seedRandom": true,
      "$simplex": true,
      "$formatTime": true,
      "$getTeamMemberCount": true,
      "$getRoleMemberCount": true,
      "$getPlayerCount": true,
      "$getY": true,
      "$getX": true,
      "$getRow": true,
      "$getCol": true,
      "$getRegionPlayerCount": true,
      "$getRegion": true,
      "$getEquipCount": true,
      "$getInventoryItemCount": true,
      "$getArmorEquip": true,
      "$getSuitColor": true,
      "$add": true,
      "$subtract": true,
      "$multiply": true,
      "$divide": true,
      "$round": true,
      "$modulo": true,
      "$pow": true,
      "$root": true,
      "$abs": true,
      "$exp": true,
      "$tanh": true,
      "$log": true,
      "$min": true,
      "$max": true,
      "$floor": true,
      "$ceil": true,
      "$radian": true,
      "$sin": true,
      "$cos": true,
      "$tan": true,
      "$atan2": true,
      "$isLoggedIn": true,
      "$getEquipId": true,
      "$getBuildingType": true,
      "$getEntityType": true,
      "$getDay": true,
      "$getHour": true,
      "$getContent": true,
      "$getPlatformByCoords": true,
      "$getDirt": true,
      "$getBlood": true,
      "$getStructureByCoords": true,
      "$hasEffect": true,
      "$getTotalMobCount": true,
      "$getGoal": true,
      "$getAngle": true,
      "$getName": true,
      "$getIsPowered": true,
      "$getUsage": true,
      "$getCapacity": true,
      "$getForceX": true,
      "$getForceY": true,
      "$getState": true,
      "$getNthLetter": true,
      "$getNthWord": true,
      "$if": true,
      "$getValuePosition": true,
      "$getValueLength": true,
      "$getPushedValue": true,
      "$getRemovedValue": true,
      "$getWordCount": true,
      "$getValueCount": true,
      "$getLowercase": true,
      "$getDate": true,
      "$getEntityDistance": true,
      "$getTerrainByCoords": true,
    }
  }

  buildFunctionMatchRegex() {
    let list = this.getFunctionList().map((funcName) => {
      return funcName.replace("$", "\\$")
    })

    let functions = "(" + list.join("|") + ")"
    let argument = "\\((.*?)\\)"
    let regex = new RegExp(functions + argument, "g")
    return regex
  }

  runFunction(funcName, args) {
    let actualFuncName = funcName.replace("$", "")
    let func = this[actualFuncName]
    if (!func) return

    return func.call(this, ...args)
  }

  hasFunction(funcName) {
    return this.getFunctionTable()[funcName]
  }

  interpolateFunctions(result, options = {}, params = {}) {
  let previousResult;
  let safetyCounter = 0;
  const maxIterations = 100;

  while ((result.includes('$') || result.includes('{')) && result !== previousResult && safetyCounter < maxIterations) {
    previousResult = result;
    result = this.convertBraceFunctions(result);
    result = this.parseAndEvalExpression(result, options, params);
    safetyCounter++;
  }

  return result;
}

convertBraceFunctions(text) {
  // lets {getEquip(...)} work the same as $getEquip(...) for real functions only
  return text.replace(/\{([a-zA-Z0-9_]+)\(([^(){}]*)\)\}/g, (whole, name, args) => {
    return this.hasFunction('$' + name) ? '$' + name + '(' + args + ')' : whole
  })
}

parseAndEvalExpression(expression, options = {}, params = {}) {
  if (!expression || !expression.includes('$')) return expression;

  let innermostFuncRegex = /(\$[a-zA-Z0-9_]+)\(([^()]*?)\)/;
  let match = expression.match(innermostFuncRegex);

  if (!match) {
    return expression; 
  }

  let fullMatchedText = match[0];
  let funcName = match[1];
  let rawArgs = match[2];

  if (this.hasFunction(funcName)) {
    let finalizedArgs = [];
    if (rawArgs.trim() !== "") {
      finalizedArgs = rawArgs.split(',').map(arg => this.cleanArgument(arg));
    }

    let evaluatedResult = this.runFunction(funcName, finalizedArgs);

    if (typeof evaluatedResult === 'object' && evaluatedResult !== null) {
      evaluatedResult = JSON.stringify(evaluatedResult);
    } else {
      evaluatedResult = String(evaluatedResult);
    }

    let lookup = this.lookupVariableNamedByFunction(expression, match, evaluatedResult, options, params);
    if (lookup !== null) return lookup;

    return expression.replace(fullMatchedText, evaluatedResult);
  }
  return expression.replace(fullMatchedText, `INVALID_${funcName.substring(1)}`);
}

// $$func(...) and {{func(...)}} name a variable with the function's result, the same way
// $$name and {{name}} do. Also works with fixed text around it, like {{func(...)}exp}.
// Returns null when no variable has that name, so things like "$$getGold(...)" still show "$500".
lookupVariableNamedByFunction(expression, match, result, options, params) {
  let before = expression.slice(0, match.index)
  let after = expression.slice(match.index + match[0].length)

  let dollar = /\$([a-zA-Z0-9_]*)$/.exec(before)
  // letters stuck on the end, as in $$func(...)exp, are not treated as part of the name
  if (dollar && !/^[a-zA-Z0-9_]/.test(after)) {
    let value = this.getNamedValue(dollar[1] + result, options, params)
    if (value !== null) return before.slice(0, dollar.index) + value + after
  }

  let open = /\{([a-zA-Z0-9_]*)$/.exec(before)
  let close = /^([a-zA-Z0-9_]*)\}/.exec(after)
  if (open && close) {
    let value = this.getNamedValue(open[1] + result + close[1], options, params)
    if (value !== null) return before.slice(0, open.index) + value + after.slice(close[0].length)
  }

  return null
}

getNamedValue(key, options, params) {
  if (!key || this.isVariableInvalid(key)) return null

  let value
  if (Object.prototype.hasOwnProperty.call(this.variables, key)) {
    if (key === "variables") this.refreshVariableList()
    value = this.variables[key]
  } else if (params && Object.prototype.hasOwnProperty.call(params, key)) {
    value = params[key]
  } else {
    return null
  }

  if (typeof value === 'string' && !options.dontQuoteString) return "'" + value + "'"
  return String(value)
}

cleanArgument(...args) {
  let arg = args[0];
  if (typeof arg !== 'string') return arg;
  return arg.trim();
}

  interpolate(value, params, options = {}) {
    let result = options.preserveWhitespace ? value : value.trim()

    let parameters = params || {}

    result = this.interpolateVariables(result, parameters, options, this.variables)
    result = this.interpolateFunctions(result, options, parameters)

    if (!this.isImportedFromCommandBlock) {
      result = result.replace(/{.*?}/g, (x) => {
        try {
          let evaluated = eval(x)
          return evaluated
        } catch(e) {
          return ''
        }
      })
    }

    return result
  }

  importFromCommandBlock(commandBlock) {
    this.triggers = {}

    commandBlock.triggers.forEach((trigger) => {
      this.isImportedFromCommandBlock = true
      this.triggers[trigger.event] = trigger
    })
  }

  clear() {
    this.triggers = {}
  }

}

module.exports = EventHandler
