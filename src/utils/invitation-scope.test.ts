import { expect } from '@open-wc/testing';
import { COLLECTIONS, isWriteOnly } from './group-invitation-scopes';
import {
  parseScope,
  serializeScope,
  getGrantable,
  canGrantLevel,
  canGrantResend,
  canGrantReadPreset,
  canGrantRole,
  getRole,
  ROLES,
} from './invitation-scope';

const readable = COLLECTIONS.filter(collection => !isWriteOnly(collection));
const allReads = readable.map(collection => `${collection}_read`).join(' ');

describe('utils/invitation-scope', () => {
  describe('parseScope', () => {
    it('treats an absent scope as nothing selected', () => {
      const selection = parseScope(undefined);

      expect(selection.preset).to.be.null;
      expect(selection.resend).to.be.empty;
      expect(selection.extra).to.be.empty;
      expect(Object.values(selection.levels).every(level => level === 'none')).to.be.true;
    });

    it('treats an empty scope as nothing selected', () => {
      expect(parseScope('').preset).to.be.null;
      expect(parseScope('   ').preset).to.be.null;
    });

    it('recognises store_full_access as the store preset', () => {
      expect(parseScope('store_full_access').preset).to.equal('store');
    });

    it('recognises exactly every read as the read preset', () => {
      expect(parseScope(allReads).preset).to.equal('read');
    });

    it('does not treat every read plus anything else as the read preset', () => {
      expect(parseScope(`${allReads} transactions_resend`).preset).to.equal('custom');
      expect(parseScope(`${allReads} customers_write`).preset).to.equal('custom');
      expect(parseScope(`${allReads} customer_anonymizations_write`).preset).to.equal('custom');
    });

    it('reads a write-only collection as full or none, never read', () => {
      expect(parseScope('customer_anonymizations_write').levels.customer_anonymizations).to.equal(
        'full'
      );

      const selection = parseScope('customer_anonymizations_read');
      expect(selection.levels.customer_anonymizations).to.equal('none');
      expect(selection.extra).to.deep.equal(['customer_anonymizations_read']);
    });

    it('reads a write token as the full level', () => {
      expect(parseScope('customers_read customers_write').levels.customers).to.equal('full');
    });

    it('reads a write token without a read token as the full level', () => {
      expect(parseScope('customers_write').levels.customers).to.equal('full');
    });

    it('reads a lone read token as the read level', () => {
      expect(parseScope('customers_read').levels.customers).to.equal('read');
    });

    it('collects resend independently of the level', () => {
      expect(parseScope('transactions_resend').resend).to.deep.equal(['transactions']);
      expect(parseScope('transactions_resend').levels.transactions).to.equal('none');
    });

    it('preserves tokens it does not recognise', () => {
      expect(parseScope('customers_read user_full_access').extra).to.deep.equal([
        'user_full_access',
      ]);
    });
  });

  describe('serializeScope', () => {
    it('emits the wildcard for the store preset and ignores everything else', () => {
      const selection = parseScope('customers_read');
      expect(serializeScope({ ...selection, preset: 'store' })).to.equal('store_full_access');
    });

    it('emits both tokens for the full level', () => {
      const selection = parseScope('');
      selection.levels.customers = 'full';
      expect(serializeScope(selection)).to.equal('customers_read customers_write');
    });

    it('emits only the write token for a write-only collection at the full level', () => {
      const selection = parseScope('');
      selection.levels.customer_anonymizations = 'full';
      expect(serializeScope(selection)).to.equal('customer_anonymizations_write');
    });

    it('emits nothing for a write-only collection at the read level', () => {
      const selection = parseScope('');
      selection.levels.customer_anonymizations = 'read';
      expect(serializeScope(selection)).to.equal('');
    });

    it('emits one token for the read level', () => {
      const selection = parseScope('');
      selection.levels.customers = 'read';
      expect(serializeScope(selection)).to.equal('customers_read');
    });

    it('emits nothing for an all-none selection', () => {
      expect(serializeScope(parseScope(''))).to.equal('');
    });

    it('re-emits preserved unrecognised tokens', () => {
      expect(serializeScope(parseScope('customers_read user_full_access'))).to.contain(
        'user_full_access'
      );
    });

    it('preserves extras like user_full_access when the store preset is chosen', () => {
      // store_full_access, client_full_access and user_full_access are three distinct
      // always-allowed tokens in the API, not one wildcard that
      // subsumes the other two -- so picking the store preset must not drop user_full_access
      // an invitation already held.
      const selection = parseScope('user_full_access');
      const scope = serializeScope({ ...selection, preset: 'store' });

      expect(scope).to.contain('store_full_access');
      expect(scope).to.contain('user_full_access');
      expect(parseScope(scope).extra).to.deep.equal(['user_full_access']);
    });

    it('round-trips every scope the control can produce', () => {
      const scopes = [
        '',
        'store_full_access',
        allReads,
        'customers_read customers_write',
        'customers_read transactions_read transactions_write transactions_resend',
        'webhooks_resend taxes_resend',
        'customers_read user_full_access',
        'customers_read customer_anonymizations_write',
      ];

      scopes.forEach(scope => {
        const once = serializeScope(parseScope(scope));
        const twice = serializeScope(parseScope(once));
        expect(twice, `unstable round trip for "${scope}"`).to.equal(once);
      });
    });
  });

  describe('grantability', () => {
    it('reports store_full_access on the granter', () => {
      expect(getGrantable('store_full_access').storeFullAccess).to.be.true;
      expect(getGrantable('customers_read').storeFullAccess).to.be.false;
      expect(getGrantable(undefined).storeFullAccess).to.be.false;
    });

    it('lets a store_full_access granter grant every level', () => {
      const grantable = getGrantable('store_full_access');

      expect(canGrantLevel(grantable, 'customers', 'read')).to.be.true;
      expect(canGrantLevel(grantable, 'customers', 'full')).to.be.true;
      expect(canGrantResend(grantable, 'transactions')).to.be.true;
      expect(canGrantReadPreset(grantable)).to.be.true;
    });

    it('always allows the none level', () => {
      expect(canGrantLevel(getGrantable(''), 'customers', 'none')).to.be.true;
    });

    it('requires the read token for the read level', () => {
      const grantable = getGrantable('customers_read');

      expect(canGrantLevel(grantable, 'customers', 'read')).to.be.true;
      expect(canGrantLevel(grantable, 'carts', 'read')).to.be.false;
    });

    it('requires the write token for the full level', () => {
      expect(canGrantLevel(getGrantable('customers_read'), 'customers', 'full')).to.be.false;
      expect(canGrantLevel(getGrantable('customers_write'), 'customers', 'full')).to.be.true;
      expect(canGrantLevel(getGrantable('customers_read customers_write'), 'customers', 'full')).to
        .be.true;
    });

    it('never grants a write-only collection at the read level', () => {
      expect(canGrantLevel(getGrantable('store_full_access'), 'customer_anonymizations', 'read')).to
        .be.false;
      expect(
        canGrantLevel(
          getGrantable('customer_anonymizations_write'),
          'customer_anonymizations',
          'read'
        )
      ).to.be.false;
    });

    it('grants a write-only collection at full only with its write token or full store access', () => {
      const can = (scope: string) =>
        canGrantLevel(getGrantable(scope), 'customer_anonymizations', 'full');

      expect(can('customer_anonymizations_write')).to.be.true;
      expect(can('store_full_access')).to.be.true;
      expect(can('customers_write')).to.be.false;
      expect(can('customer_anonymizations_read')).to.be.false;
    });

    it('lets write alone grant read-only', () => {
      expect(canGrantLevel(getGrantable('customers_write'), 'customers', 'read')).to.be.true;
    });

    it('lets the resend or write token grant resend', () => {
      expect(canGrantResend(getGrantable('transactions_resend'), 'transactions')).to.be.true;
      expect(canGrantResend(getGrantable('transactions_write'), 'transactions')).to.be.true;
      expect(canGrantResend(getGrantable('transactions_read'), 'transactions')).to.be.false;
      expect(canGrantResend(getGrantable('webhooks_write'), 'transactions')).to.be.false;
    });

    it('offers the read preset only when every collection read is grantable', () => {
      const allWrites = readable.map(collection => `${collection}_write`).join(' ');

      expect(canGrantReadPreset(getGrantable(allReads))).to.be.true;
      expect(canGrantReadPreset(getGrantable(allWrites))).to.be.true;
      expect(canGrantReadPreset(getGrantable('customers_read'))).to.be.false;
      expect(canGrantReadPreset(getGrantable(''))).to.be.false;
    });
  });

  describe('roles', () => {
    it('only contains tokens the matrix models', () => {
      Object.values(ROLES).forEach(scope => expect(parseScope(scope).extra).to.be.empty);
    });

    it('matches a selection to a role, ignoring extras and resend at Full', () => {
      expect(getRole(parseScope(`${ROLES.designer} client_full_access`))).to.equal('designer');
      expect(getRole(parseScope(`${ROLES.developer} webhooks_resend`))).to.equal('developer');
      expect(getRole(parseScope(`${ROLES.designer} carts_read`))).to.be.null;
      expect(getRole(parseScope('store_full_access'))).to.be.null;
    });

    it('grants a role only when every level is grantable', () => {
      expect(canGrantRole(getGrantable('store_full_access'), 'developer')).to.be.true;
      expect(canGrantRole(getGrantable(ROLES.designer), 'designer')).to.be.true;

      const narrow = ROLES.designer.replace('templates_write', 'templates_read');
      expect(canGrantRole(getGrantable(narrow), 'designer')).to.be.false;
    });
  });
});
