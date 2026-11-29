import assert from 'node:assert/strict'
import test from 'node:test'
import { changeToast, toastDuration } from '../src/app/toast-queue.ts'

const empty = { visible: [], pending: [] }
const show = (queue, id, tone, title = String(id)) =>
  changeToast(queue, { kind: 'show', entry: { id, slot: id, revision: 0, tone, title } })

test('keeps persistent toasts visible and queues overflow when all three are persistent', () => {
  let queue = show(show(show(empty, 1, 'warning'), 2, 'info'), 3, 'danger')
  queue = show(queue, 4, 'progress')
  assert.deepEqual(queue.visible.map(entry => entry.id), [1, 3, 4])
  queue = show(queue, 5, 'success')
  assert.deepEqual(queue.pending.map(entry => entry.id), [5])
  queue = changeToast(queue, { kind: 'dismiss', id: 3 })
  assert.equal(queue.visible[1].leaving, true)
  queue = changeToast(queue, { kind: 'remove', id: 3 })
  assert.deepEqual(queue.visible.map(entry => entry.id), [1, 4, 5])
})

test('replaces a duplicate in place and lets callers update its current notification', () => {
  let queue = show(show(empty, 1, 'progress', 'Scanning'), 2, 'info')
  queue = show(queue, 3, 'progress', 'Scanning')
  assert.deepEqual(queue.visible.map(({ id, slot, revision }) => [id, slot, revision]), [[3, 1, 1], [2, 2, 0]])
  queue = changeToast(queue, { kind: 'update', id: 3, notice: { tone: 'success', title: 'Scan complete' } })
  assert.deepEqual(queue.visible[0], { id: 3, slot: 1, revision: 2, tone: 'success', title: 'Scan complete' })
})

test('applies reading time and gives Undo at least ten seconds', () => {
  assert.equal(toastDuration({ tone: 'info', title: 'A'.repeat(120) }), 7000)
  assert.equal(toastDuration({ tone: 'neutral', title: 'Changes discarded', action: { label: 'Undo' } }), 10000)
  for (const tone of ['warning', 'danger', 'progress']) assert.equal(toastDuration({ tone, title: tone }), undefined)
})

test('coalesces repeated scan results while updating the active progress card', () => {
  let queue = show(show(empty, 1, 'warning', 'Scan found issues'), 2, 'progress', 'Scanning')
  queue = changeToast(queue, { kind: 'update', id: 2, notice: { tone: 'warning', title: 'Scan found issues' } })
  assert.deepEqual(queue.visible.map(({ id, slot }) => [id, slot]), [[2, 2]])
})
