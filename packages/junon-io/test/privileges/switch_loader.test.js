const Privileges = require("junon-common/privileges")
const Loader = require("junon-common/privilege_switch_loader")

const OWNER_UID = "5t1H4HSXgGRzCw0isgiwxBf2cXn2"

function fakeModel(rows) {
  return { findAll: jest.fn().mockResolvedValue(rows) }
}

function failingModel() {
  return { findAll: jest.fn().mockRejectedValue(new Error("Table 'privilege_switches' doesn't exist")) }
}

async function flush() {
  for (let i = 0; i < 6; i++) await Promise.resolve()
}

beforeEach(() => {
  Loader.resetFailureState()
  Privileges.loadSwitches([])
})

afterEach(() => {
  jest.useRealTimers()
  Privileges.loadSwitches([])
})

describe("refreshSwitches", () => {
  test("loads OFF switches from the database rows", async () => {
    const model = fakeModel([{ uid: OWNER_UID, power: "ignoreBans", enabled: false }])
    expect(await Loader.refreshSwitches(model, jest.fn())).toBe(true)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreKicks")).toBe(true)
  })

  test("a failed read keeps the switches that were loaded and returns false", async () => {
    await Loader.refreshSwitches(fakeModel([{ uid: OWNER_UID, power: "ignoreBans", enabled: false }]), jest.fn())
    const log = jest.fn()
    expect(await Loader.refreshSwitches(failingModel(), log)).toBe(false)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
    expect(log).toHaveBeenCalledTimes(1)
  })

  test("with nothing loaded yet, a failed read leaves everything ON", async () => {
    expect(await Loader.refreshSwitches(failingModel(), jest.fn())).toBe(false)
    for (const power of Privileges.POWERS) {
      expect(Privileges.isPowerActive(OWNER_UID, power)).toBe(true)
    }
  })

  test("repeated failures are logged only once", async () => {
    const log = jest.fn()
    await Loader.refreshSwitches(failingModel(), log)
    await Loader.refreshSwitches(failingModel(), log)
    await Loader.refreshSwitches(failingModel(), log)
    expect(log).toHaveBeenCalledTimes(1)
  })

  test("after a success, the next failure is logged again", async () => {
    const log = jest.fn()
    await Loader.refreshSwitches(failingModel(), log)
    await Loader.refreshSwitches(fakeModel([]), log)
    await Loader.refreshSwitches(failingModel(), log)
    expect(log).toHaveBeenCalledTimes(2)
  })
})

describe("startRefreshing", () => {
  test("loads once straight away and again after each interval, until stopped", async () => {
    jest.useFakeTimers()
    const model = fakeModel([])
    const handle = await Loader.startRefreshing(model, 30000, jest.fn())
    expect(model.findAll).toHaveBeenCalledTimes(1)

    model.findAll.mockResolvedValue([{ uid: OWNER_UID, power: "ignoreMutes", enabled: false }])
    jest.advanceTimersByTime(30000)
    await flush()
    expect(model.findAll).toHaveBeenCalledTimes(2)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreMutes")).toBe(false)

    handle.stop()
    jest.advanceTimersByTime(90000)
    await flush()
    expect(model.findAll).toHaveBeenCalledTimes(2)
  })
})
