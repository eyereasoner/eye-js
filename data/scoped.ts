// A graph scoped builtin, whose sub-reasoner runs on a fresh module
// (https://github.com/eyereasoner/eye-js/issues/873)
export const scopedQuery = `
@prefix log: <http://www.w3.org/2000/10/swap/log#> .
@prefix : <http://example.org/> .

{ (?x { ?x a :Test } ?xs) log:collectAllIn { :x a :Test } } => { ?xs a :Result }.
`;

export const scopedResult = `
@prefix : <http://example.org/> .

(:x) a :Result.
`;

