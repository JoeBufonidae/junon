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
    return "item_holder.png"
  }

  getBuildingSprite() {
    const sprite = new PIXI.Container()

    const plate = new PIXI.Sprite(PIXI.utils.TextureCache["white.png"])
    plate.anchor.set(0.5)
    plate.width = 26
    plate.height = 26
    this.baseSprite = plate
    this.setColorIndex(this.colorIndex)

    this.itemSprite = new PIXI.Sprite(PIXI.utils.TextureCache["fire_extinguisher.png"])
    this.itemSprite.anchor.set(0.5)
    this.itemSprite.scale.set(Math.min(1, 28 / Math.max(this.itemSprite.texture.width, this.itemSprite.texture.height)))
    this.itemSprite.visible = !!this.isOpen

    const border = new PIXI.Sprite(PIXI.utils.TextureCache["white.png"])
    border.anchor.set(0.5)
    border.width = 30
    border.height = 30
    border.tint = 0x000000

    sprite.addChild(border)
    sprite.addChild(plate)
    sprite.addChild(this.itemSprite)
    this.showStoredItem()
    return sprite
  }

  setColorIndex(colorIndex) {
    this.colorIndex = colorIndex
    if (!this.baseSprite) return

    if (!colorIndex) {
      this.baseSprite.tint = 0x8b1e1e
    } else if (this.game.colors[colorIndex]) {
      this.baseSprite.tint = this.game.colors[colorIndex].value
    } else {
      this.baseSprite.tint = colorIndex - 38
    }
  }

  onContentChanged() {
    this.showStoredItem()
  }

  // content is the stored item's type number
  showStoredItem() {
    if (!this.itemSprite || !this.content) return

    const Item = require("./../item")
    const klass = Item.getKlass(parseInt(this.content))
    const texture = klass && PIXI.utils.TextureCache[klass.prototype.getSpritePath()]
    if (!texture) return

    this.itemSprite.texture = texture
    const longest = Math.max(texture.width, texture.height)
    const isSquare = Math.min(texture.width, texture.height) / longest > 0.8
    this.itemSprite.scale.set(Math.min(1, (isSquare ? 24 : 56) / longest))
  }

  onOpenChanged() {
    super.onOpenChanged()
    if (this.itemSprite) this.itemSprite.visible = !!this.isOpen
  }
}

module.exports = ExtinguisherHolder
