const Shower = require("./shower")
const Protocol = require("./../../../../common/util/protocol")
const Constants = require("./../../../../common/constants.json")
const ClientHelper = require("./../../util/client_helper")

const SPRAY_RANGE = 192 // same reach as the server's fire check
const PUFF_INTERVAL = 80 // ms

class Sprinkler extends Shower {

  constructor(game, data, isEquipDisplay) {
    super(game, data, isEquipDisplay)

    // it may already be spraying when it first comes into view
    if (!this.isEquipDisplay && data.isOpen) {
      this.setIsOpen(true)
      this.startSpray()
    }
  }

  getType() {
    return Protocol.definition().BuildingType.Sprinkler
  }

  getConstantsTable() {
    return "Buildings.Sprinkler"
  }

  getSpritePath() {
    return "sprinkler.png"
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

  onOpenChanged() {
    super.onOpenChanged()

    if (this.isOpen) {
      this.startSpray()
    } else {
      this.stopSpray()
    }
  }

  startSpray() {
    if (this.sprayTimer || this.isEquipDisplay) return

    this.sprayTimer = setInterval(() => {
      if (document.hidden) return
      this.addWaterPuff()
      this.addWaterPuff()
    }, PUFF_INTERVAL)
  }

  stopSpray() {
    clearInterval(this.sprayTimer)
    this.sprayTimer = null
  }

  // how far water can travel in a direction before it meets a wall or door
  getSprayReach(angle) {
    const lightManager = this.getContainer().lightManager
    if (!lightManager) return SPRAY_RANGE

    for (let distance = 8; distance < SPRAY_RANGE; distance += 8) {
      const row = Math.floor((this.getY() + Math.sin(angle) * distance) / Constants.tileSize)
      const col = Math.floor((this.getX() + Math.cos(angle) * distance) / Constants.tileSize)
      const tile = !lightManager.isOutOfBounds(row, col) && lightManager.getLightTile(row, col)
      if (tile && tile.entity && tile.entity.isLightBlocker()) return distance
    }

    return SPRAY_RANGE
  }

  // a cloud that drifts out, grows and fades, like a flamethrower's flame
  addWaterPuff() {
    const angle = Math.random() * Math.PI * 2
    const endWidth = 48 + Math.random() * 32
    const reach = Math.max(0, this.getSprayReach(angle) - endWidth / 3)
    const distance = reach * (0.3 + Math.random() * 0.7)
    const x = this.getX()
    const y = this.getY()
    const container = this.game.sector.spriteLayers["projectiles"]

    const puff = new PIXI.Sprite(PIXI.utils.TextureCache["white_gas.png"])
    puff.anchor.set(0.5)
    puff.position.set(x, y)
    puff.width = puff.height = 16
    puff.alpha = 0.8
    puff.tint = ClientHelper.getRandomColorInRange("#0a5cd8", "#3d9bff", Math.random(), { shouldReturnInteger: true })
    container.addChild(puff)

    const progress = { value: 0 }
    new TWEEN.Tween(progress)
      .to({ value: 1 }, 800)
      .easing(TWEEN.Easing.Quadratic.Out)
      .onUpdate(() => {
        puff.position.set(x + Math.cos(angle) * distance * progress.value,
                          y + Math.sin(angle) * distance * progress.value)
        puff.width = puff.height = 16 + (endWidth - 16) * progress.value
        puff.alpha = 0.8 * (1 - progress.value)
      })
      .onComplete(() => {
        container.removeChild(puff)
      })
      .start()
  }

  remove() {
    this.stopSpray()
    super.remove()
  }
}

module.exports = Sprinkler
