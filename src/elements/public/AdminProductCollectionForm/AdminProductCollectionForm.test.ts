import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductCollectionForm } from './AdminProductCollectionForm';
import { Data } from './types';
import { FetchEvent } from '../NucleonElement/FetchEvent';
import { createRouter } from '../../../server/index';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { getResourceId } from '@foxy.io/sdk/core';

describe('AdminProductCollectionForm', () => {
  it('imports and registers foxy-internal-text-control', () => {
    expect(customElements.get('foxy-internal-text-control')).to.exist;
  });

  it('imports and registers foxy-internal-number-control', () => {
    expect(customElements.get('foxy-internal-number-control')).to.exist;
  });

  it('imports and registers foxy-internal-resource-picker-control', () => {
    expect(customElements.get('foxy-internal-resource-picker-control')).to.exist;
  });

  it('imports and registers foxy-internal-summary-control', () => {
    expect(customElements.get('foxy-internal-summary-control')).to.exist;
  });

  it('imports and registers foxy-internal-form', () => {
    expect(customElements.get('foxy-internal-form')).to.exist;
  });

  it('imports and registers foxy-admin-product-collection-card', () => {
    expect(customElements.get('foxy-admin-product-collection-card')).to.exist;
  });

  it('imports and registers foxy-item-category-card', () => {
    expect(customElements.get('foxy-item-category-card')).to.exist;
  });

  it('imports and registers itself as foxy-admin-product-collection-form', () => {
    expect(customElements.get('foxy-admin-product-collection-form')).to.equal(
      AdminProductCollectionForm
    );
  });

  it('has a default i18n namespace "admin-product-collection-form"', () => {
    expect(AdminProductCollectionForm.defaultNS).to.equal('admin-product-collection-form');
  });

  it('extends InternalForm', () => {
    expect(new AdminProductCollectionForm()).to.be.instanceOf(InternalForm);
  });

  it('extends NucleonElement', () => {
    expect(new AdminProductCollectionForm()).to.be.instanceOf(NucleonElement);
  });

  describe('v8n', () => {
    function run(form: Partial<Data>): (string | true)[] {
      return AdminProductCollectionForm.v8n.map(rule => rule(form as Data, {} as Data));
    }

    it('flags missing name', () => {
      expect(run({ slug: 'a' })).to.include('name:v8n_required');
    });

    it('flags overly long name', () => {
      expect(run({ name: 'x'.repeat(256), slug: 'a' })).to.include('name:v8n_too_long');
    });

    it('flags missing slug', () => {
      expect(run({ name: 'X' })).to.include('slug:v8n_required');
    });

    it('flags overly long slug', () => {
      expect(run({ name: 'X', slug: 'x'.repeat(256) })).to.include('slug:v8n_too_long');
    });

    it('flags non-kebab-case slug', () => {
      expect(run({ name: 'X', slug: 'Bad Slug' })).to.include('slug:v8n_invalid');
      expect(run({ name: 'X', slug: 'bad_slug' })).to.include('slug:v8n_invalid');
      expect(run({ name: 'X', slug: '-leading' })).to.include('slug:v8n_invalid');
      expect(run({ name: 'X', slug: 'trailing-' })).to.include('slug:v8n_invalid');
    });

    it('passes for a valid kebab-case slug', () => {
      const errors = run({ name: 'Apparel', slug: 'apparel' }).filter(e => e !== true);
      expect(errors).to.deep.equal([]);
    });

    it('passes for a multi-word kebab-case slug', () => {
      const errors = run({ name: 'Mens Shirts', slug: 'mens-shirts' }).filter(e => e !== true);
      expect(errors).to.deep.equal([]);
    });

    it('takes only an https link of up to 500 characters as the image', () => {
      const valid = { name: 'X', slug: 'x' };
      const errors = (image: string | null) => run({ ...valid, image }).filter(e => e !== true);
      expect(errors(null)).to.deep.equal([]);
      expect(errors('https://images.example.test/a.jpg')).to.deep.equal([]);
      expect(errors('http://images.example.test/a.jpg')).to.include('image:v8n_invalid');
      expect(errors('https:// spaced.test/a.jpg')).to.include('image:v8n_invalid');
      expect(errors(`https://a.test/${'x'.repeat(500)}`)).to.include('image:v8n_too_long');
    });
  });

  describe('rendered structure', () => {
    it('binds the parent picker to the productCollections collection', async () => {
      const element = await fixture<AdminProductCollectionForm>(html`
        <foxy-admin-product-collection-form
          product-collections="https://demo.api/hapi/product_collections"
        ></foxy-admin-product-collection-form>
      `);
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="parent"]'
      ) as HTMLElement | null;
      expect(picker?.getAttribute('first')).to.equal('https://demo.api/hapi/product_collections');
      expect(picker?.getAttribute('property')).to.equal('parent_id');
    });

    it('shows the parent collection, and stores the id of the one picked', async () => {
      const router = createRouter();
      const element = await fixture<AdminProductCollectionForm>(html`
        <foxy-admin-product-collection-form
          href="https://demo.api/hapi/product_collections/2"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        ></foxy-admin-product-collection-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="parent"]'
      ) as HTMLElement & { getValue: () => unknown; setValue: (href: string) => void };

      expect(picker.getValue()).to.equal('https://demo.api/hapi/product_collections/1');

      picker.setValue('https://demo.api/hapi/product_collections/3');
      expect(element.form.parent_id).to.equal(3);

      picker.setValue('');
      expect(element.form.parent_id).to.be.null;
    });

    it("shows a new collection's parent beside the store's collections", async () => {
      for (const collections of [
        'https://demo.api/hapi/product_collections?store_id=0',
        'https://demo.api/hapi/stores/0/product_collections',
      ]) {
        const element = await fixture<AdminProductCollectionForm>(html`
          <foxy-admin-product-collection-form
            product-collections=${collections}
          ></foxy-admin-product-collection-form>
        `);
        const picker = element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="parent"]'
        ) as HTMLElement & { getValue: () => unknown };

        element.edit({ parent_id: 1 });
        expect(picker.getValue(), collections).to.equal(
          'https://demo.api/hapi/product_collections/1'
        );
      }
    });

    it('offers neither the collection itself nor one beneath it as its parent', async () => {
      const router = createRouter();
      const collections = 'https://demo.api/hapi/product_collections?store_id=0';
      const element = await fixture<AdminProductCollectionForm>(html`
        <foxy-admin-product-collection-form
          product-collections=${collections}
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        ></foxy-admin-product-collection-form>
      `);
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="parent"]'
      ) as HTMLElement & { extendFilter: ((params: URLSearchParams) => void) | null };
      const offered = async () => {
        const url = new URL(collections);
        picker.extendFilter?.(url.searchParams);
        const response = await router.handleRequest(new Request(url.toString()))!.handlerPromise;
        const page = await response.json();
        return page._embedded['fx:product_collections'].map((c: Data) =>
          getResourceId(c._links.self.href)
        );
      };

      expect(await offered(), 'a new one can go anywhere').to.deep.equal([0, 1, 2, 3]);

      // Apparel (1) holds Shirts (2); All Products (0) and Accessories (3) are elsewhere.
      element.href = 'https://demo.api/hapi/product_collections/1';
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      expect(await offered()).to.deep.equal([0, 3]);
    });

    describe('item category', () => {
      type Picker = HTMLElement & {
        getValue: () => unknown;
        setValue: (href: string) => void;
        searchFields: string[];
      };

      const categories = 'https://demo.api/hapi/item_categories?store_id=0';

      async function render(href = '') {
        const router = createRouter();
        const element = await fixture<AdminProductCollectionForm>(html`
          <foxy-admin-product-collection-form
            item-categories=${categories}
            href=${href}
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          ></foxy-admin-product-collection-form>
        `);
        if (href) await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
        const picker = element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="item-category"]'
        ) as Picker;
        return { element, picker };
      }

      it("picks from the store's item categories, searched by name or code", async () => {
        const { picker } = await render();
        expect(picker.getAttribute('first')).to.equal(categories);
        expect(picker.getAttribute('item')).to.equal('foxy-item-category-card');
        expect(picker.searchFields).to.deep.equal(['name', 'code']);
      });

      it("shows the collection's category", async () => {
        const { element, picker } = await render('https://demo.api/hapi/product_collections/1');
        const category = 'https://demo.api/hapi/item_categories/0';
        expect(element.data?.item_category_uri).to.equal(category);
        expect(element.data?._links['fx:item_category']?.href).to.equal(category);
        expect(picker.getValue()).to.equal(category);
      });

      it('stores the URI of the category picked, and null once cleared', async () => {
        const { element, picker } = await render('https://demo.api/hapi/product_collections/2');
        expect(element.form.item_category_uri).to.be.null;

        picker.setValue('https://demo.api/hapi/item_categories/1');
        expect(element.form.item_category_uri).to.equal('https://demo.api/hapi/item_categories/1');

        picker.setValue('');
        expect(element.form.item_category_uri).to.be.null;
      });

      it('saves the category picked', async () => {
        const { element, picker } = await render('https://demo.api/hapi/product_collections/2');
        picker.setValue('https://demo.api/hapi/item_categories/1');
        element.submit();
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });

        expect(element.data?.item_category_uri).to.equal('https://demo.api/hapi/item_categories/1');
        expect(element.data?._links['fx:item_category']?.href).to.equal(
          'https://demo.api/hapi/item_categories/1'
        );
      });
    });

    it('edits the image by its link, previews a valid one above the fields, and clears it to null', async () => {
      const element = await fixture<AdminProductCollectionForm>(html`
        <foxy-admin-product-collection-form></foxy-admin-product-collection-form>
      `);
      const control = element.renderRoot.querySelector('[infer="image"]') as HTMLElement & {
        setValue: (value: string) => void;
      };
      const preview = () => element.renderRoot.querySelector('[data-testid="image-preview"]');
      expect(control).to.have.attribute('layout', 'summary-item');
      expect(preview()).to.not.exist;

      control.setValue('https://images.example.test/a.jpg');
      await element.requestUpdate();
      expect(element.form.image).to.equal('https://images.example.test/a.jpg');
      expect(preview()).to.have.attribute('src', 'https://images.example.test/a.jpg');
      const general = element.renderRoot.querySelector('[infer="general"]')!;
      expect(preview()!.compareDocumentPosition(general)).to.equal(
        Node.DOCUMENT_POSITION_FOLLOWING
      );

      preview()!.dispatchEvent(new Event('error'));
      await element.requestUpdate();
      expect(preview(), 'failed to load').to.not.exist;

      control.setValue('http://images.example.test/a.jpg');
      await element.requestUpdate();
      expect(preview(), 'not an https link').to.not.exist;

      control.setValue('');
      expect(element.form.image).to.be.null;
    });

    describe('slug', () => {
      type Control = HTMLElement & { setValue: (value: string) => void };
      const name = (element: AdminProductCollectionForm) =>
        element.renderRoot.querySelector('foxy-internal-text-control[infer="name"]') as Control;

      it('fills the slug from the name while it is empty or still made from the name', async () => {
        const element = await fixture<AdminProductCollectionForm>(html`
          <foxy-admin-product-collection-form></foxy-admin-product-collection-form>
        `);
        name(element).setValue('Men’s Shirts');
        expect(element.form).to.include({ name: 'Men’s Shirts', slug: 'mens-shirts' });
        name(element).setValue('Men’s iPhone Cases');
        expect(element.form.slug).to.equal('mens-iphone-cases');

        element.edit({ slug: 'tees' });
        name(element).setValue('Tees');
        expect(element.form.slug, 'typed by hand: left alone').to.equal('tees');

        element.edit({ slug: '' });
        name(element).setValue('Polo Shirts');
        expect(element.form.slug, 'cleared: filled again').to.equal('polo-shirts');
      });

      it("keeps a saved collection's slug when the name changes", async () => {
        const router = createRouter();
        const element = await fixture<AdminProductCollectionForm>(html`
          <foxy-admin-product-collection-form
            href="https://demo.api/hapi/product_collections/2"
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          ></foxy-admin-product-collection-form>
        `);
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
        const saved = element.data!.slug;
        expect(saved).to.equal('shirts');
        name(element).setValue('Tops');
        expect(element.form).to.include({ name: 'Tops', slug: saved });
      });
    });

    it('shows field help behind a (?) icon', async () => {
      const element = await fixture<AdminProductCollectionForm>(html`
        <foxy-admin-product-collection-form></foxy-admin-product-collection-form>
      `);
      for (const infer of ['slug', 'parent', 'item-category', 'sort-order']) {
        const control = element.renderRoot.querySelector(`[infer="${infer}"]`);
        expect(control, infer).to.have.attribute('helper-text-as-tooltip');
      }
    });

    it('renders the name, slug, and sort-order fields', async () => {
      const element = await fixture<AdminProductCollectionForm>(html`
        <foxy-admin-product-collection-form></foxy-admin-product-collection-form>
      `);
      expect(element.renderRoot.querySelector('foxy-internal-text-control[infer="name"]')).to.exist;
      expect(element.renderRoot.querySelector('foxy-internal-text-control[infer="slug"]')).to.exist;
      expect(element.renderRoot.querySelector('foxy-internal-number-control[infer="sort-order"]'))
        .to.exist;
    });
  });
});
