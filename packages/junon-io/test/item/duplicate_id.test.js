jest.mock('../../server/entities/team', () => ({
  MemberRoleType: 0,
  AdminRoleType: 1,
  SlaveRoleType: 2,
}))

const Item = require('../../server/entities/item')
const IDGenerator = require('../../server/util/id_generator')

// just enough of a game to hand out and register entity ids
function createGame() {
  const idGenerator = new IDGenerator()
  const entities = {}

  return {
    idGenerator,
    entities,
    getEntity: (id) => entities[id],
    registerEntity: (entity) => { entities[entity.id] = entity },
    generateEntityId() {
      let id = idGenerator.generate('entity')
      while (entities[id]) id = idGenerator.generate('entity')
      return id
    },
  }
}

describe('item ids when loading a saved world', () => {
  beforeEach(() => {
    jest.spyOn(Item.prototype, 'initMaterializable').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('two items saved with the same id end up with different ids', () => {
    const game = createGame()
    const storage = { 0: { id: 114 }, 6: { id: 114 } }
    game.idGenerator.reserveSavedIds({ players: { 110: { inventory: { storage } } } })

    const tool = new Item({ game }, 1, storage[0])
    const seeds = new Item({ game }, 1, storage[6])

    expect(tool.id).toBe(114)
    expect(seeds.id).not.toBe(114)
    expect(game.entities[tool.id]).toBe(tool)
    expect(game.entities[seeds.id]).toBe(seeds)
  })

  test('something new cannot take an id a saved item has not loaded yet', () => {
    const game = createGame()
    game.idGenerator.reserveSavedIds({ buildings: [{ id: 3, storage: { 0: { id: 57 } } }] })

    const createdDuringLoad = new Item({ game }, 1)
    const saved = new Item({ game }, 1, { id: 57 })

    expect(createdDuringLoad.id).toBeGreaterThan(57)
    expect(saved.id).toBe(57)
  })
})
