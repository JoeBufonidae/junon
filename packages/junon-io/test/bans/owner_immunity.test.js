global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/db/sector_ban', () => ({
  createOne: jest.fn(),
  findOne: jest.fn(),
  destroy: jest.fn()
}))

const Team = require('../../server/entities/team')
const God = require('../../server/commands/god')

function makeUser(overrides = {}) {
  return Object.assign({
    isGameDev: () => false,
    isSectorOwner: () => false,
    getRole: () => null
  }, overrides)
}

describe('team.canBan', () => {
  const team = Object.create(Team.prototype)

  test('a game dev cannot ban the world owner', () => {
    const dev = makeUser({ isGameDev: () => true })
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canBan(dev, owner)).toBe(false)
  })

  test('the world owner cannot ban themselves', () => {
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canBan(owner, owner)).toBe(false)
  })

  test('a game dev can still ban a normal player', () => {
    const dev = makeUser({ isGameDev: () => true })
    expect(team.canBan(dev, makeUser())).toBe(true)
  })

  test('the world owner can ban a normal player', () => {
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canBan(owner, makeUser())).toBe(true)
  })

  test('a player with the Ban permission can ban a normal player', () => {
    const mod = makeUser({ getRole: () => ({ isAllowedTo: (p) => p === 'Ban' }) })
    expect(team.canBan(mod, makeUser())).toBeTruthy()
  })

  test('a player without the Ban permission cannot ban anyone', () => {
    const nobody = makeUser({ getRole: () => ({ isAllowedTo: () => false }) })
    expect(team.canBan(nobody, makeUser())).toBeFalsy()
  })
})

describe('team.isBanned', () => {
  function makeTeam(options = {}) {
    const team = Object.create(Team.prototype)
    team.game = { creatorUid: 'owner-1' }
    team.sector = {
      sectorBans: [
        { userUid: 'owner-1' },
        { userUid: 'bad-1' },
        { ip: '6.6.6.6' }
      ]
    }
    team.isOnIpBlacklist = () => false
    team.isOnUidBlacklist = (uid) => !!options.blacklistedUid && uid === options.blacklistedUid
    return team
  }

  test('the world owner is never banned, even with a ban row against them', () => {
    expect(makeTeam().isBanned('1.1.1.1', 'owner-1')).toBe(false)
  })

  test('the world owner is never banned, even if they are on the kick list', () => {
    expect(makeTeam({ blacklistedUid: 'owner-1' }).isBanned('1.1.1.1', 'owner-1')).toBe(false)
  })

  test('a banned account is still banned', () => {
    expect(makeTeam().isBanned('1.1.1.1', 'bad-1')).toBe(true)
  })

  test('a banned guest ip is still banned', () => {
    expect(makeTeam().isBanned('6.6.6.6', undefined)).toBe(true)
  })

  test('an account with no ban is not banned', () => {
    expect(makeTeam().isBanned('1.1.1.1', 'someone-else')).toBe(false)
  })
})

describe('/god on another player', () => {
  function makeCommand(target) {
    const god = new God({ sector: {} })
    god.getPlayersBySelector = () => [target]
    return god
  }

  function makeTarget(godMode = false) {
    return {
      godMode: godMode,
      setHealth: jest.fn(),
      getMaxHealth: () => 100,
      showChatSuccess: jest.fn()
    }
  }

  function makeCaller(overrides = {}) {
    return Object.assign({
      isPlayer: () => true,
      isSectorOwner: () => false,
      isGameDev: () => false,
      showChatError: jest.fn()
    }, overrides)
  }

  test('a game dev can turn god mode on for the world owner', () => {
    const target = makeTarget(false)
    const dev = makeCaller({ isGameDev: () => true })

    makeCommand(target).perform(dev, ['owner'])

    expect(target.godMode).toBe(true)
    expect(dev.showChatError).not.toHaveBeenCalled()
  })

  test('a game dev can turn god mode off for the world owner', () => {
    const target = makeTarget(true)
    const dev = makeCaller({ isGameDev: () => true })

    makeCommand(target).perform(dev, ['owner', 'false'])

    expect(target.godMode).toBe(false)
  })

  test('the world owner can still use it', () => {
    const target = makeTarget(false)
    const owner = makeCaller({ isSectorOwner: () => true })

    makeCommand(target).perform(owner, ['someone'])

    expect(target.godMode).toBe(true)
  })

  test('a normal player is refused and nothing changes', () => {
    const target = makeTarget(false)
    const caller = makeCaller()

    makeCommand(target).perform(caller, ['someone'])

    expect(caller.showChatError).toHaveBeenCalledWith('permission denied')
    expect(target.godMode).toBe(false)
  })

  test('a command block (not a player) is refused without crashing', () => {
    const target = makeTarget(false)
    const block = makeCaller({ isPlayer: () => false, isGameDev: undefined })

    expect(() => makeCommand(target).perform(block, ['someone'])).not.toThrow()
    expect(block.showChatError).toHaveBeenCalledWith('permission denied')
    expect(target.godMode).toBe(false)
  })
})
