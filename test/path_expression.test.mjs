// Run with Node.js 22.18 or later: node --test test/path_expression.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { compilePathExpression } from '../src/path_expression.ts';

test('evaluates native paths with arithmetic, constants and math functions', () => {
  for (const [expression, expected] of [
    ['t', 2], ['-(t)', -2], ['t*3+2', 8], ['2**3**2', 512], ['2**-2', .25],
    ['sin(t*PI/4)*100', 100], ['cos(2*PI*t)', 1], ['pow(t,2)+max(1,min(2,3))', 6],
    ['atan2(1,1)', Math.PI/4], ['log1p(t)+sqrt(4)', Math.log1p(2)+2], ['.5 + 2.', 2.5],
  ]) assert.ok(Math.abs(compilePathExpression(expression)(2)-expected)<1e-9,expression);
  assert.ok(compilePathExpression('random()')(2)>=0);
  for (const expression of ['1/0', 'sqrt(-1)', 'exp(10000)']) assert.equal(compilePathExpression(expression)(2),0);
});

test('rejects invalid or excessive path input without executing it', () => {
  for (const expression of ['unknown(t)', 't.constructor', '1;2', 't 2', 'sin()', 'cos(1,2)', 'random(1)',
    'min()', '1//2', '1e3', '(', '1+'.repeat(260), '('.repeat(33)+'1'+')'.repeat(33)]) {
    assert.throws(() => compilePathExpression(expression), SyntaxError, expression);
  }
});
