import assert from 'node:assert/strict'
import test from 'node:test'
import { firstTimeSetup, recordSetupCompletion, saveFirstSystemVersion } from '../src/domain/first-time-setup.ts'
import { phaseOneProject } from '../src/fixtures/phase-one.ts'

test('skipped setup and completed onboarding expose outstanding steps', () => {
  assert.equal(firstTimeSetup().showSection, true)
  const draft = { name: 'Demo', madeBy: ' ', project: phaseOneProject, onboardingCompleted: true }
  assert.deepEqual(firstTimeSetup(draft).steps, {
    workspace: false, colours: true, typography: false, dimensions: false, icons: false, firstVersion: false,
  })
})

test('all foundation groups and a system save complete setup permanently for this workspace', () => {
  const foundations = { ...phaseOneProject.foundations, typography: { body: { fontFamily: 'Inter' } },
    sizes: { small: 0 }, icons: { home: 'home.svg' } }
  const draft = { name: 'Demo', madeBy: 'Navigator', project: { ...phaseOneProject, foundations } }
  assert.equal(firstTimeSetup(draft).showSection, true)
  const saved = saveFirstSystemVersion(draft)
  assert.equal(saved.firstTimeSetupCompleted, true)
  assert.equal(saveFirstSystemVersion(saved).firstSystemVersion, saved.firstSystemVersion)
  const restored = JSON.parse(JSON.stringify(saved))
  restored.project.foundations.icons = {}
  assert.equal(firstTimeSetup(restored).showSection, false)
  assert.deepEqual(restored.firstSystemVersion.project.foundations.icons, foundations.icons)
  for (const kind of ['colours', 'typography', 'spacing', 'sizes', 'radii', 'icons']) {
    const partial = { ...draft, firstSystemVersion: saved.firstSystemVersion,
      project: { ...draft.project, foundations: { ...foundations, [kind]: {} } } }
    assert.equal(firstTimeSetup(recordSetupCompletion(partial)).showSection, true, kind)
  }
})
