import { fixture, expect, html, oneEvent, aTimeout } from '@open-wc/testing';
import * as sinon from 'sinon';
import { Item, ItemsForm } from './ItemsForm';
import { MockItem } from '../../../mocks/FxItem';
import { Dropdown, ErrorScreen } from '../../private/index';
import { FIXTURE_STORE, stubCatalog } from '../../storefront/lib/fixtures';
import type { CatalogStub } from '../../storefront/lib/fixtures';

const cartWideFields = ['sub_token', 'sub_modify', 'sub_restart', 'sub_cancel'];

/**
 * Avoid CustomElementsRegistry collisions
 *
 * not using defineCE because lit-html doesn't support dynamic tags by default.
 */
class TestItemsForm extends ItemsForm {
  public static get scopedElements(): Record<string, unknown> {
    return {
      'x-error-screen': ErrorScreen,
      'foxy-internal-button': customElements.get('foxy-internal-button'),
      'x-dropdown': Dropdown,
      'x-item': MockItem,
    };
  }
}

class TestRegularItemsForm extends ItemsForm {
  constructor() {
    super();
  }
}

class TestMockItem extends MockItem {
  constructor() {
    super();
  }
}

customElements.define('test-items-form', TestItemsForm);
customElements.define('x-testitem', TestMockItem);
customElements.define('test-items-form-regular', TestRegularItemsForm);

describe('The form should allow new items to be added and removed', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('Should recognize new items added as JS array', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form
        store="test.foxycart.com"
        currency="usd"
        items='[{"name":"Alpha","price":"75.95"},{"name":"Alpha1","price":"64.95"}]'
      >
      </test-items-form>
    `);
    await el.requestUpdate();
    const items = el.querySelectorAll('[data-item]');
    expect(items).to.have.lengthOf(2);
  });

  it('Should recognize new items added as foxy-item', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com">
        <x-testitem name="Beta1" price="10"></x-testitem>
        <x-testitem name="Beta2" price="10"></x-testitem>
        <x-testitem name="Beta3" price="10"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    // Items will be found in the DOM even if not recognized by ItemsForm
    // So we check if the price was properly updated
    expect((el as ItemsForm).total).to.equal(30);
  });

  it('Should recognize changes to JS array', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form
        currency="usd"
        store="test.foxycart.com"
        items='[{"name": "GammaOrig1", "price": "1"}, {"name": "GammaOrig2", "price": "2"}]'
      ></test-items-form>
    `);
    await el.requestUpdate();
    let items = el.querySelectorAll('[data-item]');
    expect(items).to.have.lengthOf(2);
    // Increase the number of items
    (el as ItemsForm).items = [
      { name: 'GammaNew1', price: 1 },
      { name: 'GammaNew2', price: 2 },
      { name: 'GammaNew3', price: 3 },
    ];
    await el.requestUpdate();
    items = el.querySelectorAll('[data-item]');
    expect(items).to.have.lengthOf(3);
    // Decrease the number of items
    (el as ItemsForm).items = [(el as ItemsForm).items[0]];
    await el.requestUpdate();
    items = el.querySelectorAll('[data-item]');
    expect(items).to.have.lengthOf(1);
  });

  it('Should recognize new items added later as item tags', async function () {
    const el = await formWith2items(10, 10);
    expect((el as ItemsForm).total).to.equal(20);
    const lateItem = document.createElement('x-testitem') as MockItem;
    lateItem.price = 20;
    el.appendChild(lateItem);
    await el.requestUpdate();
    expect((el as ItemsForm).total).to.equal(40);
  });

  it('Should recognize child items removed from the DOM', async function () {
    const el = await formWith2items(10, 10);
    const toRemove = el.querySelector('#first');
    if (toRemove) {
      el.removeChild(toRemove);
    }
    await el.requestUpdate();
    expect((el as ItemsForm).total).to.equal(10);
  });

  it('Should add new valid items', async function () {
    const el = await formWith2items(10, 10);
    (el as ItemsForm).addItems([{ name: 'p3', price: 10 }]);
    await el.requestUpdate();
    const items = el.querySelectorAll('[data-item]');
    expect(items).to.exist;
    expect(items.length).to.equal(3);
  });

  it('Should remove items by item id', async function () {
    const el = await formWith2items(10, 10);
    let items = el.querySelectorAll('[data-item]');
    const pid = (items[0] as MockItem).pid;
    el.removeItems([pid]);
    await el.requestUpdate();
    items = el.querySelectorAll('[data-item]');
    expect(items).to.exist;
    expect(items.length).to.equal(1);
  });

  it('Should provide new items its currency', async function () {
    // Create the ItemsForm instance directly to avoid overrwriting createItem
    const el = await fixture(
      html`<test-items-form-regular currency="usd"></test-items-form-regular>`
    );
    const p = (el as ItemsForm).createItem({});
    expect((p as MockItem).currency).to.equal('usd');
  });

  it('Should listen to changes in child elements', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    const input = document.createElement('input');
    const listener = oneEvent(input, 'change');
    const changeSpy = sinon.spy(el as any, '__itemChange');
    el.appendChild(input);
    await el.requestUpdate();
    input.dispatchEvent(new CustomEvent('change', { detail: 'changing' }));
    await listener;
    await aTimeout(3);
    expect(changeSpy.called).to.be.true;
    expect(changeSpy.firstCall.args[0].detail).to.equal('changing');
  });
});

describe('The form should allow items to be retrieved', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('should allow items to be retrieved', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    expect(el.items.length).to.equal(2);
    expect(el.items[0].price).to.equal(10);
    expect(el.items[1].price).to.equal(10);
  });

  it('Should update the items property', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    el.items = [{ name: 'Foo', price: 30 }];
    await el.requestUpdate();
    expect(el.items[0].price).to.equal(30);
    expect(el.items[0].name).to.equal('Foo');
  });

  it('Should update the items themselves', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    el.items[0].price = 2;
    el.items[0].name = 'foobarbaz';
    el.items[1].price = 2;
    el.items[1].name = 'foobarbaz';
    await el.requestUpdate();
    expect(el.items[0].price).to.equal(2);
    expect(el.items[0].name).to.equal('foobarbaz');
    expect(el.items[1].price).to.equal(2);
    expect(el.items[1].name).to.equal('foobarbaz');
  });

  it('Should not pollute items with illegal values', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    try {
      el.items[0].foo = 'bar';
      el.items[0].bar = 'foo';
      await el.requestUpdate();
    } catch (e) {
      expect(e instanceof TypeError).to.be.true;
    } finally {
      expect(el.items[0].foo).not.to.exist;
      expect(el.items[0].bar).not.to.exist;
    }
  });
});

describe('The form should remain valid', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  let xhr: sinon.SinonFakeXMLHttpRequestStatic;
  let requests: sinon.SinonFakeXMLHttpRequest[];
  let logSpy: sinon.SinonStub;

  beforeEach(function () {
    xhr = sinon.useFakeXMLHttpRequest();
    requests = [];
    xhr.onCreate = (xhr: sinon.SinonFakeXMLHttpRequest) => {
      sinon.stub(xhr as unknown as XMLHttpRequest, 'send');
      requests.push(xhr);
    };
    logSpy = sinon.stub(console, 'error');
  });

  afterEach(function () {
    xhr.restore();
    logSpy.restore();
  });

  it('Should not send a new order with empty items', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com">
        <x-testitem name="p1" price="10.00" quantity="0"></x-testitem>
        <x-testitem name="p2" price="10.00" quantity="0"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form).to.exist;
    expect(new FormData(form)).to.be.empty;
  });

  it('Should not allow negative prices or quantities', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com">
        <x-testitem name="p1" price="-10.00"></x-testitem>
        <x-testitem name="p2" price="10.00" quantity="-3"></x-testitem>
        <x-testitem name="p3" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    expect(el.shadowRoot).to.exist;
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form).to.exist;
    expect(valuesFromField(new FormData(form), 'price').every(v => Number(v) >= 0)).to.be.true;
  });

  interface FrequencyFormatTest {
    it: string;
    frequencies: string[] | null | string;
    logHappens: boolean;
  }
  const frequencyTests: FrequencyFormatTest[] = [
    {
      it: 'Should accept valid frequencies',
      frequencies: ['5d', '10d', '15d', '1m', '1y', '.5m'],
      logHappens: false,
    },
    {
      it: 'Should reject numeric frequencies',
      frequencies: ['5', '10d'],
      logHappens: true,
    },
    {
      it: 'Should reject empty string frequencies',
      frequencies: [''],
      logHappens: true,
    },
    {
      it: 'Should not accept string frequencies, it must be an array',
      frequencies: '5d, 10d',
      logHappens: true,
    },
    {
      it: 'Should not accept null frequency, it must be an array, ',
      frequencies: null,
      logHappens: true,
    },
  ];

  for (const t of frequencyTests) {
    it(t.it, async function () {
      const el = await fixture<ItemsForm>(html`
        <test-items-form
          store="test.foxycart.com"
          currency="usd"
          frequencies="${JSON.stringify(t.frequencies)}"
        >
          <x-testitem name="p3" price="10.00" quantity="3"></x-testitem>
        </test-items-form>
      `);
      await el.requestUpdate();
      expect(logSpy.calledWith('Invalid frequency')).to.equal(t.logHappens);
    });
  }

  interface DateFormatTest {
    it: string;
    dates: string[];
    dateType: string;
    logMessage: string;
    logHappens: boolean;
  }
  const tomorrow = new Date(new Date().getTime() + 24 * 60 * 60 * 1000);
  const tomorrowStr = tomorrow.toISOString().replace(/(-|T.*)/g, '');
  const dateFormatsTests: DateFormatTest[] = [
    {
      it: 'Should accept valid start date formats',
      dates: ['20201010', '20', '2', '1d', '12w', '2y', '10m'],
      logMessage: 'Invalid start date',
      dateType: 'start',
      logHappens: false,
    },
    {
      it: 'Should not accept invalid start date formats',
      dates: ['202010100', '80', '.5m', 'tomorrow', 'today', '-1'],
      logMessage: 'Invalid start date',
      dateType: 'start',
      logHappens: true,
    },
    {
      it: 'Should accept valid end date formats',
      dates: [tomorrowStr, '20', '2', '1d', '12w', '2y', '10m'],
      logMessage: 'Invalid end date',
      dateType: 'end',
      logHappens: false,
    },
    {
      it: 'Should not accept invalid end date formats',
      dates: ['20191010', '219810100', '80', '.5m', 'tomorrow', '-1'],
      dateType: 'end',
      logMessage: 'Invalid end date',
      logHappens: true,
    },
  ];
  for (const t of dateFormatsTests) {
    it(t.it, async function () {
      for (const d of t.dates) {
        const el = await fixture<ItemsForm>(html`
          <test-items-form
            currency="usd"
            store="test.foxycart.com"
            frequencies='["5d", "10d"]'
            sub_enddate="${t.dateType == 'end' ? d : ''}"
            sub_startdate="${t.dateType == 'start' ? d : ''}"
          >
            <x-testitem name="p3" price="10.00"></x-testitem>
          </test-items-form>
        `);
        await el.requestUpdate();
        expect(logSpy.calledWith(t.logMessage)).to.equal(t.logHappens);
      }
    });
  }
});

describe('The form should be aware of its items', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('Shows the total price of the items added as tags', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com">
        <x-testitem name="p1" price="10.00" quantity="3"></x-testitem>
        <x-testitem name="p2" price="10.00" quantity="1"></x-testitem>
        <x-testitem name="p3" price="10.00" quantity="2"></x-testitem>
        <x-testitem name="p4" price="10.00" quantity="1"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    expect((el as ItemsForm).total).to.equal(70);
  });

  it('Shows the total price of the items added as arrays ', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form
        store="test.foxycart.com"
        items='[ {"name": "p1", "price":"10.00"}, {"name": "p2", "price":"10.00"}, {"name": "p3", "price":"10.00", "quantity": "2"}, {"name":"p4","price": "10"} ]'
      >
      </test-items-form>
    `);
    await el.requestUpdate();
    expect((el as ItemsForm).total).to.equal(50);
  });

  it('Update the total price as quantities change', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com">
        <x-testitem name="p1" price="10.00" quantity="3"></x-testitem>
        <x-testitem name="p2" price="10.00"></x-testitem>
        <x-testitem name="p3" price="10.00" quantity="2"></x-testitem>
        <x-testitem name="p4" price="10.00"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    expect((el as ItemsForm).total).to.equal(70);
    const firstItem = el.querySelector('[data-item]');
    expect(firstItem).to.exist;
    const m = firstItem as MockItem;
    m.quantity = 30;
    m.dispatchEvent(new Event('change'));
    await el.requestUpdate();
    expect((el as ItemsForm).total).to.equal(340);
  });
});

describe('The form should add frequency fields', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('Should provide field to choose frequencies', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" frequencies='["1m", "3m"]'>
        <x-testitem name="p1" price="10.00"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const freqInput = el.shadowRoot?.querySelector('[name=frequency]');
    expect(freqInput).to.exist;
  });
});

describe('The form submits a valid POST to forxycart', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  const sig64 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const signatures = {
    name: sig64,
    code: sig64,
    price: sig64,
    quantity: sig64,
    sub_modify: sig64,
    sub_restart: sig64,
  };
  let xhr: sinon.SinonFakeXMLHttpRequestStatic;
  let requests: sinon.SinonFakeXMLHttpRequest[];
  let logSpy: sinon.SinonStub;

  beforeEach(function () {
    xhr = sinon.useFakeXMLHttpRequest();
    requests = [];
    xhr.onCreate = (xhr: sinon.SinonFakeXMLHttpRequest) => {
      sinon.stub(xhr as unknown as XMLHttpRequest, 'send');
      requests.push(xhr);
    };
    logSpy = sinon.stub(console, 'error');
  });

  afterEach(function () {
    xhr.restore();
    logSpy.restore();
  });

  it('Prepends ids to the items', async function () {
    const el = await formWith2items(10, 10);
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form).to.exist;
    const fd = new FormData(form);
    for (const k of fd.keys()) {
      if (k != 'cart') {
        if (!cartWideFields.includes(k)) {
          expect(k.match(/^\d+:.*$/)!.index).to.equal(0);
        }
      }
    }
  });

  it('Uses signed versions of field names', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form
        currency="usd"
        store="test.foxycart.com"
        signatures="${JSON.stringify(signatures)}"
      >
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
        <x-testitem name="p2" code="MyCode2" price="10.00" quantity="1"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const items = el.querySelectorAll('[data-item]');
    expect(items).to.exist;
    let last: MockItem | null = null;
    for (const p of items) {
      (p as MockItem).signatures = signatures;
      last = p as MockItem;
    }
    if (last) {
      last.dispatchEvent(new CustomEvent('change'));
    }
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form).to.exist;
    const fd = new FormData(form);
    for (const [k] of fd.entries()) {
      if (k != 'cart') {
        expect(k).to.match(/.*signed.*/);
      }
    }
  });

  it('Does not create empty frequency field', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" frequencies="">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const frequencyField = el.shadowRoot?.querySelector('[name=frequency]');
    expect(frequencyField).not.to.exist;
  });

  it('Sends valid subscription fields', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form
        currency="usd"
        store="test.foxycart.com"
        frequencies='["1d", "2d", "10d"]'
        sub_startdate="1m"
        sub_enddate="1y"
      >
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const frequencyField = el.shadowRoot?.querySelector('[name=frequency]');
    expect(frequencyField).to.exist;
    frequencyField?.dispatchEvent(new CustomEvent('change', { detail: '1d' }));
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    let freqFound = false;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/sub_frequency||signed/)) {
        freqFound = true;
        break;
      }
    }
    expect(freqFound).to.be.true;
  });

  it('Avoids sending empty subscription fields', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" sub_frequency="1m">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      expect(e[0].match(/.*sub_startdate$/)).not.to.exist;
      expect(e[0].match(/.*sub_subenddate/)).not.to.exist;
    }
  });

  it('Adds the same frequency information to all products', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form
        currency="usd"
        store="test.foxycart.com"
        sub_startdate="30"
        sub_enddate="22220101"
        sub_frequency="3m"
      >
        <x-testitem name="I have freq" code="MyCode" price="10.00" quantity="3"></x-testitem>
        <x-testitem name="Me too" code="MyCode" price="10.00" quantity="3"></x-testitem>
        <x-testitem name="So do I" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    const freqStartEnd = [0, 0, 0];
    const allentries: any = [];
    for (const e of new FormData(form).entries()) {
      allentries.push(e);
    }
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_frequency/)) {
        freqStartEnd[0] += 1;
        expect(e[1]).to.equal('3m');
      }
      if (e[0].match(/.*sub_startdate/)) {
        freqStartEnd[1] += 1;
        expect(e[1]).to.equal('30');
      }
      if (e[0].match(/.*sub_enddate/)) {
        freqStartEnd[2] += 1;
        expect(e[1]).to.equal('22220101');
      }
    }
    expect(freqStartEnd).to.deep.equal([3, 3, 3]);
  });

  it('Defaults sub_modify to replace', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_modify/)) {
        expect(e[1]).to.equal('replace');
      }
    }
  });

  it('Allow user to set sub_modify to append mode', async function () {
    let el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" sub_modify="">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    let form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_modify/)) {
        expect(e[1]).to.equal('');
      }
    }
    el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" sub_modify="append">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_modify/)) {
        expect(e[1]).to.equal('');
      }
    }
  });

  it('Defaults sub_restart to auto', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_restart/)) {
        expect(e[1]).to.equal('auto');
      }
    }
  });

  it('Allows user to set sub_restart to true', async function () {
    let el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" sub_restart="true">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    let form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_restart/)) {
        expect(e[1]).to.equal('true');
      }
    }
    el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" sub_restart="anythingelse">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_restart/)) {
        expect(e[1]).to.equal('auto');
      }
    }
  });

  it('Allow user to set sub_token', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" sub_token="retrievedurl">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    for (const e of new FormData(form).entries()) {
      if (e[0].match(/.*sub_token/)) {
        expect(e[1]).to.equal('retrievedurl');
      }
    }
  });
});

describe('The form directs the user to the proper destination', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('Uses the _top window', async function () {
    const el = await formWith2items(10, 10);
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form.target).to.equal('_top');
  });

  it('Allows user to change the window used', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form target="_parent" currency="usd" store="test.foxycart.com" sub_frequency="1m">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form.target).to.equal('_parent');
  });

  it('Goes directly to the checkout', async function () {
    const el = await formWith2items(10, 10);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(form).to.exist;
    expect(new FormData(form).get('cart')).to.equal('checkout');
  });

  it('Allows user to configure it to add products to cart', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form cart="add" currency="usd" store="test.foxycart.com" sub_frequency="1m">
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="3"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    const form = el.shadowRoot!.querySelector('form') as HTMLFormElement;
    expect(new FormData(form).get('cart')).to.equal('add');
  });
});

describe('The form reveals its state to the user', async function () {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  let xhr: sinon.SinonFakeXMLHttpRequestStatic;
  let requests: sinon.SinonFakeXMLHttpRequest[];
  let logSpy: sinon.SinonStub;

  beforeEach(function () {
    xhr = sinon.useFakeXMLHttpRequest();
    requests = [];
    xhr.onCreate = (xhr: sinon.SinonFakeXMLHttpRequest) => {
      sinon.stub(xhr as unknown as XMLHttpRequest, 'send');
      requests.push(xhr);
    };
    logSpy = sinon.stub(console, 'error');
  });

  afterEach(function () {
    xhr.restore();
    logSpy.restore();
  });

  it('Disables submit button when no item is valid', async function () {
    const el = await fixture<ItemsForm>(html`
      <test-items-form currency="usd" store="test.foxycart.com" frequencies='["1d", "2d", "10d"]'>
        <x-testitem name="p1" code="MyCode" price="10.00" quantity="0"></x-testitem>
      </test-items-form>
    `);
    await el.requestUpdate();
    expect(el.shadowRoot?.querySelector('[data-testid=submit][disabled]')).to.exist;
  });
});

/** Helper functions **/

async function formWith2items(price1: number, price2: number) {
  const el = await fixture<ItemsForm>(html`
    <test-items-form currency="usd" store="test.foxycart.com">
      <x-testitem id="first" data-item name="p1" price="${price1}"></x-testitem>
      <x-testitem id="second" name="p2" price="${price2}"></x-testitem>
    </test-items-form>
  `);
  await el.requestUpdate();
  return el as ItemsForm;
}

/**
 * Returns FormDataEntryValues for fields with a particular name, following
 * FoxyCart convention
 */
function valuesFromField(formData: FormData, name: string): FormDataEntryValue[] {
  const re = new RegExp(`\\d+:${name}(||.*)?`);
  const values: FormDataEntryValue[] = [];
  formData.forEach((value, key) => {
    if (key.match(re)) {
      values.push(value);
    }
  });
  return values;
}

describe('ItemsForm part tokens', () => {
  async function render(tokens = '') {
    const wrapper = await fixture<HTMLDivElement>(html`
      <div style=${tokens}>
        <test-items-form currency="usd" store="test.foxycart.com"></test-items-form>
      </div>
    `);

    const form = wrapper.querySelector('test-items-form') as ItemsForm;
    await form.updateComplete;
    return getComputedStyle(form);
  }

  it('has a transparent square backdrop by default', async () => {
    const style = await render();
    expect(style.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(style.paddingTop).to.equal('0px');
    expect(style.borderTopLeftRadius).to.equal('0px');
  });

  for (const [token, value, prop] of [
    ['--lumo-backdrop-background', 'rgb(1, 2, 3)', 'backgroundColor'],
    ['--lumo-backdrop-padding', '17px', 'paddingTop'],
    ['--lumo-backdrop-border-radius', '9px', 'borderTopLeftRadius'],
  ] as const) {
    it(`${token} styles the host`, async () => {
      expect((await render(`${token}: ${value}`))[prop]).to.equal(value);
    });
  }
});

describe('ItemsForm layout', () => {
  // This file defines no `foxy-items-form` or `foxy-item`, so the test uses tags of its own.
  customElements.define('test-layout-items-form', class extends ItemsForm {});
  customElements.define('test-layout-item', class extends Item {});

  it('lines up the photos of items with no description', async () => {
    const form = await fixture<ItemsForm>(html`
      <test-layout-items-form store="test.foxycart.com" currency="usd" style="width: 640px">
        <test-layout-item
          name="Enamel Camp Mug, 12 oz"
          price="16.4"
          code="MUG-ENAMEL-12"
          quantity="1"
        >
        </test-layout-item>
        <test-layout-item
          name="Steel Spork"
          price="7.95"
          code="SPORK-STEEL"
          quantity="1"
        ></test-layout-item>
        <test-layout-item name="Trail Map, Blue Ridge" price="12.5" code="MAP-BR-2026" quantity="1">
        </test-layout-item>
      </test-layout-items-form>
    `);

    await aTimeout(100);
    const lefts = [...form.querySelectorAll('test-layout-item')].map(item => {
      const preview = item.shadowRoot!.querySelector('.preview')!;
      return Math.round(preview.getBoundingClientRect().left);
    });

    expect(new Set(lefts).size).to.equal(1);
  });

  it('keeps child items inside their parent, beside its photo', async () => {
    const form = await fixture<ItemsForm>(html`
      <test-layout-items-form store="test.foxycart.com" currency="usd" style="width: 640px">
        <test-layout-item name="Camp Kitchen Set" price="54.5" code="KIT-CAMP" quantity="1">
          <test-layout-item slot="items" name="Steel Spork" price="7.95" code="SPORK-STEEL">
          </test-layout-item>
          <test-layout-item slot="items" name="Enamel Mug" price="16.4" code="MUG-ENAMEL-12">
          </test-layout-item>
        </test-layout-item>
        <test-layout-item name="Trail Map, Blue Ridge" price="12.5" code="MAP-BR-2026" quantity="1">
        </test-layout-item>
      </test-layout-items-form>
    `);

    await aTimeout(100);
    const [parent, map] = [...form.children] as Item[];
    const children = [...parent.querySelectorAll('test-layout-item')] as Item[];
    const box = (el: Element) => el.getBoundingClientRect();
    const parentBox = box(parent.shadowRoot!.querySelector('article')!);
    const parentPhoto = box(parent.shadowRoot!.querySelector('.preview')!);

    expect(children.map(child => child.hasAttribute('data-bundled'))).to.deep.equal([true, true]);
    for (const child of children) {
      const childBox = box(child);
      expect(childBox.left).to.be.at.least(parentPhoto.right);
      expect(childBox.top).to.be.at.least(parentBox.top);
      expect(childBox.bottom).to.be.at.most(parentBox.bottom);
    }

    const mapPhoto = box(map.shadowRoot!.querySelector('.preview')!);
    expect(Math.round(mapPhoto.left)).to.equal(Math.round(parentPhoto.left));
    expect(mapPhoto.top).to.be.at.least(parentBox.bottom);
  });
});

describe('ItemsForm store theme', () => {
  let stub: CatalogStub;
  let settingsRequests: string[];
  const realFetch = window.fetch;
  const OriginalResizeObserver = window.ResizeObserver;
  const themeStyle = () => document.head.querySelector('style[data-foxy-store-theme]');
  const settle = () => new Promise(resolve => setTimeout(resolve, 50));

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  beforeEach(() => {
    stub = stubCatalog();
    stub.look = { theme: { tokens: { 'primary-color': '#0057d9' }, custom_css: null } };
    settingsRequests = [];
    const stubbed = window.fetch;
    window.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.endsWith('/s/products/store/settings')) return stubbed(input, init);
      settingsRequests.push(url);
      return url.includes(FIXTURE_STORE)
        ? stubbed(input, init)
        : Promise.resolve(new Response('{}'));
    };
  });

  afterEach(() => {
    stub.restore();
    window.fetch = realFetch;
  });

  const mount = (attributes: string) =>
    fixture<ItemsForm>(`<test-items-form ${attributes} currency="usd"></test-items-form>`);

  it('has a reflected boolean property "storeTheme"', () => {
    expect(ItemsForm).to.have.deep.nested.property('properties.storeTheme', {
      type: Boolean,
      attribute: 'store-theme',
      noAccessor: true,
    });
    const element = document.createElement('test-items-form-regular') as ItemsForm;
    expect(element.storeTheme).to.be.false;
    element.storeTheme = true;
    expect(element.hasAttribute('store-theme')).to.be.true;
    element.removeAttribute('store-theme');
    expect(element.storeTheme).to.be.false;
  });

  it('asks for nothing and applies nothing without store-theme', async () => {
    await mount(`store="${FIXTURE_STORE}"`);
    await settle();
    expect(settingsRequests).to.have.length(0);
    expect(themeStyle()).to.be.null;
  });

  it('applies the theme of a store domain with store-theme', async () => {
    await mount(`store-theme store="${FIXTURE_STORE}"`);
    await settle();
    expect(settingsRequests).to.deep.equal([`https://${FIXTURE_STORE}/s/products/store/settings`]);
    expect(document.head.querySelectorAll('style[data-foxy-store-theme]')).to.have.length(1);
    expect(themeStyle()).to.have.attribute('data-foxy-store-theme', FIXTURE_STORE);
  });

  it('applies the theme of a bare store name with store-theme', async () => {
    await mount('store-theme store="demo-goods"');
    await settle();
    expect(settingsRequests).to.deep.equal([`https://${FIXTURE_STORE}/s/products/store/settings`]);
    expect(themeStyle()).to.exist;
  });

  it('follows the theme once store-theme is added later', async () => {
    const element = await mount(`store="${FIXTURE_STORE}"`);
    await settle();
    expect(themeStyle()).to.be.null;
    element.storeTheme = true;
    await settle();
    expect(themeStyle()).to.exist;
  });

  it('stops following when disconnected, and follows again when reconnected', async () => {
    const element = await mount(`store-theme store="${FIXTURE_STORE}"`);
    await settle();
    const parent = element.parentElement!;
    element.remove();
    themeStyle()?.remove();
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: {
          store: FIXTURE_STORE,
          settings: { theme: { tokens: { 'primary-color': '#112233' }, custom_css: null } },
        },
      })
    );
    expect(themeStyle()).to.be.null;
    parent.append(element);
    await settle();
    expect(themeStyle()).to.exist;
  });

  it('follows the new store when the store changes', async () => {
    const element = await mount(`store-theme store="${FIXTURE_STORE}"`);
    await settle();
    element.store = 'other.example.com';
    await settle();
    expect(settingsRequests).to.include('https://other.example.com/s/products/store/settings');
  });
});
