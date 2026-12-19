const Privileges = require("junon-common/privileges")
const Service = require("junon-common/privilege_switch_service")

const OWNER_UID = "5t1H4HSXgGRzCw0isgiwxBf2cXn2"
const DEV_UID = "jEleFj7LAVhfv8FwLEKejEj6ESx2"

function fakeModel() {
  return {
    upsert: jest.fn().mockResolvedValue([{}, true]),
    destroy: jest.fn().mockResolvedValue(1)
  }
}

afterEach(() => {
  Privileges.loadSwitches([])
})

describe("listOwn", () => {
  test("a privileged account sees its three ignore switches, all OFF by default", () => {
    expect(Service.listOwn(OWNER_UID)).toEqual({ ignoreMutes: false, ignoreKicks: false, ignoreBans: false })
  })

  test("it shows a switch that is ON", () => {
    Privileges.setSwitch(OWNER_UID, "ignoreKicks", true)
    expect(Service.listOwn(OWNER_UID)).toEqual({ ignoreMutes: false, ignoreKicks: true, ignoreBans: false })
    expect(Service.listOwn(DEV_UID).ignoreKicks).toBe(false)
  })

  test("accounts that are not privileged, and odd inputs, get nothing", () => {
    for (const uid of ["someone", "", undefined, null, 5, {}, "__proto__"]) {
      expect(Service.listOwn(uid)).toBe(null)
    }
  })
})

describe("changeOwn", () => {
  test("turning a switch ON saves a row, then changes the memory", async () => {
    const model = fakeModel()
    const result = await Service.changeOwn(OWNER_UID, "ignoreBans", true, model)
    expect(result).toEqual({ success: { power: "ignoreBans", enabled: true } })
    expect(model.upsert).toHaveBeenCalledWith({ uid: OWNER_UID, power: "ignoreBans", enabled: true })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(true)
  })

  test("turning a switch back OFF deletes its row, then changes the memory", async () => {
    const model = fakeModel()
    await Service.changeOwn(OWNER_UID, "ignoreMutes", true, model)
    const result = await Service.changeOwn(OWNER_UID, "ignoreMutes", false, model)
    expect(result).toEqual({ success: { power: "ignoreMutes", enabled: false } })
    expect(model.destroy).toHaveBeenCalledWith({ where: { uid: OWNER_UID, power: "ignoreMutes" } })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreMutes")).toBe(false)
  })

  test("accounts that are not privileged are refused and nothing is saved", async () => {
    const model = fakeModel()
    for (const uid of ["someone", "", undefined, null, 5, "__proto__"]) {
      const result = await Service.changeOwn(uid, "ignoreBans", false, model)
      expect(result).toEqual({ error: "Invalid credentials." })
    }
    expect(model.upsert).not.toHaveBeenCalled()
    expect(model.destroy).not.toHaveBeenCalled()
  })

  test("only the three ignore powers can be changed", async () => {
    const model = fakeModel()
    for (const power of ["banWorld", "globalBan", "giveBadge", "largeWorlds", "nope", "", undefined, "__proto__", 5]) {
      const result = await Service.changeOwn(OWNER_UID, power, false, model)
      expect(result).toEqual({ error: "That switch cannot be changed." })
    }
    expect(model.upsert).not.toHaveBeenCalled()
    expect(Privileges.getSwitches()).toEqual({})
  })

  test("the value must be a real true or false", async () => {
    const model = fakeModel()
    for (const value of ["false", "true", 0, 1, null, undefined, {}]) {
      const result = await Service.changeOwn(OWNER_UID, "ignoreBans", value, model)
      expect(result).toEqual({ error: "Invalid value." })
    }
    expect(model.upsert).not.toHaveBeenCalled()
    expect(model.destroy).not.toHaveBeenCalled()
  })

  test("if saving fails the memory is NOT changed and the error is logged", async () => {
    const model = fakeModel()
    model.upsert.mockRejectedValue(new Error("Table 'privilege_switches' doesn't exist"))
    const log = jest.fn()
    const result = await Service.changeOwn(OWNER_UID, "ignoreBans", true, model, log)
    expect(result).toEqual({ error: "Could not save the change." })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
    expect(log).toHaveBeenCalledTimes(1)
  })

  test("if deleting fails the memory is NOT changed either", async () => {
    const model = fakeModel()
    await Service.changeOwn(OWNER_UID, "ignoreKicks", true, model)
    model.destroy.mockRejectedValue(new Error("db down"))
    const result = await Service.changeOwn(OWNER_UID, "ignoreKicks", false, model, jest.fn())
    expect(result).toEqual({ error: "Could not save the change." })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreKicks")).toBe(true)
  })

  test("changing your own switch never touches another account", async () => {
    await Service.changeOwn(OWNER_UID, "ignoreBans", true, fakeModel())
    expect(Privileges.isPowerActive(DEV_UID, "ignoreBans")).toBe(false)
    expect(Service.listOwn(DEV_UID)).toEqual({ ignoreMutes: false, ignoreKicks: false, ignoreBans: false })
  })

  test("the list of changeable powers cannot be edited by other code", () => {
    expect(Object.isFrozen(Service.TOGGLEABLE_POWERS)).toBe(true)
    expect(Service.TOGGLEABLE_POWERS).toEqual(["ignoreMutes", "ignoreKicks", "ignoreBans"])
  })
})
