import test from 'node:test';
import assert from 'node:assert/strict';
import { overview, tallyQuestion } from '../src/services/tally.js';

const question = (type, ids) => ({ id: 'q', type, title: 'Q', imageUrl: '', options: ids.map((id) => ({ id, text: id })) });
const votes = (...choices) => choices.map((optionIds, i) => ({ questionId: 'q', playerId: `p${i}`, optionIds }));
const repeat = (choice, times) => Array(times).fill([choice]);

test('counts and percentages of a single choice', () => {
  const result = tallyQuestion(question('single', ['a', 'b', 'c', 'd']), votes(...repeat('a', 4), ...repeat('b', 5), ...repeat('c', 1)));
  assert.equal(result.answered, 10);
  assert.deepEqual(result.options, [
    { id: 'a', count: 4, percent: 40 }, { id: 'b', count: 5, percent: 50 }, { id: 'c', count: 1, percent: 10 }, { id: 'd', count: 0, percent: 0 },
  ]);
});

test('no answers are zeros, not NaN', () => {
  assert.deepEqual(tallyQuestion(question('yesno', ['yes', 'no']), []), {
    answered: 0, options: [{ id: 'yes', count: 0, percent: 0 }, { id: 'no', count: 0, percent: 0 }],
  });
});

test('multiple choice counts people, so the sum may pass 100', () => {
  const { answered, options } = tallyQuestion(question('multiple', ['a', 'b']), votes(['a', 'b'], ['a']));
  assert.equal(answered, 2);
  assert.deepEqual(options.map((o) => o.percent), [100, 50]);
});

test('answers to other questions do not count', () => {
  const other = [{ questionId: 'other', playerId: 'x', optionIds: ['a'] }];
  assert.equal(tallyQuestion(question('single', ['a', 'b']), other).answered, 0);
});

test('the overview names who chose what, in the order they answered', () => {
  const players = [{ _id: 'p0', name: 'Jana' }, { _id: 'p1', name: 'Peter' }, { _id: 'p2', name: 'Silent' }];
  const [item] = overview([question('multiple', ['a', 'b'])], votes(['a'], ['a', 'b']), players);
  assert.equal(item.question.title, 'Q');
  assert.deepEqual(item.options.map((o) => o.names), [['Jana', 'Peter'], ['Peter']]);
});
