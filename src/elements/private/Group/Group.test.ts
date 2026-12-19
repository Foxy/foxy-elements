import { expect, fixture } from '@open-wc/testing';
import { createModel } from '@xstate/test';
import { createMachine } from 'xstate';
import { Group } from './Group';

customElements.define('x-group', Group);

async function testContent(element: Group) {
  await element.requestUpdate();
  Array.from(element.children).every(child => expect(child).to.be.visible);
}

async function testHeader(element: Group) {
  await element.requestUpdate();
  expect(element.shadowRoot!.querySelector('slot[name=header]')).to.exist;
}

async function testFrame(element: Group) {
  await element.requestUpdate();
  const selector = '.bg-panel.overflow-hidden';
  const frame = element.shadowRoot!.querySelector(selector);
  expect(frame).to.be.visible;
}

async function testDefault(element: Group) {
  await element.requestUpdate();
  expect(() => testHeader(element)).to.throw;
  expect(() => testFrame(element)).to.throw;
}

const machine = createMachine({
  initial: 'default',
  states: {
    withContent: { meta: { test: testContent } },
    withHeader: { meta: { test: testHeader } },
    withFrame: { meta: { test: testFrame } },
    default: { meta: { test: testDefault } },
  },
  on: {
    TEST_CONTENT: 'withContent',
    TEST_HEADER: 'withHeader',
    TEST_FRAME: 'withFrame',
  },
});

const model = createModel<Group>(machine).withEvents({
  TEST_CONTENT: { exec: element => void (element.innerHTML = '<div>Test content</div>') },
  TEST_FRAME: { exec: element => void (element.frame = true) },
});

describe('Group', () => {
  model.getSimplePathPlans().forEach(plan => {
    describe(plan.description, () => {
      plan.paths.forEach(path => {
        it(path.description, async () => path.test(await fixture('<x-group></x-group>')));
      });
    });
  });

  describe('has full coverage', () => {
    it('yes', () => model.testCoverage());
  });
});

describe('Group part tokens', () => {
  async function frameBackground(tokens = '') {
    const wrapper = await fixture<HTMLDivElement>(`
      <div style="--lumo-contrast-5pct: rgb(10, 20, 30); ${tokens}">
        <x-group frame><div>Test content</div></x-group>
      </div>
    `);

    const group = wrapper.querySelector('x-group') as Group;
    await group.updateComplete;
    return getComputedStyle(group.shadowRoot!.querySelector('.overflow-hidden')!).backgroundColor;
  }

  it('paints the frame contrast-5pct by default', async () => {
    expect(await frameBackground()).to.equal('rgb(10, 20, 30)');
  });

  it('paints the frame with --lumo-panel-background', async () => {
    expect(await frameBackground('--lumo-panel-background: rgb(1, 2, 3)')).to.equal('rgb(1, 2, 3)');
  });
});
