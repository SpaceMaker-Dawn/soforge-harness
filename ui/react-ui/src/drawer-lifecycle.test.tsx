import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UiDrawer } from './components/UiDrawer.js';

function drawer(props: Partial<Parameters<typeof UiDrawer>[0]> = {}) {
  const onOpenChange = vi.fn();
  return {
    onOpenChange,
    element: (
      <UiDrawer open title="高级" onOpenChange={onOpenChange} {...props}>
        抽屉内容
      </UiDrawer>
    )
  };
}

describe('UiDrawer 开合生命周期', () => {
  it('关闭状态下不渲染任何节点', () => {
    const { onOpenChange, element } = drawer({ open: false });
    render(element);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByText('抽屉内容')).not.toBeInTheDocument();
  });

  it('打开后进入展开态，遮罩带 data-state=open', async () => {
    const { element } = drawer();
    const { container } = render(element);
    expect(screen.getByText('抽屉内容')).toBeInTheDocument();
    await waitFor(() => {
      expect(container.ownerDocument.querySelector('.ui-drawer-overlay')).toHaveAttribute(
        'data-state',
        'open'
      );
    });
  });

  it('关闭时先播退场再卸载，期间标记 aria-hidden 且不响应点击', async () => {
    const { onOpenChange, element } = drawer();
    const { rerender, container } = render(element);
    const doc = container.ownerDocument;
    await waitFor(() => {
      expect(doc.querySelector('.ui-drawer-overlay')).toHaveAttribute('data-state', 'open');
    });

    rerender(
      <UiDrawer open={false} title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </UiDrawer>
    );

    // 退场期间面板仍在 DOM 里，但已切成收起态并退出无障碍树
    const overlay = doc.querySelector('.ui-drawer-overlay');
    expect(screen.getByText('抽屉内容')).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-state', 'closed');
    expect(overlay).toHaveAttribute('aria-hidden', 'true');

    await waitFor(
      () => {
        expect(screen.queryByText('抽屉内容')).not.toBeInTheDocument();
      },
      { timeout: 1000 }
    );
  });

  it('重新打开会取消未完成的退场', async () => {
    const { onOpenChange, element } = drawer();
    const { rerender, container } = render(element);
    const doc = container.ownerDocument;

    rerender(
      <UiDrawer open={false} title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </UiDrawer>
    );
    rerender(
      <UiDrawer open title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </UiDrawer>
    );

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByText('抽屉内容')).toBeInTheDocument();
    expect(doc.querySelector('.ui-drawer-overlay')).toHaveAttribute('data-state', 'open');
  });

  it('Esc 与遮罩点击仍然只上报一次关闭', async () => {
    const user = userEvent.setup();
    const { onOpenChange, element } = drawer();
    const { container } = render(element);
    const doc = container.ownerDocument;
    await waitFor(() => {
      expect(doc.querySelector('.ui-drawer-overlay')).toHaveAttribute('data-state', 'open');
    });

    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    const overlay = doc.querySelector('.ui-drawer-overlay');
    expect(overlay).not.toBeNull();
    await user.click(overlay as HTMLElement);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });
});

/** `styles.css` 里 `.ui-drawer` 的收起态选择器基形（退场动画与首帧挂载共用这一态） */
const CLOSED = ".ui-drawer-overlay[data-state='closed']";

/** 粗解析样式表为「选择器 + 声明块」：jsdom 不做层叠合成，命中测试只能按产物串断言 */
function styleRules(css: string): Array<{ selector: string; body: string }> {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Array<{ selector: string; body: string }> = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(stripped)) !== null) {
    // @media 收尾的 `}` 会混进下一条规则的选择器文本里，按最后一个 `}` 切掉
    const selector = match[1]
      .slice(match[1].lastIndexOf('}') + 1)
      .trim()
      .replace(/\s+/g, ' ');
    if (!selector || selector.startsWith('@')) continue;
    rules.push({ selector, body: match[2] });
  }
  return rules;
}

function selectorParts(selector: string): string[] {
  return selector
    .split(',')
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

describe('UiDrawer 退场点穿回归锁', () => {
  const rules = () =>
    styleRules(readFileSync(resolve(process.cwd(), 'src/styles/styles.css'), 'utf8'));

  it('收起态不再在遮罩上提前放行点击，改由面板自身退出交互', () => {
    const all = rules();
    // 缺陷形制：`.ui-drawer-overlay[data-state='closed'] { pointer-events: none; }`
    // 让整棵子树在退场窗口内不吃点击，背层被点穿
    const overlaySelf = all.filter((rule) => selectorParts(rule.selector).includes(CLOSED));
    for (const rule of overlaySelf) {
      expect(rule.body).not.toMatch(/pointer-events\s*:\s*none/);
    }

    const panelGuard = all.filter((rule) =>
      selectorParts(rule.selector).some((part) => part.startsWith(`${CLOSED} >`)),
    );
    expect(panelGuard.length).toBeGreaterThanOrEqual(1);
    expect(
      panelGuard.some(
        (rule) =>
          /pointer-events\s*:\s*none/.test(rule.body) &&
          // 必须落在面板节点本身，罩在 `> .ui-drawer__body` 这类内层元素上会漏掉 header/footer 的按钮
          selectorParts(rule.selector).some((part) => /> \.ui-drawer(?![\w-])/.test(part)),
      ),
    ).toBe(true);
    // 不用 !important 抬特异性：靠选择器形制本身压过基规则
    for (const rule of panelGuard) {
      expect(rule.body).not.toContain('!important');
    }
  });

  it('展开态的面板仍可点击，兜底不会把抽屉整块禁交互', () => {
    const leaking = rules().filter((rule) =>
      selectorParts(rule.selector).some(
        (part) => /^(?:\.ui-drawer-overlay\s+)?\.ui-drawer$/.test(part) &&
          /pointer-events\s*:\s*none/.test(rule.body),
      ),
    );
    expect(leaking).toHaveLength(0);
  });

  it('退场期间遮罩节点仍是拦截态，点它不会二次上报关闭，卸载后才释放', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender, container } = render(
      <UiDrawer open title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </UiDrawer>,
    );
    const doc = container.ownerDocument;
    await waitFor(() => {
      expect(doc.querySelector('.ui-drawer-overlay')).toHaveAttribute('data-state', 'open');
    });

    rerender(
      <UiDrawer open={false} title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </UiDrawer>,
    );

    const overlay = doc.querySelector('.ui-drawer-overlay');
    expect(overlay).toBeInstanceOf(HTMLElement);
    // 拦截态一直挂到卸载：data-state 序列是 open → closed → 节点消失，无中间态
    expect(overlay).toHaveAttribute('data-state', 'closed');
    expect(overlay).toHaveAttribute('aria-hidden', 'true');
    // 新选择器用的是子代组合器，得证明它真能命中这棵 DOM（面板确实是遮罩的直接子节点）
    expect((overlay as HTMLElement).querySelector(':scope > .ui-drawer')).not.toBeNull();

    await user.click(overlay as HTMLElement);
    expect(onOpenChange).not.toHaveBeenCalled();

    await waitFor(
      () => {
        expect(doc.querySelector('.ui-drawer-overlay')).toBeNull();
      },
      { timeout: 1000 },
    );
  });
});
