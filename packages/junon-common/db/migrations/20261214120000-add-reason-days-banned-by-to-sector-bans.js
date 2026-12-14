'use strict';

// Upgrades the sector_bans table for the world-ban upgrade:
//  - adds reason, dayCount and bannedBy (existing rows keep NULL = "permanent, no reason recorded")
//  - makes id the only primary key and lets ip be empty, so bans of offline players (no ip) can be saved
// Rehearsed on a copy of the real table (100447 rows) before being written here.
// It is ONE statement, because MySQL cannot roll back table changes: it applies all of it or none of it.
module.exports = {
  async up (queryInterface) {
    if (queryInterface.sequelize.getDialect() !== 'mysql') {
      throw new Error('This migration is written for MySQL only');
    }
    await queryInterface.sequelize.query(
      'ALTER TABLE sector_bans ' +
      'DROP PRIMARY KEY, ADD PRIMARY KEY (id), ' +
      'MODIFY ip VARCHAR(255) NULL, ' +
      'ADD COLUMN reason VARCHAR(255) NULL, ' +
      'ADD COLUMN dayCount INT NULL, ' +
      'ADD COLUMN bannedBy VARCHAR(255) NULL'
    );
  },

  async down (queryInterface) {
    if (queryInterface.sequelize.getDialect() !== 'mysql') {
      throw new Error('This migration is written for MySQL only');
    }
    // Putting ip back to "required" would break any ban saved without an ip, so stop instead of deleting them.
    const [rows] = await queryInterface.sequelize.query('SELECT COUNT(*) AS n FROM sector_bans WHERE ip IS NULL');
    if (Number(rows[0].n) > 0) {
      throw new Error('Cannot undo: ' + rows[0].n + ' ban(s) have no ip. Deal with those rows first.');
    }
    await queryInterface.sequelize.query(
      'ALTER TABLE sector_bans ' +
      'DROP COLUMN reason, DROP COLUMN dayCount, DROP COLUMN bannedBy, ' +
      'DROP PRIMARY KEY, MODIFY ip VARCHAR(255) NOT NULL, ADD PRIMARY KEY (id, ip)'
    );
  }
};
