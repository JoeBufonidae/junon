const sequelize = require("./sequelize")
const Sequelize = require("sequelize")

// One row per privileged account and power. A missing row means the power is OFF; a row with enabled true means ON.
class PrivilegeSwitch extends Sequelize.Model {
}

PrivilegeSwitch.init({
  uid: {
    type: Sequelize.STRING(128),
    primaryKey: true
  },
  power: {
    type: Sequelize.STRING(64),
    primaryKey: true
  },
  enabled: {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
},{
  sequelize,
  modelName: 'PrivilegeSwitch',
  tableName: 'privilege_switches',
  freezeTableName: true // prevent pluralization of names
})

module.exports = PrivilegeSwitch
