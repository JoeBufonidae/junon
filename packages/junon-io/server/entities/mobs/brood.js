const LandMob = require("./land_mob")
const Protocol = require("./../../../common/util/protocol")
const Constants = require("./../../../common/constants.json")
const Projectiles = require('./../projectiles/index')

class Brood extends LandMob {
  getType() {
    return Protocol.definition().MobType.Brood
  }

  getConstantsTable() {
    return "Mobs.Brood"
  }

  isNightMob() {
    return true
  }

  // broods stay when the sun comes up
  shouldDespawnAtDawn() {
    return false
  }

  // broods also stay when no player is nearby
  shouldDespawnWhenInactive() {
    return false
  }

  // tell clients the new level so the sprite tint updates
  setLevel(level) {
    super.setLevel(level)
    if (this.sector && typeof this.onStateChanged === "function") this.onStateChanged("level")
  }

  // ---- Tuning: speed in oxygen ----
  getOxygenSpeedSettings() {
    return {
      oxygenSpeedBonus: 5, // extra speed while standing in an oxygenated room
      speedPerTwoLevels: 1 // extra speed for every 2 brood levels
    }
  }

  getSpeed() {
    const speed = super.getSpeed()

    // custom stats set by the world owner stay exactly as set
    if (this.sector && (this.sector.entityCustomStats[this.id] || this.sector.mobCustomStats[this.type])) return speed

    const platform = this.getStandingPlatform()
    const isInOxygen = !!(platform && platform.room && platform.room.isOxygenated)
    const settings = this.getOxygenSpeedSettings()
    const levelBonus = Math.floor(this.getLevel() / 2) * settings.speedPerTwoLevels * Constants.globalSpeedMultiplier
    if (!isInOxygen) return speed + levelBonus

    return speed + settings.oxygenSpeedBonus * Constants.globalSpeedMultiplier + levelBonus
  }

  // ---- Tuning: miasma ----
  getMiasmaSettings() {
    return {
      healPerTick: 1 // health gained each time miasma would have hurt (it ticks every second, and again every 5 seconds)
    }
  }

  // miasma heals a brood instead of hurting it
  getMiasmaDamage() {
    const max = this.getMaxHealth()
    if (this.health < max) {
      this.setHealth(Math.min(max, this.health + this.getMiasmaSettings().healPerTick))
    }
    return 0
  }

  // broods only go after buildings when there is no blood around (players and mobs always stay targets)
  getAttackableGroups() {
    const groups = super.getAttackableGroups()
    if (!this.isBloodNearby) return groups
    return groups.filter((group) => { return group !== "buildings" })
  }

  // ---- Tuning: eating blood ----
  getBloodFeedingSettings() {
    return {
      scanSeconds: 2,                // how often a brood looks for blood
      eatCooldownMinSeconds: 5,      // shortest wait between meals
      eatCooldownMaxSeconds: 15,     // longest wait between meals (a random time in between is picked each meal)
      baseRadiusTiles: 3,            // how far it smells blood level 0
      radiusTilesPerBloodLevel: 3,   // extra tiles of smell per blood level on the tile (1 to 4)
      eatDistanceTiles: 1,           // how close it must be to eat
      healthPerLevel: 10,            // max health per brood level (same as other mobs)
      damagePerLevel: 5              // extra damage per brood level
    }
  }

  getMaxHealth() {
    const maxHealth = super.getMaxHealth()
    if (this.sector && (this.sector.entityCustomStats[this.id] || this.sector.mobCustomStats[this.type])) return maxHealth

    // base mobs already add 10 per level
    return maxHealth + this.getLevel() * (this.getBloodFeedingSettings().healthPerLevel - 10)
  }

  getDamage(attackTarget) {
    return super.getDamage(attackTarget) + this.getLevel() * this.getBloodFeedingSettings().damagePerLevel
  }

  executeTurn() {
    super.executeTurn()
    this.processBloodFeeding()
  }

  // looks for bloody floor, heads toward it (existing attraction behavior), and levels up by eating one blood
  processBloodFeeding() {
    if (!this.sector || this.isDormant || this.isKnocked) return

    const settings = this.getBloodFeedingSettings()
    const now = this.game.timestamp
    if (now < (this.nextBloodScanAt || 0)) return
    this.nextBloodScanAt = now + Math.round(Constants.physicsTimeStep * settings.scanSeconds)

    const tile = this.findBloodTile(settings)
    this.isBloodNearby = !!tile
    if (!tile) {
      if (this.bloodTarget && this.getAttraction() === this.bloodTarget) this.setAttraction(null)
      this.bloodTarget = null
      return
    }

    const isCloseEnough = this.game.distanceBetween(this, tile) <= Constants.tileSize * settings.eatDistanceTiles
    if (!isCloseEnough) {
      this.bloodTarget = tile
      this.setAttraction(tile)
      return
    }

    if (now < (this.nextEatAt || 0)) return
    const cooldownSeconds = settings.eatCooldownMinSeconds +
      Math.random() * (settings.eatCooldownMaxSeconds - settings.eatCooldownMinSeconds)
    this.nextEatAt = now + Math.round(Constants.physicsTimeStep * cooldownSeconds)

    tile.setEffectLevel("blood", tile.getEffectLevel("blood") - 1)
    const healthBefore = this.health
    this.setLevel(this.getLevel() + 1) // refills health, so put it back below
    this.setHealth(Math.min(this.getMaxHealth(), healthBefore + settings.healthPerLevel))
  }

  findBloodTile(settings) {
    const tileSize = Constants.tileSize
    const maxRadius = tileSize * (settings.baseRadiusTiles + settings.radiusTilesPerBloodLevel * 4)
    const box = this.getNeighborBoundingBox(maxRadius)
    const container = this.getContainer()
    const tiles = [].concat(container.platformMap.search(box), container.groundMap.search(box))

    let best = null
    let bestDistance = Infinity
    tiles.forEach((tile) => {
      if (!tile || tile.isRemoved || typeof tile.getEffectLevel !== "function") return

      const blood = tile.getEffectLevel("blood")
      if (!(blood > 0)) return

      const distance = this.game.distanceBetween(this, tile)
      if (distance > tileSize * (settings.baseRadiusTiles + settings.radiusTilesPerBloodLevel * blood)) return
      if (distance < bestDistance) {
        best = tile
        bestDistance = distance
      }
    })

    return best
  }

}

module.exports = Brood
