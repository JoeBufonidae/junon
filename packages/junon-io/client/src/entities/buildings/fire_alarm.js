const AirAlarm = require("./air_alarm")
const Protocol = require("./../../../../common/util/protocol")

class FireAlarm extends AirAlarm {

  getType() {
    return Protocol.definition().BuildingType.FireAlarm
  }

  getConstantsTable() {
    return "Buildings.FireAlarm"
  }

  getAlertTint() {
    return 0xeb2215 // red
  }

  getBuildingSprite() {
    const sprite = super.getBuildingSprite()
    this.baseSprite.tint = 0xff8c42
    return sprite
  }
}

module.exports = FireAlarm
