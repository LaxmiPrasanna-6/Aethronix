import { Condition, Priority, TestPriority } from '@/types';

const rank: Record<Priority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  emergency: 4,
};

export function conditionToPriority(c: Condition): Priority {
  switch (c) {
    case 'normal':
      return 'low';
    case 'serious':
      return 'high';
    case 'critical':
      return 'emergency';
  }
}

export function testPriorityToPriority(tp: TestPriority): Priority {
  return tp === 'urgent' ? 'high' : 'low';
}

export function comparePriority(a: Priority, b: Priority): number {
  return rank[a] - rank[b];
}

export function isHigherPriority(incoming: Priority, holder: Priority): boolean {
  return rank[incoming] > rank[holder];
}
