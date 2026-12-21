const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class Ventilator extends BaseBuilding {

  static isPositionValid(container, x, y, w, h, angle, player) {
    let armorHits = container.armorMap.hitTestTile(this.prototype.getBox(x, y, w, h))
    const isOnWall = armorHits.find((hit) => { return hit.entity && hit.entity.hasCategory("wall") })
    if (isOnWall) return false

    const isEnemyArmor = armorHits.find((hit) => { return hit.entity && !hit.entity.isOwnedBy(player) })
    if (isEnemyArmor) return false

    return  this.isOnValidPlatform(container, x, y, w, h, angle, player) &&
                             !this.isOnHangar(container, x, y, w, h) &&
                             !container.structureMap.isOccupied(x, y, w, h, false, true)
  }


  onBuildingPlaced() {
    // this.replaceWallsIfPresent()
    super.onBuildingPlaced()
  }

  unregister() {
    super.unregister()
  }

  canBeSalvagedBy(player) {
    if (this.isInProtectedRoomFor(player)) {
      player.showError("You dont have permission to deconstruct this")
      return false
    }

    return super.canBeSalvagedBy(player)
  }

  getConstantsTable() {
    return "Buildings.Ventilator"
  }

  getType() {
    return Protocol.definition().BuildingType.Ventilator
  }

}

module.exports = Ventilator
