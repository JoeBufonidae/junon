const BaseEquipment = require("./../base_equipment")
const Protocol = require('../../../../common/util/protocol')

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

  getDefense() {
    return this.getStats().defense || 0
  }

  use(player, targetEntity, options = {}) {
    return true
  }

  getDampingFactor() {
    return 0.8 // by default
  }

  hasOxygen() {
    return false
  }

  isArmor() {
    return true
  }

  getRole() {
    return Protocol.definition().EquipmentRole.Armor
  }

  getImmunity() {
    return []
  }

  getOxygen() {
    return this.oxygen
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
    return this.getMaxOxygen() - this.oxygen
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
    return this.getConstants().stats.oxygen
  }

  onEquipmentConstructed() {
    this.oxygen = this.getMaxOxygen()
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
