const BaseProjectile = require("./base_projectile")
const Protocol = require('../../../common/util/protocol')
const Constants = require("./../../../common/constants.json")
 const Terrains = require("../terrains/index")

class Meteor extends BaseProjectile {

  getType() {
    return Protocol.definition().ProjectileType.Meteor
  }

  getConstantsTable() {
    return "Projectiles.Meteor"
  }

  onMoveComplete() {
    this.remove()
    this.trigger()
  }

  shouldDisableDelayMove() {
    return true
  }

  trigger() {
    let boundingBox = this.getBoundingBox()
    let targets = this.getAttackables().map((tree) => {
      return tree.search(boundingBox)
    }).flat()

    this.damageTargets(targets)
    this.addDirtToFloors(targets)
    this.createMeteoriteAsteroid(boundingBox)
  }

  getCoordsFromBoundingBox(boundingBox) {
    let row = Math.floor((boundingBox.minY + Constants.tileSize / 2) / Constants.tileSize)
    let col = Math.floor((boundingBox.minX + Constants.tileSize / 2) / Constants.tileSize)

    return [
      [row, col],
      [row + 1, col],
      [row    , col + 1],
      [row + 1, col + 1]
    ]
  }

  createMeteoriteAsteroid(boundingBox) {
    let coords = this.getCoordsFromBoundingBox(boundingBox)

    let isNotPathBlocker = coords.every((coord) => {
      let row = coord[0]
      let col = coord[1]
      let tile = this.sector.pathFinder.getTile(row, col)
      if (!tile) return true

      let isBlocker = tile.hasCategory("wall") || (tile.isBuilding() && tile.isStructure())
      return !isBlocker
    })

    if (isNotPathBlocker) {
      let chance = Math.random() < 0.2
      if (chance) {
        let row = coords[0][0]
        let col = coords[0][1]
        let platform = this.sector.platformMap.get(row, col)
        if (platform) platform.remove()

        new Terrains.MeteoriteAsteroid(this.sector, row, col)
        this.trySpawnGolem(boundingBox)
      }
    }
  }


  // golems only arrive with meteors: 1 in 3, on the closest surface within 5 tiles
  trySpawnGolem(boundingBox) {
    if (!this.sector.shouldMobsAutospawn()) return
    if (Math.random() >= 1 / 3) return

    const [row, col] = this.getCoordsFromBoundingBox(boundingBox)[0]
    this.rockTile = { row: row, col: col }
    const spot = this.findGolemSpot(row, col, 5)
    if (!spot) return

    const half = Constants.tileSize / 2
    this.sector.spawnMob({ x: spot.col * Constants.tileSize + half, y: spot.row * Constants.tileSize + half, type: "Golem" })
  }

  findGolemSpot(row, col, maxDistance) {
    const spots = []
    for (let r = row - maxDistance; r <= row + maxDistance; r++) {
      for (let c = col - maxDistance; c <= col + maxDistance; c++) {
        spots.push({ row: r, col: c, distance: Math.hypot(r - row, c - col) })
      }
    }

    return spots.sort((a, b) => a.distance - b.distance).find((spot) => this.canHoldGolem(spot.row, spot.col))
  }

  canHoldGolem(row, col) {
    if (this.sector.groundMap.isOutOfBounds(row, col)) return false
    if (this.rockTile && this.rockTile.row === row && this.rockTile.col === col) return false

    const tile = this.sector.pathFinder.getTile(row, col)
    if (tile && (tile.hasCategory("wall") || (tile.isBuilding() && tile.isStructure()))) return false

    if (this.sector.platformMap.get(row, col)) return true // floor, soil, lattice

    const ground = this.sector.groundMap.get(row, col)
    return !!ground && ground.isGroundTile()
  }

  damageTargets(entities) {
    entities.forEach((entity) => {
      entity.damage(this.getDamage(entity), this)
      if (Math.random() < 0.15) {
        // 30% chance of getting fire
        entity.addFire()
      }
    })
  }

  getDamage(entity) {
    return 15
  }

  addDirtToFloors(targets) {
    let buildings = targets
    buildings.forEach((building) => {
      if (building.hasCategory("platform") && building.isPlatformDirtiable()) {
        let chance = Math.random() < 0.6
        if (chance) {
          let dirtLevel = Math.floor(Math.random() * 4) + 1
          for (var i = 0; i < dirtLevel; i++) {
            building.addDirt()
          }
        }
      }
    })
  }

  getAttackables() {
    return [this.sector.mobTree, this.sector.playerTree, this.sector.buildingTree]
  }

  remove() {
    this.sector.removeProcessor(this)
    super.remove()
  }


}

module.exports = Meteor
