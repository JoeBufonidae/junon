const BaseBuilding = require("./base_building")
const Protocol = require("./../../../../common/util/protocol")

class OxygenAnalyzer extends BaseBuilding {

  getSpritePath() {
    return "television.png"
  }

  getBuildingSprite() {
    const sprite = super.getBuildingSprite()
    sprite.tint = 0x5aa8ff // blue, to tell it apart from the TV
    return sprite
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
