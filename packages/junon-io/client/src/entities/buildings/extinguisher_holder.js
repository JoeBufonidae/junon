const BaseBuilding = require("./base_building")
const Protocol = require("./../../../../common/util/protocol")

class ExtinguisherHolder extends BaseBuilding {

  getType() {
    return Protocol.definition().BuildingType.ExtinguisherHolder
  }

  getConstantsTable() {
    return "Buildings.ExtinguisherHolder"
  }

  getSpritePath() {
    return "fire_extinguisher.png"
  }

  getBuildingSprite() {
    const sprite = new PIXI.Container()

    const plate = new PIXI.Graphics()
    plate.beginFill(0x8b1e1e)
    plate.drawRect(-13, -13, 26, 26)
    plate.endFill()

    this.itemSprite = new PIXI.Sprite(PIXI.utils.TextureCache["fire_extinguisher.png"])
    this.itemSprite.anchor.set(0.5)
    this.itemSprite.scale.set(Math.min(1, 28 / Math.max(this.itemSprite.texture.width, this.itemSprite.texture.height)))
    this.itemSprite.visible = !!this.isOpen

    sprite.addChild(plate)
    sprite.addChild(this.itemSprite)
    return sprite
  }

  onOpenChanged() {
    super.onOpenChanged()
    if (this.itemSprite) this.itemSprite.visible = !!this.isOpen
  }
}

module.exports = ExtinguisherHolder
