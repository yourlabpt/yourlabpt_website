/** A project's type is one of YourLab's three (plus interno), or empty; nothing else is stored. */
const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizeProjectType, buildProjectListItem } = require('../lib/project-payload');

test('only known project types are kept', () => {
  assert.equal(normalizeProjectType('Resgate'), 'resgate');
  assert.equal(normalizeProjectType('consolidacao'), 'consolidacao');
  assert.equal(normalizeProjectType('outro'), '');
  assert.equal(normalizeProjectType(undefined), '');
  assert.equal(buildProjectListItem({ id: 'p', name: 'X', projectType: 'ideia' }).projectType, 'ideia');
});
