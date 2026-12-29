const BaseBuilding = require("./base_building")
const Protocol = require("./../../../../common/util/protocol")

class OxygenAnalyzer extends BaseBuilding {

  getSpritePath() {
    return "oxygen_analyzer.png"
  }

  // buildings are drawn turned a quarter left by default, so turn the picture back.
  // only the world view: the inventory icon shows the picture as it is
  getBuildingSprite() {
    const sprite = new PIXI.Container()
    this.baseSprite = super.getBuildingSprite()
    this.baseSprite.rotation = Math.PI / 2
    sprite.addChild(this.baseSprite)
    return sprite
  }

  getTintableSprite() {
    return this.baseSprite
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
