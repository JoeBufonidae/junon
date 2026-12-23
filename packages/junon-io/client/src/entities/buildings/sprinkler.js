const Shower = require("./shower")
const Protocol = require("./../../../../common/util/protocol")

class Sprinkler extends Shower {

  getType() {
    return Protocol.definition().BuildingType.Sprinkler
  }

  getConstantsTable() {
    return "Buildings.Sprinkler"
  }

  getBuildingSprite() {
    const sprite = super.getBuildingSprite()
    sprite.tint = 0x5aa9ff
    return sprite
  }
}

module.exports = Sprinkler
