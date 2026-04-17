import { Department } from '@/types';

const rules: { keywords: string[]; department: Department }[] = [
  { keywords: ['chest pain', 'palpitation', 'heart', 'cardiac'], department: 'Cardiology' },
  { keywords: ['pregnan', 'gyneco', 'menstrual', 'ovari', 'uter'], department: 'Gynecology' },
  { keywords: ['fracture', 'joint', 'bone', 'sprain', 'ligament'], department: 'Orthopedics' },
  { keywords: ['head injury', 'neuro', 'seizure', 'stroke', 'paraly'], department: 'Neurology' },
  { keywords: ['child', 'infant', 'baby', 'pediatr', 'toddler'], department: 'Pediatrics' },
  { keywords: ['fever', 'infection', 'cough', 'cold', 'flu'], department: 'General Medicine' },
];

export function mapSymptomsToDepartment(symptoms: string): Department {
  const s = symptoms.toLowerCase();
  for (const rule of rules) {
    if (rule.keywords.some((k) => s.includes(k))) return rule.department;
  }
  return 'General Medicine';
}
