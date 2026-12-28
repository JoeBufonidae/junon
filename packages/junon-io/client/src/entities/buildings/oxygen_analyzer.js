const BaseBuilding = require("./base_building")
const Protocol = require("./../../../../common/util/protocol")

class OxygenAnalyzer extends BaseBuilding {

  getSpritePath() {
    return "oxygen_analyzer.png"
  }

  openMenu() {
    this.game.oxygenAnalyzerMenu.open({ entity: this })
  }

  onContentChanged() {
    const menu = this.game.oxygenAnalyzerMenu
    if (menu.entity === this && menu.isOpen()) menu.render()
  }

  getType() {
    return Protocol.definition().BuildingType.OxygenAnalyzer
  }

  getConstantsTable() {
    return "Buildings.OxygenAnalyzer"
  }

}

module.exports = OxygenAnalyzer
