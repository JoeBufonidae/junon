global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

const Privileges = require("junon-common/privileges")
const Service = require("junon-common/privilege_switch_service")
const Owner = require("../../server/commands/owner")

const OWNER_UID = "5t1H4HSXgGRzCw0isgiwxBf2cXn2"
const DEV_UID = "jEleFj7LAVhfv8FwLEKejEj6ESx2"

const realChangeOwn = Service.changeOwn
let model

function makeCaller(overrides) {
  return Object.assign({
    uid: OWNER_UID,
    isPlayer: () => true,
    isGameDev: () => true,
    showChatSuccess: jest.fn(),
    showChatError: jest.fn()
  }, overrides)
}

function makeCommand() {
  return new Owner({ sector: {} })
}

beforeEach(() => {
  model = {
    upsert: jest.fn().mockResolvedValue([{}, true]),
    destroy: jest.fn().mockResolvedValue(1)
  }
  jest.spyOn(Service, "changeOwn").mockImplementation((uid, power, enabled, m, log) => realChangeOwn(uid, power, enabled, model, log))
})

afterEach(() => {
  jest.restoreAllMocks()
  Privileges.loadSwitches([])
})

describe("/owner", () => {
  test("only a game dev player can run it", () => {
    const command = makeCommand()
    expect(command.canExecute(makeCaller())).toBe(true)
    expect(command.canExecute(makeCaller({ isGameDev: () => false }))).toBe(false)
    expect(command.canExecute(makeCaller({ isPlayer: () => false }))).toBe(false)
    expect(command.canExecute(makeCaller({ isGameDev: undefined }))).toBe(false)
    expect(command.canExecute(undefined)).toBe(false)
  })

  test("with no arguments it shows the three switches", async () => {
    const caller = makeCaller()
    await makeCommand().perform(caller, [])
    expect(caller.showChatSuccess).toHaveBeenCalledWith("protection - mutes: OFF, kicks: OFF, bans: OFF")
  })

  test("/owner bans on saves the switch and says ON", async () => {
    const caller = makeCaller()
    await makeCommand().perform(caller, ["bans", "on"])
    expect(model.upsert).toHaveBeenCalledWith({ uid: OWNER_UID, power: "ignoreBans", enabled: true })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(true)
    expect(caller.showChatSuccess).toHaveBeenCalledWith("protection bans: ON")

    await makeCommand().perform(caller, [])
    expect(caller.showChatSuccess).toHaveBeenLastCalledWith("protection - mutes: OFF, kicks: OFF, bans: ON")
  })

  test("/owner bans off turns it back off", async () => {
    const caller = makeCaller()
    await makeCommand().perform(caller, ["bans", "on"])
    await makeCommand().perform(caller, ["bans", "off"])
    expect(model.destroy).toHaveBeenCalledWith({ where: { uid: OWNER_UID, power: "ignoreBans" } })
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
    expect(caller.showChatSuccess).toHaveBeenLastCalledWith("protection bans: OFF")
  })

  test("an unknown word shows the usage and saves nothing", async () => {
    const caller = makeCaller()
    for (const word of ["badges", "ignoreBans", "__proto__", "constructor", "toString"]) {
      await makeCommand().perform(caller, [word, "off"])
    }
    expect(model.upsert).not.toHaveBeenCalled()
    expect(caller.showChatError).not.toHaveBeenCalled()
    expect(caller.showChatSuccess).toHaveBeenCalled()
    expect(Privileges.getSwitches()).toEqual({})
  })

  test("a state other than on or off shows the usage and saves nothing", async () => {
    const caller = makeCaller()
    for (const state of [undefined, "true", "OFF", "0", ""]) {
      await makeCommand().perform(caller, ["mutes", state])
    }
    expect(model.upsert).not.toHaveBeenCalled()
    expect(model.destroy).not.toHaveBeenCalled()
    expect(Privileges.getSwitches()).toEqual({})
  })

  test("if saving fails the switch is NOT changed and the dev sees an error", async () => {
    model.upsert.mockRejectedValue(new Error("Table 'privilege_switches' doesn't exist"))
    const caller = makeCaller()
    await makeCommand().perform(caller, ["kicks", "on"])
    expect(caller.showChatError).toHaveBeenCalledWith("Could not save the change.")
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreKicks")).toBe(false)
  })

  test("it only ever changes the caller's own account", async () => {
    const caller = makeCaller()
    await makeCommand().perform(caller, ["mutes", "on"])
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreMutes")).toBe(true)
    expect(Privileges.isPowerActive(DEV_UID, "ignoreMutes")).toBe(false)
  })

  test("an account that is not privileged is refused even if the dev check passed", async () => {
    const caller = makeCaller({ uid: "someone-else" })
    await makeCommand().perform(caller, ["bans", "off"])
    expect(caller.showChatError).toHaveBeenCalledWith("Invalid credentials.")
    expect(model.upsert).not.toHaveBeenCalled()
    await makeCommand().perform(caller, [])
    expect(caller.showChatError).toHaveBeenCalledWith("permission denied")
  })
})
