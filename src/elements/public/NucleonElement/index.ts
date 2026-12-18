import { NucleonElement } from './NucleonElement';

if (!customElements.get('foxy-nucleon')) customElements.define('foxy-nucleon', NucleonElement);

export { NucleonElement };
