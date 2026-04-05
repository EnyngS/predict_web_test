import type { Target, TrialOption, TrialTask } from './types';

const rotate = <T,>(items: T[], offset: number): T[] => {
  if (!items.length) return items;
  const shift = ((offset % items.length) + items.length) % items.length;
  return [...items.slice(shift), ...items.slice(0, shift)];
};

const seededInt = (seed: number, min: number, max: number) => {
  const span = max - min + 1;
  if (span <= 0) return min;
  const normalized = ((seed % span) + span) % span;
  return min + normalized;
};

const buildNumericOptions = (correctValue: number, total: number, seed: number): number[] => {
  const values = new Set<number>([correctValue]);
  let step = 1;

  while (values.size < total && step < 1000) {
    values.add(correctValue + step);
    if (values.size >= total) break;
    values.add(correctValue - step);
    step += 1;
  }

  return rotate(Array.from(values), seed).slice(0, total);
};

const makeArithmeticTask = (targets: Target[], index: number): TrialTask => {
  const ops = ['+', '-', '*'] as const;
  const op = ops[index % ops.length];
  const seed = index + 1;

  let left: number;
  let right: number;
  if (op === '-') {
    left = seededInt(seed * 17, 30, 120);
    right = seededInt(seed * 31, 5, left - 5);
  } else if (op === '+') {
    left = seededInt(seed * 17, 10, 70);
    right = seededInt(seed * 31, 8, 40);
  } else {
    left = seededInt(seed * 7, 6, 12);
    right = seededInt(seed * 13, 2, 10);
  }

  const result =
    op === '+' ? left + right : op === '-' ? left - right : left * right;
  const numericOptions = buildNumericOptions(result, targets.length, seed);
  const orderedTargets = rotate(targets, seed);
  const options: TrialOption[] = orderedTargets.map((target, idx) => ({
    targetId: target.id,
    label:
      numericOptions[idx] !== undefined
        ? String(numericOptions[idx])
        : String(result),
    isCorrect: numericOptions[idx] === result,
  }));

  const correct = options.find((item) => item.isCorrect) ?? options[0];
  return {
    prompt: `${left} ${op} ${right} = ?`,
    options,
    correctTargetId: correct.targetId,
  };
};

const makeComparisonTask = (targets: Target[], index: number): TrialTask => {
  const pickMax = index % 2 === 0;
  const prompt = pickMax ? 'Выбери максимальное число' : 'Выбери минимальное число';
  const span = 120 - 5 + 1;
  const start = seededInt(index * 11, 0, span - 1);
  const numbers = targets.map((_, idx) => 5 + ((start + idx * 7) % span));
  const correctValue = pickMax ? Math.max(...numbers) : Math.min(...numbers);
  const orderedTargets = rotate(targets, index + 1);
  const options: TrialOption[] = orderedTargets.map((target, idx) => ({
    targetId: target.id,
    label: String(numbers[idx] ?? numbers[0]),
    isCorrect: numbers[idx] === correctValue,
  }));
  const correct = options.find((item) => item.isCorrect) ?? options[0];

  return {
    prompt,
    options,
    correctTargetId: correct.targetId,
  };
};

export const generateTask = (targets: Target[], index = 0): TrialTask => {
  if (!targets.length) {
    return {
      prompt: 'Нет вариантов',
      options: [],
      correctTargetId: '',
    };
  }

  const makers = [makeArithmeticTask, makeComparisonTask];
  const maker = makers[index % makers.length];
  return maker(targets, index);
};
