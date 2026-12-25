const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class OxygenAnalyzer extends BaseBuilding {

  onConstructionFinished() {
    super.onConstructionFinished()
    this.container.addProcessor(this)
  }

  unregister() {
    super.unregister()
    this.container.removeProcessor(this)
  }

  executeTurn() {
    if (this.game.timestamp % Constants.physicsTimeStep !== 0) return

    const content = JSON.stringify(this.getReport())
    if (this.content !== content) {
      this.content = content
      this.onStateChanged("content")
    }
  }

  getReport() {
    if (!this.hasMetPowerRequirement()) return { powered: false }

    const network = this.oxygenNetwork
    const producers = network ? Object.values(network.producers).map((hit) => hit.entity) : []
    const storages = network ? Object.values(network.storages).map((hit) => hit.entity) : []
    if (producers.length === 0 && storages.length === 0) return { connected: false }

    const working = producers.filter((generator) => {
      const water = generator.getLiquidNetwork()
      return water && water.hasEnoughStored()
    })

    // skip rooms that were rebuilt: things can still point at the old one
    const rooms = network.getConnectedRooms().filter((room) => room.roomManager.rooms[room.id] === room)
    const airedRooms = rooms.filter((room) => room.isOxygenated)

    let breathing = 0
    this.game.forEachPlayer((player) => {
      const armor = player.getArmorEquip()
      if (airedRooms.includes(player.getRoom()) && !(armor && armor.hasOxygen())) breathing++
    })

    const crops = rooms.reduce((sum, room) => sum + room.getCrops().length, 0)
    const cropUse = airedRooms.reduce((sum, room) => sum + room.getCropOxygenUse(), 0)

    // suit stations draw from touching pipes or tanks without being network members
    const stations = Object.values(this.sector.structures || {}).filter((building) => {
      return typeof building.getConnectedOxygenNetworks === "function" && building.getConnectedOxygenNetworks().includes(network)
    })
    const suitUse = stations.reduce((sum, station) => {
      const item = station.get(0)
      if (!station.isOxygenItem(item)) return sum
      const settings = station.getRefillSettings()
      const wanted = Math.min(settings.oxygenPerInterval, item.instance.getUnfilledOxygen())
      return sum + Math.ceil(Math.max(0, wanted) * (settings.ratio || 1))
    }, 0)

    return {
      connected: true,
      generators: producers.length,
      working: working.length,
      tanks: storages.filter((storage) => !producers.includes(storage)).length,
      stored: storages.reduce((sum, storage) => sum + storage.getResourceStored("oxygen"), 0),
      capacity: storages.reduce((sum, storage) => sum + (storage.getConstants().stats.oxygenCapacity || 0), 0),
      production: working.reduce((sum, generator) => sum + generator.getResourceProduction("oxygen"), 0),
      roomUse: airedRooms.reduce((sum, room) => sum + Math.ceil(room.getFloorTileCount() / 100), 0),
      breathing: breathing,
      rooms: rooms.length,
      airedRooms: airedRooms.length,
      tiles: rooms.reduce((sum, room) => sum + room.getFloorTileCount(), 0),
      crops: crops,
      cropUse: cropUse,
      stations: stations.length,
      suitUse: suitUse
    }
  }

  getConstantsTable() {
    return "Buildings.OxygenAnalyzer"
  }

  getType() {
    return Protocol.definition().BuildingType.OxygenAnalyzer
  }

}

module.exports = OxygenAnalyzer
