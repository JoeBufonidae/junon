const BaseBuilding = require("./base_building")
const Protocol = require("./../../../../common/util/protocol")

class ItemHolder extends BaseBuilding {

  getType() {
    return Protocol.definition().BuildingType.ItemHolder
  }

  getConstantsTable() {
    return "Buildings.ItemHolder"
  }

  getSpritePath() {
    return "item_holder.png"
  }

  getBuildingSprite() {
    const sprite = new PIXI.Container()

    this.baseSprite = new PIXI.Sprite(PIXI.utils.TextureCache[this.getSpritePath()])
    this.baseSprite.anchor.set(0.5)
    this.setColorIndex(this.colorIndex)

    this.itemSprite = new PIXI.Sprite(PIXI.Texture.EMPTY)
    this.itemSprite.anchor.set(0.5)
    this.itemSprite.visible = !!this.isOpen

    sprite.addChild(this.baseSprite)
    sprite.addChild(this.itemSprite)
    this.showStoredItem()
    return sprite
  }

  setColorIndex(colorIndex) {
    this.colorIndex = colorIndex
    if (!this.baseSprite) return

    if (!colorIndex) {
      this.baseSprite.tint = 0xffffff // the sprite as drawn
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

module.exports = ItemHolder
