#!/usr/bin/env node
// NSIS 载荷架构支路的反向臂（仓内常驻取证件：只写 build/release-pack-arms/，被 .gitignore 忽略）。
// 命题：`desktop/windows/amd64/setup` 的架构轴不因「容器是安装包」而免检——
// electron-builder 的 NSIS 安装器外层 PE 恒是 32 位 stub（0x14c），载荷架构要看同目录 win-unpacked 的主程序 exe。
// 判据同 skill `release-packaging`：每条臂都要按预期红／绿，红不到就是闸门是假的。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, 'build', 'release-pack-arms');
const PACK = path.join(ROOT, 'scripts', 'release-pack.cjs');
const PE = (machine) => { const b = Buffer.alloc(4096); b.write('MZ', 0); b.writeUInt32LE(64, 0x3c); b.write('PE\0\0', 64); b.writeUInt16LE(machine, 64 + 4); return b; };
fs.rmSync(WORK, { recursive: true, force: true });

const mk = (dir, stub, payload) => {
  fs.mkdirSync(path.join(WORK, dir), { recursive: true });
  fs.writeFileSync(path.join(WORK, dir, 'SoForge Harness Setup 0.1.0.exe'), PE(stub));
  if (payload !== null) {
    fs.mkdirSync(path.join(WORK, dir, 'win-unpacked'), { recursive: true });
    payload.forEach(([n, m]) => fs.writeFileSync(path.join(WORK, dir, 'win-unpacked', n), PE(m)));
  }
  return path.relative(ROOT, path.join(WORK, dir)).split(path.sep).join('/') + '/* Setup *.exe';
};
const run = (args, outDir) => {
  const r = cp.spawnSync(process.execPath, [PACK, '--repo', ROOT, ...args, '--out', outDir], { encoding: 'utf8' });
  return { rc: r.status, text: String(r.stdout || '') + String(r.stderr || '') };
};
const row = (text) => (text.match(/desktop\/windows[^\n]*/) || ['—'])[0].trim().slice(0, 160);

const arms = [
  ['A2 stub=i386 且无 win-unpacked 载荷件', mk('a2', 0x014c, null), 'amd64', '取不到 win-unpacked 载荷件'],
  ['A3 stub=i386 载荷只有 i386', mk('a3', 0x014c, [['SoForge Harness.exe', 0x014c]]), 'amd64', '里没有 amd64 架构件'],
  ['A4 stub=i386 载荷含 amd64（正向对照）', mk('a4', 0x014c, [['elevate.exe', 0x014c], ['SoForge Harness.exe', 0x8664]]), 'amd64', null],
  ['A5 档位改说 arm64、载荷仍是 amd64', mk('a5', 0x014c, [['SoForge Harness.exe', 0x8664]]), 'arm64', '里没有 arm64 架构件'],
  ['A6 stub=i386 且载荷件全非 PE', mk('a6', 0x014c, [['junk.exe', 0]]), 'amd64', '取不到 win-unpacked 载荷件'],
];
// A6 的载荷件不是 PE（首两字节不是 MZ）——machine 读不出时按「无实物支撑」判红，不按「匹配失败」放过。
fs.writeFileSync(path.join(WORK, 'a6', 'win-unpacked', 'junk.exe'), Buffer.alloc(4096, 7));

let off = 0, n = 0;
// A1 用仓内真产物与真配置跑 desktop 轨；上游安装包未产时点名降级，不拿仿件冒充真产物。
const realInstaller = fs.existsSync(path.join(ROOT, 'build', 'desktop', 'win-unpacked'));
{
  const label = 'A1 真 NSIS 安装包（config/packaging.yml desktop 轨）';
  n++;
  if (!realInstaller) {
    console.log('1 ' + label.padEnd(40) + ' SKIP | 上游产物不在位（先跑 npm run build:win --workspace=@soforge/desktop）');
  } else {
    const r = run(['--config', path.join(ROOT, 'config', 'packaging.yml'), 'desktop'], path.join(WORK, 'out1'));
    const ok = r.rc === 0 && /载荷架构 amd64/.test(r.text);
    if (!ok) off++;
    console.log('1 ' + label.padEnd(40) + ' rc=' + r.rc + ' | ' + (ok ? '符合预期（真产物绿且带载荷读数）' : '不符') + '\n      ' + row(r.text));
  }
}
arms.forEach(([label, from, arch, expect], i) => {
  n++;
  const cf = path.join(WORK, 'a' + (i + 2) + '.yml');
  // 仿件 descriptor 也按范式形制写（YAML 子集），免得取证件跑出一堆「JSON 旧形制」噪声读数。
  const yml = ['domain: soforge', 'versionInPackage: false', 'tracks:', '  desktop:', '    engine: collect',
    '    targets:', '      - os: windows', '        arch: ' + arch, '        flavor: setup', '        from: ' + from].join('\n') + '\n';
  fs.writeFileSync(cf, yml);
  const { rc, text } = run(['--config', cf], path.join(WORK, 'out' + (i + 2)));
  let verdict;
  if (expect === null) verdict = rc === 0 && /载荷架构 amd64/.test(text) ? '符合预期（绿且带载荷读数）' : '不符：rc=' + rc;
  else verdict = rc !== 0 && text.includes(expect) ? '符合预期（红）' : '不符：rc=' + rc + ' 未命中「' + expect + '」';
  if (!verdict.startsWith('符合')) off++;
  console.log((i + 2) + ' ' + label.padEnd(40) + ' rc=' + rc + ' | ' + verdict + '\n      ' + row(text));
});
console.log('臂数 ' + n + ' | 不符 ' + off + ' | 真产物臂 ' + (realInstaller ? '已跑' : '降级跳过'));
process.exit(off ? 1 : 0);
