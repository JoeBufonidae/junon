const Shower = require("./shower")
const Protocol = require("./../../../../common/util/protocol")

class Sprinkler extends Shower {

  getType() {
    return Protocol.definition().BuildingType.Sprinkler
  }

  getConstantsTable() {
    return "Buildings.Sprinkler"
  }

  getSpritePath() {
    return "sprinkler.png"
  }
}

module.exports = Sprinkler
