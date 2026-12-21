global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

const Sector = require('../../server/entities/sector')
const Setting = require('../../server/commands/setting')

function makeSector(gameMode) {
  const sector = Object.create(Sector.prototype)
  sector.gameMode = gameMode
  sector.settings = { isPvPAllowed: true, isOverclockEnabled: false }
  sector.onSettingChanged = jest.fn()
  sector.broadcast = jest.fn()
  sector.getSocketUtil = () => ({ broadcast: sector.broadcast })
  sector.game = {
    getSocketIds: () => [],
    sendSectorInfoToMatchmaker: jest.fn(),
    forEachPlayer: jest.fn()
  }
  return sector
}

describe('sector.editSetting', () => {
  test('hardcore world: a normal change is refused', () => {
    const sector = makeSector('hardcore')
    sector.editSetting('isOverclockEnabled', true)
    expect(sector.settings.isOverclockEnabled).toBe(false)
    expect(sector.broadcast).not.toHaveBeenCalled()
  })

  test('hardcore world: a game dev change works and is broadcast', () => {
    const sector = makeSector('hardcore')
    sector.editSetting('isOverclockEnabled', true, { ignoreGameModeLimits: true })
    expect(sector.settings.isOverclockEnabled).toBe(true)
    expect(sector.onSettingChanged).toHaveBeenCalledWith('isOverclockEnabled', true)
    expect(sector.broadcast).toHaveBeenCalled()
  })

  test('survival world: a setting outside the allowed list is refused', () => {
    const sector = makeSector('survival')
    sector.editSetting('isOverclockEnabled', true)
    expect(sector.settings.isOverclockEnabled).toBe(false)
  })

  test('survival world: a setting on the allowed list still works', () => {
    const sector = makeSector('survival')
    sector.editSetting('isPvPAllowed', false)
    expect(sector.settings.isPvPAllowed).toBe(false)
  })

  test('survival world: a game dev can change a setting outside the allowed list', () => {
    const sector = makeSector('survival')
    sector.editSetting('isOverclockEnabled', true, { ignoreGameModeLimits: true })
    expect(sector.settings.isOverclockEnabled).toBe(true)
  })

  test('peaceful world: a normal change still works', () => {
    const sector = makeSector('peaceful')
    sector.editSetting('isOverclockEnabled', true)
    expect(sector.settings.isOverclockEnabled).toBe(true)
  })

  test('even for a game dev, a value that is not true/false is refused', () => {
    const sector = makeSector('hardcore')
    sector.editSetting('isOverclockEnabled', 'maybe', { ignoreGameModeLimits: true })
    expect(sector.settings.isOverclockEnabled).toBe(false)
  })

  test('even for a game dev, an unknown setting name is not created', () => {
    const sector = makeSector('hardcore')
    sector.editSetting('notARealSetting', true, { ignoreGameModeLimits: true })
    expect(sector.settings.notARealSetting).toBeUndefined()
  })
})

describe('/setting command', () => {
  function makeCommand() {
    const sector = { settings: { isChatEnabled: true }, editSetting: jest.fn() }
    return { command: new Setting({ sector }), sector }
  }

  function makeCaller(overrides = {}) {
    return Object.assign({
      isPlayer: () => true,
      isGameDev: () => false,
      showChatSuccess: jest.fn(),
      showChatError: jest.fn()
    }, overrides)
  }

  test('a game dev change is passed on with the game-mode limits ignored', () => {
    const { command, sector } = makeCommand()
    command.perform(makeCaller({ isGameDev: () => true }), ['isChatEnabled', 'false'])
    expect(sector.editSetting).toHaveBeenCalledWith('isChatEnabled', false, { ignoreGameModeLimits: true })
  })

  test('a world owner who is not a game dev keeps the game-mode limits', () => {
    const { command, sector } = makeCommand()
    command.perform(makeCaller(), ['isChatEnabled', 'false'])
    expect(sector.editSetting).toHaveBeenCalledWith('isChatEnabled', false, { ignoreGameModeLimits: false })
  })

  test('a command block (not a player) keeps the limits and does not crash', () => {
    const { command, sector } = makeCommand()
    const block = makeCaller({ isPlayer: () => false, isGameDev: undefined })
    expect(() => command.perform(block, ['isChatEnabled', 'false'])).not.toThrow()
    expect(sector.editSetting).toHaveBeenCalledWith('isChatEnabled', false, { ignoreGameModeLimits: false })
  })
})
