const Constants = require("./../../../../../common/constants.json")
const Protocol = require("./../../../../../common/util/protocol")
const BaseFloor = require("./base_floor")

class Soil extends BaseFloor {

  getBaseSpritePath() {
    return 'soil.png'
  }

  getType() {
    return Protocol.definition().BuildingType.Soil
  }

  getConstantsTable() {
    return "Floors.Soil"
  }

  // a watered crop can load before its soil does, so the soil checks for one
  postBuildingConstructed() {
    super.postBuildingConstructed()

    let crop = this.container.distributionMap.get(this.getRow(), this.getCol())
    if (crop && crop.isWatered) crop.onIsWateredChanged()
  }

}

module.exports = Soil
