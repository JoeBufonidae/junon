const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

// sprays fire within this many pixels (6 tiles)
const SPRAY_RANGE = 192

class Sprinkler extends BaseBuilding {

  onConstructionFinished() {
    super.onConstructionFinished()
    this.sources = {}
    this.sector.sprinklers = this.sector.sprinklers || {}
    this.sector.sprinklers[this.id] = this
    this.container.addProcessor(this)
    this.setOpen(false)
  }

  unregister() {
    super.unregister()
    if (this.sector.sprinklers) delete this.sector.sprinklers[this.id]
    this.container.removeProcessor(this)
  }

  // floor tiles know their room; bare ground (asteroid rooms) has to be looked up
  getRoom() {
    const tile = this.sector.platformMap.get(this.getRow(), this.getCol())
    return (tile && tile.room) || this.sector.getRoom(this.getRow(), this.getCol())
  }

  turnOn(sourceId) {
    this.sources[sourceId] = true
  }

  turnOff(sourceId) {
    delete this.sources[sourceId]
  }

  executeTurn() {
    if (this.game.timestamp % Constants.physicsTimeStep !== 0) return
    const isOn = Object.keys(this.sources).length > 0
    this.setOpen(isOn && this.hasWater()) // "open" is what makes the client draw the spray
    if (!isOn) return

    const room = this.getRoom()
    if (!room) return
    const fires = Object.values(this.sector.flames).filter((flame) => {
      return flame.isOnFire() &&
             Math.hypot(flame.getX() - this.getX(), flame.getY() - this.getY()) <= SPRAY_RANGE &&
             (this.sector.getRoomsOfEntity(flame).includes(room) || room.hasTile({ row: flame.getRow(), col: flame.getCol() }))
    })
    if (fires.length === 0) return

    if (!this.drawWater()) return

    fires.forEach((flame) => flame.reduceFire()) // one level at a time, like the extinguisher
  }

  setOpen(isOpen) {
    if (this.isOpen !== isOpen) {
      this.isOpen = isOpen
      this.onOpenStateChanged()
    }
  }

  hasWater() {
    const amount = this.getResourceConsumption("liquid")
    if (this.getResourceStored("liquid") >= amount) return true

    const network = this.getLiquidNetwork()
    return !!network && network.getTotalResourceStored() >= amount
  }

  // own tank first, then whatever is stored elsewhere on the pipes
  drawWater() {
    const amount = this.getResourceConsumption("liquid")
    if (this.getResourceStored("liquid") >= amount) return this.consumeResource("liquid", amount) > 0

    const network = this.getLiquidNetwork()
    return !!network && network.consumeResource(this) > 0
  }

  getConstantsTable() {
    return "Buildings.Sprinkler"
  }

  getType() {
    return Protocol.definition().BuildingType.Sprinkler
  }
}

module.exports = Sprinkler
