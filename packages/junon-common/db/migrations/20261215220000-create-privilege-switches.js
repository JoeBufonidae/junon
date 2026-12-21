'use strict';

module.exports = {
  up: (queryInterface, Sequelize) => {
    return queryInterface.createTable('privilege_switches', {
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
      },
      createdAt: Sequelize.DATE,
      updatedAt: Sequelize.DATE
    })
  },

  down: (queryInterface, Sequelize) => {
    return queryInterface.dropTable('privilege_switches');
  }
};
