global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

const fs = require('fs')
const path = require('path')
const Game = require('../../server/entities/game')

const ACCOUNT_STYLE_ID = 'abc123ABC456def789GHI012jkl3'
const GUEST_STYLE_ID = '3b241101-e2bb-4255-8caf-4136c566a962'

const sanitize = (data) => Game.prototype.sanitizeJoinData.call({}, data)

describe('Game.sanitizeJoinData', () => {
  test('leaves a logged-in join alone (the login token is checked later in the join)', () => {
    const data = { idToken: 'some-token', uid: ACCOUNT_STYLE_ID }

    sanitize(data)

    expect(data.uid).toBe(ACCOUNT_STYLE_ID)
  })

  test('removes an account-style id sent by a guest', () => {
    const data = { uid: ACCOUNT_STYLE_ID }

    sanitize(data)

    expect(data.uid).toBeUndefined()
  })

  test('removes even a uuid-style id: guests never choose their own id', () => {
    const data = { uid: GUEST_STYLE_ID }

    sanitize(data)

    expect(data.uid).toBeUndefined()
  })

  test('removes ids that are not text', () => {
    for (const uid of [12345, { a: 1 }, ['x'], true]) {
      const data = { uid }
      sanitize(data)
      expect(data.uid).toBeUndefined()
    }
  })

  test('a guest can never mark themselves as logged in', () => {
    const data = { uid: GUEST_STYLE_ID, isAuthenticated: true }

    sanitize(data)

    expect(data.isAuthenticated).toBe(false)
  })

  test('a guest with no id at all is fine', () => {
    const data = { username: 'guest123' }

    sanitize(data)

    expect(data.uid).toBeUndefined()
    expect(data.username).toBe('guest123')
  })

  test('an empty login token counts as no login', () => {
    const data = { idToken: '', uid: ACCOUNT_STYLE_ID }

    sanitize(data)

    expect(data.uid).toBeUndefined()
  })

  test('does nothing when there is no data', () => {
    expect(sanitize(undefined)).toBeUndefined()
  })
})

describe('Game.performJoinGame', () => {
  test('cleans the join data before it reads anything from it', () => {
    const source = fs.readFileSync(path.join(__dirname, '../../server/entities/game.js'), 'utf8')
    const start = source.indexOf('async performJoinGame(socket, data) {')
    expect(start).toBeGreaterThan(-1)

    const body = source.slice(start, start + 800)
    const sanitizeAt = body.indexOf('this.sanitizeJoinData(data)')
    const firstReadAt = body.indexOf('IpBan.findOne')

    expect(sanitizeAt).toBeGreaterThan(-1)
    expect(firstReadAt).toBeGreaterThan(sanitizeAt)
  })
})
