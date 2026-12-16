const Privileges = require("junon-common/privileges")
const migration = require("junon-common/db/migrations/20261215220000-create-privilege-switches")

const OWNER_UID = "5t1H4HSXgGRzCw0isgiwxBf2cXn2"
const DEV_UID = "jEleFj7LAVhfv8FwLEKejEj6ESx2"

afterEach(() => {
  Privileges.loadSwitches([])
})

describe("switch store", () => {
  test("with nothing loaded every power is ON", () => {
    for (const power of Privileges.POWERS) {
      expect(Privileges.isPowerActive(OWNER_UID, power)).toBe(true)
    }
    expect(Privileges.getSwitches()).toEqual({})
  })

  test("turning one switch OFF affects only that power for that account", () => {
    expect(Privileges.setSwitch(OWNER_UID, "ignoreBans", false)).toBe(true)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreKicks")).toBe(true)
    expect(Privileges.isPowerActive(DEV_UID, "ignoreBans")).toBe(true)
  })

  test("turning a switch back ON clears it", () => {
    Privileges.setSwitch(OWNER_UID, "ignoreMutes", false)
    Privileges.setSwitch(OWNER_UID, "ignoreMutes", true)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreMutes")).toBe(true)
    expect(Privileges.getSwitches()).toEqual({})
  })

  test("unknown accounts, unknown powers and odd inputs are refused", () => {
    expect(Privileges.setSwitch("someone", "ignoreBans", false)).toBe(false)
    expect(Privileges.setSwitch(OWNER_UID, "nope", false)).toBe(false)
    expect(Privileges.setSwitch("__proto__", "ignoreBans", false)).toBe(false)
    expect(Privileges.setSwitch(undefined, undefined, false)).toBe(false)
    expect(Privileges.getSwitches()).toEqual({})
    expect(({}).ignoreBans).toBeUndefined()
  })

  test("loadSwitches replaces everything and keeps only valid OFF rows", () => {
    Privileges.setSwitch(DEV_UID, "ignoreKicks", false)
    Privileges.loadSwitches([
      { uid: OWNER_UID, power: "ignoreBans", enabled: false },
      { uid: OWNER_UID, power: "ignoreMutes", enabled: true },
      { uid: "someone", power: "ignoreBans", enabled: false },
      { uid: OWNER_UID, power: "nope", enabled: false },
      null,
      undefined
    ])
    expect(Privileges.getSwitches()).toEqual({ [OWNER_UID]: { ignoreBans: false } })
    expect(Privileges.isPowerActive(DEV_UID, "ignoreKicks")).toBe(true)
  })

  test("loadSwitches with something that is not a list clears everything", () => {
    Privileges.setSwitch(OWNER_UID, "ignoreBans", false)
    Privileges.loadSwitches(undefined)
    expect(Privileges.getSwitches()).toEqual({})
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(true)
  })

  test("getSwitches returns a copy", () => {
    Privileges.setSwitch(OWNER_UID, "ignoreBans", false)
    const copy = Privileges.getSwitches()
    copy[OWNER_UID].ignoreBans = true
    delete copy[OWNER_UID]
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans")).toBe(false)
  })

  test("switches passed in explicitly are used instead of the loaded ones", () => {
    Privileges.setSwitch(OWNER_UID, "ignoreBans", false)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans", {})).toBe(true)
  })
})

describe("privilege_switches migration", () => {
  test("up creates the table with a two-column key and ON by default", () => {
    const created = []
    const queryInterface = { createTable: (name, columns) => { created.push({ name, columns }); return Promise.resolve() } }
    const Sequelize = { STRING: (n) => "STRING(" + n + ")", BOOLEAN: "BOOLEAN", DATE: "DATE" }
    migration.up(queryInterface, Sequelize)
    expect(created.length).toBe(1)
    expect(created[0].name).toBe("privilege_switches")
    expect(created[0].columns.uid.primaryKey).toBe(true)
    expect(created[0].columns.power.primaryKey).toBe(true)
    expect(created[0].columns.enabled.defaultValue).toBe(true)
    expect(created[0].columns.enabled.allowNull).toBe(false)
  })

  test("down drops the table", () => {
    const dropped = []
    migration.down({ dropTable: (name) => { dropped.push(name); return Promise.resolve() } }, {})
    expect(dropped).toEqual(["privilege_switches"])
  })
})
