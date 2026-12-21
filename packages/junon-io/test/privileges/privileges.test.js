const Privileges = require("junon-common/privileges")

const OWNER_UID = "5t1H4HSXgGRzCw0isgiwxBf2cXn2"
const DEV_UID = "jEleFj7LAVhfv8FwLEKejEj6ESx2"

describe("privileges", () => {
  test("the power names are exactly the agreed list", () => {
    expect(Privileges.POWERS).toEqual([
      "banWorld", "globalBan", "giveBadge", "viewBanList",
      "ignoreMutes", "ignoreKicks", "ignoreBans", "largeWorlds", "joinLockedWorld", "deleteWorld"
    ])
  })

  test("the power list cannot be changed by other code", () => {
    expect(Object.isFrozen(Privileges.POWERS)).toBe(true)
  })

  test("the owner account has every power", () => {
    expect(Privileges.isPrivileged(OWNER_UID)).toBe(true)
    for (const power of Privileges.POWERS) {
      expect(Privileges.hasPower(OWNER_UID, power)).toBe(true)
    }
  })

  test("the old owner has every power except deleting worlds", () => {
    expect(Privileges.isPrivileged(DEV_UID)).toBe(true)
    for (const power of Privileges.POWERS) {
      expect(Privileges.hasPower(DEV_UID, power)).toBe(power !== "deleteWorld")
    }
  })

  test("unknown accounts have no powers", () => {
    expect(Privileges.isPrivileged("someone-else")).toBe(false)
    expect(Privileges.hasPower("someone-else", "banWorld")).toBe(false)
    expect(Privileges.getPowers("someone-else")).toEqual([])
  })

  test("missing or odd uids are never privileged", () => {
    for (const uid of [undefined, null, "", 0, 123, {}, [], true, OWNER_UID + " "]) {
      expect(Privileges.isPrivileged(uid)).toBe(false)
      expect(Privileges.hasPower(uid, "banWorld")).toBe(false)
    }
  })

  test("unknown or odd power names are refused", () => {
    for (const power of [undefined, null, "", "nope", 5, {}, "BANWORLD"]) {
      expect(Privileges.hasPower(OWNER_UID, power)).toBe(false)
    }
  })

  test("object-prototype names do not count as accounts or powers", () => {
    for (const name of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(Privileges.isPrivileged(name)).toBe(false)
      expect(Privileges.hasPower(OWNER_UID, name)).toBe(false)
    }
  })

  test("getPowers returns a copy, so changing it does not change the list", () => {
    const powers = Privileges.getPowers(OWNER_UID)
    powers.length = 0
    expect(Privileges.hasPower(OWNER_UID, "banWorld")).toBe(true)
    expect(Privileges.getPowers(OWNER_UID).length).toBe(Privileges.POWERS.length)
  })
})
