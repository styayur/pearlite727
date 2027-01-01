import library from './guide-atlas-references.json' with {type:'json'};
import {engineeringReferences} from './engineering-references.js';
import extension from './textbook-sources.json' with {type:'json'};
export const sources = [...library,...engineeringReferences,...extension];
