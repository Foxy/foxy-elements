import { expect } from '@open-wc/testing';
import { stub } from 'sinon';
import { backend } from './backend';

describe('I18n backend', () => {
  it('fetches the resource URL itself when no one answers the fetch event', async () => {
    const fetchStub = stub(window, 'fetch').rejects(new TypeError('Failed to fetch'));

    try {
      const error = await new Promise(resolve => {
        backend.read('en', 'test-ns', (err: unknown) => resolve(err));
      });

      expect(fetchStub.callCount).to.equal(1);
      expect(fetchStub.firstCall.args[0]).to.equal('foxy://i18n/test-ns/en');
      expect(error).to.be.instanceOf(Error);
    } finally {
      fetchStub.restore();
    }
  });
});
