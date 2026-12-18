const LandMob = require('./land_mob')
const Constants = require("./../../../../common/constants.json")
const Protocol = require("./../../../../common/util/protocol")

class Brood extends LandMob {

  animateEquipment() {
    let targetPosition = this.getMeleeTarget()
    this.attackTween = this.getMeleeChargeTween(targetPosition)
    this.attackTween.start()
  }

  renderDeadBody() {
    super.renderDeadBody()
    this.dizzySprite.width = 20
    this.dizzySprite.height = 10
  }

  // darker red with every level
  setLevel(level) {
    super.setLevel(level)
    this.updateLevelTint()
  }

  updateLevelTint() {
    const sprite = this.getTintableSprite && this.getTintableSprite()
    if (!sprite) return
    const level = this.level || 0
    const red = Math.round(255 * Math.max(0.45, 1 - level * 0.04))
    const other = Math.round(255 * Math.max(0.1, 1 - level * 0.12))
    sprite.tint = (red << 16) | (other << 8) | other
  }

  getSpritePath() {
    return "brood.png"
  }

  getConstantsTable() {
    return "Mobs.Brood"
  }

  getType() {
    return Protocol.definition().MobType.Brood
  }


}

module.exports = Brood
