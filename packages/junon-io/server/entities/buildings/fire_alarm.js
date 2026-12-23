const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class FireAlarm extends BaseBuilding {

  onConstructionFinished() {
    super.onConstructionFinished()
    this.container.addProcessor(this)
    this.setOpen(false)
  }

  unregister() {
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
    const isAlarming = !!room && this.hasMetPowerRequirement() &&
      Object.values(this.sector.flames).some((flame) => flame.isOnFire() && (this.sector.getRoomsOfEntity(flame).includes(room) || room.hasTile({ row: flame.getRow(), col: flame.getCol() })))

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
