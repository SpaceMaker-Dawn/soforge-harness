import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeReadScope, resolveWorkspaceReadPath } from '@soforge/harness-tool'

/**
 * Agent Long Task 规范：read_workspace 的纯路径判定。
 *
 * 白名单按路径段比较；绝对值、盘符、反斜杠、`..`/`.`、`~` 与控制字符在调用边界直接拒；
 * `readScope` 为空即不可读（fail closed）。
 */
test('readScope 归一：相对路径去重，非法条目整表拒绝', () => {
  assert.deepEqual(normalizeReadScope(['outputs/articles', 'outputs/articles/', 'outputs/notes']), {
    ok: true,
    entries: ['outputs/articles', 'outputs/notes'],
  })
  assert.deepEqual(normalizeReadScope(undefined), { ok: true, entries: [] })
  for (const bad of [['../x'], ['/abs'], ['C:/x'], ['a\\b'], ['a/./b'], ['~/x'], [42]]) {
    assert.equal(normalizeReadScope(bad).ok, false, JSON.stringify(bad))
  }
})

test('读取路径白名单：前缀按段匹配，越界与非法形制拒绝', () => {
  const scope = ['outputs/articles']
  assert.deepEqual(resolveWorkspaceReadPath('outputs/articles/ch1.md', scope), {
    ok: true,
    relPath: 'outputs/articles/ch1.md',
  })
  assert.deepEqual(resolveWorkspaceReadPath('outputs/articles/卷1/ch1.md', scope), {
    ok: true,
    relPath: 'outputs/articles/卷1/ch1.md',
  })
  assert.equal(resolveWorkspaceReadPath('outputs/articles-other/ch1.md', scope).ok, false, '前缀必须按段匹配')
  assert.equal(resolveWorkspaceReadPath('outputs/articles/../secret.md', scope).ok, false)
  assert.equal(resolveWorkspaceReadPath('/etc/passwd', scope).ok, false)
  assert.equal(resolveWorkspaceReadPath('C:/Windows/win.ini', scope).ok, false)
  assert.equal(resolveWorkspaceReadPath('outputs\\articles\\ch1.md', scope).ok, false)
  assert.equal(resolveWorkspaceReadPath('outputs/articles/ch1.md', []).ok, false, '空白名单＝不可读')
  assert.equal(resolveWorkspaceReadPath('', scope).ok, false)
})
