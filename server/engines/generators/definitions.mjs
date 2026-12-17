// T018 (P-69): the generator definitions. EMPTY on purpose: the constructive generators are written by P-37, P-38 and P-39 (T019 to T021),
// the template families by the content factory (P-71). Each one is added here as a plain object and checked by validateDefinition at boot.
// Until then every coverage gate is red, and no content batch may start.
import {loadDefinitions} from './generator-registry.mjs';

export const GENERATOR_DEFINITIONS = loadDefinitions([]);
