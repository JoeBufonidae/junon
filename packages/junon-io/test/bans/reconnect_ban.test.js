global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/privileges', () => ({
  isPowerActive: jest.fn(),
  isPrivileged: jest.fn(() => false),
  hasPower: jest.fn(() => false)
}))

const Privileges = require('junon-common/privileges')
const Game = require('../../server/entities/game')

const reject = (game, socket, uid, isVerified, team) =>
  Game.prototype.rejectBannedResume.call(game, socket, uid, isVerified, team)

function makeSocket(ip) {
  return { handshake: { address: ip }, conn: { remoteAddress: ip }, request: { connection: { remoteAddress: ip } }, remoteAddress: ip }
}

function makeTeam(bannedUids, bannedIps) {
  return {
    isBanned: jest.fn((ip, uid) => {
      if (uid) return bannedUids.includes(uid)
      return bannedIps.includes(ip)
    })
  }
}

function makeGame(creatorTeam) {
  const emit = jest.fn()
  return {
    creatorUid: 'creator-uid',
    getCreatorTeam: () => creatorTeam,
    getSocketUtil: () => ({ emit: emit }),
    emit: emit
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  Privileges.isPowerActive.mockReturnValue(false)
})

describe('Game.rejectBannedResume', () => {
  test('the world creator is never rejected', () => {
    const team = makeTeam(['creator-uid'], [])
    const game = makeGame(team)
    expect(reject(game, makeSocket('1.1.1.1'), 'creator-uid', true, team)).toBe(false)
    expect(game.emit).not.toHaveBeenCalled()
  })

  test('an account with an active ignoreBans power is never rejected', () => {
    Privileges.isPowerActive.mockReturnValue(true)
    const team = makeTeam(['mod-uid'], [])
    const game = makeGame(team)
    expect(reject(game, makeSocket('1.1.1.1'), 'mod-uid', true, team)).toBe(false)
  })

  test('a verified banned account is rejected and told why', () => {
    const team = makeTeam(['bad-uid'], [])
    const game = makeGame(makeTeam([], []))
    expect(reject(game, makeSocket('1.1.1.1'), 'bad-uid', true, team)).toBe(true)
    expect(game.emit).toHaveBeenCalledTimes(1)
    expect(game.emit.mock.calls[0][1]).toBe('CantJoin')
  })

  test('a banned IP rejects an unverified guest', () => {
    const game = makeGame(makeTeam([], ['1.1.1.1']))
    expect(reject(game, makeSocket('1.1.1.1'), 'guest-uid', false, undefined)).toBe(true)
    expect(game.emit).toHaveBeenCalledTimes(1)
  })

  test('a banned IP does not reject a verified clean account', () => {
    const game = makeGame(makeTeam([], ['1.1.1.1']))
    expect(reject(game, makeSocket('1.1.1.1'), 'clean-uid', true, undefined)).toBe(false)
  })

  test('the creator team is checked even when no team is passed in', () => {
    const game = makeGame(makeTeam(['bad-uid'], []))
    expect(reject(game, makeSocket('1.1.1.1'), 'bad-uid', true, undefined)).toBe(true)
  })

  test('a clean person is not rejected and nothing is sent', () => {
    const game = makeGame(makeTeam([], []))
    expect(reject(game, makeSocket('2.2.2.2'), 'clean-uid', true, makeTeam([], []))).toBe(false)
    expect(game.emit).not.toHaveBeenCalled()
  })
})
