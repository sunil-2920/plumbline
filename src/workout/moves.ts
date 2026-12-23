import { EXERCISES, type Exercise, type ExerciseId } from '../analysis/exercises'

export type MoveId = 'squat' | 'pushup' | 'plank' | 'rdl' | 'press' | 'curl'
export type CoachId = ExerciseId | MoveId
export interface Move extends Exercise { /** Usually done holding a weight. */ weighted: boolean; /** Starting target: repetitions, or seconds for a hold. */ target: number; unit: 'reps' | 's'; needs: string }

// Content needs sign-off from a qualified trainer or physiotherapist before release.
export const MOVES: Record<MoveId, Move> = {
  squat: { name: 'Squat', kind: 'Strength', dose: '3 sets of 8', areas: ['knee', 'hip'], weighted: true, target: 8, unit: 'reps', needs: 'Body weight, dumbbells or a bar',
    steps: ['Stand with your feet shoulder width apart, toes slightly out.', 'Sit down between your heels, chest up.', 'Go as low as you can control, then stand up fully.'], feel: 'Thighs and buttocks working, with weight over the middle of your feet.' },
  pushup: { name: 'Push-up', kind: 'Strength', dose: '3 sets of 8', areas: ['shoulder', 'trunk'], weighted: false, target: 8, unit: 'reps', needs: 'Floor space',
    steps: ['Put your hands under your shoulders and make one straight line from shoulders to knees or feet.', 'Lower until your elbows are bent about square.', 'Push the floor away without letting your hips drop.'], feel: 'Chest, the back of your arms and your stomach working.' },
  plank: { name: 'Plank', kind: 'Strength', dose: '3 holds of 30 s', areas: ['shoulder', 'trunk'], weighted: false, target: 30, unit: 's', needs: 'Floor space',
    steps: ['Rest on your forearms with your elbows under your shoulders.', 'Lift your hips into one straight line.', 'Squeeze your buttocks and keep breathing.'], feel: 'Your stomach working, not your lower back.' },
  rdl: { name: 'Romanian deadlift', kind: 'Strength', dose: '3 sets of 8', areas: ['hip', 'trunk'], weighted: true, target: 8, unit: 'reps', needs: 'Dumbbells or a bar',
    steps: ['Stand tall with the weight against your thighs, knees soft.', 'Push your hips straight back and slide the weight down your legs.', 'Stop when your hamstrings tighten, then squeeze your buttocks to stand.'], feel: 'Hamstrings loading, with your back flat.' },
  press: { name: 'Overhead press', kind: 'Strength', dose: '3 sets of 8', areas: ['shoulder', 'neck', 'trunk'], weighted: true, target: 8, unit: 'reps', needs: 'Dumbbells or a bar',
    steps: ['Hold the weight at your shoulders and brace your stomach.', 'Press straight up until your arms are straight.', 'Lower slowly to your shoulders.'], feel: 'Shoulders and the back of your arms working, not your lower back.' },
  curl: { name: 'Biceps curl', kind: 'Strength', dose: '3 sets of 10', areas: ['shoulder'], weighted: true, target: 10, unit: 'reps', needs: 'Dumbbells, a bar or a band',
    steps: ['Stand tall with your arms straight.', 'Bend your elbows without moving your upper arms.', 'Lower slowly until your arms are straight again.'], feel: 'The front of your upper arms working.' },
}
/** Every exercise the app describes, from the body check plans and from workouts. */
export const INFO: Record<CoachId, Exercise> = { ...EXERCISES, ...MOVES }
