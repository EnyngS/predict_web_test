import type { Target, TrialOption, TrialTask } from './types';

export const shuffle = <T>(arr: T[]): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const randomInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const buildNumericOptions = (correctValue: number, total: number): number[] => {
  const values = new Set<number>([correctValue]);
  let step = 1;
  let spread = Math.max(5, Math.round(Math.abs(correctValue) * 0.3));

  // Fill deterministically around the correct value to avoid infinite loops when spread is small.
  while (values.size < total) {
    values.add(correctValue + step);
    if (values.size >= total) break;
    values.add(correctValue - step);
    step += 1;
    if (step > spread) {
      spread += 5;
    }
    if (step > 500) {
      // Safety guard: if something went wrong, break to avoid hanging.
      break;
    }
  }

  // If still short (e.g. due to duplicates), pad with wider random values.
  while (values.size < total) {
    values.add(correctValue + randomInt(-spread * 2, spread * 2));
    spread += 5;
  }

  return shuffle(Array.from(values)).slice(0, total);
};

const makeArithmeticTask = (targets: Target[]): TrialTask => {
  const ops = ['+', '-', '*'] as const;
  const op = ops[randomInt(0, ops.length - 1)];

  let left: number;
  let right: number;
  if (op === '-') {
    left = randomInt(30, 120);
    right = randomInt(5, left - 5);
  } else if (op === '+') {
    left = randomInt(10, 70);
    right = randomInt(8, 40);
  } else {
    left = randomInt(6, 12);
    right = randomInt(2, 10);
  }

  const prompt = `${left} ${op} ${right} = ?`;
  const result = op === '+'
    ? left + right
    : op === '-'
      ? left - right
      : left * right;
  const numericOptions = buildNumericOptions(result, targets.length);
  const shuffledTargets = shuffle(targets);
  const options: TrialOption[] = shuffledTargets.map((target, idx) => ({
    targetId: target.id,
    label: numericOptions[idx] !== undefined ? String(numericOptions[idx]) : String(result),
    isCorrect: numericOptions[idx] === result,
  }));

  const correct = options.find((item) => item.isCorrect) ?? options[0];
  return {
    prompt,
    options,
    correctTargetId: correct.targetId,
  };
};

const makeComparisonTask = (targets: Target[]): TrialTask => {
  const numbers = shuffle(
    Array.from({ length: targets.length }, () => randomInt(5, 120)),
  );
  const pickMax = Math.random() > 0.5;
  const prompt = pickMax ? 'Выбери максимальное число' : 'Выбери минимальное число';
  const correctValue = pickMax ? Math.max(...numbers) : Math.min(...numbers);
  const shuffledTargets = shuffle(targets);
  const options: TrialOption[] = shuffledTargets.map((target, idx) => ({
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

export const generateTask = (targets: Target[]): TrialTask => {
  if (!targets.length) {
    return {
      prompt: 'Нет вариантов',
      options: [],
      correctTargetId: '',
    };
  }

  const makers = [makeArithmeticTask, makeComparisonTask];
  const maker = makers[randomInt(0, makers.length - 1)];
  return maker(targets);
};
