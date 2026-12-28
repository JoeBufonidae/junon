const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class AirAlarm extends BaseBuilding {

  onConstructionFinished() {
    this.builtAt = this.game.timestamp // before super, which can already check the air
    super.onConstructionFinished()
    if (!this.sector.alarmBuildings) this.sector.alarmBuildings = new Set()
    this.sector.alarmBuildings.add(this)

    this.checkAir()
  }

  onNetworkAssignmentChanged(networkName) {
    if (networkName === "room") {
      if (this.room) {
        this.room.checkOxygenLevels()
        this.checkAir()
      }
    }
  }

  onRoomOxygenatedChanged() {
    this.checkAir()
  }

  checkAir() {
    // while a world is loading, rooms have no air until their oxygen is hooked
    // back up, so stay off (light and warning) for the first few seconds
    const isSettling = this.builtAt === undefined ||
      this.game.timestamp - this.builtAt < Constants.physicsTimeStep * 3
    if (isSettling) {
      this.setOpen(false)
      return
    }

    if (!this.room) {
      this.setOpen(true)
      return
    }

    if (!this.room.isOxygenated) {
      this.setOpen(true)
    } else {
      this.setOpen(false)
    }
  }

  setOpen(isOpen) {
    if (this.isOpen !== isOpen) {
      this.isOpen = isOpen
      this.onOpenStateChanged()
    }
  }

  getAlertLevel() {
    this.checkAir() // don't rely on an old reading
    return this.isOpen ? 1 : 0
  }

  getAlertRoom() {
    return this.room
  }

  unregister() {
    if (this.sector.alarmBuildings) this.sector.alarmBuildings.delete(this)
    super.unregister()
    this.container.removeProcessor(this)
  }

  getConstantsTable() {
    return "Buildings.AirAlarm"
  }

  getType() {
    return Protocol.definition().BuildingType.AirAlarm
  }

}

module.exports = AirAlarm

