'use strict';

module.exports = {
  up: (queryInterface, Sequelize) => {
    return queryInterface.createTable('banned_worlds', {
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
      },
      createdAt: Sequelize.DATE,
      updatedAt: Sequelize.DATE
    })
  },

  down: (queryInterface, Sequelize) => {
    return queryInterface.dropTable('banned_worlds');
  }
};
