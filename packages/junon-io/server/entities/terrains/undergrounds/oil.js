const BaseUnderground = require("./base_underground")
const Constants = require("./../../../../common/constants")
const Protocol = require("./../../../../common/util/protocol")

class Oil extends BaseUnderground {
  getType() {
    return Protocol.definition().TerrainType.Oil
  }

  isFlamable() {
    return !this.sector.platformMap.get(this.getRow(), this.getCol())
  }

  // spreads one tile a second, burns out after 30 seconds
  growFire() {
    if (this.game.timestamp % Constants.physicsTimeStep !== 0) return

    if (!this.isFlamable()) return this.removeFire() // got covered while burning

    const age = this.game.timestamp - this.getEffectCreatedAt("fire")
    if (age < Constants.physicsTimeStep) return
    if (age > Constants.physicsTimeStep * 30) return this.removeFire()

    // like buildings, oil needs oxygen
    if (this.sector.settings["isOxygenEnabled"] !== false) {
      const room = this.sector.getRoom(this.getRow(), this.getCol())
      if (!room || !room.isOxygenated) return this.reduceFire()
    }

    this.addFire()
    if (!this.sector.settings.isFireSpreadEnabled) return

    for (const [row, col] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const near = this.sector.groundMap.get(this.getRow() + row, this.getCol() + col)
      if (near && near.getType() === this.getType() && !near.isOnFire()) near.addFire()

      const r = this.getRow() + row
      const c = this.getCol() + col
      for (const map of [this.sector.structureMap, this.sector.distributionMap, this.sector.platformMap]) {
        const building = map.get(r, c)
        if (!building || building.isOnFire() || Math.random() >= 0.5) continue

        if (building.isBurnablePlatform()) building.addFire(undefined, { forceFlamable: true })
        else if (building.isFlamable()) building.addFire()
      }
    }
  }

  getConstantsTable() {
    return "Terrains.Oil"
  }

}

module.exports = Oil
