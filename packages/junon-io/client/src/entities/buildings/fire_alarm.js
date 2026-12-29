const AirAlarm = require("./air_alarm")
const Protocol = require("./../../../../common/util/protocol")

class FireAlarm extends AirAlarm {

  getType() {
    return Protocol.definition().BuildingType.FireAlarm
  }

  getConstantsTable() {
    return "Buildings.FireAlarm"
  }

  getSpritePath() {
    return "fire_alarm.png"
  }

  getAlertTint() {
    return 0xeb2215 // red
  }

  getBuildingSprite() {
    const sprite = new PIXI.Container()

    this.baseSprite = new PIXI.Sprite(PIXI.utils.TextureCache["fire_alarm.png"])
    this.baseSprite.anchor.set(0.5)

    // the small light sits over the green square drawn on the alarm
    this.lcdSprite = new PIXI.Sprite(PIXI.utils.TextureCache["fire_alarm_light.png"])
    this.lcdSprite.anchor.set(0.5)
    this.lcdSprite.position.x = 8
    this.lcdSprite.tint = this.isOpen ? this.getAlertTint() : 0x07b24c // green

    // buildings are drawn turned a quarter left by default, so turn the picture back
    const picture = new PIXI.Container()
    picture.rotation = Math.PI / 2
    picture.addChild(this.baseSprite)
    picture.addChild(this.lcdSprite)
    sprite.addChild(picture)

    return sprite
  }

}

module.exports = FireAlarm
