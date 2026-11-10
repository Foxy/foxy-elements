import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_ATTRIBUTE_NAMES } from "@/lib/theme-mixin";
import { CUSTOMER_PORTAL_ELEMENT_TAG, CustomerPortalElement } from "./element";

// React only allows `act` outside a test renderer when this is set, and warns
// on every update otherwise. Mounting the element renders React.
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let fetchMock: ReturnType<typeof vi.fn>;

// Mounting the element renders `Portal`, which reads
// `<base>customer_portal_settings`. The `unit` project runs in real Chromium
// with no network interception, so without this the suite makes a genuine
// request to demo.foxycart.com — silently, because `useResource` swallows the
// rejection. Same rule as `hcaptcha.test.ts`: no test reaches an external URL.
beforeEach(() => {
  fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));

  vi.stubGlobal("fetch", fetchMock);
});

/** Lets pending promises settle and React apply what they changed. */
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

async function mount(attributes: Record<string, string> = {}) {
  const element = document.createElement(
    CUSTOMER_PORTAL_ELEMENT_TAG,
  ) as CustomerPortalElement;

  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }

  // `connectedCallback` renders React synchronously, and that render starts the
  // portal-settings request. Both the render and the state update its response
  // causes have to happen inside `act`, or React warns about an un-acted update
  // once the promise settles — after the test body has already finished.
  await act(async () => {
    document.body.append(element);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  return element;
}

afterEach(async () => {
  act(() => {
    document.body
      .querySelectorAll(CUSTOMER_PORTAL_ELEMENT_TAG)
      .forEach((n) => n.remove());
  });

  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("foxy-customer-portal", () => {
  it("registers itself", async () => {
    expect(customElements.get(CUSTOMER_PORTAL_ELEMENT_TAG)).toBe(
      CustomerPortalElement,
    );
  });

  it("attaches an open shadow root", async () => {
    const element = await mount({ "store-domain": "demo" });
    expect(element.shadowRoot).not.toBeNull();
  });

  it("reflects store-domain between attribute and property", async () => {
    const element = await mount({ "store-domain": "demo" });
    expect(element.storeDomain).toBe("demo");

    act(() => {
      element.storeDomain = "other";
    });
    // A new store means a new API and a fresh settings request; let it settle
    // inside `act` rather than after the test.
    await flush();

    expect(element.getAttribute("store-domain")).toBe("other");
  });

  it("reflects skip-password-reset as a boolean", async () => {
    const element = await mount({
      "store-domain": "demo",
      "skip-password-reset": "",
    });
    expect(element.skipPasswordReset).toBe(true);

    // `attributeChangedCallback` now defers `#render()` to a microtask (see
    // its own doc comment) -- await it, or React logs an act() warning for
    // the update this property setter's attribute change still schedules.
    await act(async () => {
      element.skipPasswordReset = false;
      await Promise.resolve();
    });
    expect(element.hasAttribute("skip-password-reset")).toBe(false);
  });

  it("reflects url-sync as a boolean", async () => {
    const element = await mount({ "store-domain": "demo", "url-sync": "" });
    expect(element.urlSync).toBe(true);

    await act(async () => {
      element.urlSync = false;
      await Promise.resolve();
    });
    expect(element.hasAttribute("url-sync")).toBe(false);
  });

  it("defaults variant to subscriptions when the attribute is unset", async () => {
    const element = await mount({ "store-domain": "demo" });
    expect(element.variant).toBe("subscriptions");
  });

  it("reflects variant as a string", async () => {
    const element = await mount({ "store-domain": "demo", variant: "orders" });
    expect(element.variant).toBe("orders");

    // `attributeChangedCallback` defers `#render()` to a microtask (see its
    // own doc comment) -- await it, or React logs an act() warning for the
    // update this property setter's attribute change still schedules.
    await act(async () => {
      element.variant = "subscriptions";
      await Promise.resolve();
    });
    expect(element.getAttribute("variant")).toBe("subscriptions");
  });

  // A typo in a host page's markup must not blank out the portal's layout.
  it("falls back to subscriptions for an unrecognised variant", async () => {
    const element = await mount({
      "store-domain": "demo",
      variant: "everything",
    });
    expect(element.variant).toBe("subscriptions");
  });

  it("renders an alert instead of throwing when store-domain is missing", async () => {
    const element = await mount();
    expect(element.shadowRoot?.textContent).toMatch(/store-domain/i);
  });

  /** Answers the language endpoint with `values`, everything else with `{}`. */
  function serveLanguageStrings(
    values: Record<string, string>,
    localeCode = "fr-FR",
  ) {
    fetchMock.mockImplementation(async (input: unknown) => {
      const body = String(input).includes("language_strings")
        ? { locale_code: localeCode, values }
        : {};

      return { ok: true, status: 200, json: async () => body };
    });
  }

  it("renders strings from the language endpoint", async () => {
    serveLanguageStrings({ portal_sign_in_heading: "Se connecter" });

    const element = await mount({ "store-domain": "demo" });

    expect(element.shadowRoot?.textContent).toMatch(/Se connecter/);
  });

  // Screen readers and text shaping need the language of the text that is
  // actually on screen, which the server picked -- not whatever the host page
  // put on the element.
  it("marks its rendered content with the resolved locale", async () => {
    serveLanguageStrings({}, "fr-FR");

    const element = await mount({ "store-domain": "demo", lang: "de-DE" });

    expect(element.shadowRoot?.firstElementChild?.getAttribute("lang")).toBe(
      "fr-FR",
    );
  });

  it("no longer observes lang", () => {
    expect(CustomerPortalElement.observedAttributes).not.toContain("lang");
  });

  // The whole failure story rests on this. `defineMessages` compiles a
  // `defaultMessage` into the bundle for every key, so a catalogue that is
  // partial -- or empty, when the endpoint is down -- still renders correct
  // English instead of raw ids. A build change that strips `defaultMessage`
  // (babel-plugin-formatjs `removeDefaultMessage`, an `ast: true` extract)
  // would break every one of those screens, and this is what catches it.
  it("renders a key the catalogue is missing from its compiled default", async () => {
    serveLanguageStrings({ portal_sign_in_heading: "Se connecter" }, "fr-FR");

    const element = await mount({ "store-domain": "demo" });
    const text = element.shadowRoot?.textContent ?? "";

    expect(text).toMatch(/Se connecter/); // supplied by the catalogue
    expect(text).toMatch(/Password/); // only ever from defaultMessage
    expect(text).not.toMatch(/portal_sign_in_password/);
  });

  it("renders English throughout when the language request fails", async () => {
    fetchMock.mockImplementation(async (input: unknown) =>
      String(input).includes("language_strings")
        ? Promise.reject(new Error("offline"))
        : { ok: true, status: 200, json: async () => ({}) },
    );

    const element = await mount({ "store-domain": "demo" });
    const text = element.shadowRoot?.textContent ?? "";

    expect(text).toMatch(/Sign In/);
    expect(text).toMatch(/Password/);
  });

  it("threads the theme-font-body attribute into rendered shadow DOM", async () => {
    // The element observes every `theme-*` attribute (see
    // `observedAttributes`) but, before `#buildThemeTokens()`, never read
    // them back into the tokens handed to `ThemeProvider` -- so a store could
    // set `theme-color-primary` and see zero effect. This proves the
    // attribute actually reaches a rendered DS component, the same way
    // `foxy-payment-method-selector`'s equivalent test does for
    // `theme-font-body`: the sign-in form's email `Input` is styled from
    // `theme.tokens.font.body`, so its computed font picks up "Figtree"
    // instead of the design system's default (the system font stack) only if the
    // attribute is genuinely threaded through StyleSheetManager/ThemeProvider.
    const element = await mount({
      "store-domain": "demo",
      "theme-font-body": "400 1rem/1.25 Figtree, sans-serif",
    });

    const input = element.shadowRoot?.querySelector(
      'input[type="email"]',
    ) as HTMLElement | null;
    expect(input).not.toBeNull();

    const computed = getComputedStyle(input!);
    expect(computed.fontFamily).toBe("Figtree, sans-serif");
    expect(computed.fontWeight).toBe("400");
  });

  it("threads the theme-background-popup attribute into a rendered Select popup", async () => {
    // `background.popup` (unlike `font.body` above) isn't a component's own
    // fill -- it's what `Dialog.Popup`/`Select.Popup` render on top of
    // everything else, so a wrong or unthemed value is invisible until a
    // popup is actually open. This element no longer has a `PortalDialog`
    // consumer at all (Task 6 converted the last one, the address editor,
    // into `AddressPage` and deleted `PortalDialog` outright), so this test
    // now anchors on the Country `Select` that page renders instead --
    // `Select.Popup` in `@foxy.io/design-system` reads the exact same
    // `theme.tokens.background.popup` token `Dialog.Popup` did (verified in
    // the design system's `select-*.mjs` bundle), so this still proves the
    // attribute reaches a rendered popup surface, not just an inline field
    // like the font-body case above. Reaches the account screen (customer +
    // settings both stubbed, session seeded), clicks Edit on the one seeded
    // address to reach `AddressPage`, then opens its Country select.
    const storeBase = "https://demo.foxycart.com/s/customer/";
    const addressesHref = `${storeBase}addresses`;
    const countriesHref = `${storeBase}property_helpers/countries`;

    localStorage.setItem(
      `foxy:${storeBase}:session`,
      JSON.stringify({
        session_token: "t",
        jwt: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl",
        expires_in: 3600,
        date_created: new Date().toISOString(),
      }),
    );

    // A real `Response`, not a plain `{ ok, status, json }` literal: the
    // SDK's own `API.get()` (called by `account.tsx`'s `rootLink`, unlike the
    // fake `FollowableLink`s screen tests hand `useResource` directly) is a
    // real HTTP client and expects a real `Response` back from `fetch`.
    function json(body: unknown): Response {
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    fetchMock.mockImplementation(async (input: unknown) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : (input as { url: string }).url;

      if (url.endsWith("customer_portal_settings")) return json({});
      if (url === storeBase) {
        return json({
          first_name: "Ada",
          last_name: "Lovelace",
          email: "ada@example.com",
          _links: {
            self: { href: storeBase },
            "fx:customer_addresses": { href: addressesHref },
            // The Country control is a `Select` only when the store's own
            // list reaches it; without this it degrades to free text and
            // there is no popup for this test to inspect.
            "fx:countries": { href: countriesHref },
          },
        });
      }
      if (url.startsWith(countriesHref)) {
        return json({
          values: {
            GB: { default: "United Kingdom", cc2: "GB", has_regions: false },
            US: {
              default: "United States",
              cc2: "US",
              has_regions: true,
              regions_type: "state",
            },
          },
        });
      }
      if (url.startsWith(addressesHref)) {
        return json({
          total_items: 1,
          _embedded: {
            "fx:customer_addresses": [
              {
                address_name: "Home",
                first_name: "Ada",
                last_name: "Lovelace",
                company: "",
                phone: "",
                address1: "1 First Street",
                address2: "",
                city: "London",
                region: "",
                postal_code: "SW1A 1AA",
                country: "GB",
                is_default_billing: false,
                is_default_shipping: false,
                date_created: "2020-01-01T00:00:00-0800",
                date_modified: "2020-01-01T00:00:00-0800",
                _links: { self: { href: `${addressesHref}/1` } },
              },
            ],
          },
        });
      }
      return json({});
    });

    const element = await mount({
      "store-domain": "demo",
      "theme-background-popup": "rgb(10, 20, 30)",
    });

    // Settle the customer and addresses fetches that reaching an Edit button
    // requires -- polling rather than a fixed flush count, since each
    // resolves as its own round trip after the initial settings fetch.
    const start = Date.now();
    while (
      Date.now() - start < 2000 &&
      ![...(element.shadowRoot?.querySelectorAll("button") ?? [])].some(
        (button) => /^edit$/i.test(button.textContent ?? ""),
      )
    ) {
      await flush();
    }

    const editButton = [
      ...(element.shadowRoot?.querySelectorAll("button") ?? []),
    ].find((button) => /^edit$/i.test(button.textContent ?? ""));
    expect(editButton).not.toBeUndefined();

    await act(async () => {
      editButton!.click();
    });

    // Edit navigates to `AddressPage` in place (no dialog chrome) -- find its
    // Country select trigger by the field's own label, the same way
    // `address-page.test.tsx` does.
    const countryLabel = [
      ...(element.shadowRoot?.querySelectorAll("label") ?? []),
    ].find((label) => label.textContent === "Country") as HTMLLabelElement;
    expect(countryLabel).not.toBeUndefined();

    const forId = countryLabel.getAttribute("for");

    // The store's country list is fetched once the form is on screen, and
    // the control is a free-text `<input>` until it lands. Wait for the
    // `Select` to replace it, or the click below opens nothing.
    const triggerStart = Date.now();
    while (
      Date.now() - triggerStart < 2000 &&
      element.shadowRoot?.getElementById(forId ?? "")?.getAttribute("role") !==
        "combobox"
    ) {
      await flush();
    }

    const trigger = forId && element.shadowRoot?.getElementById(forId);
    expect(trigger).toBeTruthy();
    expect((trigger as HTMLElement).getAttribute("role")).toBe("combobox");

    await act(async () => {
      (trigger as HTMLElement).click();
    });

    // `Select.List` (`role="listbox"`) renders unstyled -- `background.popup`
    // paints its own parent, `Select.Popup`, instead. Walking up from the
    // list to its immediate parent isn't guesswork about Base UI's internal
    // DOM: `address-page.tsx` itself renders `<Select.List>` as a direct
    // child of `<Select.Popup>` with nothing in between (see that file's
    // Country field), so this parent is exactly the node our own JSX
    // produced. (A broader `[data-open][role="presentation"]` selector was
    // tried first and rejected -- Base UI stamps that same pair onto both
    // the Positioner and the Popup, so it isn't unique enough to tell them
    // apart.)
    const list = element.shadowRoot?.querySelector(
      '[role="listbox"]',
    ) as HTMLElement | null;
    expect(list).not.toBeNull();

    const popup = list!.parentElement;
    expect(popup).not.toBeNull();
    expect(getComputedStyle(popup!).backgroundColor).toBe("rgb(10, 20, 30)");
  });

  describe("button, popup and label theme attributes", () => {
    // Mounts the account screen with one seeded address, the same way the
    // theme-background-popup test above does, and returns the element once the
    // address list's Edit button is on screen.
    async function mountAddresses(attributes: Record<string, string>) {
      const storeBase = "https://demo.foxycart.com/s/customer/";
      const addressesHref = `${storeBase}addresses`;
      const countriesHref = `${storeBase}property_helpers/countries`;

      localStorage.setItem(
        `foxy:${storeBase}:session`,
        JSON.stringify({
          session_token: "t",
          jwt: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl",
          expires_in: 3600,
          date_created: new Date().toISOString(),
        }),
      );

      const json = (body: unknown) =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });

      fetchMock.mockImplementation(async (input: unknown) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : (input as { url: string }).url;

        if (url.endsWith("customer_portal_settings")) return json({});
        if (url === storeBase) {
          return json({
            first_name: "Ada",
            last_name: "Lovelace",
            email: "ada@example.com",
            _links: {
              self: { href: storeBase },
              "fx:customer_addresses": { href: addressesHref },
              "fx:countries": { href: countriesHref },
            },
          });
        }
        if (url.startsWith(countriesHref)) {
          return json({
            values: {
              GB: { default: "United Kingdom", cc2: "GB", has_regions: false },
            },
          });
        }
        if (url.startsWith(addressesHref)) {
          return json({
            total_items: 1,
            _embedded: {
              "fx:customer_addresses": [
                {
                  address_name: "Home",
                  first_name: "Ada",
                  last_name: "Lovelace",
                  company: "",
                  phone: "",
                  address1: "1 First Street",
                  address2: "",
                  city: "London",
                  region: "",
                  postal_code: "SW1A 1AA",
                  country: "GB",
                  is_default_billing: false,
                  is_default_shipping: false,
                  date_created: "2020-01-01T00:00:00-0800",
                  date_modified: "2020-01-01T00:00:00-0800",
                  _links: { self: { href: `${addressesHref}/1` } },
                },
              ],
            },
          });
        }
        return json({});
      });

      const element = await mount({ "store-domain": "demo", ...attributes });
      const findButton = (pattern: RegExp) =>
        [...(element.shadowRoot?.querySelectorAll("button") ?? [])].find(
          (button) => pattern.test(button.textContent ?? ""),
        );

      const start = Date.now();
      while (Date.now() - start < 2000 && !findButton(/^edit$/i)) {
        await flush();
      }

      return { element, findButton };
    }

    it("threads the button shape and text attributes into a rendered Button", async () => {
      const { findButton } = await mountAddresses({
        "theme-border-radius-button": "7px",
        "theme-text-transform-button": "uppercase",
        "theme-letter-spacing-button": "3px",
      });

      const edit = findButton(/^edit$/i);
      expect(edit).not.toBeUndefined();

      const computed = getComputedStyle(edit!);
      expect(computed.borderTopLeftRadius).toBe("7px");
      expect(computed.textTransform).toBe("uppercase");
      expect(computed.letterSpacing).toBe("3px");
    });

    it("threads theme-font-button-sm into a small Button", async () => {
      const { findButton } = await mountAddresses({
        "theme-font-button-sm": "700 0.8125rem/1 Figtree, sans-serif",
      });

      const computed = getComputedStyle(findButton(/^edit$/i)!);
      expect(computed.fontFamily).toBe("Figtree, sans-serif");
      expect(computed.fontWeight).toBe("700");
    });

    it("threads theme-font-button-md, theme-font-label and theme-shadow-popup into the address page", async () => {
      const { element, findButton } = await mountAddresses({
        "theme-font-button-md": "700 1rem/1 Figtree, sans-serif",
        "theme-font-label": "700 1rem/1.5 Figtree, sans-serif",
        "theme-shadow-popup": "3px 4px 0 rgb(1, 2, 3)",
      });

      await act(async () => {
        findButton(/^edit$/i)!.click();
      });

      const submit = element.shadowRoot?.querySelector(
        'button[type="submit"]',
      ) as HTMLElement | null;
      expect(submit).not.toBeNull();
      expect(getComputedStyle(submit!).fontFamily).toBe("Figtree, sans-serif");
      expect(getComputedStyle(submit!).fontWeight).toBe("700");

      const countryLabel = [
        ...(element.shadowRoot?.querySelectorAll("label") ?? []),
      ].find((label) => label.textContent === "Country") as HTMLLabelElement;
      expect(countryLabel).not.toBeUndefined();
      expect(getComputedStyle(countryLabel).fontFamily).toBe(
        "Figtree, sans-serif",
      );

      const forId = countryLabel.getAttribute("for");
      const triggerStart = Date.now();
      while (
        Date.now() - triggerStart < 2000 &&
        element.shadowRoot
          ?.getElementById(forId ?? "")
          ?.getAttribute("role") !== "combobox"
      ) {
        await flush();
      }
      await act(async () => {
        element.shadowRoot?.getElementById(forId ?? "")?.click();
      });

      const list = element.shadowRoot?.querySelector(
        '[role="listbox"]',
      ) as HTMLElement | null;
      expect(list).not.toBeNull();
      expect(getComputedStyle(list!.parentElement!).boxShadow).toBe(
        "rgb(1, 2, 3) 3px 4px 0px 0px",
      );
    });

    // Not rendered by any screen this test file reaches: theme-shadow-surface
    // (no Card), theme-font-h3 (no Field.Legend), theme-font-caption (the
    // Calendar sits behind the subscription page) and theme-font-button-lg
    // (no large Button). They are accepted and threaded into the theme.
    it("accepts the attributes no reachable screen renders", async () => {
      const element = await mount({
        "store-domain": "demo",
        "theme-shadow-surface": "0 1px 2px rgb(0, 0, 0)",
        "theme-font-h3": "700 1.5rem/1.2 Figtree, sans-serif",
        "theme-font-caption": "500 0.75rem/1.2 Figtree, sans-serif",
        "theme-font-button-lg": "700 1.25rem/1 Figtree, sans-serif",
      });

      expect(element.themeShadowSurface).toBe("0 1px 2px rgb(0, 0, 0)");
      expect(element.themeFontH3).toBe("700 1.5rem/1.2 Figtree, sans-serif");
      expect(element.themeFontCaption).toBe(
        "500 0.75rem/1.2 Figtree, sans-serif",
      );
      expect(element.themeFontButtonLg).toBe(
        "700 1.25rem/1 Figtree, sans-serif",
      );
    });
  });

  it("reflects the fully-settled state when many theme attributes change synchronously", async () => {
    // A caller that applies a whole theme preset -- exactly what Storybook's
    // demo switcher does, and what a real store applying a saved theme would
    // do too -- sets every `theme-*` attribute in one synchronous loop. Each
    // one independently fires `attributeChangedCallback`, which is what
    // motivated `#scheduleRender` (see its own doc comment): calling the
    // React 18 concurrent root's `.render()` up to 17 times in a single
    // synchronous burst, once per attribute, reliably left the DS tree
    // painted from a stale set of tokens in a real, un-instrumented browser
    // -- reproduced manually in Storybook (switching to a theme with every
    // attribute cleared kept showing the previous theme's colors). This
    // test does NOT reproduce that race: neither wrapped in `act()` nor
    // without it did this exact sequence reproduce a stale paint under
    // vitest's real-Chromium environment, tried both ways while diagnosing
    // this. It still asserts a real, worth-having guarantee -- that setting
    // and then clearing every theme attribute ends at the correct final
    // token values -- just not a regression guard for the specific timing
    // bug `#scheduleRender` fixes. That fix is verified by manual
    // browser reproduction only; record here so a future reader doesn't
    // assume this test would catch a regression of it.
    const element = await mount({ "store-domain": "demo" });

    await act(async () => {
      for (const attribute of THEME_ATTRIBUTE_NAMES) {
        element.setAttribute(
          attribute,
          attribute === "theme-background-button-primary"
            ? "rgb(1, 2, 3)"
            : "1px solid rgb(4, 5, 6)",
        );
      }
      // `#scheduleRender` defers to a microtask; nothing longer is needed.
      await Promise.resolve();
    });

    // The SUBMIT button specifically. `querySelector("button")` takes the
    // first in DOM order, which on the sign-in screen is the "Forgot
    // password?" link beside the Password label -- a link variant with a
    // transparent background, so it says nothing about the primary fill this
    // test is checking.
    const button = element.shadowRoot?.querySelector('button[type="submit"]');
    expect(button).not.toBeNull();
    expect(getComputedStyle(button!).backgroundColor).toBe("rgb(1, 2, 3)");

    await act(async () => {
      for (const attribute of THEME_ATTRIBUTE_NAMES) {
        element.removeAttribute(attribute);
      }
      await Promise.resolve();
    });

    const buttonAfterClear = element.shadowRoot?.querySelector(
      'button[type="submit"]',
    );
    expect(getComputedStyle(buttonAfterClear!).backgroundColor).toBe(
      "rgb(26, 26, 26)",
    );
  });

  // Both are public, unauthenticated and fetched before any session exists.
  // Asserting the exact set, not just the prefix: a request that escaped the
  // store base path and one that should not happen while signed out are two
  // different bugs, and this catches both.
  it("only ever asks for the two public resources inside the store base path", async () => {
    const base = "https://demo.foxycart.com/s/customer/";

    await mount({ "store-domain": "demo" });

    const requested = new Set(
      (fetchMock.mock.calls as [unknown][]).map(([input]) => String(input)),
    );

    expect([...requested].sort()).toEqual([
      `${base}customer_portal_settings`,
      `${base}language_strings`,
    ]);
  });

  it("renders without a session rather than requesting the customer", async () => {
    const element = await mount({ "store-domain": "demo" });

    expect(element.shadowRoot?.textContent).toMatch(/sign in/i);
  });

  it("unmounts cleanly on disconnect", async () => {
    const element = await mount({ "store-domain": "demo" });
    expect(element.shadowRoot?.textContent).not.toBe("");

    act(() => {
      element.remove();
    });
    expect(element.shadowRoot?.textContent).toBe("");
  });

  it("does not leak a <style> element across connect/disconnect cycles", async () => {
    // No `store-domain`, so the element settles on `MissingStoreDomain` --
    // the cheapest tree that still renders design-system (styled-components)
    // markup into the shadow root, with no settings request to wait on.
    const element = await mount();

    const countSheets = () =>
      element.shadowRoot?.querySelectorAll("style[data-styled]").length ?? 0;

    // Pinned so the assertion below cannot go vacuous: a setup change that
    // stopped rendering styled content at all would otherwise leave every
    // cycle at zero sheets and the test green on a leaking element.
    const afterFirstConnect = countSheets();
    expect(afterFirstConnect).toBeGreaterThan(0);

    for (let index = 0; index < 4; index += 1) {
      await act(async () => {
        element.remove();
        document.body.append(element);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }

    // `root.unmount()` on disconnect tears down the React tree, but the
    // `<style>` tag `StyleSheetManager` inserted directly into the shadow
    // root (as `target`, not through the React-managed container) is not
    // React's to clean up, and the fresh `StyleSheetManager` on the next
    // connect inserts another one. Left alone this leaks one `<style>` per
    // connect/disconnect cycle, unbounded, for as long as a host framework
    // keeps re-parenting the element.
    expect(countSheets()).toBe(afterFirstConnect);
  });
});

/**
 * `calendar-date.ts` documents that the fix for three shipped UTC/local date
 * bugs holds only as long as nothing gives `IntlProvider` (or a
 * `FormattedDate`/`intl.formatDate` call) an explicit `timeZone`. This is the
 * only test in the suite that renders a date through the production
 * `<IntlProvider>` in `#render()` below (`test-utils.test.ts` guards the
 * separate, structurally identical provider `mountScreen` sets up for every
 * other screen test) -- it drives the real custom element through sign-in
 * state all the way to a rendered subscription, the same fixture shapes
 * `element.stories.ts`'s `WithSubscriptions` story already proves reach the
 * DOM.
 */
describe("foxy-customer-portal timezone precondition", () => {
  const STORE_BASE = "https://demo.foxycart.com/s/customer/";
  const SESSION_KEY = `foxy:${STORE_BASE}:session`;
  const SUBSCRIPTIONS_HREF = `${STORE_BASE}subscriptions`;

  const CUSTOMER = {
    first_name: "Ada",
    last_name: "Lovelace",
    email: "ada@example.com",
    _links: {
      self: { href: `${STORE_BASE}customer` },
      "fx:subscriptions": { href: SUBSCRIPTIONS_HREF },
    },
  };

  function subscriptionsPage(nextTransactionDate: string) {
    return {
      total_items: 1,
      _embedded: {
        "fx:subscriptions": [
          {
            frequency: "1m",
            start_date: "2020-01-01T00:00:00-0800",
            next_transaction_date: nextTransactionDate,
            end_date: null,
            is_active: true,
            error_message: "",
            first_failed_transaction_date: null,
            _links: { self: { href: `${SUBSCRIPTIONS_HREF}/0` } },
            _embedded: {
              "fx:transaction_template": {
                currency_code: "USD",
                total_order: 42,
                _embedded: { "fx:items": [{ name: "Coffee", quantity: 1 }] },
              },
            },
          },
        ],
      },
    };
  }

  // A real `Response`, not a plain `{ ok, status, json }` literal: the SDK's
  // own `API.get()` (unlike the fake `FollowableLink`s screen tests hand
  // `useResource` directly) is a real HTTP client and expects a real
  // `Response` back from `fetch`. Matches `element.stories.ts`'s `json()`.
  function json(body: unknown): Response {
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  /** Polls instead of a fixed flush count -- settings, customer and
   * subscriptions each resolve as a separate round trip. */
  async function waitForShadowText(
    element: CustomerPortalElement,
    pattern: RegExp,
    timeoutMs = 2000,
  ): Promise<string> {
    const start = Date.now();
    let text = "";
    while (Date.now() - start < timeoutMs) {
      text = element.shadowRoot?.textContent ?? "";
      if (pattern.test(text)) return text;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    throw new Error(
      `Timed out waiting for ${pattern} in: ${JSON.stringify(text)}`,
    );
  }

  async function mountSignedIn(nextTransactionDate: string) {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        session_token: "t",
        jwt: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl",
        expires_in: 3600,
        date_created: new Date().toISOString(),
      }),
    );

    fetchMock.mockImplementation(async (input: unknown) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : (input as { url: string }).url;

      if (url.endsWith("customer_portal_settings")) return json({});
      if (url === STORE_BASE) return json(CUSTOMER);
      if (
        new URL(url).pathname === new URL(SUBSCRIPTIONS_HREF).pathname &&
        url.includes("is_active=true")
      ) {
        return json(subscriptionsPage(nextTransactionDate));
      }

      return json({});
    });

    return mount({ "store-domain": "demo" });
  }

  it("shows the store's calendar day for a subscription's next payment date", async () => {
    // '2023-02-11T22:45:01-0700' is 05:45:01Z on Feb 12 -- naively parsing
    // and formatting in a viewer timezone at or east of the store's rolls
    // the displayed date forward to Feb 12. The status badge is the only
    // place this date renders in the card (there is no separate next-payment
    // description line -- see card.tsx / FX-275's final review, item 1), so
    // this is exercising the badge's calendar-day derivation end to end.
    const element = await mountSignedIn("2023-02-11T22:45:01-0700");
    // Wait on something the date's own value can't affect -- "Coffee" proves
    // the subscription card actually rendered. Waiting on the date pattern
    // itself would turn a wrong-day mutation into a 2-second timeout instead
    // of a clean assertion failure naming the actual mismatch.
    const text = await waitForShadowText(element, /Coffee/);

    expect(text).toMatch(/Feb 11, 2023/);
    expect(text).not.toMatch(/Feb 12, 2023/);
  });
});

/**
 * `calendar-date.ts` fixes the third of three shipped UTC/local date bugs by
 * building dates from local components, which renders the store's calendar day
 * back out only while nothing hands `Intl` an explicit `timeZone`. Two earlier
 * date bugs survived their first review because a comment asserted a mechanism
 * nobody had verified, so this is a test rather than another comment.
 *
 * It is a source scan, deliberately. The behavioural alternative -- asserting
 * rendered digits -- cannot cover this: `toCalendarDate` always builds local
 * midnight, and formatting local midnight in zone Z yields the same calendar
 * day for every Z at or east of the runner's own zone. So a digits test goes
 * red only for an explicit zone *west* of wherever it happens to run, and is
 * blind to `timeZone="UTC"` on a UTC or UTC-3 runner -- both likely, and "UTC"
 * being the likeliest value anyone would add. A scan is direction-agnostic.
 *
 * Scoped to the element's own non-test sources so it also covers every
 * `FormattedDate`/`formatDate` call site, not just the two `IntlProvider`s.
 */
describe("timezone precondition", () => {
  const sources = import.meta.glob("./**/*.{ts,tsx}", {
    eager: true,
    query: "?raw",
    import: "default",
  }) as Record<string, string>;

  // Comments discuss `timeZone` on purpose (`date-constraints.ts` documents
  // that DayPicker must never be given one), so only real code is scanned.
  const stripComments = (source: string) =>
    source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

  it("sets no explicit timeZone in any source file", () => {
    const offenders = Object.entries(sources)
      .filter(([path]) => !/\.(test|stories)\.[tj]sx?$/.test(path))
      .filter(([, source]) => stripComments(source).includes("timeZone"))
      .map(([path]) => path);

    // Guard the guard: a glob that silently matched nothing would pass.
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    expect(offenders).toEqual([]);
  });
});
