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
  test("a privileged account sees its three ignore switches, all ON by default", () => {
    expect(Service.listOwn(OWNER_UID)).toEqual({ ignoreMutes: true, ignoreKicks: true, ignoreBans: true })
  })

  test("it shows a switch that is OFF", () => {
    Privileges.setSwitch(OWNER_UID, "ignoreKicks", false)
    expect(Service.listOwn(OWNER_UID)).toEqual({ ignoreMutes: true, ignoreKicks: false, ignoreBans: true })
    expect(Service.listOwn(DEV_UID).ignoreKicks).toBe(true)
  })

  test("accounts that are not privileged, and odd inputs, get nothing", () => {
    for (const uid of ["someone", "", undefined, null, 5, {}, "__proto__"]) {
      expect(Service.listOwn(uid)).toBe(null)
    }
  })
})

describe("changeOwn", () => {
  test("turning a switch OFF saves a row, then changes the memory", async () => {
    const model = fakeModel()
    const result = await Service.changeOwn(OWNER_UID, "ignoreBans", false, model)
    expect(result).toEqual({ success: { power: "ignoreBans", enabled: false } })
    expect(model.upsert).toHaveBeenCalledWith({ uid: OWNER_UID, power: "ignoreBans", enabled: false })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
  })

  test("turning a switch back ON deletes its row, then changes the memory", async () => {
    const model = fakeModel()
    await Service.changeOwn(OWNER_UID, "ignoreMutes", false, model)
    const result = await Service.changeOwn(OWNER_UID, "ignoreMutes", true, model)
    expect(result).toEqual({ success: { power: "ignoreMutes", enabled: true } })
    expect(model.destroy).toHaveBeenCalledWith({ where: { uid: OWNER_UID, power: "ignoreMutes" } })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreMutes")).toBe(true)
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
    const result = await Service.changeOwn(OWNER_UID, "ignoreBans", false, model, log)
    expect(result).toEqual({ error: "Could not save the change." })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(true)
    expect(log).toHaveBeenCalledTimes(1)
  })

  test("if deleting fails the memory is NOT changed either", async () => {
    const model = fakeModel()
    await Service.changeOwn(OWNER_UID, "ignoreKicks", false, model)
    model.destroy.mockRejectedValue(new Error("db down"))
    const result = await Service.changeOwn(OWNER_UID, "ignoreKicks", true, model, jest.fn())
    expect(result).toEqual({ error: "Could not save the change." })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreKicks")).toBe(false)
  })

  test("changing your own switch never touches another account", async () => {
    await Service.changeOwn(OWNER_UID, "ignoreBans", false, fakeModel())
    expect(Privileges.isPowerActive(DEV_UID, "ignoreBans")).toBe(true)
    expect(Service.listOwn(DEV_UID)).toEqual({ ignoreMutes: true, ignoreKicks: true, ignoreBans: true })
  })

  test("the list of changeable powers cannot be edited by other code", () => {
    expect(Object.isFrozen(Service.TOGGLEABLE_POWERS)).toBe(true)
    expect(Service.TOGGLEABLE_POWERS).toEqual(["ignoreMutes", "ignoreKicks", "ignoreBans"])
  })
})
