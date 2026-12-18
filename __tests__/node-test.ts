/**
 * @jest-environment node
 */
import type { Quad } from '@rdfjs/types';
import 'jest-rdf';
import { DataFactory, Parser } from 'n3';
import { universalTests } from '../__test_utils__/util';
import {
  n3reasoner, qaQuery, runQuery, SwiplEye,
} from '../dist';
import { data } from '../data/socrates';

universalTests();

// runQuery without a callback runs synchronously
describe('testing runQuery', () => {
  it('should run a query synchronously', async () => {
    let out = '';
    const Module = await SwiplEye({ print: (str: string) => { out += `${str}\n`; } });
    expect(runQuery(Module, [data])).toBe(Module);
    expect(new Parser({ format: 'text/n3' }).parse(out)).toBeRdfIsomorphic([
      DataFactory.quad(
        DataFactory.namedNode('http://example.org/socrates#Socrates'),
        DataFactory.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type'),
        DataFactory.namedNode('http://example.org/socrates#Mortal'),
      ),
    ]);
  });
});

// A sub-reasoner of a graph scoped builtin that fails makes EYE's exec/2 fail
describe('testing qaQuery with a failing sub-reasoner', () => {
  const request = { exec: [[['eye', '--nope', 'in.n3'], 'out.n3']] };
  const fakeModule = (calls: unknown[], error = false) => ({
    FS: {
      analyzePath: (p: string) => ({ exists: p === 'in.n3' }),
      readFile: () => 'data',
      writeFile: (p: string) => calls.push(['write', p]),
      mkdirTree: () => {},
    },
    prolog: {
      call: () => (calls.length === 0 && !error
        ? { done: false, yield: request, resume: (answer: string) => { calls.push(['answer', answer]); return { done: true }; } }
        : { done: true, error }),
    },
  });

  it('should answer "error" and write no output', async () => {
    const calls: unknown[] = [];
    const parent = fakeModule(calls);
    const spawn = async (opts?: { printErr?: (s: string) => void }) => {
      opts?.printErr?.('** ERROR ** sub-reasoner failed');
      return fakeModule([], true) as any;
    };
    await qaQuery(parent as any, 'main', [], async () => '', spawn);
    expect(calls).toEqual([['answer', 'error']]);
  });

  it('should answer "ok" and write the output of a successful run', async () => {
    const calls: unknown[] = [];
    const parent = fakeModule(calls);
    const spawn = async (opts?: { print?: (s: string) => void }) => {
      opts?.print?.(':x a :Result.');
      return fakeModule(['done'], false) as any;
    };
    await qaQuery(parent as any, 'main', [], async () => '', spawn);
    expect(calls).toEqual([['write', 'out.n3'], ['answer', 'ok']]);
  });
});

// Regression tests for https://github.com/eyereasoner/eye-js/issues/1642
// (parse error when the query result contains quads / named graphs)
describe('testing n3reasoner with quad (named graph) results', () => {
  const quadData = '<http://dbpedia.org/resource/Belgium> <http://dbpedia.org/ontology/PopulatedPlace/areaTotal> "30528.189856530433"^^<http://dbpedia.org/datatype/squareKilometre> <http://example.com/graph>.';
  const quadRule = '{ ?s ?p ?o ?g } => { ?s ?p ?o ?g }.';
  const expectedQuads = [
    DataFactory.quad(
      DataFactory.namedNode('http://dbpedia.org/resource/Belgium'),
      DataFactory.namedNode('http://dbpedia.org/ontology/PopulatedPlace/areaTotal'),
      DataFactory.literal('30528.189856530433', DataFactory.namedNode('http://dbpedia.org/datatype/squareKilometre')),
      DataFactory.namedNode('http://example.com/graph'),
    ),
  ];

  it('should preserve the graph term [outputType: quads]', async () => {
    const quads: Quad[] = await n3reasoner(quadData, quadRule, { outputType: 'quads' });
    expect(quads).toHaveLength(1);
    expect(quads[0].graph.termType).toEqual('NamedNode');
    expect(quads[0].graph.value).toEqual('http://example.com/graph');
    expect(quads).toBeRdfIsomorphic(expectedQuads);
  });

  it('should preserve the graph term [outputType: string]', async () => {
    const resultStr: string = await n3reasoner(quadData, quadRule, { outputType: 'string' });
    expect<Quad[]>(new Parser().parse(resultStr)).toBeRdfIsomorphic(expectedQuads);
  });
});
