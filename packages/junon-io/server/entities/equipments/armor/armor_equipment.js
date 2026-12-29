const BaseEquipment = require("./../base_equipment")
const Protocol = require('../../../../common/util/protocol')
const Constants = require('../../../../common/constants.json')

class ArmorEquipment extends BaseEquipment {
  applyVelocity(player, velocity) {
    player.body.velocity = velocity // by default, set immediately
  }

  reduceDamage(amount, sourceEntity) {
    // elemental damage ignores defense and wears the armor down in full
    if (sourceEntity && sourceEntity.hasCategory("elemental")) {
      this.wearDown(amount)
      return amount
    }

    let newAmount = amount - this.getDefense()
    if (newAmount < 0) newAmount = 0

    this.wearDown(newAmount)

    return newAmount
  }

  // armor loses durability equal to the damage it lets through (see usageCapacity in constants.json)
  wearDown(amount) {
    if (!(amount > 0)) return
    if (!this.isBreakable()) return
    this.setUsage(this.usage - amount)
  }

  // a value set with /stat for this one suit, else for every suit of this type, else undefined
  getCustomStat(key) {
    const sector = this.sector
    if (!sector) return undefined

    const own = this.item && sector.entityCustomStats && sector.entityCustomStats[this.item.id]
    if (own && own.hasOwnProperty(key)) return own[key]

    const forType = sector.itemCustomStats && sector.itemCustomStats[this.getType()]
    if (forType && forType.hasOwnProperty(key)) return forType[key]

    return undefined
  }

  getDefense() {
    const custom = this.getCustomStat("defense")
    return custom !== undefined ? custom : (this.getStats().defense || 0)
  }

  getEquipDelaySeconds() {
    const custom = this.getCustomStat("equipTime")
    return custom !== undefined ? custom : this.getConstants().equipDelaySeconds
  }

  // key is "walkStaminaFloor" or "walkStaminaAsteroid"
  getWalkStaminaLimit(key) {
    const custom = this.getCustomStat(key)
    if (custom !== undefined) return custom

    const value = this.getConstants()[key]
    return value !== undefined ? value : Constants.Player[key]
  }

  // walking speed of the wearer in /speed units, undefined when the suit does not change it
  getWearerSpeed() {
    return this.getCustomStat("speed")
  }

  use(player, targetEntity, options = {}) {
    return true
  }

  getDampingFactor() {
    return 0.8 // by default
  }

  hasOxygen() {
    return this.getMaxOxygen() > 0
  }

  isArmor() {
    return true
  }

  getRole() {
    return Protocol.definition().EquipmentRole.Armor
  }

  getDefaultImmunity() {
    return []
  }

  getImmunity() {
    const custom = this.getCustomStat("immunity")
    if (custom === undefined) return this.getDefaultImmunity()

    return custom === "none" ? [] : custom.split(",")
  }

  // a suit that only got its tank from /stat has no saved amount yet, so it starts full
  getOxygen() {
    if (typeof this.oxygen !== "number") return this.getMaxOxygen()
    return Math.min(this.oxygen, this.getMaxOxygen())
  }

  // saved with the item as oxygen + 1, so that 0 can mean "not saved" (old saves get a full tank)
  // kept as a real property (not a computed one) because the save writer only writes properties the object itself holds
  syncOxygenForSave() {
    this.oxygenPlusOne = typeof this.oxygen === "number" ? this.oxygen + 1 : 0
  }

  setOxygen(oxygen, player) {
    let prevOxygen = this.oxygen
    if (oxygen > this.getMaxOxygen()) {
      this.oxygen = this.getMaxOxygen()
    } else if (oxygen < 0) {
      this.oxygen = 0
    } else {
      this.oxygen = oxygen
    }

    this.syncOxygenForSave()

    if (prevOxygen !== this.oxygen) {
      this.onOxygenChanged(oxygen, player)
    }
  }

  getUnfilledOxygen() {
    return this.getMaxOxygen() - this.getOxygen()
  }

  onOxygenChanged(oxygen, user) {
    if (!user) return
    if (!user.isPlayer()) return

    let player = user

    // client instances equipments using the item id..
    let data = {
      entityId: this.item.getId(),
      oxygen: oxygen
    }

    this.getSocketUtil().emit(player.getSocket(), "UpdateStats", data)
  }

  getMaxOxygen() {
    const custom = this.getCustomStat("oxygen")
    return custom !== undefined ? custom : (this.getStats().oxygen || 0)
  }

  onEquipmentConstructed() {
    if (this.getStats().oxygen) {
      this.oxygen = this.getMaxOxygen()
    }
    this.syncOxygenForSave()
  }

  onStorageChanged(storage) {
    if (storage.isInventory()) {
      if (storage.user && storage.user.isPlayer()) {
        // this is so that client would immediaely see oxygen change in bar..
        storage.user.forceOxygenConsumption()
      }
    } else {
      // equipped to building
      if (this.owner && !this.owner.isSector()) {
        this.owner.onOxygenChanged()
      }
    }
  }

  increaseOxygen(amount) {
    this.setOxygen(this.getOxygen() + amount, this.getOwner())
  }

  applyVelocity(player, velocity) {
    if (player.isDirectionKeysHeld()) {
      player.accelerate(velocity)
    }
  }
}

module.exports = ArmorEquipment
