const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

// sprays fire within this many pixels (6 tiles)
const SPRAY_RANGE = 192
const MANUAL_RUN_SECONDS = 5
const SECONDS_TO_WATER_CROPS = 5 // of unbroken spraying, by hand or from an alarm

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

  // pressing E runs it by hand
  interact(user) {
    if (!user.isPlayer()) return
    if (this.manualSecondsLeft !== undefined) return // already running
    if (!this.hasWater()) return user.showError("Sprinkler needs water")

    this.manualSecondsLeft = MANUAL_RUN_SECONDS
    this.setOpen(true)
  }

  executeTurn() {
    if (this.game.timestamp % Constants.physicsTimeStep !== 0) return

    // the turn after the last second of a manual run
    if (this.manualSecondsLeft === 0) this.manualSecondsLeft = undefined
    if (this.sprayedSeconds >= SECONDS_TO_WATER_CROPS) {
      this.sprayedSeconds = 0
      this.waterCrops()
    }

    const isAlarmed = Object.keys(this.sources).length > 0
    const isManual = this.manualSecondsLeft > 0

    // spraying uses water whether or not there is a fire to put out
    const hasSprayed = (isAlarmed || isManual) && this.drawWater()
    this.sprayedSeconds = hasSprayed ? (this.sprayedSeconds || 0) + 1 : 0
    if (isManual) {
      this.manualSecondsLeft = hasSprayed ? this.manualSecondsLeft - 1 : undefined // ran dry
    }
    if (hasSprayed) {
      this.getFiresInReach().forEach((flame) => flame.reduceFire()) // one level at a time, like the extinguisher
    }

    // "open" is what makes the client draw the spray
    this.setOpen(hasSprayed)
  }

  // within reach, and in the same room if the sprinkler is in one
  isInReach(entity, room) {
    if (Math.hypot(entity.getX() - this.getX(), entity.getY() - this.getY()) > SPRAY_RANGE) return false
    if (!room) return true

    return this.sector.getRoomsOfEntity(entity).includes(room) ||
           room.hasTile({ row: entity.getRow(), col: entity.getCol() })
  }

  getFiresInReach() {
    const room = this.getRoom()
    return Object.values(this.sector.flames).filter((flame) => flame.isOnFire() && this.isInReach(flame, room))
  }

  waterCrops() {
    const room = this.getRoom()
    Object.values(this.sector.crops)
      .filter((crop) => !crop.isHarvestable && this.isInReach(crop, room))
      .forEach((crop) => crop.water())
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
