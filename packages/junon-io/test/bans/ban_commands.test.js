global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/db/sector_ban', () => ({
  createOne: jest.fn(),
  findOne: jest.fn(),
  destroy: jest.fn()
}))

const SectorBanModel = require('junon-common/db/sector_ban')
const Team = require('../../server/entities/team')
const Ban = require('../../server/commands/ban')
const Unban = require('../../server/commands/unban')

const banRole = { isAllowedTo: (permission) => permission === 'Ban' }
const otherRole = { isAllowedTo: () => false }

function makeCaller(overrides = {}) {
  return Object.assign({
    name: 'owner',
    isPlayer: () => true,
    getRemoteAddress: () => '9.9.9.9',
    isAdminMode: false,
    isSectorOwner: () => false,
    isGameDev: () => false,
    getRole: () => null,
    showChatError: jest.fn(),
    showChatSuccess: jest.fn(),
    getTeam: () => ({ unban: jest.fn().mockResolvedValue(true) })
  }, overrides)
}

function makeGame(overrides = {}) {
  return Object.assign({
    sector: { sectorBans: [] },
    isMiniGame: () => false,
    getPlayerByName: jest.fn(),
    forEachTeam: () => {},
    hasUserAccount: jest.fn().mockResolvedValue(true),
    creatorUid: 'owner-uid'
  }, overrides)
}

beforeEach(() => {
  jest.clearAllMocks()
  SectorBanModel.findOne.mockResolvedValue(null)
  SectorBanModel.destroy.mockResolvedValue(1)
})

describe('/ban permissions', () => {
  test('admin mode can use it', () => {
    expect(new Ban(makeGame()).canExecute(makeCaller({ isAdminMode: true }))).toBe(true)
  })

  test('nobody but admins can use it in a minigame', () => {
    const game = makeGame({ isMiniGame: () => true })
    expect(new Ban(game).canExecute(makeCaller({ isSectorOwner: () => true }))).toBe(false)
  })

  test('the world owner can use it', () => {
    expect(new Ban(makeGame()).canExecute(makeCaller({ isSectorOwner: () => true }))).toBe(true)
  })

  test('a game dev can use it', () => {
    expect(new Ban(makeGame()).canExecute(makeCaller({ isGameDev: () => true }))).toBe(true)
  })

  test('a player whose role has the Ban permission can use it', () => {
    expect(new Ban(makeGame()).canExecute(makeCaller({ getRole: () => banRole }))).toBe(true)
  })

  test('a player whose role lacks the Ban permission cannot', () => {
    expect(new Ban(makeGame()).canExecute(makeCaller({ getRole: () => otherRole }))).toBe(false)
  })

  test('a player with no role cannot', () => {
    expect(new Ban(makeGame()).canExecute(makeCaller())).toBe(false)
  })

  test('command blocks (not a player) are not blocked', () => {
    expect(new Ban(makeGame()).canExecute({ isPlayer: () => false })).toBe(true)
  })
})

describe('/ban arguments', () => {
  function setup(banResult = true) {
    const team = { ban: jest.fn().mockResolvedValue(banResult) }
    const target = { isSectorOwner: () => false, getTeam: () => team, getId: () => 'm1' }
    const game = makeGame({ getPlayerByName: jest.fn().mockReturnValue(target) })
    return { team, target, game, caller: makeCaller() }
  }

  test('with only a name the ban is permanent', async () => {
    const { team, game, caller } = setup()
    await new Ban(game).perform(caller, ['bob'])
    expect(team.ban).toHaveBeenCalledWith('m1', caller, { reason: '', days: undefined })
    expect(caller.showChatSuccess).toHaveBeenCalledWith('banned bob permanently')
  })

  test('a number after the name is the days and the rest is the reason', async () => {
    const { team, game, caller } = setup()
    await new Ban(game).perform(caller, ['bob', '7', 'griefing', 'a', 'lot'])
    expect(team.ban).toHaveBeenCalledWith('m1', caller, { reason: 'griefing a lot', days: 7 })
    expect(caller.showChatSuccess).toHaveBeenCalledWith('banned bob for 7 days')
  })

  test('words after the name with no number are a permanent ban with that reason', async () => {
    const { team, game, caller } = setup()
    await new Ban(game).perform(caller, ['bob', 'spamming', 'chat'])
    expect(team.ban).toHaveBeenCalledWith('m1', caller, { reason: 'spamming chat', days: undefined })
  })

  test('an unknown player shows an error and bans nobody', async () => {
    const { team, caller } = setup()
    const game = makeGame({ getPlayerByName: jest.fn().mockReturnValue(null) })
    await new Ban(game).perform(caller, ['nobody'])
    expect(caller.showChatError).toHaveBeenCalledWith('no such player: nobody')
    expect(team.ban).not.toHaveBeenCalled()
  })

  test('the world owner cannot be banned', async () => {
    const { team, target, game, caller } = setup()
    target.isSectorOwner = () => true
    await new Ban(game).perform(caller, ['bob'])
    expect(caller.showChatError).toHaveBeenCalledWith('cannot ban the world owner')
    expect(team.ban).not.toHaveBeenCalled()
  })

  test('a ban that could not be saved shows an error, not success', async () => {
    const { game, caller } = setup(false)
    await new Ban(game).perform(caller, ['bob'])
    expect(caller.showChatError).toHaveBeenCalledWith('unable to ban bob')
    expect(caller.showChatSuccess).not.toHaveBeenCalled()
  })
})

describe('/unban', () => {
  test('command blocks cannot use it', () => {
    expect(new Unban(makeGame()).canExecute({ isPlayer: () => false })).toBe(false)
  })

  test('a player whose role has the Ban permission can use it', () => {
    expect(new Unban(makeGame()).canExecute(makeCaller({ getRole: () => banRole }))).toBe(true)
  })

  test('a player with no permission cannot use it', () => {
    expect(new Unban(makeGame()).canExecute(makeCaller())).toBe(false)
  })

  test('finds the banned player by name in any letter case and unbans them', async () => {
    const team = { unban: jest.fn().mockResolvedValue(true) }
    const caller = makeCaller({ getTeam: () => team })
    const game = makeGame({ sector: { sectorBans: [{ id: 3, username: 'Bob' }, { id: 4, username: 'Guest (Dec 14)' }] } })

    await new Unban(game).perform(caller, ['bOb'])

    expect(team.unban).toHaveBeenCalledWith(3, caller)
    expect(caller.showChatSuccess).toHaveBeenCalledWith('unbanned bOb')
  })

  test('a ban with no username (a guest) is not matched', async () => {
    const team = { unban: jest.fn() }
    const caller = makeCaller({ getTeam: () => team })
    const game = makeGame({ sector: { sectorBans: [{ id: 9, ip: '1.2.3.4' }] } })

    await new Unban(game).perform(caller, ['bob'])

    expect(caller.showChatError).toHaveBeenCalledWith('no banned player named bob')
    expect(team.unban).not.toHaveBeenCalled()
  })

  test('an unban that fails shows an error, not success', async () => {
    const team = { unban: jest.fn().mockResolvedValue(false) }
    const caller = makeCaller({ getTeam: () => team })
    const game = makeGame({ sector: { sectorBans: [{ id: 3, username: 'bob' }] } })

    await new Unban(game).perform(caller, ['bob'])

    expect(caller.showChatError).toHaveBeenCalledWith('unable to unban bob')
    expect(caller.showChatSuccess).not.toHaveBeenCalled()
  })
})

describe('team.unban result', () => {
  function makeTeam() {
    const team = Object.create(Team.prototype)
    team.ipBlacklist = {}
    team.game = { isMiniGame: () => false, isPvP: () => false, getSectorUid: () => 'world1' }
    team.sector = { getUid: () => 'world1', fetchSectorBans: jest.fn().mockResolvedValue(undefined) }
    return team
  }

  test('returns false when the banner is not allowed to unban', async () => {
    const result = await makeTeam().unban(5, makeCaller())
    expect(result).toBe(false)
    expect(SectorBanModel.destroy).not.toHaveBeenCalled()
  })

  test('returns true when the ban was found and removed', async () => {
    SectorBanModel.findOne.mockResolvedValue({ id: 5, userUid: 'u1', ip: '1.1.1.1', username: 'bob' })
    const result = await makeTeam().unban(5, makeCaller({ isSectorOwner: () => true }))
    expect(result).toBe(true)
    expect(SectorBanModel.destroy).toHaveBeenCalled()
  })

  test('returns false when there is no such ban', async () => {
    const result = await makeTeam().unban(5, makeCaller({ isSectorOwner: () => true }))
    expect(result).toBe(false)
  })

  test('a game dev is allowed to unban', async () => {
    SectorBanModel.findOne.mockResolvedValue({ id: 5, userUid: 'u1', ip: '1.1.1.1', username: 'bob' })
    const result = await makeTeam().unban(5, makeCaller({ isGameDev: () => true }))
    expect(result).toBe(true)
  })
})

describe('/ban for someone who has left the world', () => {
  function setup(overrides = {}) {
    const member = { id: 'p1', name: 'Carl', uid: 'user-9' }
    const team = {
      getOfflineMembers: () => [member],
      banOfflineMember: jest.fn().mockResolvedValue(true)
    }
    const game = makeGame(Object.assign({
      getPlayerByName: jest.fn().mockReturnValue(null),
      forEachTeam: (callback) => callback(team),
      hasUserAccount: jest.fn().mockResolvedValue(true)
    }, overrides))
    return { member, team, game, caller: makeCaller() }
  }

  test('bans a past member with an account, found by name in any letter case', async () => {
    const { member, team, game, caller } = setup()
    await new Ban(game).perform(caller, ['carl', '5', 'cheating'])
    expect(team.banOfflineMember).toHaveBeenCalledWith(caller, member, { reason: 'cheating', days: 5 })
    expect(caller.showChatSuccess).toHaveBeenCalledWith('banned carl for 5 days')
  })

  test('a guest who already left cannot be banned', async () => {
    const { team, game, caller } = setup({ hasUserAccount: jest.fn().mockResolvedValue(false) })
    await new Ban(game).perform(caller, ['carl'])
    expect(caller.showChatError).toHaveBeenCalledWith(expect.stringContaining('guest'))
    expect(team.banOfflineMember).not.toHaveBeenCalled()
  })

  test('the world owner cannot be banned after leaving either', async () => {
    const { member, team, game, caller } = setup()
    member.uid = 'owner-uid'
    await new Ban(game).perform(caller, ['carl'])
    expect(caller.showChatError).toHaveBeenCalledWith('cannot ban the world owner')
    expect(team.banOfflineMember).not.toHaveBeenCalled()
  })

  test('a name nobody has used shows no such player', async () => {
    const { team, game, caller } = setup()
    await new Ban(game).perform(caller, ['nobody'])
    expect(caller.showChatError).toHaveBeenCalledWith('no such player: nobody')
    expect(team.banOfflineMember).not.toHaveBeenCalled()
  })

  test('a ban that could not be saved shows an error, not success', async () => {
    const { team, game, caller } = setup()
    team.banOfflineMember.mockResolvedValue(false)
    await new Ban(game).perform(caller, ['carl'])
    expect(caller.showChatError).toHaveBeenCalledWith('unable to ban carl')
    expect(caller.showChatSuccess).not.toHaveBeenCalled()
  })
})

describe('team.banOfflineMember', () => {
  function makeTeam() {
    const team = Object.create(Team.prototype)
    team.game = { creatorUid: 'owner-uid', isMiniGame: () => false, getSectorUid: () => 'world1' }
    team.sector = { getUid: () => 'world1', fetchSectorBans: jest.fn().mockResolvedValue(undefined) }
    return team
  }
  const member = { name: 'carl', uid: 'user-9' }

  test('the world owner is never banned, even by themselves', async () => {
    const result = await makeTeam().banOfflineMember(makeCaller({ isSectorOwner: () => true }), { name: 'boss', uid: 'owner-uid' })
    expect(result).toBe(false)
    expect(SectorBanModel.createOne).not.toHaveBeenCalled()
  })

  test('a game dev can ban someone who left', async () => {
    const result = await makeTeam().banOfflineMember(makeCaller({ isGameDev: () => true }), member, { days: 2 })
    expect(result).toBe(true)
    expect(SectorBanModel.createOne).toHaveBeenCalledWith(expect.objectContaining({ userUid: 'user-9', username: 'carl', bannedBy: 'owner', dayCount: 2 }))
  })

  test('a player whose role has the Ban permission can ban someone who left', async () => {
    const result = await makeTeam().banOfflineMember(makeCaller({ getRole: () => banRole }), member)
    expect(result).toBe(true)
  })

  test('a player without the Ban permission cannot', async () => {
    const result = await makeTeam().banOfflineMember(makeCaller({ getRole: () => otherRole }), member)
    expect(result).toBe(false)
    expect(SectorBanModel.createOne).not.toHaveBeenCalled()
  })

  test('returns false when the ban cannot be saved', async () => {
    SectorBanModel.createOne.mockRejectedValueOnce(new Error('db down'))
    const result = await makeTeam().banOfflineMember(makeCaller({ isSectorOwner: () => true }), member)
    expect(result).toBe(false)
    expect(LOG.error).toHaveBeenCalled()
  })

  test('does nothing in a minigame', async () => {
    const team = makeTeam()
    team.game.isMiniGame = () => true
    const result = await team.banOfflineMember(makeCaller({ isSectorOwner: () => true }), member)
    expect(result).toBe(false)
    expect(SectorBanModel.createOne).not.toHaveBeenCalled()
  })
})
