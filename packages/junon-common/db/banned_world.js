const sequelize = require("./sequelize")
const Sequelize = require("sequelize")

// One row per banned (locked) world. No link to the sectors table, so the record survives a delete.
class BannedWorld extends Sequelize.Model {
}

BannedWorld.init({
  sectorUid: {
    type: Sequelize.STRING,
    primaryKey: true
  },
  reason: Sequelize.STRING,
  bannedBy: Sequelize.STRING(128),
  wasPrivate: {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
},{
  sequelize,
  modelName: 'BannedWorld',
  tableName: 'banned_worlds',
  freezeTableName: true // prevent pluralization of names
})

module.exports = BannedWorld
