const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class FireAlarm extends BaseBuilding {

  onConstructionFinished() {
    super.onConstructionFinished()
    if (!this.sector.alarmBuildings) this.sector.alarmBuildings = new Set()
    this.sector.alarmBuildings.add(this)
    this.container.addProcessor(this)
    this.setOpen(false)
  }

  getAlertLevel() {
    return this.isOpen ? 2 : 0
  }

  getAlertRoom() {
    return this.getRoom()
  }

  unregister() {
    if (this.sector.alarmBuildings) this.sector.alarmBuildings.delete(this)
    this.setSprinklers(false)
    super.unregister()
    this.container.removeProcessor(this)
  }

  // floor tiles know their room; bare ground (asteroid rooms) has to be looked up
  getRoom() {
    const tile = this.sector.platformMap.get(this.getRow(), this.getCol())
    return (tile && tile.room) || this.sector.getRoom(this.getRow(), this.getCol())
  }

  // The only place that decides which sprinklers this alarm controls.
  // Room based for now; data wires would replace just this method.
  getLinkedSprinklers() {
    const room = this.getRoom()
    if (!room) return []
    return Object.values(this.sector.sprinklers || {}).filter((sprinkler) => sprinkler.getRoom() === room)
  }

  setSprinklers(isOn) {
    // turn off everything previously turned on, even if the links changed since
    (this.activeSprinklers || []).forEach((sprinkler) => sprinkler.turnOff(this.id))
    this.activeSprinklers = isOn ? this.getLinkedSprinklers() : []
    this.activeSprinklers.forEach((sprinkler) => sprinkler.turnOn(this.id))
  }

  executeTurn() {
    if (this.game.timestamp % Constants.physicsTimeStep !== 0) return

    const room = this.getRoom()
    const isAlarming = this.hasMetPowerRequirement() &&
      Object.values(this.sector.flames).some((flame) => flame.isOnFire() && (room ? (this.sector.getRoomsOfEntity(flame).includes(room) || room.hasTile({ row: flame.getRow(), col: flame.getCol() }))
        : Math.max(Math.abs(flame.getRow() - this.getRow()), Math.abs(flame.getCol() - this.getCol())) <= 8))

    this.setOpen(isAlarming)
    this.setSprinklers(isAlarming)
  }

  setOpen(isOpen) {
    if (this.isOpen !== isOpen) {
      this.isOpen = isOpen
      this.onOpenStateChanged()
    }
  }

  getConstantsTable() {
    return "Buildings.FireAlarm"
  }

  getType() {
    return Protocol.definition().BuildingType.FireAlarm
  }
}

module.exports = FireAlarm
